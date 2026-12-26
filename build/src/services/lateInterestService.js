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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runLateAccrualJob = exports.getAccruedLateInterest = exports.loadInstallmentPaymentHistories = exports.calculatePiecewiseLateInterest = exports.dailyAccrualAmount = exports.effectiveLateDays = exports.getLegacyPenaltyParams = exports.getPenaltyRule = exports.lateInterestOnOutstanding = exports.cappedDays = exports.loadLoanMoraFreezeMap = exports.normalizeMoraFreeze = void 0;
const moment_1 = __importDefault(require("moment"));
const sequelize_1 = require("sequelize");
const db_1 = require("../database/db");
const money_1 = require("../utils/money");
const AmortizationLoanModel_1 = require("../database/models/AmortizationLoanModel");
const normalizeMoraFreeze = (cfg) => {
    if (!cfg)
        return { active: false, mode: null, frozenAt: null };
    if (Number(cfg.loanStatus) === 4) {
        return {
            active: true,
            mode: "WRITE_OFF",
            frozenAt: cfg.moraFrozenAt ? String(cfg.moraFrozenAt).slice(0, 10) : null,
        };
    }
    const isFrozen = Boolean(Number(cfg.moraFrozen) === 1 || cfg.moraFrozen === true);
    if (!isFrozen)
        return { active: false, mode: null, frozenAt: null };
    const rawMode = String(cfg.moraFrozenMode || "FREEZE").toUpperCase();
    const mode = rawMode === "WAIVE" ? "WAIVE" : rawMode === "WRITE_OFF" ? "WRITE_OFF" : "FREEZE";
    return {
        active: true,
        mode,
        frozenAt: cfg.moraFrozenAt ? String(cfg.moraFrozenAt).slice(0, 10) : null,
    };
};
exports.normalizeMoraFreeze = normalizeMoraFreeze;
/**
 * Carrega em lote o estado de paragem de mora / saneamento de um conjunto de créditos.
 */
const loadLoanMoraFreezeMap = (loanIds, transaction) => __awaiter(void 0, void 0, void 0, function* () {
    const map = new Map();
    const uniqueIds = [...new Set(loanIds.map((id) => Number(id)).filter((id) => id > 0))];
    if (uniqueIds.length === 0)
        return map;
    try {
        const placeholders = uniqueIds.map(() => "?").join(",");
        const [rows] = yield db_1.db.query(`SELECT id, status, moraFrozen, moraFrozenMode, moraFrozenAt
         FROM customer_loans
        WHERE id IN (${placeholders})`, Object.assign({ replacements: uniqueIds }, (transaction ? { transaction } : {})));
        for (const r of rows || []) {
            map.set(Number(r.id), {
                loanStatus: Number(r.status),
                moraFrozen: Boolean(Number(r.moraFrozen) === 1),
                moraFrozenMode: r.moraFrozenMode || null,
                moraFrozenAt: r.moraFrozenAt ? String(r.moraFrozenAt).slice(0, 10) : null,
            });
        }
    }
    catch ( /* colunas ainda não migradas → mapa vazio */_a) { /* colunas ainda não migradas → mapa vazio */ }
    return map;
});
exports.loadLoanMoraFreezeMap = loadLoanMoraFreezeMap;
/**
 * Base de cálculo da mora = SALDO DEVEDOR da prestação (nunca o valor
 * integral quando há pagamento parcial).
 */
const outstandingBase = (installmentValue, paidAmount) => (0, money_1.round2)(Math.max(0, (0, money_1.round2)((0, money_1.num)(installmentValue)) - (0, money_1.round2)((0, money_1.num)(paidAmount))));
/** Limita os dias de atraso ao máximo configurado (0/NULL = ilimitado). */
const cappedDays = (days, rule) => rule.max_late_days > 0 ? Math.min(days, rule.max_late_days) : days;
exports.cappedDays = cappedDays;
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
const lateInterestOnOutstanding = (params) => {
    const { installmentValue, paidAmount, daysLate, rule } = params;
    if (Number(daysLate) <= 0 || rule.forfeit_percent <= 0)
        return 0;
    const baseAmount = outstandingBase(installmentValue, paidAmount);
    if (baseAmount <= 0)
        return 0;
    const raw = (0, money_1.round2)(baseAmount * (rule.forfeit_percent / 100) * Number(daysLate));
    const cap = (0, money_1.round2)(baseAmount * (rule.cap_percent / 100));
    return Math.min(raw, cap);
};
exports.lateInterestOnOutstanding = lateInterestOnOutstanding;
/** Lê a regra de mora da empresa; fallback = companies.forfeit (legado). */
const getPenaltyRule = (companyId) => __awaiter(void 0, void 0, void 0, function* () {
    var _b;
    try {
        const [rows] = yield db_1.db.query("SELECT forfeit_percent, grace_days, cap_percent, base, business_days_only, max_late_days FROM company_penalty_rules WHERE company_id = ? LIMIT 1", { replacements: [companyId] });
        const rule = rows[0];
        if (rule) {
            return {
                forfeit_percent: (0, money_1.num)(rule.forfeit_percent),
                grace_days: Math.max(0, Number(rule.grace_days) || 0),
                cap_percent: (0, money_1.num)(rule.cap_percent) || 100,
                base: String(rule.base) === "OUTSTANDING_BALANCE" ? "OUTSTANDING_BALANCE" : "INSTALLMENT",
                business_days_only: !!Number(rule.business_days_only),
                max_late_days: Math.max(0, Number(rule.max_late_days) || 0),
            };
        }
    }
    catch ( /* tabela ainda não migrada → segue legado */_c) { /* tabela ainda não migrada → segue legado */ }
    // Legado: companies.forfeit (percentagem/dia sobre a prestação integral)
    const [companyRows] = yield db_1.db.query("SELECT forfeit FROM companies WHERE id = ? LIMIT 1", { replacements: [companyId] });
    return {
        forfeit_percent: (0, money_1.num)((_b = companyRows[0]) === null || _b === void 0 ? void 0 : _b.forfeit) || 0,
        grace_days: 0,
        cap_percent: 100,
        base: "INSTALLMENT",
        business_days_only: false,
        max_late_days: 0,
    };
});
exports.getPenaltyRule = getPenaltyRule;
/**
 * Parâmetros prontos para a fórmula legada (installmentPanification):
 * substitui companies.forfeit e propaga os limites de invalidação/limitação
 * (dias máximos + cap) para todos os cálculos legados.
 */
const getLegacyPenaltyParams = (companyId) => __awaiter(void 0, void 0, void 0, function* () {
    const rule = yield (0, exports.getPenaltyRule)(companyId);
    return {
        forfeit: rule.forfeit_percent,
        maxLateDays: rule.max_late_days,
        capPercent: rule.cap_percent,
        graceDays: rule.grace_days,
        businessDaysOnly: rule.business_days_only,
    };
});
exports.getLegacyPenaltyParams = getLegacyPenaltyParams;
/**
 * Dias de atraso efectivos (desconta carência; opcionalmente só dias úteis).
 * Business days: conta seg-sex entre dueDate e a data de referência.
 */
const effectiveLateDays = (dueDate, referenceDate, rule) => {
    const due = (0, moment_1.default)(String(dueDate).slice(0, 10), "YYYY-MM-DD");
    const ref = (0, moment_1.default)(String(referenceDate).slice(0, 10), "YYYY-MM-DD");
    if (!due.isValid() || !ref.isValid() || ref.diff(due, "days") <= 0)
        return 0;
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
            if (counted > rule.grace_days)
                businessDays += 1;
        }
        cursor.add(1, "day");
    }
    return businessDays;
};
exports.effectiveLateDays = effectiveLateDays;
/**
 * Mora diária do dia D para uma prestação (usada pelo job de accrual).
 * Base = SALDO DEVEDOR (installment − paidAmount), nunca o valor integral.
 */
const dailyAccrualAmount = (params) => {
    const { installmentValue, paidAmount, dueDate, accrualDate, rule } = params;
    const rawDays = (0, exports.effectiveLateDays)(dueDate, accrualDate, rule);
    if (rawDays <= 0)
        return { days: 0, baseAmount: 0, amount: 0 };
    // Base = SALDO DEVEDOR (pagamento parcial reduz a mora futura)
    const baseAmount = outstandingBase(installmentValue, paidAmount);
    if (baseAmount <= 0)
        return { days: 0, baseAmount: 0, amount: 0 };
    // Dias de atraso ao alcance do limite + mora diária
    const days = 1;
    const daily = (0, money_1.round2)(baseAmount * (rule.forfeit_percent / 100));
    return { days, baseAmount, amount: daily };
};
exports.dailyAccrualAmount = dailyAccrualAmount;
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
const calculatePiecewiseLateInterest = (params) => {
    const { installmentValue, paidAmount, dueDate, referenceDate, rule } = params;
    const instVal = (0, money_1.round2)((0, money_1.num)(installmentValue));
    const paidVal = (0, money_1.round2)((0, money_1.num)(paidAmount));
    const freeze = (0, exports.normalizeMoraFreeze)(params.moraFreeze);
    if (freeze.active && (freeze.mode === "WAIVE" || freeze.mode === "WRITE_OFF")) {
        return { amount: 0, daysLate: 0 };
    }
    if (rule.forfeit_percent <= 0) {
        return { amount: 0, daysLate: 0 };
    }
    const ref = String(referenceDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const effectiveRef = freeze.active && freeze.mode === "FREEZE" && freeze.frozenAt && ref > freeze.frozenAt
        ? freeze.frozenAt
        : ref;
    const due = String(dueDate || "").slice(0, 10);
    const totalDaysLate = (0, exports.cappedDays)((0, exports.effectiveLateDays)(due, effectiveRef, rule), rule);
    if (totalDaysLate <= 0) {
        return { amount: 0, daysLate: 0 };
    }
    const currentOutstanding = outstandingBase(instVal, paidVal);
    if (currentOutstanding <= 0) {
        return { amount: 0, daysLate: 0 };
    }
    const validPayments = (params.payments || [])
        .filter((p) => {
        const pDate = String((p === null || p === void 0 ? void 0 : p.paymentDate) || "").slice(0, 10);
        return pDate && pDate <= ref;
    })
        .sort((a, b) => {
        const d = String(a.paymentDate).slice(0, 10).localeCompare(String(b.paymentDate).slice(0, 10));
        if (d !== 0)
            return d;
        return (Number(a.id) || 0) - (Number(b.id) || 0);
    });
    // Sem histórico de pagamentos → fórmula directa sobre o saldo devedor actual
    if (validPayments.length === 0) {
        return {
            amount: (0, exports.lateInterestOnOutstanding)({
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
    const sumNet = (0, money_1.round2)(validPayments.reduce((s, p) => s + Math.max(0, (0, money_1.round2)((0, money_1.num)(p.amount) - (0, money_1.num)(p.latePaymentInterest))), 0));
    const sumGross = (0, money_1.round2)(validPayments.reduce((s, p) => s + Math.max(0, (0, money_1.round2)((0, money_1.num)(p.amount))), 0));
    const useGrossAsApplied = paidVal > 0 && Math.abs(sumGross - paidVal) + 0.05 < Math.abs(sumNet - paidVal);
    const dailyRate = rule.forfeit_percent / 100;
    let runningPaid = 0;
    let prevEffDays = 0;
    let unpaidLate = 0;
    for (const p of validPayments) {
        const pDate = String(p.paymentDate).slice(0, 10);
        const pEffDate = freeze.active && freeze.mode === "FREEZE" && freeze.frozenAt && pDate > freeze.frozenAt
            ? freeze.frozenAt
            : pDate;
        const evEffDays = (0, exports.cappedDays)((0, exports.effectiveLateDays)(due, pEffDate, rule), rule);
        const deltaDays = Math.max(0, evEffDays - prevEffDays);
        if (deltaDays > 0) {
            const balanceBefore = outstandingBase(instVal, runningPaid);
            if (balanceBefore > 0) {
                unpaidLate = (0, money_1.round2)(unpaidLate + balanceBefore * dailyRate * deltaDays);
            }
            prevEffDays = evEffDays;
        }
        const latePaid = (0, money_1.round2)(Math.max(0, (0, money_1.num)(p.latePaymentInterest)));
        unpaidLate = (0, money_1.round2)(unpaidLate - latePaid);
        const appliedToInstallment = useGrossAsApplied
            ? (0, money_1.round2)(Math.max(0, (0, money_1.num)(p.amount)))
            : (0, money_1.round2)(Math.max(0, (0, money_1.num)(p.amount) - latePaid));
        runningPaid = (0, money_1.round2)(runningPaid + appliedToInstallment);
    }
    // Após o último pagamento, qualquer crédito histórico de mora não pode anular
    // a mora dos dias futuros sobre o saldo remanescente.
    unpaidLate = Math.max(0, unpaidLate);
    // Período aberto final: do último pagamento até à data de referência (ou data de paragem),
    // usando sempre o saldo devedor actual exacto (installmentValue − paidAmount).
    const remainingDays = Math.max(0, totalDaysLate - prevEffDays);
    if (remainingDays > 0) {
        unpaidLate = (0, money_1.round2)(unpaidLate + currentOutstanding * dailyRate * remainingDays);
    }
    const cap = (0, money_1.round2)(currentOutstanding * (rule.cap_percent / 100));
    const finalAmount = (0, money_1.round2)(Math.min(Math.max(0, unpaidLate), cap));
    return { amount: finalAmount, daysLate: totalDaysLate };
};
exports.calculatePiecewiseLateInterest = calculatePiecewiseLateInterest;
/**
 * Carrega em lote o histórico de pagamentos CONFIRMADOS (exclui REVERSED) de
 * um conjunto de prestações, ordenado cronologicamente.
 */
const loadInstallmentPaymentHistories = (amortizationLoanIds, transaction) => __awaiter(void 0, void 0, void 0, function* () {
    const map = new Map();
    const uniqueIds = [...new Set(amortizationLoanIds.map((id) => Number(id)).filter((id) => id > 0))];
    if (uniqueIds.length === 0)
        return map;
    try {
        const placeholders = uniqueIds.map(() => "?").join(",");
        const [rows] = yield db_1.db.query(`SELECT id, amortizationLoanId, paymentDate, amount, latePaymentInterest
         FROM tranzactions
        WHERE amortizationLoanId IN (${placeholders})
          AND COALESCE(status, 'CONFIRMED') <> 'REVERSED'
        ORDER BY paymentDate ASC, id ASC`, Object.assign({ replacements: uniqueIds }, (transaction ? { transaction } : {})));
        for (const r of rows || []) {
            const key = Number(r.amortizationLoanId);
            const list = map.get(key) || [];
            list.push({
                id: Number(r.id) || 0,
                paymentDate: String(r.paymentDate || "").slice(0, 10),
                amount: (0, money_1.num)(r.amount),
                latePaymentInterest: (0, money_1.num)(r.latePaymentInterest),
            });
            map.set(key, list);
        }
    }
    catch ( /* fallback silencioso: devolve mapa vazio */_d) { /* fallback silencioso: devolve mapa vazio */ }
    return map;
});
exports.loadInstallmentPaymentHistories = loadInstallmentPaymentHistories;
/**
 * Total de mora líquida devida (não paga) de uma prestação até uma data.
 *
 * Usa o motor unificado por períodos (calculatePiecewiseLateInterest) com o
 * histórico de pagamentos confirmados da prestação — garantindo consistência
 * total entre Plano de Amortização, Extracto, Quote e Pagamento.
 */
const getAccruedLateInterest = (params) => __awaiter(void 0, void 0, void 0, function* () {
    var _e;
    const { amortizationLoanId, installmentValue, paidAmount, dueDate, companyId, referenceDate, transaction, } = params;
    const ref = String(referenceDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const rule = yield (0, exports.getPenaltyRule)(companyId);
    let moraFreeze = (_e = params.moraFreeze) !== null && _e !== void 0 ? _e : null;
    if (!moraFreeze && Number(amortizationLoanId) > 0) {
        try {
            const [rows] = yield db_1.db.query(`SELECT cl.status AS loanStatus, cl.moraFrozen, cl.moraFrozenMode, cl.moraFrozenAt, al.status AS instStatus
           FROM amortization_loans al
           INNER JOIN customer_loans cl ON cl.id = al.loanId
          WHERE al.id = ?
          LIMIT 1`, Object.assign({ replacements: [Number(amortizationLoanId)] }, (transaction ? { transaction } : {})));
            const r = rows[0];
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
        }
        catch ( /* fallback silencioso */_f) { /* fallback silencioso */ }
    }
    const histories = yield (0, exports.loadInstallmentPaymentHistories)([Number(amortizationLoanId)], transaction);
    const payments = histories.get(Number(amortizationLoanId)) || [];
    const result = (0, exports.calculatePiecewiseLateInterest)({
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
});
exports.getAccruedLateInterest = getAccruedLateInterest;
/**
 * JOB DE ACCRUAL — corre todo dia às 00:05.
 * Para cada prestação em atraso (status em [0, -1], dueDate < hoje), insere o
 * accrual do dia (idempotente por UNIQUE(amortization_loan_id, accrual_date)).
 * Ignora créditos com paragem de mora (moraFrozen=1) ou saneados/incobráveis (status=4).
 */
const runLateAccrualJob = () => __awaiter(void 0, void 0, void 0, function* () {
    var _g;
    const today = new Date().toISOString().slice(0, 10);
    let processed = 0, created = 0, skipped = 0, errors = 0;
    try {
        const installments = yield AmortizationLoanModel_1.AmorizationLoanModel.findAll({
            where: { status: { [sequelize_1.Op.in]: [0, -1] } },
            raw: true,
        });
        const loanIds = installments.map((i) => Number(i.loanId)).filter((id) => id > 0);
        const freezeMap = yield (0, exports.loadLoanMoraFreezeMap)(loanIds);
        for (const inst of installments) {
            processed += 1;
            try {
                const freeze = (0, exports.normalizeMoraFreeze)(freezeMap.get(Number(inst.loanId)));
                if (freeze.active) {
                    skipped += 1;
                    continue;
                }
                const dueDate = String(inst.dueDate || "").slice(0, 10);
                if (!dueDate || dueDate >= today) {
                    skipped += 1;
                    continue;
                }
                const rule = yield (0, exports.getPenaltyRule)(Number(inst.companyId));
                const days = (0, exports.cappedDays)((0, exports.effectiveLateDays)(dueDate, today, rule), rule);
                if (days <= 0) {
                    skipped += 1;
                    continue;
                }
                // Base = SALDO DEVEDOR (pagamento parcial reduz a mora futura)
                const baseAmount = outstandingBase((0, money_1.num)(inst.installment), (0, money_1.num)(inst.paidAmount));
                if (baseAmount <= 0) {
                    skipped += 1;
                    continue;
                }
                // Cap: não accrue além do cap acumulado
                const [sumRows] = yield db_1.db.query(`SELECT COALESCE(SUM(amount),0) AS total FROM late_accruals
            WHERE amortization_loan_id = ? AND status='ACCRUED'`, { replacements: [Number(inst.id)] });
                const accrued = (0, money_1.num)((_g = sumRows[0]) === null || _g === void 0 ? void 0 : _g.total);
                const cap = (0, money_1.round2)(baseAmount * (rule.cap_percent / 100));
                if (accrued >= cap) {
                    skipped += 1;
                    continue;
                }
                const daily = (0, money_1.round2)(baseAmount * (rule.forfeit_percent / 100));
                const amount = (0, money_1.round2)(Math.min(daily, (0, money_1.round2)(cap - accrued)));
                const [result] = yield db_1.db.query(`INSERT IGNORE INTO late_accruals
             (amortization_loan_id, accrual_date, days, base_amount, rate, amount, status, created_at)
           VALUES (?, ?, 1, ?, ?, ?, 'ACCRUED', NOW())`, { replacements: [Number(inst.id), today, baseAmount, rule.forfeit_percent, amount] });
                if (Number(result === null || result === void 0 ? void 0 : result.affectedRows) > 0)
                    created += 1;
                else
                    skipped += 1;
            }
            catch (_h) {
                errors += 1;
            }
        }
    }
    catch (_j) {
        errors += 1;
    }
    return { processed, created, skipped, errors };
});
exports.runLateAccrualJob = runLateAccrualJob;
