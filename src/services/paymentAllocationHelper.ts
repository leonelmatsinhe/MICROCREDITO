import { Transaction } from "sequelize";
import { db } from "../database/db";
import { round2, num, moneyGte, subMoney } from "../utils/money";

export type AllocationComponent = "PENALTY" | "LATE_INTEREST" | "INTEREST" | "CAPITAL";

export interface ReciboAlocacaoItem {
  amortization_loan_id: number;
  ordem: string;
  vencimento: string | null;
  tipo: "PRESTACAO_ACTUAL" | "ABATIMENTO_SEGUINTE";
  valor_prestacao: number;
  valor_abatido: number;
  capital: number;
  juros: number;
  mora: number;
  saldo_antes: number;
  saldo_apos: number;
  estado_apos: "LIQUIDADA" | "PARCIAL";
}

export interface ReciboAlocacaoDetalhe {
  valor_digitado: number;
  itens: ReciboAlocacaoItem[];
  credito_cliente: number;
}

const pickVal = (row: any, key: string): any => {
  if (!row) return undefined;
  return typeof row.getDataValue === "function" ? row.getDataValue(key) : row[key];
};

export const normalizeInstallmentOrder = (raw: any, fallbackIndex?: number): string => {
  const s = String(raw ?? "").trim();
  if (!s) return fallbackIndex ? `${fallbackIndex}ª` : "—";
  const digits = s.replace(/[ºª]/g, "").trim();
  return digits ? `${digits}ª` : s;
};

/**
 * Soma a mora JÁ COBRADA em transacções CONFIRMED para uma prestação específica.
 * - Pagamentos V2: soma `payment_allocations` (component='LATE_INTEREST') desta prestação
 *   (funciona tanto na prestação principal como numa prestação seguinte abatida por excesso).
 * - Pagamentos legados (sem linhas em `payment_allocations`): soma `tranzactions.latePaymentInterest`.
 */
export const sumChargedLateInterest = async (
  amortizationLoanId: number,
  transaction?: Transaction | null
): Promise<number> => {
  const [rows]: any = await db.query(
    `SELECT
       COALESCE((
         SELECT SUM(pa.amount)
           FROM payment_allocations pa
           INNER JOIN tranzactions t ON t.id = pa.payment_id
          WHERE pa.amortization_loan_id = ?
            AND pa.component = 'LATE_INTEREST'
            AND COALESCE(t.status, 'CONFIRMED') = 'CONFIRMED'
       ), 0)
       +
       COALESCE((
         SELECT SUM(t2.latePaymentInterest)
           FROM tranzactions t2
          WHERE t2.amortizationLoanId = ?
            AND COALESCE(t2.status, 'CONFIRMED') = 'CONFIRMED'
            AND NOT EXISTS (
              SELECT 1 FROM payment_allocations pa2 WHERE pa2.payment_id = t2.id
            )
       ), 0) AS total_late`,
    {
      replacements: [Number(amortizationLoanId), Number(amortizationLoanId)],
      ...(transaction ? { transaction } : {}),
    }
  );
  return round2(num((rows as any[])[0]?.total_late));
};

/**
 * Apura quanto de Juros Contratuais (`INTEREST`) e de Capital (`CAPITAL`) ainda
 * falta pagar numa prestação, descontando pagamentos parciais anteriores sem
 * nunca contar juros em duplicado.
 *
 * Garante sempre: `round2(interestRemaining + capitalRemaining) === saldoEmFalta`.
 */
export const getInstallmentRemainingComponents = async (
  installment: any,
  transaction?: Transaction | null
): Promise<{
  installmentId: number;
  installmentOrder: string;
  dueDate: string;
  installmentValue: number;
  paidAmount: number;
  rateAmount: number;
  saldoEmFalta: number;
  interestRemaining: number;
  capitalRemaining: number;
}> => {
  const installmentId = Number(pickVal(installment, "id"));
  const installmentOrder = normalizeInstallmentOrder(pickVal(installment, "installmentOrder"));
  const dueDate = String(pickVal(installment, "dueDate") || "").slice(0, 10);
  const installmentValue = round2(num(pickVal(installment, "installment")));
  const paidAmount = round2(num(pickVal(installment, "paidAmount")));
  const rateAmount = round2(num(pickVal(installment, "rateAmount")));
  const saldoEmFalta = round2(Math.max(0, subMoney(installmentValue, paidAmount)));

  let allocInterest = 0;
  let allocCapital = 0;
  if (installmentId > 0 && paidAmount > 0) {
    try {
      const [rows]: any = await db.query(
        `SELECT pa.component, COALESCE(SUM(pa.amount), 0) AS total
           FROM payment_allocations pa
           INNER JOIN tranzactions t ON t.id = pa.payment_id
          WHERE pa.amortization_loan_id = ?
            AND pa.component IN ('INTEREST', 'CAPITAL')
            AND COALESCE(t.status, 'CONFIRMED') = 'CONFIRMED'
          GROUP BY pa.component`,
        {
          replacements: [installmentId],
          ...(transaction ? { transaction } : {}),
        }
      );
      for (const r of rows as any[]) {
        const comp = String(r.component || "").toUpperCase();
        if (comp === "INTEREST") allocInterest = round2(num(r.total));
        if (comp === "CAPITAL") allocCapital = round2(num(r.total));
      }
    } catch {
      /* fallback legado abaixo */
    }
  }

  // Se houver valor pago legado não coberto por payment_allocations, imputa Juros primeiro e depois Capital
  const unaccountedPaid = round2(Math.max(0, subMoney(paidAmount, round2(allocInterest + allocCapital))));
  const legacyInterest = round2(Math.min(unaccountedPaid, Math.max(0, subMoney(rateAmount, allocInterest))));
  const effectivePaidInterest = round2(allocInterest + legacyInterest);

  const interestRemaining = round2(
    Math.min(saldoEmFalta, Math.max(0, subMoney(rateAmount, effectivePaidInterest)))
  );
  const capitalRemaining = round2(Math.max(0, subMoney(saldoEmFalta, interestRemaining)));

  return {
    installmentId,
    installmentOrder,
    dueDate,
    installmentValue,
    paidAmount,
    rateAmount,
    saldoEmFalta,
    interestRemaining,
    capitalRemaining,
  };
};

/**
 * Calcula a distribuição exacta de um montante disponível (`availablePool`) sobre
 * uma prestação seguindo a ordem bancária oficial:
 *   1. LATE_INTEREST (mora devida)
 *   2. INTEREST (juros contratuais ainda por pagar na prestação)
 *   3. CAPITAL (capital remanescente da prestação)
 */
export const computeInstallmentSlice = async (params: {
  installment: any;
  availablePool: number;
  lateDue: number;
  forceFullByDiscount?: boolean;
  transaction?: Transaction | null;
}): Promise<{
  installmentId: number;
  installmentOrder: string;
  dueDate: string;
  installmentValue: number;
  previousPaid: number;
  saldoAntes: number;
  totalInstallmentDue: number;
  applied: number;
  lateSlice: number;
  interestSlice: number;
  capitalSlice: number;
  paymentTowardsBalance: number;
  finalPaidAmount: number;
  remainingAfter: number;
  isFull: boolean;
  newStatus: number;
  allocations: Array<{ component: AllocationComponent; amount: number }>;
}> => {
  const comp = await getInstallmentRemainingComponents(params.installment, params.transaction);
  const lateDue = round2(Math.max(0, num(params.lateDue)));
  const totalInstallmentDue = round2(comp.saldoEmFalta + lateDue);
  const applied = round2(Math.min(Math.max(0, round2(params.availablePool)), totalInstallmentDue));

  let pool = applied;
  const lateSlice = round2(Math.min(pool, lateDue));
  pool = subMoney(pool, lateSlice);

  const interestSlice = round2(Math.min(pool, comp.interestRemaining));
  pool = subMoney(pool, interestSlice);

  let capitalSlice = round2(Math.min(pool, comp.capitalRemaining));
  pool = subMoney(pool, capitalSlice);

  // Resíduo de arredondamento nunca se perde
  if (pool > 0.005) {
    capitalSlice = round2(capitalSlice + pool);
  }

  const allocations: Array<{ component: AllocationComponent; amount: number }> = [];
  if (lateSlice > 0) allocations.push({ component: "LATE_INTEREST", amount: lateSlice });
  if (interestSlice > 0) allocations.push({ component: "INTEREST", amount: interestSlice });
  if (capitalSlice > 0) allocations.push({ component: "CAPITAL", amount: capitalSlice });

  const paymentTowardsBalance = round2(interestSlice + capitalSlice);
  const newTotalPaid = round2(comp.paidAmount + paymentTowardsBalance);
  const isFull = params.forceFullByDiscount ? true : moneyGte(newTotalPaid, comp.installmentValue);
  const finalPaidAmount = round2(Math.min(newTotalPaid, comp.installmentValue));
  const remainingAfter = isFull ? 0 : round2(Math.max(0, subMoney(comp.installmentValue, finalPaidAmount)));
  const newStatus = isFull ? 1 : finalPaidAmount > 0 ? -1 : 0;

  return {
    installmentId: comp.installmentId,
    installmentOrder: comp.installmentOrder,
    dueDate: comp.dueDate,
    installmentValue: comp.installmentValue,
    previousPaid: comp.paidAmount,
    saldoAntes: comp.saldoEmFalta,
    totalInstallmentDue,
    applied,
    lateSlice,
    interestSlice,
    capitalSlice,
    paymentTowardsBalance,
    finalPaidAmount,
    remainingAfter,
    isFull,
    newStatus,
    allocations,
  };
};
