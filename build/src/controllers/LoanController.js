"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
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
exports.prepareLoanDisbursement = exports.rejectLoan = exports.approveLoan = exports.submitLoanForApproval = exports.loanApprovalTimeline = exports.loanApprovalRules = exports.getLoanGuaranteeCoverage = exports.simulateLoan = exports.updateLoanInstallmentDates = exports.invalidateDisbursedLoan = exports.destroyLoan = exports.updateLoan = exports.createLoan = exports.loanDetail = exports.getLoanAmortization = exports.findLoanByCustomer = exports.findAllLoansOverview = exports.findAllLoans = void 0;
const AmortizationLoanModel_1 = require("../database/models/AmortizationLoanModel");
const LoanModel_1 = require("../database/models/LoanModel");
const CustomerModel_1 = require("../database/models/CustomerModel");
const CustomerDocumentsModel_1 = require("../database/models/CustomerDocumentsModel");
const NotificationModel_1 = require("../database/models/NotificationModel");
const UserModel_1 = require("../database/models/UserModel");
const TranzactionModel_1 = require("../database/models/TranzactionModel");
const sequelize_1 = require("sequelize");
const calculateLateAmount_1 = require("../utils/calculateLateAmount");
const lateInterestService_1 = require("../services/lateInterestService");
const capacityRule_1 = require("../utils/capacityRule");
const requestActor_1 = require("../utils/requestActor");
const loanApprovalService_1 = require("../services/loanApprovalService");
const LoanApprovalModel_1 = require("../database/models/LoanApprovalModel");
const paymentsV2Models_1 = require("../database/models/paymentsV2Models");
const concessionPackageService_1 = require("../services/concessionPackageService");
const db_1 = require("../database/db");
const DebtModel_1 = require("../database/models/DebtModel");
const GuarateeAssessmentModel_1 = require("../database/models/GuarateeAssessmentModel");
const FinancingWalletModel_1 = require("../database/models/FinancingWalletModel");
const ReciboModel_1 = require("../database/models/ReciboModel");
const reciboService_1 = require("../services/reciboService");
const kycDocuments_1 = require("../utils/kycDocuments");
const guaranteeCoverageService_1 = require("../services/guaranteeCoverageService");
const loanAmortization_1 = require("../utils/loanAmortization");
const adminFee_1 = require("../utils/adminFee");
const toNumber = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
};
// Subtrai meses de uma data "YYYY-MM-DD" (sem conversões de fuso horário).
// Útil para derivar a data de desembolso: o plano é mensal e a 1ª prestação
// vence 1 mês após o desembolso (ver simulator em utils/loanAmortization).
const subtractMonths = (dateStr, months) => {
    const match = String(dateStr || "").slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match)
        return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    date.setMonth(date.getMonth() - months);
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${mm}-${dd}`;
};
const MAX_CONCESSION_DATE_CHANGE_DAYS = 7;
const toISODateOnly = (value) => {
    if (!value)
        return null;
    if (typeof value === "string") {
        const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m)
            return `${m[1]}-${m[2]}-${m[3]}`;
    }
    const d = value instanceof Date ? value : new Date(value);
    if (isNaN(d.getTime()))
        return null;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
};
const calendarDaysBetween = (fromYYYYMMDD, toYYYYMMDD) => {
    const f = fromYYYYMMDD.split("-").map(Number);
    const t = toYYYYMMDD.split("-").map(Number);
    const fromUtc = Date.UTC(f[0], f[1] - 1, f[2]);
    const toUtc = Date.UTC(t[0], t[1] - 1, t[2]);
    return Math.floor((toUtc - fromUtc) / 86400000);
};
const addMonthsClamped = (baseYYYYMMDD, monthsToAdd) => {
    const [y, m, d] = baseYYYYMMDD.split("-").map(Number);
    const targetTotalMonths = (m - 1) + monthsToAdd;
    const targetYear = y + Math.floor(targetTotalMonths / 12);
    const targetMonthIndex = ((targetTotalMonths % 12) + 12) % 12;
    const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
    const clampedDay = Math.min(d, lastDayOfTargetMonth);
    return `${targetYear}-${String(targetMonthIndex + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
};
const resolveApprovedDate = (loan, approvalEvents) => {
    const approvals = (approvalEvents || []).filter((e) => String(e.event) === "APROVACAO");
    if (approvals.length > 0) {
        const latest = approvals[approvals.length - 1];
        const dt = toISODateOnly(latest.createdAt);
        if (dt)
            return dt;
    }
    const disbursements = (approvalEvents || []).filter((e) => String(e.event) === "DESEMBOLSO");
    if (disbursements.length > 0) {
        const latest = disbursements[disbursements.length - 1];
        const dt = toISODateOnly(latest.createdAt);
        if (dt)
            return dt;
    }
    return toISODateOnly((loan === null || loan === void 0 ? void 0 : loan.disbursementDate) || (loan === null || loan === void 0 ? void 0 : loan.dateCreated) || (loan === null || loan === void 0 ? void 0 : loan.createdAt));
};
const evaluateConcessionDateEligibility = (params) => {
    const { loan, approvedDate, paymentCount, paidInstallmentCount, todayStr } = params;
    const status = Number(loan === null || loan === void 0 ? void 0 : loan.status);
    const renewalCount = Number((loan === null || loan === void 0 ? void 0 : loan.renewalCount) || 0);
    const daysSinceApproval = approvedDate ? Math.max(0, calendarDaysBetween(approvedDate, todayStr)) : null;
    const daysRemaining = daysSinceApproval !== null ? Math.max(0, MAX_CONCESSION_DATE_CHANGE_DAYS - daysSinceApproval) : 0;
    if (status !== 1) {
        return {
            eligible: false,
            reason: "Apenas créditos activos/desembolsados permitem alterar a data de concessão.",
            approvedDate,
            daysSinceApproval,
            daysRemaining: 0,
        };
    }
    if (paidInstallmentCount > 0 || paymentCount > 0) {
        return {
            eligible: false,
            reason: "Não é possível alterar a data de concessão porque existem pagamentos associados a este crédito.",
            approvedDate,
            daysSinceApproval,
            daysRemaining: 0,
        };
    }
    if (renewalCount > 0) {
        return {
            eligible: false,
            reason: "Não é possível alterar a data de concessão porque este crédito já foi renovado.",
            approvedDate,
            daysSinceApproval,
            daysRemaining: 0,
        };
    }
    if (daysSinceApproval === null) {
        return {
            eligible: false,
            reason: "Não foi possível determinar a data de aprovação do crédito.",
            approvedDate: null,
            daysSinceApproval: null,
            daysRemaining: 0,
        };
    }
    if (daysSinceApproval > MAX_CONCESSION_DATE_CHANGE_DAYS) {
        return {
            eligible: false,
            reason: `Prazo de ${MAX_CONCESSION_DATE_CHANGE_DAYS} dias após a aprovação expirado (${daysSinceApproval} dias decorridos desde ${approvedDate}).`,
            approvedDate,
            daysSinceApproval,
            daysRemaining: 0,
        };
    }
    return {
        eligible: true,
        reason: null,
        approvedDate,
        daysSinceApproval,
        daysRemaining,
    };
};
// Regra de capacidade de pagamento (1/3 do rendimento) — extraída para
// src/utils/capacityRule.ts e partilhada com o motor de alçadas (SPRINT 5).
/**
 * Verifica os dados KYC obrigatórios do mutuário antes de criar/conceder crédito.
 * Regra: Número do BI, NUIT e Rendimentos mensais são obrigatórios;
 * fotos ou ficheiros de documentos são opcionais.
 */
const validateKycForLoan = (accountNumber, companyId, customerData) => __awaiter(void 0, void 0, void 0, function* () {
    const customer = customerData ||
        (yield CustomerModel_1.CustomerModel.findOne({
            where: {
                accountNumber: Number(accountNumber),
                companyId: Number(companyId),
            },
            attributes: [
                "id",
                "customerType",
                "customerNationalId",
                "companyRepresentativeIdNumber",
                "customerNuit",
                "customerMonthlySalary",
            ],
            raw: true,
        }));
    return (0, kycDocuments_1.evaluateKyc)([], customer);
});
/**
 * POST /api/loan/simulate — plano Price calculado no BACKEND.
 * Garante paridade total entre o simulador do frontend e o plano gravado no
 * desembolso (mesma função `simulator` usada por createInstallmentsLoan).
 * Body: { amount, installments, monthlyRate, dateCreated? }
 */
const simulateLoan = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { amount, installments, monthlyRate, dateCreated } = req.body || {};
        const principal = Number(amount);
        const periods = parseInt(String(installments), 10);
        const rate = Number(monthlyRate);
        if (!Number.isFinite(principal) || principal <= 0) {
            return res.status(400).json({ success: false, message: "O montante deve ser maior que zero." });
        }
        if (!Number.isInteger(periods) || periods < 1 || periods > 60) {
            return res.status(400).json({ success: false, message: "O número de prestações deve estar entre 1 e 60." });
        }
        if (!Number.isFinite(rate) || rate < 0) {
            return res.status(400).json({ success: false, message: "A taxa mensal deve ser um número positivo (ex: 0.10 = 10% a.m.)." });
        }
        const dueDate = dateCreated ? String(dateCreated).slice(0, 10) : new Date().toISOString().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
            return res.status(400).json({ success: false, message: "Data inválida (formato YYYY-MM-DD)." });
        }
        const plan = (0, loanAmortization_1.simulator)({
            amount: String(principal),
            numberOfInstallments: String(periods),
            interestRate: String(rate),
            dueDate,
            loanId: 0,
            accountNumber: 0,
            companyId: 0,
            status: 0,
        });
        const installmentValue = plan.length > 0 ? Number(plan[0].installment) : 0;
        const totalToPay = plan.reduce((sum, row) => sum + Number(row.installment || 0), 0);
        return res.status(200).json({
            success: true,
            result: {
                plan,
                installment: Math.round(installmentValue * 100) / 100,
                totalToPay: Math.round(totalToPay * 100) / 100,
                totalInterest: Math.round((totalToPay - principal) * 100) / 100,
                monthlyRate: rate,
                annualRate: Math.round(rate * 12 * 10000) / 10000,
            },
        });
    }
    catch (error) {
        console.error("Erro na simulação de crédito:", error);
        return res.status(500).json({
            success: false,
            message: (error === null || error === void 0 ? void 0 : error.message) || "Erro interno ao simular crédito.",
        });
    }
});
exports.simulateLoan = simulateLoan;
const findLoanByCustomer = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { id } = req.params;
    const loans = yield LoanModel_1.LoanModel.findAll({
        where: {
            accountNumber: id,
        },
        order: [["id", "DESC"]],
    });
    return loans != null
        ? res.status(200).send({ success: true, result: loans })
        : res.status(204).send({
            success: false,
            result: "No loan found with the account number you provided",
        });
});
exports.findLoanByCustomer = findLoanByCustomer;
const findAllLoans = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { id, companyId } = req.params;
    // SPRINT 6: o Gestor só vê a SUA carteira (creditManager); o Admin vê tudo.
    const whereClause = Object.assign({ companyId }, (0, requestActor_1.gestorScopeWhere)(yield (0, requestActor_1.actorFromRequest)(req)));
    // Compatibilidade com o contrato existente:
    // `id` pode vir como data (YYYY-MM-DD). Se vier "all", não filtra por data.
    if (id && id !== "all") {
        whereClause.dateCreated = id;
    }
    const credits = yield LoanModel_1.LoanModel.findAll({
        where: whereClause,
        order: [["id", "DESC"]],
    });
    return res.status(200).send({ success: true, result: credits || [] });
});
exports.findAllLoans = findAllLoans;
const getLoanAmortization = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { id } = req.params;
    const loans = yield AmortizationLoanModel_1.AmorizationLoanModel.findAll({
        where: {
            loanId: id,
        },
        order: [
            ['dueDate', 'ASC'],
            ['id', 'ASC'] // Ordena por ID como critério secundário
        ],
    });
    const loan = yield LoanModel_1.LoanModel.findByPk(id, {
        attributes: ["companyId", "status", "moraFrozen", "moraFrozenMode", "moraFrozenAt"],
    });
    if (!loan) {
        return res.status(404).json({ success: false, message: "Crédito não encontrado." });
    }
    const loanMoraFreeze = {
        loanStatus: Number(loan.getDataValue("status")),
        moraFrozen: Boolean(loan.getDataValue("moraFrozen")),
        moraFrozenMode: loan.getDataValue("moraFrozenMode") || null,
        moraFrozenAt: loan.getDataValue("moraFrozenAt") ? String(loan.getDataValue("moraFrozenAt")).slice(0, 10) : null,
    };
    // Motor V2 (company_penalty_rules) — invalidação/limitação + histórico de pagamentos
    const { forfeit, maxLateDays, capPercent, graceDays, businessDaysOnly } = yield (0, lateInterestService_1.getLegacyPenaltyParams)(Number(loan.getDataValue("companyId")));
    const installmentIds = loans.map((item) => item.id);
    const paidLateInterest = installmentIds.length > 0
        ? yield TranzactionModel_1.TranzactionModel.findAll({
            where: {
                amortizationLoanId: { [sequelize_1.Op.in]: installmentIds },
                status: { [sequelize_1.Op.ne]: "REVERSED" },
            },
            attributes: ["id", "amortizationLoanId", "amount", "latePaymentInterest", "paymentDate"],
            order: [["paymentDate", "ASC"], ["id", "ASC"]],
            raw: true,
        })
        : [];
    const transactionsByInstallment = {};
    paidLateInterest.forEach((item) => {
        const key = Number(item.amortizationLoanId);
        (transactionsByInstallment[key] || (transactionsByInstallment[key] = [])).push(item);
    });
    const installments = (0, calculateLateAmount_1.installmentPanification)(loans, forfeit, undefined, {
        maxLateDays,
        capPercent,
        graceDays,
        businessDaysOnly,
        paymentsByInstallment: transactionsByInstallment,
        moraFreeze: loanMoraFreeze,
    });
    installments.forEach((item) => {
        const key = Number(item.id);
        const transactions = transactionsByInstallment[key] || [];
        let cumulativePaid = 0;
        let completionPayment = null;
        transactions.forEach((transaction) => {
            cumulativePaid += Number(transaction.amount) || 0;
            if (!completionPayment && cumulativePaid >= (Number(item.installment) || 0) - 0.01) {
                completionPayment = transaction;
            }
        });
        // RECIBO BACKEND-AUTHORITATIVE: expõe o pagamento que completou a prestação
        // (tranzactions.id) para o frontend abrir o PDF do backend — nunca gera PDF.
        item.tranzactionId = completionPayment ? Number(completionPayment.id) : null;
        const paidDate = (completionPayment === null || completionPayment === void 0 ? void 0 : completionPayment.paymentDate)
            ? String(completionPayment.paymentDate).slice(0, 10)
            : null;
        const lateByDate = {};
        transactions.forEach((transaction) => {
            const date = String(transaction.paymentDate || '').slice(0, 10);
            lateByDate[date] = Math.max(lateByDate[date] || 0, Number(transaction.latePaymentInterest) || 0);
        });
        item.chargedLatePaymentInterest = Math.round(Object.values(lateByDate).reduce((sum, value) => sum + value, 0) * 100) / 100;
        const dueDate = String(item.dueDate || '').slice(0, 10);
        item.chargedLateDays = paidDate && dueDate
            ? Math.max(0, Math.floor((new Date(`${paidDate}T00:00:00`).getTime() - new Date(`${dueDate}T00:00:00`).getTime()) / 86400000))
            : 0;
        item.chargedLateDate = paidDate || null;
    });
    // Recibo legal já emitido por pagamento (batch — evita N+1 na grelha).
    const completionIds = installments
        .map((item) => Number(item.tranzactionId) || 0)
        .filter((id) => id > 0);
    const recibosPorPagamento = completionIds.length > 0
        ? (yield ReciboModel_1.ReciboModel.findAll({
            where: { tranzactionId: { [sequelize_1.Op.in]: completionIds } },
            attributes: ["id", "numero", "hash_at", "tranzactionId"],
            raw: true,
        }))
        : [];
    const reciboByTx = new Map();
    (recibosPorPagamento || []).forEach((r) => reciboByTx.set(Number(r.tranzactionId), r));
    installments.forEach((item) => {
        const recibo = reciboByTx.get(Number(item.tranzactionId));
        item.reciboId = recibo ? Number(recibo.id) : null;
        item.reciboNumero = recibo ? String(recibo.numero) : null;
    });
    const totals = (0, calculateLateAmount_1.totalsOfInstallments)(installments);
    return loans != null && loans.length > 0
        ? res.status(200).send({ success: true, result: installments, totals })
        : res.status(204).send({
            success: false,
            result: "No loan found with the account number you provided",
        });
});
exports.getLoanAmortization = getLoanAmortization;
const createLoan = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    let { accountNumber, companyId, amount, numberOfInstallments, interestRate, creditManager, loanDescription, capacityExcessObservation, dateCreated, } = req.body;
    // ── Validações de entrada (sem Joi — inline) ──
    if (!loanDescription || !String(loanDescription).trim()) {
        return res.status(400).json({ success: false, message: "A finalidade/descrição do crédito é obrigatória." });
    }
    if (!dateCreated || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateCreated).slice(0, 10))) {
        return res.status(400).json({ success: false, message: "A data do crédito é obrigatória (YYYY-MM-DD)." });
    }
    if (!creditManager) {
        return res.status(400).json({ success: false, message: "O gestor de crédito é obrigatório." });
    }
    const capacityValidation = yield (0, capacityRule_1.validateCapacityRule)({
        accountNumber,
        companyId,
        amount,
        interestRate,
        numberOfInstallments,
        capacityExcessObservation,
    });
    if (!capacityValidation.valid) {
        return res.status(capacityValidation.statusCode || 400).json({
            success: false,
            message: capacityValidation.message,
            details: capacityValidation.details,
        });
    }
    const customer = yield CustomerModel_1.CustomerModel.findOne({
        where: { companyId, accountNumber },
        attributes: [
            "id",
            "customerType",
            "customerNationalId",
            "companyRepresentativeIdNumber",
            "customerNuit",
            "customerMonthlySalary",
        ],
    });
    if (!customer) {
        return res.status(404).json({ success: false, message: "Mutuário não encontrado." });
    }
    // ── KYC BLOQUEANTE: Número do BI, NUIT e Rendimentos mensais obrigatórios (fotos opcionais) ──
    const kyc = yield validateKycForLoan(accountNumber, companyId, customer.toJSON ? customer.toJSON() : customer);
    if (!kyc.complete) {
        return res.status(400).json({
            success: false,
            error: "KYC_INCOMPLETE",
            message: `Concessão bloqueada: dados obrigatórios em falta (${kyc.missing.join(", ")}).`,
            missing: kyc.missing,
        });
    }
    // Carteira de financiamento (analítica): a que veio no pedido ou, se não veio,
    // a derivada da taxa de juro escolhida (`interest_rates.walletId`). É sempre
    // confirmada/alterada no desembolso, onde o saldo analítico e real são validados.
    let walletId = ((_a = req.body) === null || _a === void 0 ? void 0 : _a.walletId) ? Number(req.body.walletId) : null;
    if (!walletId) {
        try {
            const { resolveWalletFromRate } = yield Promise.resolve().then(() => __importStar(require("../services/financingWalletService")));
            const derivada = yield resolveWalletFromRate(Number(companyId), interestRate);
            if (derivada === null || derivada === void 0 ? void 0 : derivada.walletId)
                walletId = Number(derivada.walletId);
        }
        catch (deriveError) {
            console.error("[Carteiras] Falha ao derivar a carteira da taxa:", (deriveError === null || deriveError === void 0 ? void 0 : deriveError.message) || deriveError);
        }
    }
    // TAXA ADMINISTRATIVA — fracção com 6 decimais (0.0001 = 0,01%). Aceita
    // também a percentagem explícita (adminFeePercent = 0,01) e rejeita uma
    // percentagem pequena que seria arredondada a zero.
    const adminFee = (0, adminFee_1.parseAdminFeePayload)(req.body);
    if (!adminFee.ok) {
        return res.status(400).json({ success: false, message: adminFee.message });
    }
    const loan = yield LoanModel_1.LoanModel.create({
        accountNumber,
        customerId: customer.getDataValue("id"),
        companyId,
        amount,
        numberOfInstallments,
        interestRate,
        administrativeFee: adminFee.fraction,
        creditManager,
        loanDescription,
        capacityExcessObservation: capacityValidation.normalizedObservation,
        dateCreated,
        // ── SPRINT 5: um crédito nasce sempre por aprovar — o `status` do corpo
        // nunca activa um crédito (aprovar é decisão; desembolso é outra acção).
        status: 0,
        walletId,
    });
    // ── SPRINT 5: linha do tempo — rascunho ou submissão imediata ──
    if (loan) {
        try {
            yield (0, loanApprovalService_1.recordLoanCreation)({
                loanId: Number(loan.id),
                actor: yield (0, requestActor_1.actorFromRequest)(req),
                asDraft: !!((_b = req.body) === null || _b === void 0 ? void 0 : _b.asDraft),
                notes: ((_c = req.body) === null || _c === void 0 ? void 0 : _c.notes) || null,
            });
        }
        catch (creationError) {
            console.error("[Alçadas] Falha ao registar criação na linha do tempo:", (creationError === null || creationError === void 0 ? void 0 : creationError.message) || creationError);
        }
    }
    // Criar notificação para admin/gestor sobre nova solicitação
    if (loan) {
        try {
            // Notificar todos os admins (userRole = 0) da empresa
            const admins = yield UserModel_1.UserModel.findAll({
                where: { companyId, userRole: 0 },
            });
            const bulkNotifs = [];
            for (const admin of admins) {
                bulkNotifs.push({
                    companyId,
                    recipientType: "admin",
                    recipientId: admin.id,
                    title: "Nova solicitação de crédito",
                    message: `Conta ${accountNumber} solicitou um crédito de ${Number(amount).toLocaleString("pt-MZ")} MZN.`,
                    type: "loan_request",
                    referenceId: loan.id,
                    isRead: false,
                });
            }
            if (bulkNotifs.length > 0) {
                yield NotificationModel_1.NotificationModel.bulkCreate(bulkNotifs);
            }
        }
        catch (err) {
            console.error("Erro ao criar notificações de novo crédito:", err);
        }
    }
    return loan != null
        ? res
            .status(200)
            .json({ success: true, message: "Loan created successfully" })
        : res.status(204).json({
            success: false,
            message: "There was an error adding the amortization plan.",
        });
});
exports.createLoan = createLoan;
const updateLoan = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _d, _e, _f, _g, _h, _j, _k;
    const { id } = req.params;
    // ── SPRINT 5 (alçadas): o estado de workflow nunca vem do cliente ──
    delete req.body.approvalState;
    // Buscar o empréstimo antes de atualizar para verificar mudança de status
    const previousLoan = yield LoanModel_1.LoanModel.findByPk(id);
    if (previousLoan && Number(previousLoan.status) === 1 && Number(req.body.status) === 0) {
        return res.status(400).json({
            success: false,
            message: "Use a acção de invalidar desembolso para voltar este crédito a Pendentes.",
        });
    }
    // Valida a capacidade de pagamento (1/3 do rendimento) também ao REABRIR um
    // pedido rejeitado (2/-1 → 0): o pedido só volta a Pendentes dentro da regra
    // ou com parecer/observação registada (mín. 10 caracteres).
    const reopeningRejected = !!previousLoan &&
        Number(req.body.status) === 0 &&
        [2, -1].includes(Number(previousLoan.status));
    // ── SPRINT 5 (ALÇADAS): qualquer transição de estado passa pelo motor de
    // aprovação — APROVAR é decisão (não mexe no caixa); DESEMBOLSAR é outra
    // acção. O caminho legado (status → 1) respeita as mesmas alçadas do
    // POST /api/loan/:id/approve: Gestor ≤ 25.000 · Admin ≤ 100.000 · acima,
    // Comitê de Crédito (2 aprovações de Admins diferentes). Precedência dos
    // erros: alçada → capacidade → garantias (tudo dentro do serviço).
    const approvalActor = yield (0, requestActor_1.actorFromRequest)(req);
    const isLegacyActivation = !!previousLoan && Number(req.body.status) === 1 && Number(previousLoan.status) !== 1;
    const isLegacyReject = !!previousLoan &&
        [2, -1].includes(Number(req.body.status)) &&
        ![2, -1].includes(Number(previousLoan.status));
    const isLegacyReopen = !!previousLoan &&
        Number(req.body.status) === 0 &&
        [2, -1].includes(Number(previousLoan.status));
    let approvalHandled = null;
    try {
        if (isLegacyActivation) {
            approvalHandled = yield (0, loanApprovalService_1.approveLoan)({
                loanId: Number(id),
                actor: approvalActor,
                notes: (_d = req.body.capacityExcessObservation) !== null && _d !== void 0 ? _d : null,
            });
            if (approvalHandled.state === "APROVADO_PARCIALMENTE") {
                return res.status(200).json({
                    success: true,
                    message: `Aprovação ${approvalHandled.approvalsCount} de ${approvalHandled.requiredApprovals} registada — aguarda a segunda aprovação do Comitê de Crédito.`,
                    approvalState: approvalHandled.state,
                    approvalsCount: approvalHandled.approvalsCount,
                    requiredApprovals: approvalHandled.requiredApprovals,
                });
            }
            // Totalmente aprovado: só "activa" (status 1) se já existe plano de
            // amortização (desembolso real). Caso contrário fica por desembolsar —
            // aprovar não mexe no caixa.
            const hasPlan = yield AmortizationLoanModel_1.AmorizationLoanModel.findOne({ where: { loanId: Number(id) } });
            req.body.status = hasPlan ? 1 : 0;
            if (hasPlan) {
                yield (0, loanApprovalService_1.markLoanDisbursed)({
                    loanId: Number(id),
                    actor: approvalActor,
                    notes: "Activação com plano de amortização existente",
                });
            }
        }
        else if (isLegacyReject) {
            yield (0, loanApprovalService_1.rejectLoan)({
                loanId: Number(id),
                actor: approvalActor,
                reason: (_e = req.body.capacityExcessObservation) !== null && _e !== void 0 ? _e : null,
            });
        }
        else if (isLegacyReopen) {
            yield (0, loanApprovalService_1.reopenLoanForApproval)({
                loanId: Number(id),
                actor: approvalActor,
                notes: (_f = req.body.capacityExcessObservation) !== null && _f !== void 0 ? _f : null,
            });
        }
    }
    catch (approvalError) {
        return res.status((approvalError === null || approvalError === void 0 ? void 0 : approvalError.http) || 500).json({
            success: false,
            error: (approvalError === null || approvalError === void 0 ? void 0 : approvalError.code) || "APPROVAL_ERROR",
            message: (approvalError === null || approvalError === void 0 ? void 0 : approvalError.message) || "Não foi possível processar a decisão de aprovação.",
        });
    }
    if (previousLoan && (Number(req.body.status) === 1 || reopeningRejected)) {
        const capacityValidation = yield (0, capacityRule_1.validateCapacityRule)({
            accountNumber: previousLoan.accountNumber,
            companyId: previousLoan.companyId,
            amount: (_g = req.body.amount) !== null && _g !== void 0 ? _g : previousLoan.amount,
            interestRate: (_h = req.body.interestRate) !== null && _h !== void 0 ? _h : previousLoan.interestRate,
            numberOfInstallments: (_j = req.body.numberOfInstallments) !== null && _j !== void 0 ? _j : previousLoan.numberOfInstallments,
            capacityExcessObservation: (_k = req.body.capacityExcessObservation) !== null && _k !== void 0 ? _k : previousLoan.capacityExcessObservation,
        });
        if (!capacityValidation.valid) {
            return res.status(capacityValidation.statusCode || 400).json({
                success: false,
                message: capacityValidation.message,
                details: capacityValidation.details,
            });
        }
        req.body.capacityExcessObservation = capacityValidation.normalizedObservation;
    }
    // ── GARANTIAS: cobertura mínima para APROVAR (status → 1) ──
    // Só aprova se o valor das garantias cobrir o total a pagar (capital + juros
    // do plano). Aplica-se a qualquer caminho de aprovação via PUT /api/loan/:id
    // (ex.: fallback quando o plano de amortização já existe).
    if (previousLoan && Number(req.body.status) === 1 && Number(previousLoan.status) !== 1) {
        try {
            const coverage = yield (0, guaranteeCoverageService_1.getGuaranteeCoverage)({
                loan: previousLoan,
                amount: req.body.amount,
                interestRate: req.body.interestRate,
                numberOfInstallments: req.body.numberOfInstallments,
                dueDate: req.body.disbursementDate,
            });
            if (!coverage.covered) {
                return res.status(400).json((0, guaranteeCoverageService_1.guaranteeCoverageError)(coverage));
            }
        }
        catch (coverageError) {
            console.error("Erro ao verificar cobertura de garantias:", (coverageError === null || coverageError === void 0 ? void 0 : coverageError.message) || coverageError);
            return res.status(500).json({
                success: false,
                message: "Não foi possível verificar as garantias do crédito.",
            });
        }
    }
    // TAXA ADMINISTRATIVA — normalizada antes de gravar. `LoanModel.update`
    // recebe o corpo inteiro, por isso um cliente antigo (ou um valor em
    // percentagem) só pode entrar aqui já convertido para fracção; caso
    // contrário o 0,01% voltava a zero.
    const touchesAdminFee = req.body.administrativeFee !== undefined ||
        req.body.administrativeFeePercent !== undefined ||
        req.body.adminFeePercent !== undefined;
    if (touchesAdminFee) {
        const adminFee = (0, adminFee_1.parseAdminFeePayload)(req.body);
        if (!adminFee.ok) {
            return res.status(400).json({ success: false, message: adminFee.message });
        }
        req.body.administrativeFee = adminFee.fraction;
        delete req.body.administrativeFeePercent;
        delete req.body.adminFeePercent;
    }
    const loan = yield LoanModel_1.LoanModel.update(req.body, {
        where: {
            id,
        },
    });
    // Criar notificação para o cliente quando o status muda
    if (loan && previousLoan && req.body.status !== undefined) {
        const newStatus = Number(req.body.status);
        const oldStatus = Number(previousLoan.status);
        if (newStatus !== oldStatus) {
            try {
                // Buscar cliente associado ao empréstimo
                const customer = yield CustomerModel_1.CustomerModel.findOne({
                    where: { accountNumber: previousLoan.accountNumber },
                });
                if (customer) {
                    let title = "";
                    let message = "";
                    let type = "";
                    if (newStatus === 1 && !approvalHandled) {
                        // Aprovado (notificação gerida pelo motor de alçadas — SPRINT 5)
                        title = "Crédito aprovado";
                        message = `O seu crédito de ${Number(previousLoan.amount).toLocaleString("pt-MZ")} MZN foi aprovado.`;
                        type = "loan_approved";
                    }
                    else if (newStatus === 2 && !isLegacyReject) {
                        // Rejeitado (notificação gerida pelo motor de alçadas — SPRINT 5)
                        title = "Crédito rejeitado";
                        message = `O seu pedido de crédito de ${Number(previousLoan.amount).toLocaleString("pt-MZ")} MZN não foi aprovado.`;
                        type = "loan_rejected";
                    }
                    else if (newStatus === 3) {
                        // Liquidado
                        title = "Crédito liquidado";
                        message = `O seu crédito de ${Number(previousLoan.amount).toLocaleString("pt-MZ")} MZN foi totalmente liquidado.`;
                        type = "loan_approved";
                    }
                    if (title) {
                        yield NotificationModel_1.NotificationModel.create({
                            companyId: previousLoan.companyId,
                            recipientType: "customer",
                            recipientId: customer.id,
                            title,
                            message,
                            type,
                            referenceId: Number(id),
                            isRead: false,
                        });
                    }
                }
                // Pedido rejeitado reaberto (status 2/-1 → 0) → notificar admins e gestor.
                // Admins = Administradores (role 1) + super admin/proprietário (role 0).
                if (newStatus === 0 && [2, -1].includes(oldStatus)) {
                    // Usar os valores re-submetidos (podem ter sido editados antes de reabrir)
                    const resubAmount = req.body.amount !== undefined && req.body.amount !== null && Number(req.body.amount) > 0
                        ? Number(req.body.amount)
                        : Number(previousLoan.amount);
                    const amountLabel = resubAmount.toLocaleString("pt-MZ");
                    const admins = yield UserModel_1.UserModel.findAll({
                        where: { companyId: previousLoan.companyId, userRole: { [sequelize_1.Op.in]: [0, 1] } },
                    });
                    const bulkNotifs = [];
                    for (const admin of admins) {
                        bulkNotifs.push({
                            companyId: previousLoan.companyId,
                            recipientType: "admin",
                            recipientId: admin.id,
                            title: "Pedido de crédito reaberto",
                            message: `A conta ${previousLoan.accountNumber} reabriu o pedido de crédito de ${amountLabel} MZN. Está novamente em Pendentes para nova análise.`,
                            type: "loan_request",
                            referenceId: Number(id),
                            isRead: false,
                        });
                    }
                    if (bulkNotifs.length > 0) {
                        yield NotificationModel_1.NotificationModel.bulkCreate(bulkNotifs);
                    }
                    if (previousLoan.creditManager) {
                        yield NotificationModel_1.NotificationModel.create({
                            companyId: previousLoan.companyId,
                            recipientType: "gestor",
                            recipientId: previousLoan.creditManager,
                            title: "Pedido de crédito reaberto",
                            message: `A conta ${previousLoan.accountNumber} reabriu o pedido de crédito de ${amountLabel} MZN. Está novamente em Pendentes para nova análise.`,
                            type: "loan_request",
                            referenceId: Number(id),
                            isRead: false,
                        });
                    }
                }
            }
            catch (err) {
                console.error("Erro ao criar notificação de atualização de crédito:", err);
            }
        }
    }
    return loan != null
        ? res
            .status(200)
            .json({ success: true, message: "Loan updated successfully" })
        : res.status(204).json({
            success: true,
            message: "There was an error updating the loan.",
        });
});
exports.updateLoan = updateLoan;
const destroyLoan = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { id } = req.params;
    const transaction = yield db_1.db.transaction();
    try {
        const loan = yield LoanModel_1.LoanModel.findByPk(id, { transaction });
        if (!loan) {
            yield transaction.rollback();
            return res.status(404).json({ success: false, message: "Crédito não encontrado." });
        }
        const installments = yield AmortizationLoanModel_1.AmorizationLoanModel.findAll({
            where: { loanId: id },
            attributes: ["id", "paidAmount", "status"],
            transaction,
            raw: true,
        });
        const installmentIds = installments.map((installment) => Number(installment.id));
        const paidInstallmentCount = installments.filter((installment) => Number(installment.paidAmount) > 0 || [1, -1].includes(Number(installment.status))).length;
        if (paidInstallmentCount > 0) {
            yield transaction.rollback();
            return res.status(409).json({
                success: false,
                message: `Não é possível eliminar este crédito porque existem ${paidInstallmentCount} prestação(ões) com pagamento registado.`,
            });
        }
        // Verificar se existem transações/pagamentos associados ao crédito.
        // Se existir qualquer pagamento, NÃO permitir a eliminação.
        const paymentWhere = installmentIds.length > 0
            ? {
                [sequelize_1.Op.or]: [
                    { loanId: id },
                    { amortizationLoanId: { [sequelize_1.Op.in]: installmentIds } },
                ],
            }
            : { loanId: id };
        const transactionCount = yield TranzactionModel_1.TranzactionModel.count({
            where: paymentWhere,
            transaction,
        });
        if (transactionCount > 0) {
            yield transaction.rollback();
            return res.status(409).json({
                success: false,
                message: `Não é possível eliminar este crédito porque existem ${transactionCount} pagamento(s)/transacção(ões) associada(s). Remova primeiro os pagamentos antes de eliminar o crédito.`,
            });
        }
        // ── ESTORNO ATÓMICO NA TESOURARIA (se crédito aprovado/desembolsado) ──
        // Devolve o capital desembolsado e estorna a taxa administrativa nas suas
        // contas de origem antes de eliminar o crédito.
        let treasuryReversal = null;
        if (Number(loan.status) === 1) {
            const actor = yield (0, requestActor_1.actorFromRequest)(req);
            const { reverseLoanDisbursementInTransaction } = yield Promise.resolve().then(() => __importStar(require("../services/treasuryService")));
            treasuryReversal = yield reverseLoanDisbursementInTransaction({
                companyId: Number(loan.companyId),
                loanId: Number(loan.id),
                accountNumber: loan.accountNumber,
                customerId: loan.customerId ? Number(loan.customerId) : null,
                userId: (actor === null || actor === void 0 ? void 0 : actor.id) ? Number(actor.id) : null,
                reason: "Eliminação de crédito desembolsado",
                transaction,
            });
        }
        if (installmentIds.length > 0) {
            yield DebtModel_1.DebtModel.destroy({
                where: {
                    [sequelize_1.Op.or]: [
                        { loanId: id },
                        { amortisationId: { [sequelize_1.Op.in]: installmentIds } },
                    ],
                },
                transaction,
            });
            yield AmortizationLoanModel_1.AmorizationLoanModel.destroy({ where: { loanId: id }, transaction });
        }
        else {
            yield DebtModel_1.DebtModel.destroy({ where: { loanId: id }, transaction });
        }
        yield GuarateeAssessmentModel_1.GuarateeAssessmentModel.destroy({ where: { loanId: id }, transaction });
        yield LoanModel_1.LoanModel.destroy({ where: { id }, transaction });
        yield transaction.commit();
        const returnedSuffix = treasuryReversal && treasuryReversal.reversedCount > 0
            ? ` Valores devolvidos às contas de origem (${treasuryReversal.items
                .map((it) => `${it.accountLabel}: ${Number(it.amount).toFixed(2)} MZN`)
                .join("; ")}).`
            : "";
        return res.status(200).json({
            success: true,
            message: `Crédito e todos os registos associados foram eliminados.${returnedSuffix}`,
            treasuryReversal,
        });
    }
    catch (error) {
        yield transaction.rollback();
        console.error("Erro ao eliminar crédito e dependências:", error);
        return res.status(500).json({ success: false, message: "Não foi possível eliminar o crédito." });
    }
});
exports.destroyLoan = destroyLoan;
const invalidateDisbursedLoan = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { id } = req.params;
    const transaction = yield db_1.db.transaction();
    try {
        const loan = yield LoanModel_1.LoanModel.findByPk(id, { transaction });
        if (!loan) {
            yield transaction.rollback();
            return res.status(404).json({ success: false, message: "Crédito não encontrado." });
        }
        if (Number(loan.status) !== 1) {
            yield transaction.rollback();
            return res.status(400).json({
                success: false,
                message: "Apenas créditos desembolsados podem ser invalidados para Pendentes.",
            });
        }
        const installments = yield AmortizationLoanModel_1.AmorizationLoanModel.findAll({
            where: { loanId: id },
            attributes: ["id", "paidAmount", "status"],
            transaction,
            raw: true,
        });
        const installmentIds = installments.map((installment) => Number(installment.id));
        const paidInstallmentCount = installments.filter((installment) => Number(installment.paidAmount) > 0 || [1, -1].includes(Number(installment.status))).length;
        if (paidInstallmentCount > 0) {
            yield transaction.rollback();
            return res.status(409).json({
                success: false,
                message: `Não é possível invalidar o desembolso porque existem ${paidInstallmentCount} prestação(ões) com pagamento registado.`,
            });
        }
        const paymentWhere = installmentIds.length > 0
            ? {
                [sequelize_1.Op.or]: [
                    { loanId: id },
                    { amortizationLoanId: { [sequelize_1.Op.in]: installmentIds } },
                ],
            }
            : { loanId: id };
        const paymentCount = yield TranzactionModel_1.TranzactionModel.count({
            where: paymentWhere,
            transaction,
        });
        if (paymentCount > 0) {
            yield transaction.rollback();
            return res.status(409).json({
                success: false,
                message: `Não é possível invalidar o desembolso porque existem ${paymentCount} pagamento(s) associado(s) a este crédito.`,
            });
        }
        // ── ESTORNO ATÓMICO NA TESOURARIA ──
        // Devolve o valor desembolsado (e estorna a taxa administrativa, se cobrada)
        // exactamente nas suas contas de origem dentro da mesma transacção SQL.
        const actor = yield (0, requestActor_1.actorFromRequest)(req);
        const { reverseLoanDisbursementInTransaction } = yield Promise.resolve().then(() => __importStar(require("../services/treasuryService")));
        const treasuryReversal = yield reverseLoanDisbursementInTransaction({
            companyId: Number(loan.companyId),
            loanId: Number(loan.id),
            accountNumber: loan.accountNumber,
            customerId: loan.customerId ? Number(loan.customerId) : null,
            userId: (actor === null || actor === void 0 ? void 0 : actor.id) ? Number(actor.id) : null,
            reason: "Invalidação de desembolso",
            transaction,
        });
        if (installmentIds.length > 0) {
            yield DebtModel_1.DebtModel.destroy({
                where: {
                    [sequelize_1.Op.or]: [
                        { loanId: id },
                        { amortisationId: { [sequelize_1.Op.in]: installmentIds } },
                    ],
                },
                transaction,
            });
            yield AmortizationLoanModel_1.AmorizationLoanModel.destroy({ where: { loanId: id }, transaction });
        }
        else {
            yield DebtModel_1.DebtModel.destroy({ where: { loanId: id }, transaction });
        }
        yield LoanModel_1.LoanModel.update({
            status: 0,
            // ── SPRINT 5: as aprovações mantêm-se; o crédito volta à fila de
            // desembolso (APROVAR ≠ DESEMBOLSAR) ──
            approvalState: "AGUARDANDO_DESEMBOLSO",
            disbursementDate: null,
        }, { where: { id }, transaction });
        yield transaction.commit();
        const returnedSummary = treasuryReversal.reversedCount > 0
            ? ` Valores devolvidos às contas de origem (${treasuryReversal.items
                .map((it) => `${it.accountLabel}: ${Number(it.amount).toFixed(2)} MZN`)
                .join("; ")}).`
            : "";
        // ── SPRINT 5: linha do tempo — quem invalidou o desembolso e quando ──
        try {
            yield (0, loanApprovalService_1.invalidateLoanDisbursement)({
                loanId: Number(id),
                actor,
                notes: `Desembolso invalidado — removido o plano de prestações.${returnedSummary}`,
            });
        }
        catch (timelineError) {
            console.error("[Alçadas] Falha ao registar invalidação na linha do tempo:", (timelineError === null || timelineError === void 0 ? void 0 : timelineError.message) || timelineError);
        }
        return res.status(200).json({
            success: true,
            message: `Desembolso invalidado. O crédito voltou a Pendentes e o plano de prestações foi removido.${returnedSummary}`,
            removedInstallments: installmentIds.length,
            treasuryReversal,
        });
    }
    catch (error) {
        yield transaction.rollback();
        console.error("Erro ao invalidar desembolso:", error);
        return res.status(500).json({
            success: false,
            message: "Não foi possível invalidar o desembolso.",
        });
    }
});
exports.invalidateDisbursedLoan = invalidateDisbursedLoan;
/**
 * Lista de créditos da empresa com métricas agregadas por crédito, para a
 * página de Créditos (Pendentes / Desembolsados / Terminados):
 * - nome/telefone do mutuário;
 * - total pago (soma dos pagamentos efectivos);
 * - juros de mora pagos;
 * - descontos aplicados;
 * - total em dívida (prestações ainda por liquidar);
 * - nº de prestações pagas/total, próximo vencimento e atrasos.
 */
const findAllLoansOverview = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { companyId } = req.params;
        const companyIdNum = parseInt(String(companyId), 10);
        if (Number.isNaN(companyIdNum) || companyIdNum <= 0) {
            return res.status(400).json({ success: false, message: "companyId inválido." });
        }
        // SPRINT 6: o Gestor só vê a SUA carteira (creditManager); o Admin vê tudo.
        const loans = (yield LoanModel_1.LoanModel.findAll({
            where: Object.assign({ companyId: companyIdNum }, (0, requestActor_1.gestorScopeWhere)(yield (0, requestActor_1.actorFromRequest)(req))),
            order: [["id", "DESC"]],
        }));
        if (loans.length === 0) {
            return res.status(200).json({ success: true, result: [] });
        }
        const loanIds = loans.map((l) => l.id);
        // Mutuários — nome e telefone para exibição e alertas SMS/WhatsApp
        const accountNumbers = [...new Set(loans.map((l) => l.accountNumber))];
        const customerMap = {};
        if (accountNumbers.length > 0) {
            const customers = (yield CustomerModel_1.CustomerModel.findAll({
                where: {
                    companyId: companyIdNum,
                    accountNumber: { [sequelize_1.Op.in]: accountNumbers },
                },
                attributes: [
                    "accountNumber",
                    "customerName",
                    "customerPhone",
                    "customerMonthlySalary",
                    "passportPhotoUrl",
                    "isSelfRegistered",
                ],
            }));
            customers.forEach((c) => {
                customerMap[String(c.accountNumber)] = c.toJSON ? c.toJSON() : c;
            });
        }
        // Documentos do mutuário (BI/passaporte, NUIT, declaração de bairro, ...)
        // — usados no painel de revisão da tab Pendentes, sem abrir o mutuário.
        const docByAccount = {};
        if (accountNumbers.length > 0) {
            const documents = (yield CustomerDocumentsModel_1.CustomerDocumentsModel.findAll({
                where: {
                    companyId: companyIdNum,
                    accountNumber: { [sequelize_1.Op.in]: accountNumbers },
                },
                attributes: ["accountNumber", "documentName", "documentFileUrl"],
                order: [["id", "ASC"]],
                raw: true,
            }));
            documents.forEach((d) => {
                (docByAccount[String(d.accountNumber)] =
                    docByAccount[String(d.accountNumber)] || []).push(d);
            });
        }
        // Pagamentos (transacções) por crédito (apenas confirmados — exclui estornados)
        const transactions = (yield TranzactionModel_1.TranzactionModel.findAll({
            where: {
                loanId: { [sequelize_1.Op.in]: loanIds },
                status: { [sequelize_1.Op.ne]: "REVERSED" },
            },
            attributes: [
                "id",
                "loanId",
                "amortizationLoanId",
                "paymentDate",
                "amount",
                "interestRateAmount",
                "latePaymentInterest",
                "discountAmount",
                "discountApplied",
            ],
            raw: true,
        }));
        const txByLoan = {};
        const txByInstallment = {};
        transactions.forEach((t) => {
            (txByLoan[Number(t.loanId)] = txByLoan[Number(t.loanId)] || []).push(t);
            if (t.amortizationLoanId) {
                const aId = Number(t.amortizationLoanId);
                (txByInstallment[aId] = txByInstallment[aId] || []).push(t);
            }
        });
        // Prestações por crédito (para dívida restante, progresso e vencimentos).
        // Nota: remainingBalance na tabela é o saldo devedor ACUMULADO (principal),
        // não o valor em falta da prestação — por isso a dívida é calculada a partir
        // do valor de cada prestação em aberto (status 0/-1), deduzindo o pago.
        const amortizations = (yield AmortizationLoanModel_1.AmorizationLoanModel.findAll({
            where: { loanId: { [sequelize_1.Op.in]: loanIds } },
            attributes: ["id", "loanId", "amortization", "rateAmount", "installment", "paidAmount", "status", "dueDate"],
            raw: true,
        }));
        const amortByLoan = {};
        amortizations.forEach((a) => {
            (amortByLoan[Number(a.loanId)] = amortByLoan[Number(a.loanId)] || []).push(a);
        });
        const openOverviewAmortIds = amortizations
            .filter((a) => Number(a.status) !== 1)
            .map((a) => Number(a.id));
        const overviewPaymentsMap = yield (0, lateInterestService_1.loadInstallmentPaymentHistories)(openOverviewAmortIds);
        // Eventos de aprovação/desembolso (para regra dos 7 dias na alteração da data de concessão)
        const approvalEventsRows = (yield LoanApprovalModel_1.LoanApprovalModel.findAll({
            where: {
                loanId: { [sequelize_1.Op.in]: loanIds },
                event: { [sequelize_1.Op.in]: ["APROVACAO", "DESEMBOLSO"] },
            },
            attributes: ["id", "loanId", "event", "createdAt"],
            order: [["id", "ASC"]],
            raw: true,
        }));
        const approvalsByLoan = {};
        approvalEventsRows.forEach((ev) => {
            (approvalsByLoan[Number(ev.loanId)] = approvalsByLoan[Number(ev.loanId)] || []).push(ev);
        });
        // Contagem total de registos de pagamento por crédito (qualquer estado,
        // garantindo a condição "sem nenhum registo de pagamento associado")
        const allTxRows = (yield TranzactionModel_1.TranzactionModel.findAll({
            where: { loanId: { [sequelize_1.Op.in]: loanIds } },
            attributes: ["loanId"],
            raw: true,
        }));
        const allTxCountByLoan = {};
        allTxRows.forEach((t) => {
            const lid = Number(t.loanId);
            allTxCountByLoan[lid] = (allTxCountByLoan[lid] || 0) + 1;
        });
        // Motor V2 (company_penalty_rules) — invalidação/limitação + histórico de pagamentos
        const { forfeit, maxLateDays, capPercent, graceDays, businessDaysOnly } = yield (0, lateInterestService_1.getLegacyPenaltyParams)(companyIdNum);
        const todayStr = toISODateOnly(new Date()) || new Date().toISOString().slice(0, 10);
        const result = loans.map((loan) => {
            var _a, _b;
            const plain = loan.toJSON ? loan.toJSON() : loan;
            const customer = customerMap[String(loan.accountNumber)] || null;
            const txs = txByLoan[Number(loan.id)] || [];
            const amorts = amortByLoan[Number(loan.id)] || [];
            const loanMoraFreeze = {
                loanStatus: Number(plain.status),
                moraFrozen: Boolean(plain.moraFrozen),
                moraFrozenMode: plain.moraFrozenMode || null,
                moraFrozenAt: plain.moraFrozenAt ? String(plain.moraFrozenAt).slice(0, 10) : null,
            };
            const calculatedAmorts = (0, calculateLateAmount_1.installmentPanification)(amorts, forfeit, undefined, {
                maxLateDays,
                capPercent,
                graceDays,
                businessDaysOnly,
                paymentsByInstallment: overviewPaymentsMap,
                moraFreeze: loanMoraFreeze,
            });
            const sum = (rows, field) => rows.reduce((acc, r) => acc + (Number(r[field]) || 0), 0);
            const totalPaid = Math.round(sum(txs, "amount") * 100) / 100;
            const totalInterestPaid = Math.round(sum(txs, "interestRateAmount") * 100) / 100;
            const totalLateInterestPaid = Math.round(sum(txs, "latePaymentInterest") * 100) / 100;
            const totalLateInterest = Math.round(sum(calculatedAmorts, "latePaymentInterest") * 100) / 100;
            const totalDiscount = Math.round(sum(txs, "discountAmount") * 100) / 100;
            // Datas do plano: 1ª e última prestação (vencimento final do crédito)
            let firstDueDate = null;
            let finalDueDate = null;
            for (const a of amorts) {
                const d = String(a.dueDate || "").slice(0, 10);
                if (!d)
                    continue;
                if (!firstDueDate || d < firstDueDate)
                    firstDueDate = d;
                if (!finalDueDate || d > finalDueDate)
                    finalDueDate = d;
            }
            // Desembolso: usa a data guardada na coluna própria. Para registos antigos
            // (sem data), deriva da 1ª prestação − 1 mês (cadência mensal do plano Price).
            const disbursementDate = plain.disbursementDate
                ? String(plain.disbursementDate).slice(0, 10)
                : firstDueDate
                    ? subtractMonths(firstDueDate, 1)
                    : null;
            // Dívida = soma do valor ainda por pagar de cada prestação não liquidada
            let amountInDebt = 0;
            let paidInstallments = 0;
            let overdueCount = 0;
            let overdueAmount = 0;
            let nextDueDate = null;
            const contractTotal = Math.round(sum(amorts, "installment") * 100) / 100;
            calculatedAmorts.forEach((a) => {
                const status = Number(a.status);
                const installmentValue = Number(a.installment) || 0;
                const paidValue = Number(a.paidAmount) || 0;
                // dueDate pode vir "YYYY-MM-DD" ou "YYYY-MM-DD HH:mm:ss"
                const due = String(a.dueDate || "").slice(0, 10);
                if (status === 1) {
                    paidInstallments += 1;
                    return;
                }
                if (status === 2 || Number(plain.status) === 4) {
                    // Saneado / incobrável (write-off): não entra no saldo activo nem em atraso
                    return;
                }
                // Em aberto (0) ou parcial (-1): o que falta pagar desta prestação
                const remaining = Math.max(0, installmentValue - paidValue);
                amountInDebt += remaining + (Number(a.latePaymentInterest) || 0);
                if (due) {
                    if (due < todayStr) {
                        overdueCount += 1;
                        overdueAmount += remaining;
                    }
                    else if (!nextDueDate || due < nextDueDate) {
                        nextDueDate = due;
                    }
                }
            });
            amountInDebt = Math.round(amountInDebt * 100) / 100;
            overdueAmount = Math.round(overdueAmount * 100) / 100;
            const paidOrPartialCount = amorts.filter((a) => Number(a.paidAmount) > 0 || [1, -1].includes(Number(a.status))).length;
            const totalPaymentRecords = allTxCountByLoan[Number(loan.id)] || 0;
            const approvedDate = resolveApprovedDate(Object.assign(Object.assign({}, plain), { disbursementDate }), approvalsByLoan[Number(loan.id)] || []);
            const dateChangeEligibility = evaluateConcessionDateEligibility({
                loan: plain,
                approvedDate,
                paymentCount: totalPaymentRecords,
                paidInstallmentCount: paidOrPartialCount,
                todayStr,
            });
            return Object.assign(Object.assign({}, plain), { customerName: (customer === null || customer === void 0 ? void 0 : customer.customerName) || `Conta ${plain.accountNumber}`, customerPhone: (customer === null || customer === void 0 ? void 0 : customer.customerPhone) || "", customerMonthlySalary: (_a = customer === null || customer === void 0 ? void 0 : customer.customerMonthlySalary) !== null && _a !== void 0 ? _a : null, customerPassportPhoto: (customer === null || customer === void 0 ? void 0 : customer.passportPhotoUrl) || null, customerDocuments: docByAccount[String(plain.accountNumber)] || [], isSelfRegistered: (_b = customer === null || customer === void 0 ? void 0 : customer.isSelfRegistered) !== null && _b !== void 0 ? _b : 0, contractTotal,
                totalPaid,
                totalInterestPaid,
                totalLateInterestPaid,
                totalLateInterest,
                totalDiscount,
                amountInDebt, installmentsCount: amorts.length, paidInstallments,
                overdueCount,
                overdueAmount, hasOverdue: overdueCount > 0, nextDueDate,
                firstDueDate,
                finalDueDate,
                disbursementDate, approvedDate: dateChangeEligibility.approvedDate, daysSinceApproval: dateChangeEligibility.daysSinceApproval, daysRemainingForDateChange: dateChangeEligibility.daysRemaining, canChangeConcessionDate: dateChangeEligibility.eligible, changeConcessionDateBlockedReason: dateChangeEligibility.reason });
        });
        return res.status(200).json({ success: true, result });
    }
    catch (error) {
        console.error("findAllLoansOverview:", (error === null || error === void 0 ? void 0 : error.message) || error);
        return res.status(500).json({ success: false, message: "Erro ao listar créditos com métricas." });
    }
});
exports.findAllLoansOverview = findAllLoansOverview;
// Actualizar data de concessão/desembolso, datas das prestações e re-emitir
// os 4 documentos legais do pacote de concessão (contrato, garantias, plano inicial, termo).
// Condições obrigatórias:
//   1) Crédito activo/desembolsado (status = 1);
//   2) Aprovado no máximo há 7 dias;
//   3) Nenhum registo de pagamento associado (nem prestação paga/parcial, nem renovação).
const updateLoanInstallmentDates = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _l, _m, _o;
    const { id } = req.params;
    const { disbursementDate, reason } = req.body || {};
    const newDateStr = toISODateOnly(disbursementDate);
    if (!newDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(newDateStr)) {
        return res.status(400).json({
            success: false,
            message: "Data de concessão inválida. Use o formato YYYY-MM-DD.",
        });
    }
    const actor = yield (0, requestActor_1.actorFromRequest)(req);
    const transaction = yield db_1.db.transaction();
    try {
        const loan = yield LoanModel_1.LoanModel.findByPk(id, { transaction });
        if (!loan) {
            yield transaction.rollback();
            return res.status(404).json({
                success: false,
                message: "Crédito não encontrado.",
            });
        }
        if ((actor === null || actor === void 0 ? void 0 : actor.companyId) && Number(actor.companyId) !== Number(loan.companyId)) {
            yield transaction.rollback();
            return res.status(403).json({
                success: false,
                message: "Não tem permissão para alterar créditos de outra empresa.",
            });
        }
        // Buscar todas as prestações — ordem cronológica (data de vencimento)
        const installments = yield AmortizationLoanModel_1.AmorizationLoanModel.findAll({
            where: { loanId: id },
            order: [["dueDate", "ASC"], ["id", "ASC"]],
            transaction,
        });
        if (!installments || installments.length === 0) {
            yield transaction.rollback();
            return res.status(404).json({
                success: false,
                message: "Nenhuma prestação encontrada para este crédito.",
            });
        }
        const installmentIds = installments.map((inst) => Number(inst.id));
        const paidInstallmentCount = installments.filter((inst) => Number(inst.paidAmount) > 0 || [1, -1].includes(Number(inst.status))).length;
        const paymentWhere = installmentIds.length > 0
            ? {
                [sequelize_1.Op.or]: [
                    { loanId: id },
                    { amortizationLoanId: { [sequelize_1.Op.in]: installmentIds } },
                ],
            }
            : { loanId: id };
        const paymentCount = yield TranzactionModel_1.TranzactionModel.count({
            where: paymentWhere,
            transaction,
        });
        const approvalEvents = (yield LoanApprovalModel_1.LoanApprovalModel.findAll({
            where: {
                loanId: id,
                event: { [sequelize_1.Op.in]: ["APROVACAO", "DESEMBOLSO"] },
            },
            attributes: ["id", "event", "createdAt"],
            order: [["id", "ASC"]],
            transaction,
            raw: true,
        }));
        const todayStr = toISODateOnly(new Date()) || new Date().toISOString().slice(0, 10);
        const approvedDate = resolveApprovedDate(loan, approvalEvents);
        const eligibility = evaluateConcessionDateEligibility({
            loan,
            approvedDate,
            paymentCount,
            paidInstallmentCount,
            todayStr,
        });
        if (!eligibility.eligible) {
            yield transaction.rollback();
            return res.status(409).json({
                success: false,
                code: "CONCESSION_DATE_CHANGE_BLOCKED",
                message: eligibility.reason || "Não é permitido alterar a data de concessão deste crédito.",
                approvedDate: eligibility.approvedDate,
                daysSinceApproval: eligibility.daysSinceApproval,
            });
        }
        const previousDisbursementDate = toISODateOnly(loan.disbursementDate) ||
            (((_l = installments[0]) === null || _l === void 0 ? void 0 : _l.dueDate) ? subtractMonths(String(installments[0].dueDate), 1) : null) ||
            toISODateOnly(loan.dateCreated);
        const oldDueDates = installments.map((inst) => String(inst.dueDate || "").slice(0, 10));
        const newDueDates = [];
        for (let i = 0; i < installments.length; i++) {
            const dueDateStr = addMonthsClamped(newDateStr, i + 1);
            newDueDates.push(dueDateStr);
            const installment = installments[i];
            yield AmortizationLoanModel_1.AmorizationLoanModel.update({
                dueDate: dueDateStr,
                mora_amount: 0,
                mora_days: 0,
            }, { where: { id: installment.id }, transaction });
        }
        yield loan.update({ disbursementDate: newDateStr }, { transaction });
        yield transaction.commit();
        // Re-emitir os 4 documentos legais (contrato, garantias, plano inicial, termo)
        let concessionPackage = null;
        try {
            concessionPackage = yield (0, concessionPackageService_1.regenerateConcessionPackage)({
                loanId: Number(loan.id),
                companyId: Number(loan.companyId),
                updatedBy: (_m = actor === null || actor === void 0 ? void 0 : actor.id) !== null && _m !== void 0 ? _m : null,
                ip: req.ip || null,
                previousDate: previousDisbursementDate,
                newDate: newDateStr,
                reason: reason ? String(reason).trim() : null,
            });
        }
        catch (pkgError) {
            console.error(`[Concessao] Falha ao actualizar documentos legais do crédito #${loan.id}:`, (pkgError === null || pkgError === void 0 ? void 0 : pkgError.message) || pkgError);
            return res.status(500).json({
                success: false,
                message: "A data de concessão foi alterada, mas ocorreu um erro ao actualizar os documentos legais. Tente novamente.",
            });
        }
        // Registo na linha do tempo de aprovação e audit_log (best-effort)
        try {
            const noteParts = [
                `Data de concessão alterada de ${previousDisbursementDate || "—"} para ${newDateStr}.`,
                "Documentos legais actualizados (contrato, garantias, plano inicial e termo).",
            ];
            if (reason && String(reason).trim()) {
                noteParts.push(`Motivo: ${String(reason).trim()}`);
            }
            yield (0, loanApprovalService_1.recordConcessionDateChangeEvent)({
                loanId: Number(loan.id),
                actor,
                notes: noteParts.join(" "),
            });
        }
        catch (timelineError) {
            console.error("[Alçadas] Falha ao registar alteração de data na linha do tempo:", (timelineError === null || timelineError === void 0 ? void 0 : timelineError.message) || timelineError);
        }
        try {
            yield paymentsV2Models_1.AuditLogModel.create({
                user_id: (_o = actor === null || actor === void 0 ? void 0 : actor.id) !== null && _o !== void 0 ? _o : null,
                company_id: Number(loan.companyId),
                ip: req.ip || null,
                action: "LOAN_CONCESSION_DATE_UPDATED",
                entity: "customer_loans",
                entity_id: Number(loan.id),
                before_data: {
                    disbursementDate: previousDisbursementDate,
                    dueDates: oldDueDates,
                },
                after_data: {
                    disbursementDate: newDateStr,
                    dueDates: newDueDates,
                    package_hash: (concessionPackage === null || concessionPackage === void 0 ? void 0 : concessionPackage.package_hash) || null,
                    reason: reason ? String(reason).trim() : null,
                },
            });
        }
        catch ( /* audit best-effort */_p) { /* audit best-effort */ }
        return res.status(200).json({
            success: true,
            message: `Data de concessão alterada para ${newDateStr.split("-").reverse().join("/")}. Prestações e documentos legais (contrato, garantias, plano inicial e termo) actualizados com sucesso.`,
            disbursementDate: newDateStr,
            firstDueDate: newDueDates[0] || null,
            finalDueDate: newDueDates[newDueDates.length - 1] || null,
            updatedInstallments: installments.length,
            concessionPackage: concessionPackage
                ? {
                    id: concessionPackage.id,
                    package_hash: concessionPackage.package_hash,
                    docs: Object.keys(concessionPackage.docs || {}),
                }
                : null,
        });
    }
    catch (error) {
        try {
            yield transaction.rollback();
        }
        catch ( /* already committed or rolled back */_q) { /* already committed or rolled back */ }
        console.error("Erro ao actualizar data de concessão:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Erro ao actualizar a data de concessão e os documentos legais.",
        });
    }
});
exports.updateLoanInstallmentDates = updateLoanInstallmentDates;
/**
 * GET /api/loan/:id/detail
 * DOSSIÊ DO CRÉDITO — alimenta a página de detalhe (`/loans/:id`):
 * crédito + mutuário + carteira de financiamento, pagamentos com o recibo de
 * cada um (ou sem recibo, para permitir emiti-lo), recibos emitidos e totais.
 *
 * As instalações (prestações) ficam em `GET /api/loan/amortization/:id`, que já
 * calcula mora e plano completo — aqui só se resume o essencial.
 */
const loanDetail = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ success: false, message: "Crédito inválido." });
        }
        const loan = (yield LoanModel_1.LoanModel.findByPk(id, { raw: true }));
        if (!loan) {
            return res.status(404).json({ success: false, message: "Crédito não encontrado." });
        }
        const companyId = Number(loan.companyId);
        const [cliente, carteira, pagamentos, recibos, prestacoes] = yield Promise.all([
            loan.customerId
                ? CustomerModel_1.CustomerModel.findByPk(Number(loan.customerId), { raw: true })
                : Promise.resolve(null),
            loan.walletId
                ? FinancingWalletModel_1.FinancingWalletModel.findByPk(Number(loan.walletId), { raw: true })
                : Promise.resolve(null),
            TranzactionModel_1.TranzactionModel.findAll({ where: { loanId: id }, order: [["id", "DESC"]], raw: true }),
            ReciboModel_1.ReciboModel.findAll({ where: { loanId: id }, order: [["id", "DESC"]], raw: true }),
            AmortizationLoanModel_1.AmorizationLoanModel.findAll({ where: { loanId: id }, raw: true }),
        ]);
        const reciboByTranzaction = new Map();
        (recibos || []).forEach((r) => reciboByTranzaction.set(Number(r.tranzactionId), r));
        const round2 = (value) => Math.round(value * 100) / 100;
        const metodoCache = new Map();
        const metodoLegivel = (value) => __awaiter(void 0, void 0, void 0, function* () {
            const chave = String(value !== null && value !== void 0 ? value : "");
            if (!metodoCache.has(chave)) {
                const { description } = yield (0, reciboService_1.resolvePaymentMethod)(value, companyId);
                metodoCache.set(chave, description);
            }
            return metodoCache.get(chave) || "—";
        });
        let totalPago = 0;
        let totalCapital = 0;
        let totalJuros = 0;
        let totalMora = 0;
        let totalDesconto = 0;
        const listaPagamentos = [];
        for (const tx of pagamentos || []) {
            const txStatus = String(tx.status || "CONFIRMED").toUpperCase();
            const isRev = txStatus === "REVERSED";
            const valor = round2(toNumber(tx.amount));
            const juros = round2(toNumber(tx.interestRateAmount));
            const mora = round2(toNumber(tx.mora_amount) || toNumber(tx.latePaymentInterest));
            const desconto = round2(toNumber(tx.discountAmount));
            const capital = round2(Math.max(0, valor - juros));
            const recibo = reciboByTranzaction.get(Number(tx.id));
            if (!isRev) {
                totalPago += valor;
                totalCapital += capital;
                totalJuros += juros;
                totalMora += mora;
                totalDesconto += desconto;
            }
            listaPagamentos.push({
                id: Number(tx.id),
                status: txStatus,
                reversal_reason: tx.reversal_reason || null,
                reversed_at: tx.reversed_at || null,
                accountNumber: tx.accountNumber || loan.accountNumber || null,
                bank_account_id: tx.bank_account_id || null,
                amortizationLoanId: Number(tx.amortizationLoanId) || null,
                paymentDate: tx.paymentDate || null,
                amount: valor,
                capitalAmount: capital,
                interestAmount: juros,
                lateInterestAmount: mora,
                discountAmount: desconto,
                totalAmount: round2(toNumber(tx.totalAmount) || (valor + mora - desconto)),
                reference: tx.tranzactionReference || "",
                tranzactionReference: tx.tranzactionReference || "",
                paymentMethod: tx.paymentMethod,
                paymentMethodLabel: yield metodoLegivel(tx.paymentMethod),
                staffName: tx.staffName || "",
                notes: tx.notes || null,
                receiptUrl: tx.receiptUrl || null,
                walletId: Number(tx.walletId) || null,
                recibo: recibo
                    ? {
                        id: Number(recibo.id),
                        status: recibo.status || "EMITIDO",
                        numero: recibo.numero,
                        sequencia: Number(recibo.sequencia),
                        ano: Number(recibo.ano),
                        valor_pago: round2(toNumber(recibo.valor_pago)),
                        hash_at: recibo.hash_at || null,
                        at_validation_code: recibo.at_validation_code || null,
                        pdf_url: recibo.pdf_url || null,
                        emitido_em: recibo.created_at || recibo.createdAt || null,
                    }
                    : null,
            });
        }
        // Prestações: valor em falta = valor da prestação - já pago (a tabela guarda
        // o saldo devedor acumulado em `remainingBalance`, que não serve para isto).
        const hoje = new Date();
        let saldoDevedor = 0;
        let pagas = 0;
        let pendentes = 0;
        let emAtraso = 0;
        let moraGerada = 0;
        let proximoVencimento = null;
        const penaltyParams = yield (0, lateInterestService_1.getLegacyPenaltyParams)(companyId);
        const prestacaoIds = (prestacoes || []).map((p) => Number(p.id)).filter((n) => n > 0);
        const detailPaymentsMap = yield (0, lateInterestService_1.loadInstallmentPaymentHistories)(prestacaoIds);
        const detailMoraFreeze = {
            loanStatus: Number(loan.status),
            moraFrozen: Boolean(Number(loan.moraFrozen) === 1 || loan.moraFrozen === true),
            moraFrozenMode: loan.moraFrozenMode || null,
            moraFrozenAt: loan.moraFrozenAt ? String(loan.moraFrozenAt).slice(0, 10) : null,
        };
        const plan = (0, calculateLateAmount_1.installmentPanification)(prestacoes || [], penaltyParams.forfeit, undefined, {
            maxLateDays: penaltyParams.maxLateDays,
            capPercent: penaltyParams.capPercent,
            graceDays: penaltyParams.graceDays,
            businessDaysOnly: penaltyParams.businessDaysOnly,
            paymentsByInstallment: detailPaymentsMap,
            moraFreeze: detailMoraFreeze,
        });
        (plan || []).forEach((item) => {
            const falta = Math.max(0, toNumber(item.installment) - toNumber(item.paidAmount));
            const status = Number(item.status);
            const vencimento = item.dueDate ? new Date(String(item.dueDate).slice(0, 10)) : null;
            const vencida = vencimento instanceof Date && !Number.isNaN(vencimento.getTime()) && vencimento < hoje;
            if (status === 1) {
                pagas += 1;
                return;
            }
            if (status === 2 || Number(loan.status) === 4) {
                return;
            }
            saldoDevedor += falta;
            pendentes += 1;
            moraGerada += Number(item.latePaymentInterest) || 0;
            if (vencida)
                emAtraso += 1;
            if (vencimento && !vencida) {
                const iso = String(item.dueDate).slice(0, 10);
                if (!proximoVencimento || iso < proximoVencimento)
                    proximoVencimento = iso;
            }
        });
        const ultimoPagamento = listaPagamentos.length
            ? listaPagamentos
                .map((p) => String(p.paymentDate || ""))
                .filter(Boolean)
                .sort()
                .pop() || null
            : null;
        return res.status(200).json({
            success: true,
            result: {
                credito: {
                    id: Number(loan.id),
                    companyId,
                    accountNumber: loan.accountNumber,
                    amount: round2(toNumber(loan.amount)),
                    interestRate: toNumber(loan.interestRate),
                    administrativeFee: toNumber(loan.administrativeFee),
                    numberOfInstallments: Number(loan.numberOfInstallments) || 0,
                    status: Number(loan.status),
                    dateCreated: loan.dateCreated || null,
                    disbursementDate: loan.disbursementDate || null,
                    finalDueDate: loan.finalDueDate || null,
                    creditManager: loan.creditManager || null,
                    walletId: Number(loan.walletId) || null,
                    moraFrozen: Boolean(Number(loan.moraFrozen) === 1 || loan.moraFrozen === true),
                    moraFrozenMode: loan.moraFrozenMode || null,
                    moraFrozenAt: loan.moraFrozenAt ? String(loan.moraFrozenAt).slice(0, 10) : null,
                    moraFrozenReason: loan.moraFrozenReason || null,
                    moraFrozenNote: loan.moraFrozenNote || null,
                    moraFrozenByName: loan.moraFrozenByName || null,
                    writtenOffAt: loan.writtenOffAt || null,
                    writtenOffAmount: loan.writtenOffAmount != null ? round2(toNumber(loan.writtenOffAmount)) : null,
                    writtenOffMora: loan.writtenOffMora != null ? round2(toNumber(loan.writtenOffMora)) : null,
                    writtenOffReason: loan.writtenOffReason || null,
                    writtenOffNote: loan.writtenOffNote || null,
                    writtenOffByName: loan.writtenOffByName || null,
                },
                cliente: cliente
                    ? {
                        id: Number(cliente.id),
                        accountNumber: cliente.accountNumber,
                        name: cliente.customerName || cliente.name || "",
                        nuit: cliente.customerNuit || null,
                        phone: cliente.customerPhone || null,
                        email: cliente.customerEmail || null,
                        photoUrl: cliente.passportPhotoUrl || null,
                    }
                    : null,
                carteira: carteira
                    ? {
                        id: Number(carteira.id),
                        codigo: carteira.codigo,
                        nome: carteira.nome,
                        cor_badge: carteira.cor_badge || "blue",
                        parceiro_nome: carteira.parceiro_nome || null,
                        allocated_amount: carteira.allocated_amount === null || carteira.allocated_amount === undefined
                            ? null
                            : round2(toNumber(carteira.allocated_amount)),
                    }
                    : null,
                resumo: {
                    total_pago: round2(totalPago),
                    total_capital: round2(totalCapital),
                    total_juros: round2(totalJuros),
                    total_mora: round2(totalMora),
                    total_desconto: round2(totalDesconto),
                    saldo_devedor: round2(saldoDevedor),
                    mora_gerada: round2(moraGerada),
                    prestacoes_pagas: pagas,
                    prestacoes_pendentes: pendentes,
                    prestacoes_atraso: emAtraso,
                    num_pagamentos: listaPagamentos.length,
                    pagamentos_sem_recibo: listaPagamentos.filter((p) => !p.recibo).length,
                    ultimo_pagamento: ultimoPagamento,
                    proximo_vencimento: proximoVencimento,
                },
                pagamentos: listaPagamentos,
                recibos: (recibos || []).map((r) => ({
                    id: Number(r.id),
                    numero: r.numero,
                    sequencia: Number(r.sequencia),
                    ano: Number(r.ano),
                    tranzactionId: Number(r.tranzactionId) || null,
                    valor_pago: round2(toNumber(r.valor_pago)),
                    valor_capital: round2(toNumber(r.valor_capital)),
                    valor_juros: round2(toNumber(r.valor_juros)),
                    valor_mora: round2(toNumber(r.valor_mora)),
                    metodo_pagamento_desc: r.metodo_pagamento_desc || null,
                    hash_at: r.hash_at || null,
                    at_validation_code: r.at_validation_code || null,
                    pdf_url: r.pdf_url || null,
                    emitido_em: r.created_at || r.createdAt || null,
                })),
            },
        });
    }
    catch (error) {
        console.error("[Crédito] Erro no dossiê:", (error === null || error === void 0 ? void 0 : error.message) || error);
        return res.status(500).json({
            success: false,
            message: "Não foi possível carregar os dados do crédito.",
        });
    }
});
exports.loanDetail = loanDetail;
/**
 * GET /api/loan/:id/guarantee-coverage — cobertura das garantias vs total a
 * pagar (capital + juros). Parâmetros opcionais (?amount=&interestRate=&
 * numberOfInstallments=&dueDate=) simulam o plano que será gerado na
 * aprovação; sem plano gravado, usa os valores do próprio crédito.
 * A UI usa este endpoint para avisar/bloquear a aprovação ANTES de submeter.
 */
const getLoanGuaranteeCoverage = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id } = req.params;
        const loan = yield LoanModel_1.LoanModel.findByPk(id);
        if (!loan) {
            return res.status(404).json({ success: false, message: "Crédito não encontrado." });
        }
        const query = req.query;
        const coverage = yield (0, guaranteeCoverageService_1.getGuaranteeCoverage)({
            loan,
            amount: query.amount,
            interestRate: query.interestRate,
            numberOfInstallments: query.numberOfInstallments,
            dueDate: query.dueDate,
        });
        return res.status(200).json({
            success: true,
            result: Object.assign(Object.assign({}, coverage), { message: coverage.covered ? null : (0, guaranteeCoverageService_1.guaranteeCoverageMessage)(coverage) }),
        });
    }
    catch (error) {
        console.error("Erro ao calcular cobertura de garantias:", (error === null || error === void 0 ? void 0 : error.message) || error);
        return res.status(500).json({
            success: false,
            message: "Não foi possível calcular a cobertura de garantias.",
        });
    }
});
exports.getLoanGuaranteeCoverage = getLoanGuaranteeCoverage;
// ═════════════════════════════════════════════════════════════════════════
// SPRINT 5 — ALÇADAS DE APROVAÇÃO (aprovar ≠ desembolsar)
// ═════════════════════════════════════════════════════════════════════════
const approvalErrorResponse = (res, error) => res.status((error === null || error === void 0 ? void 0 : error.http) || 500).json({
    success: false,
    error: (error === null || error === void 0 ? void 0 : error.code) || "APPROVAL_ERROR",
    message: (error === null || error === void 0 ? void 0 : error.message) || "Não foi possível processar a decisão de aprovação.",
});
/**
 * GET /api/loan/approval-rules — tabela de alçadas + resumo da autoridade do
 * utilizador autenticado para um dado valor (?amount=). A UI mostra isto antes
 * da decisão (quem aprova o quê e quantas aprovações são necessárias).
 */
const loanApprovalRules = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const actor = yield (0, requestActor_1.actorFromRequest)(req);
        const query = req.query;
        const summary = yield (0, loanApprovalService_1.describeAuthority)({
            companyId: actor.companyId,
            userRole: actor.role,
            amount: query.amount,
        });
        return res.status(200).json({ success: true, result: summary });
    }
    catch (error) {
        return approvalErrorResponse(res, error);
    }
});
exports.loanApprovalRules = loanApprovalRules;
/**
 * GET /api/loan/:id/approval-timeline — linha do tempo: quem aprovou, quando e
 * com que parecer (criação, submissão, aprovações, reprovação, desembolso).
 */
const loanApprovalTimeline = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const actor = yield (0, requestActor_1.actorFromRequest)(req);
        const loan = yield LoanModel_1.LoanModel.findByPk(req.params.id);
        if (!loan || (actor.companyId && Number(loan.getDataValue("companyId")) !== Number(actor.companyId))) {
            return res.status(404).json({ success: false, message: "Crédito não encontrado." });
        }
        const timeline = yield (0, loanApprovalService_1.getApprovalTimeline)(Number(req.params.id));
        const state = (0, loanApprovalService_1.normalizeApprovalState)(loan);
        return res.status(200).json({
            success: true,
            result: timeline,
            approvalState: state,
            approvalStateLabel: (0, loanApprovalService_1.approvalStateLabel)(state),
        });
    }
    catch (error) {
        return approvalErrorResponse(res, error);
    }
});
exports.loanApprovalTimeline = loanApprovalTimeline;
/** POST /api/loan/:id/submit — RASCUNHO → AGUARDANDO_APROVACAO. */
const submitLoanForApproval = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _r, _s, _t, _u;
    try {
        const actor = yield (0, requestActor_1.actorFromRequest)(req);
        const result = yield (0, loanApprovalService_1.submitLoanForApproval)({
            loanId: Number(req.params.id),
            actor,
            notes: (_u = (_s = (_r = req.body) === null || _r === void 0 ? void 0 : _r.notes) !== null && _s !== void 0 ? _s : (_t = req.body) === null || _t === void 0 ? void 0 : _t.parecer) !== null && _u !== void 0 ? _u : null,
        });
        return res.status(200).json({
            success: true,
            approvalState: result.state,
            message: "Pedido submetido para aprovação.",
        });
    }
    catch (error) {
        return approvalErrorResponse(res, error);
    }
});
exports.submitLoanForApproval = submitLoanForApproval;
/**
 * POST /api/loan/:id/approve — APROVAR (decisão com alçada). NÃO mexe no caixa.
 * Alçada insuficiente → 403 INSUFFICIENT_AUTHORITY ("Alçada insuficiente: ...").
 * Comitê de Crédito (> 100.000): 2 aprovações de Admins diferentes.
 */
const approveLoan = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _v, _w, _x, _y;
    try {
        const actor = yield (0, requestActor_1.actorFromRequest)(req);
        const result = yield (0, loanApprovalService_1.approveLoan)({
            loanId: Number(req.params.id),
            actor,
            notes: (_y = (_w = (_v = req.body) === null || _v === void 0 ? void 0 : _v.notes) !== null && _w !== void 0 ? _w : (_x = req.body) === null || _x === void 0 ? void 0 : _x.parecer) !== null && _y !== void 0 ? _y : null,
        });
        return res.status(200).json({
            success: true,
            approvalState: result.state,
            approvalsCount: result.approvalsCount,
            requiredApprovals: result.requiredApprovals,
            isCommittee: result.isCommittee,
            message: result.state === "APROVADO_PARCIALMENTE"
                ? `Aprovação ${result.approvalsCount} de ${result.requiredApprovals} registada — o Comitê de Crédito exige ${result.requiredApprovals} aprovações de Admins diferentes.`
                : "Crédito aprovado. Pode seguir para desembolso.",
        });
    }
    catch (error) {
        return approvalErrorResponse(res, error);
    }
});
exports.approveLoan = approveLoan;
/** POST /api/loan/:id/reject — REPROVAR (com parecer). NÃO mexe no caixa. */
const rejectLoan = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _z, _0, _1, _2, _3, _4;
    try {
        const actor = yield (0, requestActor_1.actorFromRequest)(req);
        const result = yield (0, loanApprovalService_1.rejectLoan)({
            loanId: Number(req.params.id),
            actor,
            reason: (_4 = (_2 = (_0 = (_z = req.body) === null || _z === void 0 ? void 0 : _z.reason) !== null && _0 !== void 0 ? _0 : (_1 = req.body) === null || _1 === void 0 ? void 0 : _1.notes) !== null && _2 !== void 0 ? _2 : (_3 = req.body) === null || _3 === void 0 ? void 0 : _3.parecer) !== null && _4 !== void 0 ? _4 : null,
        });
        return res.status(200).json({
            success: true,
            approvalState: result.state,
            message: "Crédito reprovado.",
        });
    }
    catch (error) {
        return approvalErrorResponse(res, error);
    }
});
exports.rejectLoan = rejectLoan;
/**
 * POST /api/loan/:id/prepare-disbursement — APROVADO → AGUARDANDO_DESEMBOLSO.
 * Marca o crédito como pronto para desembolso. NÃO mexe no caixa.
 */
const prepareLoanDisbursement = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _5, _6;
    try {
        const actor = yield (0, requestActor_1.actorFromRequest)(req);
        const result = yield (0, loanApprovalService_1.prepareLoanDisbursement)({
            loanId: Number(req.params.id),
            actor,
            notes: (_6 = (_5 = req.body) === null || _5 === void 0 ? void 0 : _5.notes) !== null && _6 !== void 0 ? _6 : null,
        });
        return res.status(200).json({
            success: true,
            approvalState: result.state,
            message: "Crédito colocado na fila de desembolso.",
        });
    }
    catch (error) {
        return approvalErrorResponse(res, error);
    }
});
exports.prepareLoanDisbursement = prepareLoanDisbursement;
