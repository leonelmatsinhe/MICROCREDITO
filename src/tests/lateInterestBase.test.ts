/**
 * TESTE DE REGRESSÃO — BASE DOS JUROS DE MORA
 *
 * Regra de negócio (2026-10): a mora diária é calculada sobre o SALDO DEVEDOR
 * da prestação (installment − paidAmount), NUNCA sobre o valor integral
 * quando o cliente já pagou parte. Um pagamento parcial reduz imediatamente a
 * base e, por consequência, o total de mora exigível.
 *
 * Runner próprio (o projecto não tem test-runner):
 *   npx ts-node --transpile-only src/tests/lateInterestBase.test.ts
 *
 * Não toca na base de dados: cobre apenas as funções puras do motor de mora.
 */
import {
  lateInterestOnOutstanding,
  calculatePiecewiseLateInterest,
  cappedDays,
  PenaltyRule,
} from "../services/lateInterestService";
import { installmentPanification } from "../utils/calculateLateAmount";
import { round2 } from "../utils/money";

// ── Mini-runner ─────────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;
const failures: string[] = [];

const test = (name: string, fn: () => void) => {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error: any) {
    failed += 1;
    failures.push(`${name}: ${error?.message}`);
    console.error(`  ✗ ${name}\n    ${error?.message}`);
  }
};

const assertEqual = (actual: any, expected: any, label = "") => {
  if (actual !== expected) {
    throw new Error(`${label} esperado ${JSON.stringify(expected)}, obtido ${JSON.stringify(actual)}`);
  }
};

const rule = (overrides: Partial<PenaltyRule> = {}): PenaltyRule => ({
  forfeit_percent: 1, // 1%/dia
  grace_days: 0,
  cap_percent: 100,
  base: "INSTALLMENT",
  business_days_only: false,
  max_late_days: 0,
  ...overrides,
});

// ── Fórmula base ────────────────────────────────────────────────────────────
console.log("\nMora sobre o saldo devedor (lateInterestOnOutstanding)");

test("prestação por pagar na totalidade: base = prestação", () => {
  const mora = lateInterestOnOutstanding({
    installmentValue: 1000,
    paidAmount: 0,
    daysLate: 10,
    rule: rule(),
  });
  assertEqual(mora, 100);
});

test("pagamento parcial: base = saldo devedor (400 pagos → base 600)", () => {
  const mora = lateInterestOnOutstanding({
    installmentValue: 1000,
    paidAmount: 400,
    daysLate: 10,
    rule: rule(),
  });
  assertEqual(mora, 60, "mora com saldo de 600 a 1%/dia por 10 dias:");
});

test("pagamento parcial NÃO usa o valor integral da prestação", () => {
  const comSaldo = lateInterestOnOutstanding({
    installmentValue: 1000,
    paidAmount: 400,
    daysLate: 10,
    rule: rule(),
  });
  const comIntegral = lateInterestOnOutstanding({
    installmentValue: 1000,
    paidAmount: 0,
    daysLate: 10,
    rule: rule(),
  });
  assertEqual(comSaldo === comIntegral, false, "as duas bases devem diferir:");
  assertEqual(comSaldo, 60);
});

test("saldo devedor zero → mora zero", () => {
  const mora = lateInterestOnOutstanding({
    installmentValue: 1000,
    paidAmount: 1000,
    daysLate: 30,
    rule: rule(),
  });
  assertEqual(mora, 0);
});

test("pagamento superior à prestação nunca gera base negativa", () => {
  const mora = lateInterestOnOutstanding({
    installmentValue: 1000,
    paidAmount: 1500,
    daysLate: 30,
    rule: rule(),
  });
  assertEqual(mora, 0);
});

test("forfeit 0 → mora inválida (0)", () => {
  const mora = lateInterestOnOutstanding({
    installmentValue: 1000,
    paidAmount: 200,
    daysLate: 30,
    rule: rule({ forfeit_percent: 0 }),
  });
  assertEqual(mora, 0);
});

test("cap aplica-se ao saldo devedor, não à prestação original", () => {
  // base 600, 100 dias a 1% = 600; cap 5% → 30 (com base 1000 seria 50)
  const mora = lateInterestOnOutstanding({
    installmentValue: 1000,
    paidAmount: 400,
    daysLate: 100,
    rule: rule({ cap_percent: 5 }),
  });
  assertEqual(mora, 30);
});

test("max_late_days limita os dias contados", () => {
  const dias = cappedDays(90, rule({ max_late_days: 30 }));
  assertEqual(dias, 30);
  assertEqual(cappedDays(10, rule({ max_late_days: 30 })), 10);
  assertEqual(cappedDays(90, rule({ max_late_days: 0 })), 90);
});

test("arredondamento a 2 casas (saldo 833,33 a 1,5%/dia por 7 dias)", () => {
  const mora = lateInterestOnOutstanding({
    installmentValue: 1233.33,
    paidAmount: 400,
    daysLate: 7,
    rule: rule({ forfeit_percent: 1.5 }),
  });
  assertEqual(mora, round2(833.33 * 0.015 * 7));
});

// ── Plano de amortização (installmentPanification) ──────────────────────────
console.log("\nPlano de amortização com pagamento parcial");

const plan = installmentPanification(
  [
    {
      id: 1,
      loanId: 10,
      installmentOrder: 1,
      accountNumber: 900001,
      amortization: 800,
      rateAmount: 200,
      installment: 1000,
      paidAmount: 400,
      dueDate: "2026-01-01",
      status: -1,
    },
    {
      id: 2,
      loanId: 10,
      installmentOrder: 2,
      accountNumber: 900001,
      amortization: 800,
      rateAmount: 200,
      installment: 1000,
      paidAmount: 0,
      dueDate: "2026-01-01",
      status: 0,
    },
  ],
  1, // 1%/dia
  "2026-01-11",
  { maxLateDays: 0, capPercent: 100 }
);

test("prestação parcialmente paga: mora sobre o saldo (600 → 60)", () => {
  assertEqual(plan[0].latePaymentInterest, 60);
  assertEqual(plan[0].paidAmount, 400);
});

test("prestação por pagar: mora sobre o valor integral (1000 → 100)", () => {
  assertEqual(plan[1].latePaymentInterest, 100);
});

test("saldo devedor do plano vem do capital amortizado e fecha em 0 na última linha", () => {
  assertEqual(plan[0].remainingBalance, 800);
  assertEqual(plan[1].remainingBalance, 0);
});

test("prestação paga (status 1) não gera mora", () => {
  const pago = installmentPanification(
    [{
      id: 3,
      loanId: 10,
      installmentOrder: 3,
      accountNumber: 900001,
      amortization: 1000,
      rateAmount: 0,
      installment: 1000,
      paidAmount: 1000,
      dueDate: "2026-01-01",
      status: 1,
    }],
    1,
    "2026-02-01",
    { maxLateDays: 0, capPercent: 100 }
  );
  assertEqual(pago[0].latePaymentInterest, 0);
});

// ── Motor unificado por períodos (calculatePiecewiseLateInterest) ───────────
console.log("\nMotor unificado por períodos (pagamentos parciais, cêntimos e estornos)");

test("caso real Dorca Missingo: saldo 3070,30 a 1%/dia por 26 dias após 14/11 → 798,28 MZN", () => {
  const res = calculatePiecewiseLateInterest({
    installmentValue: 13000,
    paidAmount: 9929.70,
    dueDate: "2026-10-14",
    referenceDate: "2026-12-10",
    rule: rule({ forfeit_percent: 1, cap_percent: 100 }),
    payments: [
      { id: 1, paymentDate: "2026-10-14", amount: 10000, latePaymentInterest: 130 },
      { id: 2, paymentDate: "2026-11-14", amount: 900, latePaymentInterest: 840.30 },
    ],
  });
  assertEqual(res.amount, 798.28, "mora Dorca em 10/12/2026:");
  assertEqual(res.daysLate, 57, "dias totais desde vencimento:");
});

test("installmentPanification devolve o mesmo valor exacto (798,28 MZN) com histórico", () => {
  const dorcaPlan = installmentPanification(
    [{
      id: 100,
      loanId: 100,
      installmentOrder: 1,
      accountNumber: 100,
      amortization: 10000,
      rateAmount: 3000,
      installment: 13000,
      paidAmount: 9929.70,
      dueDate: "2026-10-14",
      status: -1,
    }],
    1,
    "2026-12-10",
    {
      maxLateDays: 0,
      capPercent: 100,
      paymentsByInstallment: {
        100: [
          { id: 1, paymentDate: "2026-10-14", amount: 10000, latePaymentInterest: 130 },
          { id: 2, paymentDate: "2026-11-14", amount: 900, latePaymentInterest: 840.30 },
        ],
      },
    }
  );
  assertEqual(dorcaPlan[0].latePaymentInterest, 798.28, "panificação Dorca:");
});

test("arredondamento preserva cêntimos do saldo (3070,30 sem histórico → 1750,07 e NÃO 1749,90)", () => {
  const planSemTx = installmentPanification(
    [{
      id: 101,
      loanId: 101,
      installmentOrder: 1,
      accountNumber: 101,
      amortization: 10000,
      rateAmount: 3000,
      installment: 13000,
      paidAmount: 9929.70,
      dueDate: "2026-10-14",
      status: -1,
    }],
    1,
    "2026-12-10",
    { maxLateDays: 0, capPercent: 100 }
  );
  assertEqual(planSemTx[0].latePaymentInterest, 1750.07, "3070,30 × 1% × 57:");
});

test("pagamento parcial que cobre apenas PARTE da mora preserva a mora remanescente", () => {
  // 10 dias sobre 1000 = 100 de mora; cliente paga 60 (tudo para mora, saldo continua 1000)
  // restam 40 de mora + 10 dias seguintes sobre 1000 = 100 → total 140
  const res = calculatePiecewiseLateInterest({
    installmentValue: 1000,
    paidAmount: 0,
    dueDate: "2026-01-01",
    referenceDate: "2026-01-21",
    rule: rule({ forfeit_percent: 1, cap_percent: 100 }),
    payments: [
      { id: 1, paymentDate: "2026-01-11", amount: 60, latePaymentInterest: 60 },
    ],
  });
  assertEqual(res.amount, 140, "40 remanescentes + 100 novos:");
});

test("pagamento parcial elevado não zera a mora dos dias futuros", () => {
  // 30 dias sobre 10000 = 3000 de mora; em 31/01 paga 12000 (3000 mora + 9000 prestação → saldo 1000)
  // 10 dias depois sobre saldo 1000 = 100 MZN (não 0!)
  const res = calculatePiecewiseLateInterest({
    installmentValue: 10000,
    paidAmount: 9000,
    dueDate: "2026-01-01",
    referenceDate: "2026-02-10",
    rule: rule({ forfeit_percent: 1, cap_percent: 100 }),
    payments: [
      { id: 1, paymentDate: "2026-01-31", amount: 12000, latePaymentInterest: 3000 },
    ],
  });
  assertEqual(res.amount, 100, "10 dias × 1% × 1000:");
});

test("múltiplos pagamentos no mesmo dia somam correctamente a mora paga", () => {
  const res = calculatePiecewiseLateInterest({
    installmentValue: 1000,
    paidAmount: 200,
    dueDate: "2026-01-01",
    referenceDate: "2026-01-21",
    rule: rule({ forfeit_percent: 1, cap_percent: 100 }),
    payments: [
      { id: 1, paymentDate: "2026-01-11", amount: 60, latePaymentInterest: 60 },
      { id: 2, paymentDate: "2026-01-11", amount: 240, latePaymentInterest: 40 },
    ],
  });
  // Em 11/01: mora era 100, pagou 60+40=100 (zero remanescente), saldo caiu para 800
  // De 11/01 a 21/01 (10 dias): 800 × 1% × 10 = 80
  assertEqual(res.amount, 80, "múltiplos pagamentos no mesmo dia:");
});

test("paragem de mora (FREEZE) congela os juros na data de corte", () => {
  // Vence 01/01, congelada em 11/01 (10 dias sobre 1000 a 1%/dia = 100 MZN).
  // Mesmo consultando em 01/03 (59 dias depois), a mora continua exactamente 100 MZN.
  const res = calculatePiecewiseLateInterest({
    installmentValue: 1000,
    paidAmount: 0,
    dueDate: "2026-01-01",
    referenceDate: "2026-03-01",
    rule: rule({ forfeit_percent: 1, cap_percent: 100 }),
    moraFreeze: { moraFrozen: true, moraFrozenMode: "FREEZE", moraFrozenAt: "2026-01-11" },
  });
  assertEqual(res.amount, 100, "mora congelada na data de corte:");
  assertEqual(res.daysLate, 10, "dias congelados:");
});

test("paragem de mora com perdão (WAIVE) zera toda a mora", () => {
  const res = calculatePiecewiseLateInterest({
    installmentValue: 1000,
    paidAmount: 0,
    dueDate: "2026-01-01",
    referenceDate: "2026-03-01",
    rule: rule({ forfeit_percent: 1, cap_percent: 100 }),
    moraFreeze: { moraFrozen: true, moraFrozenMode: "WAIVE", moraFrozenAt: "2026-01-11" },
  });
  assertEqual(res.amount, 0, "mora perdoada:");
  assertEqual(res.daysLate, 0, "dias zerados:");
});

test("saneamento/abate definitivo (WRITE_OFF / status 4) zera toda a mora", () => {
  const res = calculatePiecewiseLateInterest({
    installmentValue: 1000,
    paidAmount: 0,
    dueDate: "2026-01-01",
    referenceDate: "2026-03-01",
    rule: rule({ forfeit_percent: 1, cap_percent: 100 }),
    moraFreeze: { loanStatus: 4, moraFrozen: true, moraFrozenMode: "WRITE_OFF", moraFrozenAt: "2026-01-11" },
  });
  assertEqual(res.amount, 0, "mora saneada:");
});

test("pagamento após congelamento (FREEZE) abate a mora congelada sem gerar novos juros", () => {
  // 10 dias até 11/01 = 100 MZN congelados; em 20/02 cliente paga 40 MZN de mora → restam 60 MZN
  const res = calculatePiecewiseLateInterest({
    installmentValue: 1000,
    paidAmount: 0,
    dueDate: "2026-01-01",
    referenceDate: "2026-03-01",
    rule: rule({ forfeit_percent: 1, cap_percent: 100 }),
    payments: [{ id: 1, paymentDate: "2026-02-20", amount: 40, latePaymentInterest: 40 }],
    moraFreeze: { moraFrozen: true, moraFrozenMode: "FREEZE", moraFrozenAt: "2026-01-11" },
  });
  assertEqual(res.amount, 60, "mora remanescente após pagamento pós-congelamento:");
});

// ── Resultado ───────────────────────────────────────────────────────────────
console.log(`\n${passed} passaram, ${failed} falharam`);
if (failed > 0) {
  console.error("\nFalhas:");
  failures.forEach((f) => console.error(` - ${f}`));
  process.exit(1);
}
console.log("Mora auditada: base = SALDO DEVEDOR da prestação.");
