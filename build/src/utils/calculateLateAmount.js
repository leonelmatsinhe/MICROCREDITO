"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.totalsOfInstallments = exports.installmentPanification = void 0;
const moment_1 = __importDefault(require("moment"));
const lateInterestService_1 = require("../services/lateInterestService");
const resolveMoraFreezeFor = (installment, limits) => {
    if (limits === null || limits === void 0 ? void 0 : limits.moraFreeze)
        return limits.moraFreeze;
    const loanId = Number((installment === null || installment === void 0 ? void 0 : installment.loanId) || 0);
    if (loanId > 0 && (limits === null || limits === void 0 ? void 0 : limits.moraFreezeByLoan)) {
        if (limits.moraFreezeByLoan instanceof Map) {
            const found = limits.moraFreezeByLoan.get(loanId);
            if (found)
                return found;
        }
        else if (limits.moraFreezeByLoan[loanId]) {
            return limits.moraFreezeByLoan[loanId];
        }
    }
    if ((installment === null || installment === void 0 ? void 0 : installment.moraFrozen) !== undefined || (installment === null || installment === void 0 ? void 0 : installment.moraFrozenMode) !== undefined) {
        return {
            moraFrozen: installment.moraFrozen,
            moraFrozenMode: installment.moraFrozenMode,
            moraFrozenAt: installment.moraFrozenAt,
            loanStatus: installment.loanStatus,
        };
    }
    return null;
};
const resolvePaymentsFor = (installmentId, paymentsByInstallment) => {
    if (!paymentsByInstallment || !installmentId)
        return undefined;
    const key = Number(installmentId);
    if (paymentsByInstallment instanceof Map) {
        return paymentsByInstallment.get(key);
    }
    return paymentsByInstallment[key];
};
const calculatePendingDays = (installment, referenceDate, moraFreeze) => {
    if (Number(installment.status) === 1 || Number(installment.status) === 2)
        return 0;
    const freeze = (0, lateInterestService_1.normalizeMoraFreeze)(moraFreeze);
    if (freeze.active && (freeze.mode === "WAIVE" || freeze.mode === "WRITE_OFF")) {
        return 0;
    }
    let today = referenceDate ? (0, moment_1.default)(referenceDate).startOf("day") : (0, moment_1.default)().startOf("day");
    if (freeze.active && freeze.mode === "FREEZE" && freeze.frozenAt) {
        const frozenMoment = (0, moment_1.default)(freeze.frozenAt, "YYYY-MM-DD").startOf("day");
        if (frozenMoment.isValid() && today.isAfter(frozenMoment)) {
            today = frozenMoment;
        }
    }
    const diffDays = (0, moment_1.default)(today).diff((0, moment_1.default)(installment.dueDate), "days");
    // Retorna apenas dias positivos (atraso), caso contrário retorna 0
    return diffDays > 0 ? diffDays : 0;
};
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
const latePaymentInterest = (installment, fine, referenceDate, limits) => {
    var _a, _b, _c;
    const dailyRate = Number(fine || 0) / 100;
    // ── INVALIDAÇÃO: taxa 0 → sem mora ──
    if (dailyRate <= 0) {
        return 0;
    }
    // Status 1 = totalmente pago; Status 2 = saneado/abatido (sem juros pendentes)
    if (Number(installment.status) === 1 || Number(installment.status) === 2) {
        return 0;
    }
    const moraFreeze = resolveMoraFreezeFor(installment, limits);
    const refDateStr = referenceDate
        ? (0, moment_1.default)(referenceDate).format("YYYY-MM-DD")
        : (0, moment_1.default)().format("YYYY-MM-DD");
    const dueDateStr = String(installment.dueDate || "").slice(0, 10);
    // Motor unificado por períodos: usado sempre que há histórico de pagamentos
    // (ou limites completos), garantindo paridade total com o motor V2.
    const payments = resolvePaymentsFor(installment.id, limits === null || limits === void 0 ? void 0 : limits.paymentsByInstallment);
    const rule = {
        forfeit_percent: Number(fine || 0),
        grace_days: Math.max(0, Number((_a = limits === null || limits === void 0 ? void 0 : limits.graceDays) !== null && _a !== void 0 ? _a : 0) || 0),
        cap_percent: Number((_b = limits === null || limits === void 0 ? void 0 : limits.capPercent) !== null && _b !== void 0 ? _b : 0) > 0 ? Number(limits === null || limits === void 0 ? void 0 : limits.capPercent) : 100,
        base: "OUTSTANDING_BALANCE",
        business_days_only: !!(limits === null || limits === void 0 ? void 0 : limits.businessDaysOnly),
        max_late_days: Math.max(0, Number((_c = limits === null || limits === void 0 ? void 0 : limits.maxLateDays) !== null && _c !== void 0 ? _c : 0) || 0),
    };
    const result = (0, lateInterestService_1.calculatePiecewiseLateInterest)({
        installmentValue: parseFloat(installment.installment) || 0,
        paidAmount: parseFloat(installment.paidAmount) || 0,
        dueDate: dueDateStr,
        referenceDate: refDateStr,
        rule,
        payments,
        moraFreeze,
    });
    return result.amount;
};
/**
 * Panificação com limites de mora e histórico opcional de pagamentos.
 * `limits` propaga as regras da empresa (dias máximos, cap, carência,
 * dias úteis) e o histórico de pagamentos para o cálculo por períodos.
 */
const installmentPanification = (installments, forfeit, referenceDate, limits) => {
    const installmentPlan = [];
    // ── BASE DO SALDO = CAPITAL (Σ amortização), NÃO Σ prestações ──
    // BUG antigo: totalLoanAmount somava as PRESTAÇÕES (capital + juros),
    // logo o saldo da última linha ficava "600" (8100 − 7500) em vez de 0,00.
    // Σ amortização é o capital exacto (o gerador Price fecha ao cêntimo).
    // Fallback: planos sem amortization → capital estimado = prestações − juros.
    const sumOf = (pick) => installments.reduce((sum, el) => sum + (pick(el) || 0), 0);
    let totalCapitalAmount = sumOf((el) => parseFloat(el.amortization));
    if (totalCapitalAmount <= 0) {
        totalCapitalAmount = Math.round((sumOf((el) => parseFloat(el.installment)) - sumOf((el) => parseFloat(el.rateAmount))) * 100) / 100;
    }
    // Track cumulative amortization to calculate remaining balance dynamically
    let cumulativeAmortization = 0;
    installments.forEach((element, index) => {
        const amortizationAmount = parseFloat(element.amortization) || 0;
        // Remaining balance = Capital total - soma das amortizações até esta linha
        const calculatedRemainingBalance = totalCapitalAmount - cumulativeAmortization - amortizationAmount;
        cumulativeAmortization += amortizationAmount;
        // Última linha fecha SEMPRE em 0,00 — absorve o cêntimo de
        // arredondamento que possa ter sobrado no plano.
        const isLast = index === installments.length - 1;
        const moraFreeze = resolveMoraFreezeFor(element, limits);
        const freezeInfo = (0, lateInterestService_1.normalizeMoraFreeze)(moraFreeze);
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
            lateDays: calculatePendingDays(element, referenceDate, moraFreeze),
            latePaymentInterest: latePaymentInterest(element, forfeit, referenceDate, limits),
            moraFrozen: freezeInfo.active,
            moraFrozenMode: freezeInfo.mode,
            moraFrozenAt: freezeInfo.frozenAt,
            dueDate: element.dueDate,
            status: element.status,
            createdAt: element.createdAt,
            updatedAt: element.updatedAt,
        };
        installmentPlan.push(installment);
    });
    return installmentPlan;
};
exports.installmentPanification = installmentPanification;
const totalsOfInstallments = (bills) => {
    const pendingInstallment = bills.filter((bill) => {
        return bill.status == 0;
    });
    const totalOfCapital = pendingInstallment.reduce((sum, p) => sum + p.installment, 0);
    const totalOfOverDue = bills.reduce((sum, p) => sum + p.latePaymentInterest, 0);
    const accumulatedAmount = totalOfCapital + totalOfOverDue;
    return { totalOfCapital, totalOfOverDue, accumulatedAmount };
};
exports.totalsOfInstallments = totalsOfInstallments;
