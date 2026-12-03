"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeInstallmentSlice = exports.getInstallmentRemainingComponents = exports.sumChargedLateInterest = exports.normalizeInstallmentOrder = void 0;
const db_1 = require("../database/db");
const money_1 = require("../utils/money");
const pickVal = (row, key) => {
    if (!row)
        return undefined;
    return typeof row.getDataValue === "function" ? row.getDataValue(key) : row[key];
};
const normalizeInstallmentOrder = (raw, fallbackIndex) => {
    const s = String(raw !== null && raw !== void 0 ? raw : "").trim();
    if (!s)
        return fallbackIndex ? `${fallbackIndex}ª` : "—";
    const digits = s.replace(/[ºª]/g, "").trim();
    return digits ? `${digits}ª` : s;
};
exports.normalizeInstallmentOrder = normalizeInstallmentOrder;
/**
 * Soma a mora JÁ COBRADA em transacções CONFIRMED para uma prestação específica.
 * - Pagamentos V2: soma `payment_allocations` (component='LATE_INTEREST') desta prestação
 *   (funciona tanto na prestação principal como numa prestação seguinte abatida por excesso).
 * - Pagamentos legados (sem linhas em `payment_allocations`): soma `tranzactions.latePaymentInterest`.
 */
const sumChargedLateInterest = (amortizationLoanId, transaction) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const [rows] = yield db_1.db.query(`SELECT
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
       ), 0) AS total_late`, Object.assign({ replacements: [Number(amortizationLoanId), Number(amortizationLoanId)] }, (transaction ? { transaction } : {})));
    return (0, money_1.round2)((0, money_1.num)((_a = rows[0]) === null || _a === void 0 ? void 0 : _a.total_late));
});
exports.sumChargedLateInterest = sumChargedLateInterest;
/**
 * Apura quanto de Juros Contratuais (`INTEREST`) e de Capital (`CAPITAL`) ainda
 * falta pagar numa prestação, descontando pagamentos parciais anteriores sem
 * nunca contar juros em duplicado.
 *
 * Garante sempre: `round2(interestRemaining + capitalRemaining) === saldoEmFalta`.
 */
const getInstallmentRemainingComponents = (installment, transaction) => __awaiter(void 0, void 0, void 0, function* () {
    const installmentId = Number(pickVal(installment, "id"));
    const installmentOrder = (0, exports.normalizeInstallmentOrder)(pickVal(installment, "installmentOrder"));
    const dueDate = String(pickVal(installment, "dueDate") || "").slice(0, 10);
    const installmentValue = (0, money_1.round2)((0, money_1.num)(pickVal(installment, "installment")));
    const paidAmount = (0, money_1.round2)((0, money_1.num)(pickVal(installment, "paidAmount")));
    const rateAmount = (0, money_1.round2)((0, money_1.num)(pickVal(installment, "rateAmount")));
    const saldoEmFalta = (0, money_1.round2)(Math.max(0, (0, money_1.subMoney)(installmentValue, paidAmount)));
    let allocInterest = 0;
    let allocCapital = 0;
    if (installmentId > 0 && paidAmount > 0) {
        try {
            const [rows] = yield db_1.db.query(`SELECT pa.component, COALESCE(SUM(pa.amount), 0) AS total
           FROM payment_allocations pa
           INNER JOIN tranzactions t ON t.id = pa.payment_id
          WHERE pa.amortization_loan_id = ?
            AND pa.component IN ('INTEREST', 'CAPITAL')
            AND COALESCE(t.status, 'CONFIRMED') = 'CONFIRMED'
          GROUP BY pa.component`, Object.assign({ replacements: [installmentId] }, (transaction ? { transaction } : {})));
            for (const r of rows) {
                const comp = String(r.component || "").toUpperCase();
                if (comp === "INTEREST")
                    allocInterest = (0, money_1.round2)((0, money_1.num)(r.total));
                if (comp === "CAPITAL")
                    allocCapital = (0, money_1.round2)((0, money_1.num)(r.total));
            }
        }
        catch (_b) {
            /* fallback legado abaixo */
        }
    }
    // Se houver valor pago legado não coberto por payment_allocations, imputa Juros primeiro e depois Capital
    const unaccountedPaid = (0, money_1.round2)(Math.max(0, (0, money_1.subMoney)(paidAmount, (0, money_1.round2)(allocInterest + allocCapital))));
    const legacyInterest = (0, money_1.round2)(Math.min(unaccountedPaid, Math.max(0, (0, money_1.subMoney)(rateAmount, allocInterest))));
    const effectivePaidInterest = (0, money_1.round2)(allocInterest + legacyInterest);
    const interestRemaining = (0, money_1.round2)(Math.min(saldoEmFalta, Math.max(0, (0, money_1.subMoney)(rateAmount, effectivePaidInterest))));
    const capitalRemaining = (0, money_1.round2)(Math.max(0, (0, money_1.subMoney)(saldoEmFalta, interestRemaining)));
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
});
exports.getInstallmentRemainingComponents = getInstallmentRemainingComponents;
/**
 * Calcula a distribuição exacta de um montante disponível (`availablePool`) sobre
 * uma prestação seguindo a ordem bancária oficial:
 *   1. LATE_INTEREST (mora devida)
 *   2. INTEREST (juros contratuais ainda por pagar na prestação)
 *   3. CAPITAL (capital remanescente da prestação)
 */
const computeInstallmentSlice = (params) => __awaiter(void 0, void 0, void 0, function* () {
    const comp = yield (0, exports.getInstallmentRemainingComponents)(params.installment, params.transaction);
    const lateDue = (0, money_1.round2)(Math.max(0, (0, money_1.num)(params.lateDue)));
    const totalInstallmentDue = (0, money_1.round2)(comp.saldoEmFalta + lateDue);
    const applied = (0, money_1.round2)(Math.min(Math.max(0, (0, money_1.round2)(params.availablePool)), totalInstallmentDue));
    let pool = applied;
    const lateSlice = (0, money_1.round2)(Math.min(pool, lateDue));
    pool = (0, money_1.subMoney)(pool, lateSlice);
    const interestSlice = (0, money_1.round2)(Math.min(pool, comp.interestRemaining));
    pool = (0, money_1.subMoney)(pool, interestSlice);
    let capitalSlice = (0, money_1.round2)(Math.min(pool, comp.capitalRemaining));
    pool = (0, money_1.subMoney)(pool, capitalSlice);
    // Resíduo de arredondamento nunca se perde
    if (pool > 0.005) {
        capitalSlice = (0, money_1.round2)(capitalSlice + pool);
    }
    const allocations = [];
    if (lateSlice > 0)
        allocations.push({ component: "LATE_INTEREST", amount: lateSlice });
    if (interestSlice > 0)
        allocations.push({ component: "INTEREST", amount: interestSlice });
    if (capitalSlice > 0)
        allocations.push({ component: "CAPITAL", amount: capitalSlice });
    const paymentTowardsBalance = (0, money_1.round2)(interestSlice + capitalSlice);
    const newTotalPaid = (0, money_1.round2)(comp.paidAmount + paymentTowardsBalance);
    const isFull = params.forceFullByDiscount ? true : (0, money_1.moneyGte)(newTotalPaid, comp.installmentValue);
    const finalPaidAmount = (0, money_1.round2)(Math.min(newTotalPaid, comp.installmentValue));
    const remainingAfter = isFull ? 0 : (0, money_1.round2)(Math.max(0, (0, money_1.subMoney)(comp.installmentValue, finalPaidAmount)));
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
});
exports.computeInstallmentSlice = computeInstallmentSlice;
