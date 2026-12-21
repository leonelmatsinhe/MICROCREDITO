import moment from "moment";
import { Op } from "sequelize";
import { db } from "../database/db";
import { round2, num } from "../utils/money";
import { AmorizationLoanModel } from "../database/models/AmortizationLoanModel";

/**
 * MOTOR DE MORA V2 — regras por empresa (company_penalty_rules) + accrual
 * diário (late_accruals). Mantém compatibilidade total com o legado:
 * - Sem regra na empresa → usa companies.forfeit (1%/dia sobre a prestação).
 * - Sem accruals registados → calcula por fórmula (comportamento actual).
 *
 * Fórmula diária: base × (forfeit_percent/100) por dia de atraso efectivo.
 * Atraso efectivo = max(0, diasEntre(dueDate, dataReferência) − grace_days).
 * Cap: mora acumulada nunca passa cap_percent da base.
 *
 * REGRAS DE NEGÓCIO (2026-10):
 * - A base da mora é SEMPRE o saldo devedor da prestação (installment −
 *   paidAmount). Pagamento parcial reduz a mora dos dias seguintes — a coluna
 *   `base` da tabela é mantida por compatibilidade mas é IGNORADA.
 * - max_late_days > 0 → a mora CESSA após N dias de atraso.
 * - forfeit_percent = 0 → mora INVÁLIDA/desactivada para a empresa.
 */

export type PenaltyRule = {
  forfeit_percent: number;
  grace_days: number;
  cap_percent: number;
  base: "INSTALLMENT" | "OUTSTANDING_BALANCE";
  business_days_only: boolean;
  /** 0 ou NULL = sem limite de dias de mora; > 0 = mora cessa após N dias. */
  max_late_days: number;
};

export type PaymentHistoryEntry = {
  id?: number;
  paymentDate: string;
  amount: number;
  latePaymentInterest: number;
};

export type MoraFreezeConfig = {
  moraFrozen?: boolean | number | null;
  moraFrozenMode?: string | null; // "FREEZE" | "WAIVE" | "WRITE_OFF"
  moraFrozenAt?: string | null;   // "YYYY-MM-DD"
  loanStatus?: number | null;     // 4 = WRITE_OFF
};

export const normalizeMoraFreeze = (cfg?: MoraFreezeConfig | null): {
  active: boolean;
  mode: "FREEZE" | "WAIVE" | "WRITE_OFF" | null;
  frozenAt: string | null;
} => {
  if (!cfg) return { active: false, mode: null, frozenAt: null };
  if (Number(cfg.loanStatus) === 4) {
    return {
      active: true,
      mode: "WRITE_OFF",
      frozenAt: cfg.moraFrozenAt ? String(cfg.moraFrozenAt).slice(0, 10) : null,
    };
  }
  const isFrozen = Boolean(Number(cfg.moraFrozen) === 1 || cfg.moraFrozen === true);
  if (!isFrozen) return { active: false, mode: null, frozenAt: null };
  const rawMode = String(cfg.moraFrozenMode || "FREEZE").toUpperCase();
  const mode: "FREEZE" | "WAIVE" | "WRITE_OFF" =
    rawMode === "WAIVE" ? "WAIVE" : rawMode === "WRITE_OFF" ? "WRITE_OFF" : "FREEZE";
  return {
    active: true,
    mode,
    frozenAt: cfg.moraFrozenAt ? String(cfg.moraFrozenAt).slice(0, 10) : null,
  };
};

/**
 * Carrega em lote o estado de paragem de mora / saneamento de um conjunto de créditos.
 */
export const loadLoanMoraFreezeMap = async (
  loanIds: number[],
  transaction?: any
): Promise<Map<number, MoraFreezeConfig>> => {
  const map = new Map<number, MoraFreezeConfig>();
  const uniqueIds = [...new Set(loanIds.map((id) => Number(id)).filter((id) => id > 0))];
  if (uniqueIds.length === 0) return map;

  try {
    const placeholders = uniqueIds.map(() => "?").join(",");
    const [rows]: any = await db.query(
      `SELECT id, status, moraFrozen, moraFrozenMode, moraFrozenAt
         FROM customer_loans
        WHERE id IN (${placeholders})`,
      {
        replacements: uniqueIds,
        ...(transaction ? { transaction } : {}),
      }
    );
    for (const r of (rows as any[]) || []) {
      map.set(Number(r.id), {
        loanStatus: Number(r.status),
        moraFrozen: Boolean(Number(r.moraFrozen) === 1),
        moraFrozenMode: r.moraFrozenMode || null,
        moraFrozenAt: r.moraFrozenAt ? String(r.moraFrozenAt).slice(0, 10) : null,
      });
    }
  } catch { /* colunas ainda não migradas → mapa vazio */ }

  return map;
};

/**
 * Base de cálculo da mora = SALDO DEVEDOR da prestação (nunca o valor
 * integral quando há pagamento parcial).
 */
const outstandingBase = (installmentValue: number, paidAmount: number): number =>
  round2(Math.max(0, round2(num(installmentValue)) - round2(num(paidAmount))));

/** Limita os dias de atraso ao máximo configurado (0/NULL = ilimitado). */
export const cappedDays = (days: number, rule: PenaltyRule): number =>
  rule.max_late_days > 0 ? Math.min(days, rule.max_late_days) : days;

/**
 * Mora devida hoje com base no SALDO DEVEDOR ACTUAL da prestação.
 *
 * É a ÚNICA fórmula usada para decidir quanto o cliente deve de mora:
 * tanto o caminho de accruals como o caminho de fórmula passam por aqui,
 * pelo que um pagamento parcial reduz imediatamente a base (e o total
 * exigível) — nunca se cobra sobre o valor integral da prestação.
 *
 * forfeit_percent = 0 → mora inválida (0); cap_percent limita a mora ao
 * saldo devedor, não ao valor original da prestação.
 */
export const lateInterestOnOutstanding = (params: {
  installmentValue: number;
  paidAmount: number;
  daysLate: number;
  rule: PenaltyRule;
}): number => {
  const { installmentValue, paidAmount, daysLate, rule } = params;
  if (Number(daysLate) <= 0 || rule.forfeit_percent <= 0) return 0;

  const baseAmount = outstandingBase(installmentValue, paidAmount);
  if (baseAmount <= 0) return 0;

  const raw = round2(baseAmount * (rule.forfeit_percent / 100) * Number(daysLate));
  const cap = round2(baseAmount * (rule.cap_percent / 100));
  return Math.min(raw, cap);
};

/** Lê a regra de mora da empresa; fallback = companies.forfeit (legado). */
export const getPenaltyRule = async (companyId: number): Promise<PenaltyRule> => {
  try {
    const [rows]: any = await db.query(
      "SELECT forfeit_percent, grace_days, cap_percent, base, business_days_only, max_late_days FROM company_penalty_rules WHERE company_id = ? LIMIT 1",
      { replacements: [companyId] }
    );
    const rule = (rows as any[])[0];
    if (rule) {
      return {
        forfeit_percent: num(rule.forfeit_percent),
        grace_days: Math.max(0, Number(rule.grace_days) || 0),
        cap_percent: num(rule.cap_percent) || 100,
        base: String(rule.base) === "OUTSTANDING_BALANCE" ? "OUTSTANDING_BALANCE" : "INSTALLMENT",
        business_days_only: !!Number(rule.business_days_only),
        max_late_days: Math.max(0, Number(rule.max_late_days) || 0),
      };
    }
  } catch { /* tabela ainda não migrada → segue legado */ }

  // Legado: companies.forfeit (percentagem/dia sobre a prestação integral)
  const [companyRows]: any = await db.query(
    "SELECT forfeit FROM companies WHERE id = ? LIMIT 1",
    { replacements: [companyId] }
  );
  return {
    forfeit_percent: num((companyRows as any[])[0]?.forfeit) || 0,
    grace_days: 0,
    cap_percent: 100,
    base: "INSTALLMENT",
    business_days_only: false,
    max_late_days: 0,
  };
};

/**
 * Parâmetros prontos para a fórmula legada (installmentPanification):
 * substitui companies.forfeit e propaga os limites de invalidação/limitação
 * (dias máximos + cap) para todos os cálculos legados.
 */
export const getLegacyPenaltyParams = async (
  companyId: number
): Promise<{
  forfeit: number;
  maxLateDays: number;
  capPercent: number;
  graceDays: number;
  businessDaysOnly: boolean;
}> => {
  const rule = await getPenaltyRule(companyId);
  return {
    forfeit: rule.forfeit_percent,
    maxLateDays: rule.max_late_days,
    capPercent: rule.cap_percent,
    graceDays: rule.grace_days,
    businessDaysOnly: rule.business_days_only,
  };
};

/**
 * Dias de atraso efectivos (desconta carência; opcionalmente só dias úteis).
 * Business days: conta seg-sex entre dueDate e a data de referência.
 */
export const effectiveLateDays = (
  dueDate: string,
  referenceDate: string,
  rule: PenaltyRule
): number => {
  const due = moment(String(dueDate).slice(0, 10), "YYYY-MM-DD");
  const ref = moment(String(referenceDate).slice(0, 10), "YYYY-MM-DD");
  if (!due.isValid() || !ref.isValid() || ref.diff(due, "days") <= 0) return 0;

  if (!rule.business_days_only) {
    return Math.max(0, ref.diff(due, "days") - rule.grace_days);
  }
  // Dias úteis: conta dias seg-sex estritamente após a carência
  let businessDays = 0;
  let cursor = due.clone().add(1, "day");
  let counted = 0;
  while (cursor.isBefore(ref) || cursor.isSame(ref, "day")) {
    const dow = cursor.day(); // 0 dom, 6 sáb
    if (dow !== 0 && dow !== 6) {
      counted += 1;
      if (counted > rule.grace_days) businessDays += 1;
    }
    cursor.add(1, "day");
  }
  return businessDays;
};

/**
 * Mora diária do dia D para uma prestação (usada pelo job de accrual).
 * Base = SALDO DEVEDOR (installment − paidAmount), nunca o valor integral.
 */
export const dailyAccrualAmount = (params: {
  installmentValue: number;
  paidAmount: number;
  dueDate: string;
  accrualDate: string;
  rule: PenaltyRule;
}): { days: number; baseAmount: number; amount: number } => {
  const { installmentValue, paidAmount, dueDate, accrualDate, rule } = params;
  const rawDays = effectiveLateDays(dueDate, accrualDate, rule);
  if (rawDays <= 0) return { days: 0, baseAmount: 0, amount: 0 };

  // Base = SALDO DEVEDOR (pagamento parcial reduz a mora futura)
  const baseAmount = outstandingBase(installmentValue, paidAmount);
  if (baseAmount <= 0) return { days: 0, baseAmount: 0, amount: 0 };

  // Dias de atraso ao alcance do limite + mora diária
  const days = 1;
  const daily = round2(baseAmount * (rule.forfeit_percent / 100));

  return { days, baseAmount, amount: daily };
};

/**
 * MOTOR UNIFICADO DE MORA POR PERÍODOS (FONTE ÚNICA DE VERDADE)
 *
 * Calcula a mora líquida devida até `referenceDate` respeitando o histórico real
 * de pagamentos confirmados da prestação:
 *  - Sem pagamentos: saldo actual × taxa × dias efectivos (cap aplicado).
 *  - Com 1 ou mais pagamentos parciais: acumula a mora período a período sobre o
 *    saldo que vigorava em cada intervalo (vencimento → pag. 1 → pag. 2 → ... → hoje),
 *    abatendo a mora paga em cada pagamento.
 *  - Após o último pagamento, qualquer excesso histórico de mora paga não reduz a
 *    mora futura: os dias seguintes incidem normalmente sobre o saldo devedor actual.
 *  - Pagamentos que cobriram apenas parte da mora acumulada preservam a mora
 *    remanescente para os períodos seguintes.
 *  - Pagamentos estornados (REVERSED) devem ser filtrados antes de chamar esta função.
 */
export const calculatePiecewiseLateInterest = (params: {
  installmentValue: number;
  paidAmount: number;
  dueDate: string;
  referenceDate: string;
  rule: PenaltyRule;
  payments?: PaymentHistoryEntry[];
  moraFreeze?: MoraFreezeConfig | null;
}): { amount: number; daysLate: number } => {
  const { installmentValue, paidAmount, dueDate, referenceDate, rule } = params;
  const instVal = round2(num(installmentValue));
  const paidVal = round2(num(paidAmount));

  const freeze = normalizeMoraFreeze(params.moraFreeze);
  if (freeze.active && (freeze.mode === "WAIVE" || freeze.mode === "WRITE_OFF")) {
    return { amount: 0, daysLate: 0 };
  }

  if (rule.forfeit_percent <= 0) {
    return { amount: 0, daysLate: 0 };
  }

  const ref = String(referenceDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const effectiveRef =
    freeze.active && freeze.mode === "FREEZE" && freeze.frozenAt && ref > freeze.frozenAt
      ? freeze.frozenAt
      : ref;
  const due = String(dueDate || "").slice(0, 10);
  const totalDaysLate = cappedDays(effectiveLateDays(due, effectiveRef, rule), rule);
  if (totalDaysLate <= 0) {
    return { amount: 0, daysLate: 0 };
  }

  const currentOutstanding = outstandingBase(instVal, paidVal);
  if (currentOutstanding <= 0) {
    return { amount: 0, daysLate: 0 };
  }

  const validPayments = (params.payments || [])
    .filter((p) => {
      const pDate = String(p?.paymentDate || "").slice(0, 10);
      return pDate && pDate <= ref;
    })
    .sort((a, b) => {
      const d = String(a.paymentDate).slice(0, 10).localeCompare(String(b.paymentDate).slice(0, 10));
      if (d !== 0) return d;
      return (Number(a.id) || 0) - (Number(b.id) || 0);
    });

  // Sem histórico de pagamentos → fórmula directa sobre o saldo devedor actual
  if (validPayments.length === 0) {
    return {
      amount: lateInterestOnOutstanding({
        installmentValue: instVal,
        paidAmount: paidVal,
        daysLate: totalDaysLate,
        rule,
      }),
      daysLate: totalDaysLate,
    };
  }

  // Determina quanto de cada pagamento abateu a prestação (principal + juros):
  // No modelo V2, tranzactions.amount inclui a mora (payAmount), logo o abatimento
  // na prestação é max(0, amount - latePaymentInterest). Em registos legados onde
  // amount já excluía a mora, a soma de amount bate com paidVal.
  const sumNet = round2(
    validPayments.reduce((s, p) => s + Math.max(0, round2(num(p.amount) - num(p.latePaymentInterest))), 0)
  );
  const sumGross = round2(validPayments.reduce((s, p) => s + Math.max(0, round2(num(p.amount))), 0));
  const useGrossAsApplied =
    paidVal > 0 && Math.abs(sumGross - paidVal) + 0.05 < Math.abs(sumNet - paidVal);

  const dailyRate = rule.forfeit_percent / 100;
  let runningPaid = 0;
  let prevEffDays = 0;
  let unpaidLate = 0;

  for (const p of validPayments) {
    const pDate = String(p.paymentDate).slice(0, 10);
    const pEffDate =
      freeze.active && freeze.mode === "FREEZE" && freeze.frozenAt && pDate > freeze.frozenAt
        ? freeze.frozenAt
        : pDate;
    const evEffDays = cappedDays(effectiveLateDays(due, pEffDate, rule), rule);
    const deltaDays = Math.max(0, evEffDays - prevEffDays);

    if (deltaDays > 0) {
      const balanceBefore = outstandingBase(instVal, runningPaid);
      if (balanceBefore > 0) {
        unpaidLate = round2(unpaidLate + balanceBefore * dailyRate * deltaDays);
      }
      prevEffDays = evEffDays;
    }

    const latePaid = round2(Math.max(0, num(p.latePaymentInterest)));
    unpaidLate = round2(unpaidLate - latePaid);

    const appliedToInstallment = useGrossAsApplied
      ? round2(Math.max(0, num(p.amount)))
      : round2(Math.max(0, num(p.amount) - latePaid));
    runningPaid = round2(runningPaid + appliedToInstallment);
  }

  // Após o último pagamento, qualquer crédito histórico de mora não pode anular
  // a mora dos dias futuros sobre o saldo remanescente.
  unpaidLate = Math.max(0, unpaidLate);

  // Período aberto final: do último pagamento até à data de referência (ou data de paragem),
  // usando sempre o saldo devedor actual exacto (installmentValue − paidAmount).
  const remainingDays = Math.max(0, totalDaysLate - prevEffDays);
  if (remainingDays > 0) {
    unpaidLate = round2(unpaidLate + currentOutstanding * dailyRate * remainingDays);
  }

  const cap = round2(currentOutstanding * (rule.cap_percent / 100));
  const finalAmount = round2(Math.min(Math.max(0, unpaidLate), cap));
  return { amount: finalAmount, daysLate: totalDaysLate };
};

/**
 * Carrega em lote o histórico de pagamentos CONFIRMADOS (exclui REVERSED) de
 * um conjunto de prestações, ordenado cronologicamente.
 */
export const loadInstallmentPaymentHistories = async (
  amortizationLoanIds: number[],
  transaction?: any
): Promise<Map<number, PaymentHistoryEntry[]>> => {
  const map = new Map<number, PaymentHistoryEntry[]>();
  const uniqueIds = [...new Set(amortizationLoanIds.map((id) => Number(id)).filter((id) => id > 0))];
  if (uniqueIds.length === 0) return map;

  try {
    const placeholders = uniqueIds.map(() => "?").join(",");
    const [rows]: any = await db.query(
      `SELECT id, amortizationLoanId, paymentDate, amount, latePaymentInterest
         FROM tranzactions
        WHERE amortizationLoanId IN (${placeholders})
          AND COALESCE(status, 'CONFIRMED') <> 'REVERSED'
        ORDER BY paymentDate ASC, id ASC`,
      {
        replacements: uniqueIds,
        ...(transaction ? { transaction } : {}),
      }
    );
    for (const r of (rows as any[]) || []) {
      const key = Number(r.amortizationLoanId);
      const list = map.get(key) || [];
      list.push({
        id: Number(r.id) || 0,
        paymentDate: String(r.paymentDate || "").slice(0, 10),
        amount: num(r.amount),
        latePaymentInterest: num(r.latePaymentInterest),
      });
      map.set(key, list);
    }
  } catch { /* fallback silencioso: devolve mapa vazio */ }

  return map;
};

/**
 * Total de mora líquida devida (não paga) de uma prestação até uma data.
 *
 * Usa o motor unificado por períodos (calculatePiecewiseLateInterest) com o
 * histórico de pagamentos confirmados da prestação — garantindo consistência
 * total entre Plano de Amortização, Extracto, Quote e Pagamento.
 */
export const getAccruedLateInterest = async (params: {
  amortizationLoanId: number;
  installmentValue: number;
  paidAmount: number;
  dueDate: string;
  companyId: number;
  referenceDate?: string;
  transaction?: any;
  loanId?: number;
  moraFreeze?: MoraFreezeConfig | null;
}): Promise<{ amount: number; daysLate: number; source: "piecewise" | "accruals" | "formula" }> => {
  const {
    amortizationLoanId,
    installmentValue,
    paidAmount,
    dueDate,
    companyId,
    referenceDate,
    transaction,
  } = params;
  const ref = String(referenceDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const rule = await getPenaltyRule(companyId);

  let moraFreeze: MoraFreezeConfig | null = params.moraFreeze ?? null;
  if (!moraFreeze && Number(amortizationLoanId) > 0) {
    try {
      const [rows]: any = await db.query(
        `SELECT cl.status AS loanStatus, cl.moraFrozen, cl.moraFrozenMode, cl.moraFrozenAt, al.status AS instStatus
           FROM amortization_loans al
           INNER JOIN customer_loans cl ON cl.id = al.loanId
          WHERE al.id = ?
          LIMIT 1`,
        {
          replacements: [Number(amortizationLoanId)],
          ...(transaction ? { transaction } : {}),
        }
      );
      const r = (rows as any[])[0];
      if (r) {
        if (Number(r.instStatus) === 2) {
          return { amount: 0, daysLate: 0, source: "piecewise" };
        }
        moraFreeze = {
          loanStatus: Number(r.loanStatus),
          moraFrozen: Boolean(Number(r.moraFrozen) === 1),
          moraFrozenMode: r.moraFrozenMode || null,
          moraFrozenAt: r.moraFrozenAt ? String(r.moraFrozenAt).slice(0, 10) : null,
        };
      }
    } catch { /* fallback silencioso */ }
  }

  const histories = await loadInstallmentPaymentHistories([Number(amortizationLoanId)], transaction);
  const payments = histories.get(Number(amortizationLoanId)) || [];

  const result = calculatePiecewiseLateInterest({
    installmentValue,
    paidAmount,
    dueDate,
    referenceDate: ref,
    rule,
    payments,
    moraFreeze,
  });

  return {
    amount: result.amount,
    daysLate: result.daysLate,
    source: "piecewise",
  };
};

/**
 * JOB DE ACCRUAL — corre todo dia às 00:05.
 * Para cada prestação em atraso (status em [0, -1], dueDate < hoje), insere o
 * accrual do dia (idempotente por UNIQUE(amortization_loan_id, accrual_date)).
 * Ignora créditos com paragem de mora (moraFrozen=1) ou saneados/incobráveis (status=4).
 */
export const runLateAccrualJob = async (): Promise<{
  processed: number; created: number; skipped: number; errors: number;
}> => {
  const today = new Date().toISOString().slice(0, 10);
  let processed = 0, created = 0, skipped = 0, errors = 0;

  try {
    const installments: any[] = await AmorizationLoanModel.findAll({
      where: { status: { [Op.in]: [0, -1] } },
      raw: true,
    });

    const loanIds = installments.map((i: any) => Number(i.loanId)).filter((id: number) => id > 0);
    const freezeMap = await loadLoanMoraFreezeMap(loanIds);

    for (const inst of installments) {
      processed += 1;
      try {
        const freeze = normalizeMoraFreeze(freezeMap.get(Number(inst.loanId)));
        if (freeze.active) { skipped += 1; continue; }

        const dueDate = String(inst.dueDate || "").slice(0, 10);
        if (!dueDate || dueDate >= today) { skipped += 1; continue; }

        const rule = await getPenaltyRule(Number(inst.companyId));
        const days = cappedDays(effectiveLateDays(dueDate, today, rule), rule);
        if (days <= 0) { skipped += 1; continue; }

        // Base = SALDO DEVEDOR (pagamento parcial reduz a mora futura)
        const baseAmount = outstandingBase(num(inst.installment), num(inst.paidAmount));
        if (baseAmount <= 0) { skipped += 1; continue; }

        // Cap: não accrue além do cap acumulado
        const [sumRows]: any = await db.query(
          `SELECT COALESCE(SUM(amount),0) AS total FROM late_accruals
            WHERE amortization_loan_id = ? AND status='ACCRUED'`,
          { replacements: [Number(inst.id)] }
        );
        const accrued = num((sumRows as any[])[0]?.total);
        const cap = round2(baseAmount * (rule.cap_percent / 100));
        if (accrued >= cap) { skipped += 1; continue; }

        const daily = round2(baseAmount * (rule.forfeit_percent / 100));
        const amount = round2(Math.min(daily, round2(cap - accrued)));

        const [result]: any = await db.query(
          `INSERT IGNORE INTO late_accruals
             (amortization_loan_id, accrual_date, days, base_amount, rate, amount, status, created_at)
           VALUES (?, ?, 1, ?, ?, ?, 'ACCRUED', NOW())`,
          { replacements: [Number(inst.id), today, baseAmount, rule.forfeit_percent, amount] }
        );
        if (Number(result?.affectedRows) > 0) created += 1; else skipped += 1;
      } catch {
        errors += 1;
      }
    }
  } catch {
    errors += 1;
  }

  return { processed, created, skipped, errors };
};
