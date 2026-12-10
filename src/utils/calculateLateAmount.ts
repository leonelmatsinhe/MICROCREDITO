import moment from "moment";
import {
    calculatePiecewiseLateInterest,
    PaymentHistoryEntry,
    PenaltyRule,
} from "../services/lateInterestService";

export type LateInterestLimits = {
    maxLateDays?: number | null;
    capPercent?: number | null;
    graceDays?: number | null;
    businessDaysOnly?: boolean | null;
    /** Histórico de pagamentos confirmados por amortizationLoanId (opcional). */
    paymentsByInstallment?: Map<number, PaymentHistoryEntry[]> | Record<number, PaymentHistoryEntry[]>;
};

const resolvePaymentsFor = (
    installmentId: any,
    paymentsByInstallment?: Map<number, PaymentHistoryEntry[]> | Record<number, PaymentHistoryEntry[]>
): PaymentHistoryEntry[] | undefined => {
    if (!paymentsByInstallment || !installmentId) return undefined;
    const key = Number(installmentId);
    if (paymentsByInstallment instanceof Map) {
        return paymentsByInstallment.get(key);
    }
    return paymentsByInstallment[key];
};

const calculatePendingDays = (installment: any, referenceDate?: any) => {
    const today = referenceDate ? moment(referenceDate).startOf("day") : moment().startOf("day");
    const diffDays = moment(today).diff(
        moment(installment.dueDate),
        "days"
    );
    // Retorna apenas dias positivos (atraso), caso contrário retorna 0
    return diffDays > 0 ? diffDays : 0;
}

/**
 * Calcula os juros de mora diários de uma prestação em atraso.
 *
 * REGRAS (2026-10):
 * - BASE = SALDO DEVEDOR da prestação (installment − paidAmount), NUNCA o
 *   valor integral quando há pagamento parcial.
 * - Fórmula: Mora = saldo × (forfeit/100) × dias em atraso
 * - FORFEIT 0 → mora INVÁLIDA/desactivada (devolve sempre 0).
 * - maxLateDays > 0 → dias de atraso limitados (mora cessa após N dias).
 * - capPercent > 0 → mora nunca passa capPercent% do saldo devedor.
 *
 * @param installment - Objecto da prestação (installment, dueDate, status, paidAmount)
 * @param fine - Taxa diária de mora em percentagem (ex: 2 = 2%/dia)
 * @param referenceDate - Data de referência (default: hoje)
 * @param limits - Limites de invalidação/limitação da mora
 * @returns Valor total dos juros de mora acumulados
 */
const latePaymentInterest = (
    installment: any,
    fine: number,
    referenceDate?: any,
    limits?: LateInterestLimits
) => {
    const dailyRate = Number(fine || 0) / 100;

    // ── INVALIDAÇÃO: taxa 0 → sem mora ──
    if (dailyRate <= 0) {
        return 0;
    }

    // Status 1 = totalmente pago (sem juros pendentes)
    if (Number(installment.status) === 1) {
        return 0;
    }

    const refDateStr = referenceDate
        ? moment(referenceDate).format("YYYY-MM-DD")
        : moment().format("YYYY-MM-DD");
    const dueDateStr = String(installment.dueDate || "").slice(0, 10);

    // Motor unificado por períodos: usado sempre que há histórico de pagamentos
    // (ou limites completos), garantindo paridade total com o motor V2.
    const payments = resolvePaymentsFor(installment.id, limits?.paymentsByInstallment);
    const rule: PenaltyRule = {
        forfeit_percent: Number(fine || 0),
        grace_days: Math.max(0, Number(limits?.graceDays ?? 0) || 0),
        cap_percent: Number(limits?.capPercent ?? 0) > 0 ? Number(limits?.capPercent) : 100,
        base: "OUTSTANDING_BALANCE",
        business_days_only: !!limits?.businessDaysOnly,
        max_late_days: Math.max(0, Number(limits?.maxLateDays ?? 0) || 0),
    };

    const result = calculatePiecewiseLateInterest({
        installmentValue: parseFloat(installment.installment) || 0,
        paidAmount: parseFloat(installment.paidAmount) || 0,
        dueDate: dueDateStr,
        referenceDate: refDateStr,
        rule,
        payments,
    });

    return result.amount;
}

/**
 * Panificação com limites de mora e histórico opcional de pagamentos.
 * `limits` propaga as regras da empresa (dias máximos, cap, carência,
 * dias úteis) e o histórico de pagamentos para o cálculo por períodos.
 */
const installmentPanification = (
    installments: any,
    forfeit: number,
    referenceDate?: any,
    limits?: LateInterestLimits
) => {

    const installmentPlan: any[] = [];
    // ── BASE DO SALDO = CAPITAL (Σ amortização), NÃO Σ prestações ──
    // BUG antigo: totalLoanAmount somava as PRESTAÇÕES (capital + juros),
    // logo o saldo da última linha ficava "600" (8100 − 7500) em vez de 0,00.
    // Σ amortização é o capital exacto (o gerador Price fecha ao cêntimo).
    // Fallback: planos sem amortization → capital estimado = prestações − juros.
    const sumOf = (pick: (el: any) => number) =>
        installments.reduce((sum: number, el: any) => sum + (pick(el) || 0), 0);
    let totalCapitalAmount = sumOf((el) => parseFloat(el.amortization));
    if (totalCapitalAmount <= 0) {
        totalCapitalAmount = Math.round((sumOf((el) => parseFloat(el.installment)) - sumOf((el) => parseFloat(el.rateAmount))) * 100) / 100;
    }
    // Track cumulative amortization to calculate remaining balance dynamically
    let cumulativeAmortization = 0;

    installments.forEach((element: any, index: number) => {
        const amortizationAmount = parseFloat(element.amortization) || 0;
        // Remaining balance = Capital total - soma das amortizações até esta linha
        const calculatedRemainingBalance = totalCapitalAmount - cumulativeAmortization - amortizationAmount;
        cumulativeAmortization += amortizationAmount;
        // Última linha fecha SEMPRE em 0,00 — absorve o cêntimo de
        // arredondamento que possa ter sobrado no plano.
        const isLast = index === installments.length - 1;

        const installment = {
            id: element.id,
            loanId: element.loanId,
            installmentOrder: element.installmentOrder,
            accountNumber: element.accountNumber,
            // Garante que os valores numéricos sejam convertidos corretamente
            amortization: amortizationAmount,
            rateAmount: parseFloat(element.rateAmount) || 0,
            installment: parseFloat(element.installment) || 0,
            paidAmount: parseFloat(element.paidAmount) || 0,
            // Saldo devedor calculado dinamicamente (Sistema Francês);
            // a última linha é forçada a 0,00.
            remainingBalance: isLast ? 0 : Math.max(0, Math.round(calculatedRemainingBalance * 100) / 100),
            lateDays: calculatePendingDays(element, referenceDate),
            latePaymentInterest: latePaymentInterest(element, forfeit, referenceDate, limits),
            dueDate: element.dueDate,
            status: element.status,
            createdAt: element.createdAt,
            updatedAt: element.updatedAt,
        }
        installmentPlan.push(installment)
    });

    return installmentPlan;
};

const totalsOfInstallments = (bills: any) => {
    const pendingInstallment = bills.filter((bill: { status: number; }) => {
        return bill.status == 0;
    });
    const totalOfCapital = pendingInstallment.reduce((sum: any, p: {
        installment: number;
    }) => sum + p.installment, 0);

    const totalOfOverDue = bills.reduce((sum: any, p: {
        latePaymentInterest: number;
    }) => sum + p.latePaymentInterest, 0);

    const accumulatedAmount = totalOfCapital + totalOfOverDue

    return { totalOfCapital, totalOfOverDue, accumulatedAmount };
}

export { installmentPanification, totalsOfInstallments };
