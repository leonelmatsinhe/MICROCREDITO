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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkAndLiquidateLoan = exports.checkReference = exports.getInstallmentQuote = exports.reverseTranzaction = exports.updateTranzaction = exports.addTranzaction = exports.getLoanLateInterest = exports.getCustomerTranzactions = exports.findAllPaymentsOverview = exports.findPaginatedTransactions = exports.findTransactionsByCompany = exports.findAlltranzactions = void 0;
const moment_1 = __importDefault(require("moment"));
const db_1 = require("../database/db");
const sequelize_1 = require("sequelize");
const TranzactionModel_1 = require("../database/models/TranzactionModel");
const AmortizationLoanModel_1 = require("../database/models/AmortizationLoanModel");
const LoanModel_1 = require("../database/models/LoanModel");
const CustomerModel_1 = require("../database/models/CustomerModel");
const NotificationModel_1 = require("../database/models/NotificationModel");
const UserModel_1 = require("../database/models/UserModel");
const ReciboModel_1 = require("../database/models/ReciboModel");
const SmsGatewayService_1 = require("../services/SmsGatewayService");
const money_1 = require("../utils/money");
const paymentsV2Models_1 = require("../database/models/paymentsV2Models");
const lateInterestService_1 = require("../services/lateInterestService");
const paymentAllocationHelper_1 = require("../services/paymentAllocationHelper");
const bankAccountResolver_1 = require("../services/bankAccountResolver");
const calculateLateAmount_1 = require("../utils/calculateLateAmount");
const paymentMethodMap_1 = require("../utils/paymentMethodMap");
const jwt = __importStar(require("jsonwebtoken"));
const requestActor_1 = require("../utils/requestActor");
const decodeJwt = (req) => {
    try {
        const [, token] = (req.headers.authorization || "").split(" ");
        return jwt.verify(token, process.env.APP_SECRET + "") || {};
    }
    catch (_a) {
        return {};
    }
};
const clientIpOf = (req) => {
    const fwd = req.headers["x-forwarded-for"];
    const ip = (Array.isArray(fwd) ? fwd[0] : fwd) || req.ip || "";
    const str = String(ip).split(",")[0].trim();
    return str ? str.slice(0, 60) : null;
};
/** Grava 1 linha no audit_log (append-only). Falha de auditoria nunca quebra o fluxo. */
const writeAudit = (req, action, entity, entityId, beforeData, afterData, transaction) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const decoded = decodeJwt(req);
        yield paymentsV2Models_1.AuditLogModel.create({
            user_id: decoded.id || null,
            company_id: decoded.companyId || null,
            ip: clientIpOf(req),
            action,
            entity,
            entity_id: entityId,
            before_data: beforeData !== null && beforeData !== void 0 ? beforeData : null,
            after_data: afterData !== null && afterData !== void 0 ? afterData : null,
        }, transaction ? { transaction } : undefined);
    }
    catch (auditErr) {
        console.error("[audit_log] Falha ao gravar auditoria:", (auditErr === null || auditErr === void 0 ? void 0 : auditErr.message) || auditErr);
    }
});
// ─────────────────────────────────────────────────────────────────────────────
// LEITURAS (GET) — legado mantido
// ─────────────────────────────────────────────────────────────────────────────
const findAlltranzactions = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { from, to, companyId } = req.query;
    if (!companyId) {
        return res.status(400).send({
            success: false,
            message: "companyId is required.",
        });
    }
    const whereClause = Object.assign({ companyId }, (String(req.query.includeReversed || "") === "1" ? {} : { status: { [sequelize_1.Op.ne]: "REVERSED" } }));
    if (from && to) {
        whereClause.createdAt = {
            [sequelize_1.Op.between]: [
                new Date(`${from}T00:00:00`),
                new Date(`${to}T23:59:59`),
            ],
        };
    }
    else if (from) {
        whereClause.createdAt = {
            [sequelize_1.Op.gte]: new Date(`${from}T00:00:00`),
        };
    }
    else if (to) {
        whereClause.createdAt = {
            [sequelize_1.Op.lte]: new Date(`${to}T23:59:59`),
        };
    }
    const tranzactions = yield TranzactionModel_1.TranzactionModel.findAll({
        where: whereClause,
        order: [["id", "DESC"]],
    });
    return res.status(200).send({ success: true, result: tranzactions || [] });
});
exports.findAlltranzactions = findAlltranzactions;
const findTransactionsByCompany = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { id } = req.params;
    const { from, to, limit } = req.query;
    const whereClause = Object.assign({ companyId: id }, (String(req.query.includeReversed || "") === "1" ? {} : { status: { [sequelize_1.Op.ne]: "REVERSED" } }));
    if (from && to) {
        whereClause.createdAt = {
            [sequelize_1.Op.between]: [
                new Date(`${from}T00:00:00`),
                new Date(`${to}T23:59:59`),
            ],
        };
    }
    else if (from) {
        whereClause.createdAt = {
            [sequelize_1.Op.gte]: new Date(`${from}T00:00:00`),
        };
    }
    else if (to) {
        whereClause.createdAt = {
            [sequelize_1.Op.lte]: new Date(`${to}T23:59:59`),
        };
    }
    const queryOptions = {
        where: whereClause,
        order: [["id", "DESC"]],
    };
    if (limit) {
        const parsedLimit = parseInt(limit, 10);
        if (!Number.isNaN(parsedLimit) && parsedLimit > 0) {
            queryOptions.limit = parsedLimit;
        }
    }
    const tranzactions = yield TranzactionModel_1.TranzactionModel.findAll(Object.assign({}, queryOptions));
    return tranzactions.length > 0
        ? res.status(200).send({ success: true, result: tranzactions })
        : res.status(200).send({
            success: true,
            result: [],
        });
});
exports.findTransactionsByCompany = findTransactionsByCompany;
const findPaginatedTransactions = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { id } = req.params;
        const { page = "1", limit = "15", fromDate, toDate, search, paymentMethod, creditManager, } = req.query;
        const pageNum = Math.max(1, parseInt(page));
        const limitNum = Math.max(1, Math.min(100, parseInt(limit)));
        const offset = (pageNum - 1) * limitNum;
        const whereClause = { companyId: id };
        // Filtrar por gestor de crédito (buscar loanIds do gestor)
        if (creditManager) {
            const managerLoans = yield LoanModel_1.LoanModel.findAll({
                where: {
                    companyId: id,
                    creditManager: parseInt(creditManager),
                },
                attributes: ["id"],
            });
            const managerLoanIds = managerLoans.map((l) => l.id);
            if (managerLoanIds.length === 0) {
                return res.status(200).json({
                    success: true,
                    result: [],
                    pagination: {
                        currentPage: 1,
                        totalPages: 0,
                        totalItems: 0,
                        itemsPerPage: limitNum,
                        hasNextPage: false,
                        hasPrevPage: false,
                    },
                    totals: { totalAmount: 0, totalLateInterest: 0, totalInterestRate: 0 },
                });
            }
            whereClause.loanId = { [sequelize_1.Op.in]: managerLoanIds };
        }
        if (fromDate && toDate) {
            whereClause.createdAt = {
                [sequelize_1.Op.between]: [
                    new Date(`${fromDate}T00:00:00`),
                    new Date(`${toDate}T23:59:59`),
                ],
            };
        }
        else if (fromDate) {
            whereClause.createdAt = {
                [sequelize_1.Op.gte]: new Date(`${fromDate}T00:00:00`),
            };
        }
        else if (toDate) {
            whereClause.createdAt = {
                [sequelize_1.Op.lte]: new Date(`${toDate}T23:59:59`),
            };
        }
        if (paymentMethod && paymentMethod !== "0") {
            whereClause.paymentMethod = parseInt(paymentMethod);
        }
        if (search) {
            const searchTerm = `%${search}%`;
            whereClause[sequelize_1.Op.or] = [
                { accountNumber: { [sequelize_1.Op.like]: searchTerm } },
                { tranzactionReference: { [sequelize_1.Op.like]: searchTerm } },
                { staffName: { [sequelize_1.Op.like]: searchTerm } },
                { description: { [sequelize_1.Op.like]: searchTerm } },
            ];
        }
        const { count, rows } = yield TranzactionModel_1.TranzactionModel.findAndCountAll({
            where: whereClause,
            order: [["id", "DESC"]],
            limit: limitNum,
            offset,
        });
        const totalPages = Math.ceil(count / limitNum);
        // Totais do conjunto filtrado em SQL (COALESCE para NULL→0)
        const totalsResult = yield TranzactionModel_1.TranzactionModel.findOne({
            where: whereClause,
            attributes: [
                [(0, sequelize_1.fn)("COALESCE", (0, sequelize_1.fn)("SUM", (0, sequelize_1.col)("amount")), 0), "totalAmount"],
                [(0, sequelize_1.fn)("COALESCE", (0, sequelize_1.fn)("SUM", (0, sequelize_1.col)("latePaymentInterest")), 0), "totalLateInterest"],
                [(0, sequelize_1.fn)("COALESCE", (0, sequelize_1.fn)("SUM", (0, sequelize_1.col)("interestRateAmount")), 0), "totalInterestRate"],
            ],
            raw: true,
        });
        const totals = {
            totalAmount: Number((totalsResult === null || totalsResult === void 0 ? void 0 : totalsResult.totalAmount) || 0),
            totalLateInterest: Number((totalsResult === null || totalsResult === void 0 ? void 0 : totalsResult.totalLateInterest) || 0),
            totalInterestRate: Number((totalsResult === null || totalsResult === void 0 ? void 0 : totalsResult.totalInterestRate) || 0),
        };
        return res.status(200).json({
            success: true,
            result: rows,
            pagination: {
                currentPage: pageNum,
                totalPages,
                totalItems: count,
                itemsPerPage: limitNum,
                hasNextPage: pageNum < totalPages,
                hasPrevPage: pageNum > 1,
            },
            totals,
        });
    }
    catch (error) {
        console.error("Erro ao buscar transacções paginadas:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Erro interno ao buscar transacções.",
        });
    }
});
exports.findPaginatedTransactions = findPaginatedTransactions;
const getCustomerTranzactions = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { id } = req.params;
    const tranzaction = yield TranzactionModel_1.TranzactionModel.findAll({
        where: {
            accountNumber: id,
        },
    });
    return tranzaction
        ? res.status(200).send({ success: true, result: tranzaction })
        : res.status(204).send({
            success: false,
            result: "No transactions found with the ID provided",
        });
});
exports.getCustomerTranzactions = getCustomerTranzactions;
const getLoanLateInterest = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { id } = req.params;
    const loan = yield LoanModel_1.LoanModel.findByPk(id, { attributes: ["id", "companyId", "status"] });
    if (!loan)
        return res.status(404).json({ success: false, message: "Crédito não encontrado." });
    const transactions = yield TranzactionModel_1.TranzactionModel.findAll({
        where: { loanId: id, status: "CONFIRMED" },
        attributes: ["latePaymentInterest", "paymentDate"],
        raw: true,
    });
    const lateInterestByDate = {};
    transactions.forEach((transaction) => {
        const date = String(transaction.paymentDate || "").slice(0, 10);
        lateInterestByDate[date] = Math.max(lateInterestByDate[date] || 0, Number(transaction.latePaymentInterest) || 0);
    });
    const chargedLateInterest = Object.values(lateInterestByDate).reduce((sum, interest) => sum + interest, 0);
    let totalLateInterest = chargedLateInterest;
    if (Number(loan.status) === 1) {
        // Motor V2 (company_penalty_rules) — invalidação/limitação + histórico de pagamentos
        const { forfeit, maxLateDays, capPercent, graceDays, businessDaysOnly } = yield (0, lateInterestService_1.getLegacyPenaltyParams)(Number(loan.companyId));
        const pendingInstallments = yield AmortizationLoanModel_1.AmorizationLoanModel.findAll({
            where: { loanId: id, status: { [sequelize_1.Op.ne]: 1 } },
        });
        const pendingIds = pendingInstallments.map((inst) => Number(inst.getDataValue ? inst.getDataValue("id") : inst.id));
        const paymentsByInstallment = yield (0, lateInterestService_1.loadInstallmentPaymentHistories)(pendingIds);
        const loanMoraFreeze = {
            loanStatus: Number(loan.status),
            moraFrozen: Boolean(Number(loan.moraFrozen) === 1 || loan.moraFrozen === true),
            moraFrozenMode: loan.moraFrozenMode || null,
            moraFrozenAt: loan.moraFrozenAt ? String(loan.moraFrozenAt).slice(0, 10) : null,
        };
        const calculated = (0, calculateLateAmount_1.installmentPanification)(pendingInstallments, forfeit, undefined, { maxLateDays, capPercent, graceDays, businessDaysOnly, paymentsByInstallment, moraFreeze: loanMoraFreeze });
        totalLateInterest = calculated.reduce((sum, installment) => sum + (Number(installment.latePaymentInterest) || 0), 0);
    }
    return res.status(200).json({
        success: true,
        result: {
            totalLateInterest: (0, money_1.round2)(totalLateInterest),
            chargedLateInterest: (0, money_1.round2)(chargedLateInterest),
            source: Number(loan.status) === 1 ? "pending" : "charged",
        },
    });
});
exports.getLoanLateInterest = getLoanLateInterest;
/**
 * GET /api/tranzaction/loan/reference-check?companyId&paymentMethod&reference
 * Validação async do frontend: referência já usada neste método/empresa?
 */
const checkReference = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { companyId, paymentMethod, reference } = req.query;
        if (!companyId || !paymentMethod || !reference) {
            return res.status(400).json({ success: false, message: "companyId, paymentMethod e reference são obrigatórios." });
        }
        const existing = yield TranzactionModel_1.TranzactionModel.findOne({
            where: {
                companyId: Number(companyId),
                paymentMethod: Number(paymentMethod),
                tranzactionReference: String(reference).trim(),
                status: "CONFIRMED",
            },
            attributes: ["id"],
        });
        return res.status(200).json({ success: true, result: { exists: !!existing, tranzactionId: existing ? Number(existing.getDataValue("id")) : null } });
    }
    catch (error) {
        console.error("[reference-check] Erro:", (error === null || error === void 0 ? void 0 : error.message) || error);
        return res.status(500).json({ success: false, message: "Erro ao validar a referência." });
    }
});
exports.checkReference = checkReference;
/**
 * GET /api/installments/:id/quote?payDate=YYYY-MM-DD — QUOTE OFICIAL do servidor.
 * Fonte única da verdade: o frontend deixa de calcular mora em JS.
 * Motor V2 (accruals + company_penalty_rules) com fallback de fórmula legada.
 */
const getInstallmentQuote = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    try {
        const id = parseInt(String(req.params.id), 10);
        if (!Number.isFinite(id)) {
            return res.status(400).json({ success: false, message: "id inválido." });
        }
        const payDate = String(req.query.payDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
        const installment = yield AmortizationLoanModel_1.AmorizationLoanModel.findByPk(id);
        if (!installment) {
            return res.status(404).json({ success: false, message: "Prestação não encontrada." });
        }
        const loan = yield LoanModel_1.LoanModel.findByPk(installment.getDataValue("loanId"), {
            attributes: ["companyId", "status"],
        });
        if (!loan) {
            return res.status(404).json({ success: false, message: "Crédito não encontrado." });
        }
        const companyId = Number(loan.getDataValue("companyId"));
        const loanId = Number(installment.getDataValue("loanId"));
        const installmentValue = (0, money_1.round2)((0, money_1.num)(installment.getDataValue("installment")));
        const paidAmount = (0, money_1.round2)((0, money_1.num)(installment.getDataValue("paidAmount")));
        const dueDate = String(installment.getDataValue("dueDate") || "").slice(0, 10);
        const status = Number(installment.getDataValue("status"));
        const capitalDue = (0, money_1.round2)(Math.max(0, installmentValue - paidAmount));
        const interestDue = (0, money_1.round2)((0, money_1.num)(installment.getDataValue("rateAmount")));
        const comp = yield (0, paymentAllocationHelper_1.getInstallmentRemainingComponents)(installment);
        // Mora pelo motor V2 (accruals → regra → fórmula legada)
        const late = yield (0, lateInterestService_1.getAccruedLateInterest)({
            amortizationLoanId: id,
            installmentValue,
            paidAmount,
            dueDate,
            companyId,
            referenceDate: payDate,
        });
        // Crédito a favor do cliente (overpays anteriores) — abate o total
        let customerCredit = 0;
        try {
            const [creditRows] = yield db_1.db.query(`SELECT COALESCE(SUM(remaining_amount),0) AS total FROM customer_credits
          WHERE company_id = ? AND account_number = ? AND status = 'ACTIVE'`, { replacements: [companyId, Number(installment.getDataValue("accountNumber"))] });
            customerCredit = (0, money_1.round2)((0, money_1.num)((_a = creditRows[0]) === null || _a === void 0 ? void 0 : _a.total));
        }
        catch ( /* tabela ainda não migrada */_b) { /* tabela ainda não migrada */ }
        // getAccruedLateInterest já devolve a mora líquida devida (por períodos, descontando moras pagas)
        const lateDue = (0, money_1.round2)(Math.max(0, late.amount));
        const total = (0, money_1.round2)(status === 1 ? 0 : capitalDue + lateDue);
        const netTotal = (0, money_1.round2)(Math.max(0, total - customerCredit));
        // Prestações seguintes pendentes do mesmo crédito (para pré-visualização exacta de abatimento de excesso)
        const nextInstallments = [];
        try {
            const others = yield AmortizationLoanModel_1.AmorizationLoanModel.findAll({
                where: {
                    loanId,
                    id: { [sequelize_1.Op.ne]: id },
                    status: { [sequelize_1.Op.ne]: 1 },
                },
                order: [["dueDate", "ASC"], ["id", "ASC"]],
            });
            for (const next of others) {
                const nextComp = yield (0, paymentAllocationHelper_1.getInstallmentRemainingComponents)(next);
                if (nextComp.saldoEmFalta <= 0)
                    continue;
                let nextLateDue = 0;
                if (nextComp.dueDate && payDate > nextComp.dueDate) {
                    const nl = yield (0, lateInterestService_1.getAccruedLateInterest)({
                        amortizationLoanId: nextComp.installmentId,
                        installmentValue: nextComp.installmentValue,
                        paidAmount: nextComp.paidAmount,
                        dueDate: nextComp.dueDate,
                        companyId,
                        referenceDate: payDate,
                    });
                    nextLateDue = (0, money_1.round2)(Math.max(0, nl.amount));
                }
                nextInstallments.push({
                    id: nextComp.installmentId,
                    installmentOrder: nextComp.installmentOrder,
                    dueDate: nextComp.dueDate,
                    installmentValue: nextComp.installmentValue,
                    paidAmount: nextComp.paidAmount,
                    remaining: nextComp.saldoEmFalta,
                    interestRemaining: nextComp.interestRemaining,
                    principalRemaining: nextComp.capitalRemaining,
                    lateDue: nextLateDue,
                    totalDue: (0, money_1.round2)(nextComp.saldoEmFalta + nextLateDue),
                });
            }
        }
        catch ( /* fallback sem próximas prestações */_c) { /* fallback sem próximas prestações */ }
        return res.status(200).json({
            success: true,
            result: {
                installmentId: id,
                loanId,
                installmentOrder: installment.getDataValue("installmentOrder"),
                dueDate,
                payDate,
                status,
                paid: paidAmount,
                installmentValue,
                capitalDue,
                interestDue,
                interestRemaining: status === 1 ? 0 : comp.interestRemaining,
                principalRemaining: status === 1 ? 0 : comp.capitalRemaining,
                daysLate: late.daysLate,
                lateDue,
                lateSource: late.source,
                customerCredit,
                total,
                netTotal,
                payableUntil: dueDate,
                nextInstallments,
            },
        });
    }
    catch (error) {
        console.error("[quote] Erro:", (error === null || error === void 0 ? void 0 : error.message) || error);
        return res.status(500).json({ success: false, message: "Erro ao calcular a quote." });
    }
});
exports.getInstallmentQuote = getInstallmentQuote;
/**
 * Todos os pagamentos da empresa, enriquecidos com cliente + prestação.
 * (Legado — usado pela página "Pagamentos" e exportações PDF/Excel.)
 */
const findAllPaymentsOverview = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const companyId = parseInt(String(req.params.companyId), 10);
        if (!Number.isFinite(companyId) || companyId <= 0) {
            return res.status(400).json({ success: false, message: "companyId inválido." });
        }
        const tranzactions = (yield TranzactionModel_1.TranzactionModel.findAll({
            where: { companyId },
            order: [["paymentDate", "DESC"], ["id", "DESC"]],
            raw: true,
        }));
        if (tranzactions.length === 0) {
            return res.status(200).json({ success: true, result: [] });
        }
        // Mutuários — nome e telefone por conta
        const accountNumbers = [...new Set(tranzactions.map((t) => t.accountNumber))];
        const customers = (yield CustomerModel_1.CustomerModel.findAll({
            where: { companyId, accountNumber: { [sequelize_1.Op.in]: accountNumbers } },
            attributes: ["accountNumber", "customerName", "customerPhone"],
            raw: true,
        }));
        const customerByAccount = {};
        customers.forEach((c) => {
            customerByAccount[String(c.accountNumber)] = c;
        });
        // Prestações — nº de ordem e vencimento a que cada pagamento se refere
        const amortIds = [...new Set(tranzactions.map((t) => t.amortizationLoanId).filter((v) => v != null))];
        const amortById = {};
        if (amortIds.length > 0) {
            const amortizations = (yield AmortizationLoanModel_1.AmorizationLoanModel.findAll({
                where: { id: { [sequelize_1.Op.in]: amortIds } },
                attributes: ["id", "installmentOrder", "dueDate", "installment", "paidAmount", "status"],
                raw: true,
            }));
            amortizations.forEach((a) => {
                amortById[Number(a.id)] = a;
            });
        }
        // Utilizadores que estornaram (para exibir nome em vez de ID na auditoria)
        const reversedByIds = [...new Set(tranzactions.map((t) => t.reversed_by).filter((v) => v != null))];
        const userById = {};
        if (reversedByIds.length > 0) {
            const users = (yield UserModel_1.UserModel.findAll({
                where: { id: { [sequelize_1.Op.in]: reversedByIds } },
                attributes: ["id", "name", "email"],
                raw: true,
            }));
            users.forEach((u) => {
                userById[Number(u.id)] = u.name || u.email || `Admin #${u.id}`;
            });
        }
        const displayedLateByPaymentGroup = {};
        const result = tranzactions.map((t) => {
            var _a, _b, _c, _d;
            const customer = customerByAccount[String(t.accountNumber)] || null;
            const amort = amortById[Number(t.amortizationLoanId)] || null;
            const status = String(t.status || "CONFIRMED").toUpperCase();
            const paymentDate = String(t.paymentDate || t.createdAt || "").slice(0, 10);
            const paymentGroup = `${Number(t.amortizationLoanId) || 0}:${paymentDate}`;
            const rawLateInterest = Number(t.latePaymentInterest) || 0;
            // Registos antigos repetiam a mesma mora em pagamentos parciais do mesmo dia.
            // Pagamentos estornados não consomem o agrupamento de mora dos activos.
            const displayedLateInterest = status === "REVERSED"
                ? rawLateInterest
                : rawLateInterest > 0 && !displayedLateByPaymentGroup[paymentGroup]
                    ? rawLateInterest
                    : 0;
            if (status !== "REVERSED" && displayedLateInterest > 0) {
                displayedLateByPaymentGroup[paymentGroup] = true;
            }
            const discountAmount = Number(t.discountAmount) || 0;
            const totalAmount = Number(t.totalAmount) || (Number(t.amount) || 0) + displayedLateInterest - discountAmount;
            return Object.assign(Object.assign({}, t), { status, reversedByName: t.reversed_by ? (userById[Number(t.reversed_by)] || `Admin #${t.reversed_by}`) : null, latePaymentInterest: displayedLateInterest, displayedLatePaymentInterest: displayedLateInterest, totalAmount: (0, money_1.round2)(totalAmount), customerName: (customer === null || customer === void 0 ? void 0 : customer.customerName) || `Conta ${t.accountNumber}`, customerPhone: (customer === null || customer === void 0 ? void 0 : customer.customerPhone) || "", installmentOrder: (_a = amort === null || amort === void 0 ? void 0 : amort.installmentOrder) !== null && _a !== void 0 ? _a : null, installmentDueDate: (amort === null || amort === void 0 ? void 0 : amort.dueDate) ? String(amort.dueDate).slice(0, 10) : null, installmentValue: (_b = amort === null || amort === void 0 ? void 0 : amort.installment) !== null && _b !== void 0 ? _b : null, installmentPaidAmount: (_c = amort === null || amort === void 0 ? void 0 : amort.paidAmount) !== null && _c !== void 0 ? _c : null, installmentStatus: (_d = amort === null || amort === void 0 ? void 0 : amort.status) !== null && _d !== void 0 ? _d : null });
        });
        return res.status(200).json({ success: true, result });
    }
    catch (error) {
        console.error("findAllPaymentsOverview:", (error === null || error === void 0 ? void 0 : error.message) || error);
        return res.status(500).json({ success: false, message: "Erro ao listar pagamentos." });
    }
});
exports.findAllPaymentsOverview = findAllPaymentsOverview;
// ─────────────────────────────────────────────────────────────────────────────
// PAGAMENTO INDIVIDUAL — V2 TRANSACCIONAL (lock, validações, idempotência)
// ─────────────────────────────────────────────────────────────────────────────
const addTranzaction = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _d, _e, _f;
    const body = req.body || {};
    const { companyId, accountNumber, amortizationLoanId, amount, interestRateAmount, phoneNumber, tranzactionReference, paymentMethod, description, receiptUrl, loanId: _loanIdIgnored, // loanId real vem da prestação (evita mismatch)
    paymentDate, discountApplied, notes, } = body;
    // ── 0. IDEMPOTÊNCIA — header Idempotency-Key obrigatório ──
    const idemKey = String(req.headers["idempotency-key"] || "").trim();
    if (!idemKey || idemKey.length < 8) {
        return res.status(400).json({
            success: false,
            code: "IDEMPOTENCY_KEY_REQUIRED",
            message: "Header Idempotency-Key (UUID) é obrigatório.",
        });
    }
    // ── 1. Validações de entrada (baratas, fora da transacção) ──
    if (!companyId || !accountNumber || !amortizationLoanId) {
        return res.status(400).json({
            success: false,
            message: "companyId, accountNumber e amortizationLoanId são obrigatórios.",
        });
    }
    if (!tranzactionReference || !String(tranzactionReference).trim()) {
        return res.status(400).json({
            success: false,
            code: "REFERENCE_REQUIRED",
            message: "A referência do pagamento é obrigatória.",
        });
    }
    const payDate = String(paymentDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    if (payDate > today) {
        return res.status(400).json({
            success: false,
            code: "FUTURE_DATE",
            message: "A data de pagamento não pode ser futura.",
        });
    }
    // Identidade (JWT) — received_by + auditoria
    const decoded = decodeJwt(req);
    const receivedBy = Number(decoded.id) || null;
    const clientIp = clientIpOf(req);
    // ── BLINDAGEM DE PAGAMENTOS (Alçada por Perfil) ──
    // Gestores de Crédito (userRole 3) NÃO podem registar pagamentos manuais.
    // Devem usar exclusivamente o fluxo automatizado M-Pesa Open API.
    const actor = yield (0, requestActor_1.actorFromRequest)(req);
    if (actor.role === 3) {
        return res.status(403).json({
            success: false,
            code: "GESTOR_PAYMENT_RESTRICTED",
            message: "Operação não autorizada. O Gestor de Crédito só tem permissão para iniciar pagamentos via M-Pesa Open API. Registos manuais (numerário, banco ou cheque) são da alçada exclusiva da Administração.",
        });
    }
    // ── 2. Chave de idempotência já usada? Devolve a resposta original ──
    try {
        const previous = yield paymentsV2Models_1.IdempotencyKeyModel.findOne({ where: { idem_key: idemKey } });
        if (previous) {
            const saved = previous.getDataValue("response_body");
            if (saved) {
                return res.status(Number(previous.getDataValue("response_status")) || 200).json(saved);
            }
            // Existe sem resposta = pedido em curso noutro request
            return res.status(409).json({
                success: false,
                code: "IDEMPOTENCY_KEY_REUSED",
                message: "Pedido em processamento com a mesma Idempotency-Key — aguarde.",
            });
        }
        yield paymentsV2Models_1.IdempotencyKeyModel.create({
            idem_key: idemKey,
            company_id: Number(companyId),
            user_id: receivedBy,
            endpoint: "POST /api/tranzaction",
        });
    }
    catch (err) {
        // Corrida: outro request criou a chave primeiro → devolve a resposta dele
        if (String(err === null || err === void 0 ? void 0 : err.name).includes("UniqueConstraint") || String((_d = err === null || err === void 0 ? void 0 : err.original) === null || _d === void 0 ? void 0 : _d.code) === "ER_DUP_ENTRY") {
            const previous = yield paymentsV2Models_1.IdempotencyKeyModel.findOne({ where: { idem_key: idemKey } });
            const saved = (_e = previous === null || previous === void 0 ? void 0 : previous.getDataValue) === null || _e === void 0 ? void 0 : _e.call(previous, "response_body");
            if (saved) {
                return res.status(Number(previous.getDataValue("response_status")) || 200).json(saved);
            }
            return res.status(409).json({
                success: false,
                code: "IDEMPOTENCY_KEY_REUSED",
                message: "Pedido em processamento com a mesma Idempotency-Key — aguarde.",
            });
        }
        // Tabela indisponível → segue o fluxo normal (fallback legado)
        console.error("[idempotency] tabela indisponível, seguindo sem idempotência:", err === null || err === void 0 ? void 0 : err.message);
    }
    try {
        const result = yield db_1.db.transaction((t) => __awaiter(void 0, void 0, void 0, function* () {
            var _h;
            // ── 3. Prestação COM LOCK (2 caixas, mesma prestação → serializado) ──
            const installment = yield AmortizationLoanModel_1.AmorizationLoanModel.findByPk(Number(amortizationLoanId), {
                lock: t.LOCK.UPDATE,
                transaction: t,
            });
            if (!installment) {
                throw { http: 404, payload: { success: false, message: "Prestação não encontrada." } };
            }
            if (Number(installment.getDataValue("status")) === 1) {
                throw {
                    http: 409,
                    payload: {
                        success: false,
                        code: "ALREADY_PAID",
                        message: "Esta prestação já está totalmente paga.",
                    },
                };
            }
            const loan = yield LoanModel_1.LoanModel.findByPk(installment.getDataValue("loanId"), {
                attributes: ["id", "companyId", "walletId", "status", "customerId"],
                transaction: t,
            });
            if (!loan) {
                throw { http: 404, payload: { success: false, message: "Crédito não encontrado." } };
            }
            const realLoanId = Number(loan.getDataValue("id"));
            const loanCompanyId = Number(loan.getDataValue("companyId"));
            const customerId = Number(installment.getDataValue("customerId")) ||
                Number(loan.getDataValue("customerId")) ||
                Number(body.customerId) ||
                0;
            const walletId = Number(installment.getDataValue("walletId")) || Number(loan.getDataValue("walletId")) || null;
            // ── CONTA DE DESTINO (accounts.id, purpose REEMBOLSO/MISTO/caixa) ──
            // Prioridade: body → caixa aberto do utilizador → 1.ª conta CAIXA_FISICO
            // da empresa (com warning em audit_log). Sem conta válida → 400.
            const { CashRegisterModel } = yield Promise.resolve().then(() => __importStar(require("../database/models/CashRegisterModel")));
            let bankAccountId = Number(body.bank_account_id) || Number(body.bankAccountId) || 0;
            if (!bankAccountId) {
                const openRegister = yield CashRegisterModel.findOne({
                    where: { companyId: loanCompanyId, userId: receivedBy || 0, status: "ABERTO" },
                    order: [["id", "DESC"]],
                    transaction: t,
                });
                bankAccountId = Number(openRegister === null || openRegister === void 0 ? void 0 : openRegister.getDataValue("bank_account_id")) || 0;
            }
            if (!bankAccountId) {
                const cashAccount = yield (0, bankAccountResolver_1.getFirstCashAccount)(loanCompanyId);
                bankAccountId = Number(cashAccount === null || cashAccount === void 0 ? void 0 : cashAccount.id) || 0;
                if (bankAccountId) {
                    console.warn(`[addTranzaction] bank_account_id derivado por FALLBACK (caixa físico #${bankAccountId}) — sem conta no pedido nem no caixa`);
                }
            }
            const destAccount = yield (0, bankAccountResolver_1.validateReembolsoAccount)(bankAccountId, loanCompanyId);
            if (!destAccount) {
                throw { http: 400, payload: { success: false, code: "INVALID_BANK_ACCOUNT", message: "Conta de destino inválida." } };
            }
            // ── 4. MORA recalculada NO SERVIDOR (motor V2 → fallback legado) ──
            const installmentValue = (0, money_1.round2)((0, money_1.num)(installment.getDataValue("installment")));
            const previousPaid = (0, money_1.round2)((0, money_1.num)(installment.getDataValue("paidAmount")));
            const dueDate = String(installment.getDataValue("dueDate") || "").slice(0, 10);
            const late = yield (0, lateInterestService_1.getAccruedLateInterest)({
                amortizationLoanId: Number(amortizationLoanId),
                installmentValue,
                paidAmount: previousPaid,
                dueDate,
                companyId: loanCompanyId,
                referenceDate: payDate,
                transaction: t,
            });
            const latePaymentInterest = (0, money_1.round2)(Math.max(0, late.amount));
            // ── 5. VALIDAÇÃO SERVER-SIDE DO VALOR (não confiar no frontend) ──
            const saldoEmFalta = (0, money_1.round2)(installmentValue - previousPaid);
            const totalDue = (0, money_1.round2)(saldoEmFalta + latePaymentInterest);
            const payAmount = (0, money_1.round2)((0, money_1.num)(amount));
            if (payAmount <= 0) {
                throw {
                    http: 400,
                    payload: { success: false, code: "INVALID_AMOUNT", message: "O valor a pagar deve ser maior que zero." },
                };
            }
            const acceptOverpay = !!body.acceptOverpay;
            if (payAmount > totalDue && !acceptOverpay) {
                throw {
                    http: 400,
                    payload: {
                        success: false,
                        code: "OVERPAY_NOT_ALLOWED",
                        message: `Valor acima do devido (total a pagar ${totalDue.toFixed(2)} MZN). Ajuste o valor ou confirme o excesso.`,
                        details: { totalDue, sent: payAmount },
                    },
                };
            }
            const overpayAmount = (0, money_1.round2)(Math.max(0, payAmount - totalDue));
            const appliedAmount = (0, money_1.round2)(payAmount - overpayAmount);
            // ── 6. Desconto (perdão manual) — marca prestação como paga ──
            const discountAmount = discountApplied
                ? (0, money_1.round2)(Math.max(0, (0, money_1.subMoney)(saldoEmFalta, Math.max(0, (0, money_1.subMoney)(payAmount, latePaymentInterest)))))
                : 0;
            // ── 7. Referência única por empresa+método (409 DUPLICATE_REFERENCE) ──
            const refNormalized = String(tranzactionReference).trim();
            const duplicate = yield TranzactionModel_1.TranzactionModel.findOne({
                where: {
                    companyId: loanCompanyId,
                    paymentMethod: Number(paymentMethod) || 0,
                    tranzactionReference: refNormalized,
                    status: "CONFIRMED",
                },
                transaction: t,
            });
            if (duplicate) {
                throw {
                    http: 409,
                    payload: {
                        success: false,
                        code: "DUPLICATE_REFERENCE",
                        message: `A referência "${refNormalized}" já foi usada neste método de pagamento.`,
                    },
                };
            }
            // ── 8. Decomposição exacta na prestação principal + cascata de excesso ──
            // Antes de gravar a transacção, apuramos quanto de Mora, Juros e Capital é
            // efectivamente abatido na prestação alvo e (se houver excesso autorizado)
            // nas prestações seguintes do mesmo crédito ordenadas por vencimento (dueDate ASC).
            const primarySlice = yield (0, paymentAllocationHelper_1.computeInstallmentSlice)({
                installment,
                availablePool: appliedAmount,
                lateDue: latePaymentInterest,
                forceFullByDiscount: !!discountApplied,
                transaction: t,
            });
            const isFullPayment = primarySlice.isFull;
            const newStatus = primarySlice.newStatus;
            const finalPaidAmount = primarySlice.finalPaidAmount;
            const debtAmount = primarySlice.remainingAfter;
            const allAllocationRows = primarySlice.allocations.map((a) => ({
                amortization_loan_id: Number(amortizationLoanId),
                component: a.component,
                amount: a.amount,
            }));
            const breakdownItems = [
                {
                    amortization_loan_id: primarySlice.installmentId,
                    ordem: primarySlice.installmentOrder,
                    vencimento: primarySlice.dueDate || null,
                    tipo: "PRESTACAO_ACTUAL",
                    valor_prestacao: primarySlice.installmentValue,
                    valor_abatido: primarySlice.applied,
                    capital: primarySlice.capitalSlice,
                    juros: primarySlice.interestSlice,
                    mora: primarySlice.lateSlice,
                    saldo_antes: primarySlice.saldoAntes,
                    saldo_apos: primarySlice.remainingAfter,
                    estado_apos: primarySlice.isFull ? "LIQUIDADA" : "PARCIAL",
                },
            ];
            let totalCapitalAllocated = primarySlice.capitalSlice;
            let totalInterestAllocated = primarySlice.interestSlice;
            let totalLateAllocated = primarySlice.lateSlice;
            const { DebtModel } = yield Promise.resolve().then(() => __importStar(require("../database/models/DebtModel")));
            let remainingOverpay = overpayAmount;
            const overpayAllocations = [];
            const nextInstallmentUpdates = [];
            if (remainingOverpay > 0 && acceptOverpay) {
                const pendingInstallments = yield AmortizationLoanModel_1.AmorizationLoanModel.findAll({
                    where: {
                        loanId: installment.getDataValue("loanId"),
                        id: { [sequelize_1.Op.ne]: Number(amortizationLoanId) },
                        status: { [sequelize_1.Op.ne]: 1 }, // ainda não totalmente paga
                    },
                    order: [["dueDate", "ASC"], ["id", "ASC"]],
                    transaction: t,
                    lock: t.LOCK.UPDATE,
                });
                for (const next of pendingInstallments) {
                    if (remainingOverpay <= 0)
                        break;
                    const nextId = Number(next.getDataValue("id"));
                    const nextDueDate = String(next.getDataValue("dueDate") || "").slice(0, 10);
                    let nextLateDue = 0;
                    if (nextDueDate && payDate > nextDueDate) {
                        const nl = yield (0, lateInterestService_1.getAccruedLateInterest)({
                            amortizationLoanId: nextId,
                            installmentValue: (0, money_1.round2)((0, money_1.num)(next.getDataValue("installment"))),
                            paidAmount: (0, money_1.round2)((0, money_1.num)(next.getDataValue("paidAmount"))),
                            dueDate: nextDueDate,
                            companyId: loanCompanyId,
                            referenceDate: payDate,
                            transaction: t,
                        });
                        nextLateDue = (0, money_1.round2)(Math.max(0, nl.amount));
                    }
                    const nextSlice = yield (0, paymentAllocationHelper_1.computeInstallmentSlice)({
                        installment: next,
                        availablePool: remainingOverpay,
                        lateDue: nextLateDue,
                        transaction: t,
                    });
                    if (nextSlice.applied <= 0)
                        continue;
                    for (const a of nextSlice.allocations) {
                        allAllocationRows.push({
                            amortization_loan_id: nextId,
                            component: a.component,
                            amount: a.amount,
                        });
                    }
                    totalCapitalAllocated = (0, money_1.round2)(totalCapitalAllocated + nextSlice.capitalSlice);
                    totalInterestAllocated = (0, money_1.round2)(totalInterestAllocated + nextSlice.interestSlice);
                    totalLateAllocated = (0, money_1.round2)(totalLateAllocated + nextSlice.lateSlice);
                    nextInstallmentUpdates.push({
                        id: nextId,
                        status: nextSlice.newStatus,
                        paidAmount: nextSlice.finalPaidAmount,
                        remainingBalance: nextSlice.remainingAfter,
                        lateSlice: nextSlice.lateSlice,
                        prevMoraAmount: (0, money_1.round2)((0, money_1.num)(next.getDataValue("mora_amount"))),
                        moraDays: nextDueDate ? Math.max(0, (0, moment_1.default)(payDate).diff((0, moment_1.default)(nextDueDate), "days")) : 0,
                        fullyPaid: nextSlice.isFull,
                        customerId: Number(next.getDataValue("customerId")) || customerId,
                    });
                    overpayAllocations.push({
                        amortizationLoanId: nextId,
                        installmentOrder: nextSlice.installmentOrder,
                        dueDate: nextSlice.dueDate,
                        amount: nextSlice.applied,
                        capital: nextSlice.capitalSlice,
                        interest: nextSlice.interestSlice,
                        lateInterest: nextSlice.lateSlice,
                        remainingAfter: nextSlice.remainingAfter,
                        fullyPaid: nextSlice.isFull,
                    });
                    breakdownItems.push({
                        amortization_loan_id: nextId,
                        ordem: nextSlice.installmentOrder,
                        vencimento: nextSlice.dueDate || null,
                        tipo: "ABATIMENTO_SEGUINTE",
                        valor_prestacao: nextSlice.installmentValue,
                        valor_abatido: nextSlice.applied,
                        capital: nextSlice.capitalSlice,
                        juros: nextSlice.interestSlice,
                        mora: nextSlice.lateSlice,
                        saldo_antes: nextSlice.saldoAntes,
                        saldo_apos: nextSlice.remainingAfter,
                        estado_apos: nextSlice.isFull ? "LIQUIDADA" : "PARCIAL",
                    });
                    remainingOverpay = (0, money_1.round2)(Math.max(0, (0, money_1.subMoney)(remainingOverpay, nextSlice.applied)));
                }
            }
            const defaultDesc = overpayAllocations.length > 0
                ? `Pagamento prestação ${primarySlice.installmentOrder} (+ abatimento ${overpayAllocations.map((o) => o.installmentOrder).join(", ")})`
                : `Pagamento prestação ${installment.getDataValue("installmentOrder")}`;
            // ── 9. CRIA A TRANSAÇÃO COM O VALOR TOTAL EFECTIVAMENTE RECEBIDO (payAmount) ──
            const tranzaction = yield TranzactionModel_1.TranzactionModel.create({
                companyId: loanCompanyId,
                accountNumber: Number(accountNumber),
                customerId: customerId || installment.getDataValue("customerId"),
                amortizationLoanId: Number(amortizationLoanId),
                amount: payAmount,
                totalAmount: payAmount,
                latePaymentInterest: totalLateAllocated,
                interestRateAmount: totalInterestAllocated,
                phoneNumber: String(phoneNumber || ""),
                tranzactionReference: refNormalized,
                paymentMethod: Number(paymentMethod) || 0,
                description: String(description || defaultDesc),
                receiptUrl: String(receiptUrl || ""),
                staffName: String(body.staffName || "—"),
                received_by: receivedBy,
                received_ip: clientIp,
                idem_key: idemKey,
                status: "CONFIRMED",
                bank_account_id: bankAccountId,
                loanId: realLoanId,
                paymentDate: payDate,
                notes: notes || null,
                discountApplied: !!discountApplied,
                discountAmount,
                walletId: walletId || null,
                mora_amount: totalLateAllocated,
            }, { transaction: t });
            const tranzactionId = Number(tranzaction.getDataValue("id"));
            // ── 10. ALOCAÇÃO COMPLETA (prestação principal + prestações seguintes) → payment_allocations ──
            if (allAllocationRows.length > 0) {
                yield paymentsV2Models_1.PaymentAllocationModel.bulkCreate(allAllocationRows.map((a) => ({
                    payment_id: tranzactionId,
                    amortization_loan_id: a.amortization_loan_id,
                    component: a.component,
                    amount: a.amount,
                })), { transaction: t });
            }
            // ── 10.b SALDO DA CONTA DE DESTINO — CREDITA O VALOR TOTAL RECEBIDO (payAmount) ──
            const { creditAccountInTransaction } = yield Promise.resolve().then(() => __importStar(require("../services/treasuryService")));
            yield creditAccountInTransaction({
                companyId: loanCompanyId,
                accountId: bankAccountId,
                amount: payAmount,
                description: `Reembolso de prestação — conta ${accountNumber}`,
                userId: receivedBy,
                cashRegisterId: Number((_h = req.cashRegister) === null || _h === void 0 ? void 0 : _h.id) || null,
                referenceType: "tranzactions",
                referenceId: tranzactionId,
                transaction: t,
            });
            yield paymentsV2Models_1.AuditLogModel.create({
                user_id: receivedBy,
                company_id: loanCompanyId,
                ip: clientIp,
                action: "BANK_ACCOUNT_CREDIT",
                entity: "accounts",
                entity_id: bankAccountId,
                before_data: null,
                after_data: { tranzactionId, amount: payAmount },
            }, { transaction: t });
            // ── 11. Persiste abatimentos nas prestações seguintes + eventual crédito a favor ──
            for (const nextUpd of nextInstallmentUpdates) {
                yield AmortizationLoanModel_1.AmorizationLoanModel.update(Object.assign({ status: nextUpd.status, paidAmount: nextUpd.paidAmount, remainingBalance: nextUpd.fullyPaid ? 0 : nextUpd.remainingBalance }, (nextUpd.lateSlice > 0
                    ? {
                        mora_amount: (0, money_1.round2)(nextUpd.prevMoraAmount + nextUpd.lateSlice),
                        mora_days: nextUpd.moraDays,
                    }
                    : {})), { where: { id: nextUpd.id }, transaction: t });
                if (nextUpd.fullyPaid) {
                    yield DebtModel.destroy({ where: { amortisationId: nextUpd.id }, transaction: t });
                }
                else {
                    const nextDebt = yield DebtModel.findOne({
                        where: { amortisationId: nextUpd.id },
                        transaction: t,
                    });
                    if (nextDebt) {
                        yield DebtModel.update({ debtAmount: nextUpd.remainingBalance }, { where: { id: nextDebt.getDataValue("id") }, transaction: t });
                    }
                    else {
                        yield DebtModel.create({
                            companyId: loanCompanyId,
                            customerId: tranzaction.getDataValue("customerId") || nextUpd.customerId,
                            accountNumber: String(accountNumber),
                            loanId: realLoanId,
                            amortisationId: nextUpd.id,
                            debtAmount: nextUpd.remainingBalance,
                            updatedBy: String(body.staffName || ""),
                            dateInserted: payDate,
                        }, { transaction: t });
                    }
                }
            }
            // Sobra sem prestação seguinte onde abater → crédito a favor do cliente.
            if (remainingOverpay > 0 && acceptOverpay) {
                yield paymentsV2Models_1.CustomerCreditModel.create({
                    company_id: loanCompanyId,
                    customer_id: Number(installment.getDataValue("customerId")),
                    account_number: Number(accountNumber),
                    amount: remainingOverpay,
                    remaining_amount: remainingOverpay,
                    source_payment_id: tranzactionId,
                    status: "ACTIVE",
                }, { transaction: t });
            }
            // ── 12. Actualiza a prestação principal (mesma transacção) ──
            yield AmortizationLoanModel_1.AmorizationLoanModel.update(Object.assign({ status: newStatus, paidAmount: finalPaidAmount, remainingBalance: isFullPayment ? 0 : debtAmount }, (primarySlice.lateSlice > 0
                ? {
                    mora_amount: (0, money_1.round2)((0, money_1.num)(installment.getDataValue("mora_amount")) + primarySlice.lateSlice),
                    mora_days: Math.max(0, (0, moment_1.default)(payDate).diff((0, moment_1.default)(dueDate), "days")),
                }
                : {})), { where: { id: Number(amortizationLoanId) }, transaction: t });
            // ── 13. Dívida parcial da prestação principal — mesma transacção ──
            if (!isFullPayment) {
                const existingDebt = yield DebtModel.findOne({
                    where: { amortisationId: Number(amortizationLoanId) },
                    transaction: t,
                });
                if (existingDebt) {
                    yield DebtModel.update({ debtAmount }, { where: { id: existingDebt.getDataValue("id") }, transaction: t });
                }
                else {
                    yield DebtModel.create({
                        companyId: loanCompanyId,
                        customerId: tranzaction.getDataValue("customerId") || installment.getDataValue("customerId"),
                        accountNumber: String(accountNumber),
                        loanId: realLoanId,
                        amortisationId: Number(amortizationLoanId),
                        debtAmount,
                        updatedBy: String(body.staffName || ""),
                        dateInserted: payDate,
                    }, { transaction: t });
                }
            }
            else {
                yield DebtModel.destroy({ where: { amortisationId: Number(amortizationLoanId) }, transaction: t });
            }
            // ── 14. Auditoria (append-only, dentro da transacção) ──
            yield paymentsV2Models_1.AuditLogModel.create({
                user_id: receivedBy,
                company_id: loanCompanyId,
                ip: clientIp,
                action: "PAYMENT_CREATE",
                entity: "tranzactions",
                entity_id: tranzactionId,
                before_data: { paidAmount: previousPaid, status: Number(installment.getDataValue("status")) },
                after_data: {
                    paidAmount: finalPaidAmount,
                    status: newStatus,
                    totalPaid: payAmount,
                    amount: appliedAmount,
                    capital: totalCapitalAllocated,
                    interest: totalInterestAllocated,
                    latePaymentInterest: totalLateAllocated,
                    overpayAmount,
                    overpayAppliedToNextInstallments: overpayAllocations,
                    overpayAsCredit: remainingOverpay,
                    breakdown: breakdownItems,
                    reference: refNormalized,
                },
            }, { transaction: t });
            // ── 15. RECIBO LEGAL — DENTRO da transacção (REGRA DE OURO AT) ──
            // Valor no recibo TAXATIVAMENTE igual a payAmount + discriminação congelada.
            const { emitReciboInTransaction } = yield Promise.resolve().then(() => __importStar(require("../services/reciboService")));
            const reciboEmitido = yield emitReciboInTransaction({
                tranzactionId,
                companyId: loanCompanyId,
                createdBy: receivedBy,
                ip: clientIp,
                alocacaoDetalhe: {
                    valor_digitado: payAmount,
                    itens: breakdownItems,
                    credito_cliente: remainingOverpay,
                },
                transaction: t,
            });
            return {
                tranzactionId,
                totalPaid: payAmount,
                appliedAmount,
                totalCapitalAllocated,
                totalInterestAllocated,
                latePaymentInterest: totalLateAllocated,
                overpayAmount,
                overpayAppliedToNextInstallments: overpayAllocations,
                overpayAsCredit: remainingOverpay,
                breakdown: breakdownItems,
                walletId,
                realLoanId,
                bankAccountId,
                destAccountName: destAccount.name,
                recibo: reciboEmitido,
            };
        }));
        // ── PÓS-COMMIT (best-effort — falha NÃO desfaz o pagamento) ──
        // Caixa: movimento único REEMBOLSO com o total efectivamente recebido (result.totalPaid === payAmount).
        try {
            const { recordPayment } = yield Promise.resolve().then(() => __importStar(require("../services/cashRegisterService")));
            const openRegister = req.cashRegister;
            if (openRegister) {
                yield recordPayment({
                    companyId: Number(companyId),
                    userId: receivedBy || undefined,
                    loanId: result.realLoanId,
                    amortizationLoanId: Number(amortizationLoanId),
                    tranzactionId: result.tranzactionId,
                    customerId: null,
                    amount: result.totalPaid,
                    lateInterest: 0,
                    adminFee: 0,
                    accountNumber,
                    paymentMethod: (0, paymentMethodMap_1.methodToTreasury)(body.paymentMethod),
                    bankAccountId: result.bankAccountId,
                    skipAccountLedger: true,
                });
            }
        }
        catch (cashError) {
            console.error("[CAIXA] Falha ao registar pagamento no caixa (pagamento mantido):", (cashError === null || cashError === void 0 ? void 0 : cashError.message) || cashError);
        }
        // ── RAZÃO CONTABILÍSTICO (Partidas Dobradas): Débito Tesouraria / Crédito Carteira e Juros ──
        try {
            const { recordRepaymentLedger } = yield Promise.resolve().then(() => __importStar(require("../services/generalLedgerService")));
            const totalAmount = (0, money_1.round2)(Number(result.totalPaid || 0));
            const late = (0, money_1.round2)(Number(result.latePaymentInterest || 0));
            const interest = (0, money_1.round2)(Number(result.totalInterestAllocated || 0));
            const capitalAndCredit = (0, money_1.round2)(Math.max(0, totalAmount - late - interest));
            yield recordRepaymentLedger({
                companyId: Number(companyId),
                tranzactionId: result.tranzactionId,
                loanId: result.realLoanId,
                capital: capitalAndCredit,
                interest,
                lateInterest: late,
                paymentMethod: (0, paymentMethodMap_1.methodToTreasury)(body.paymentMethod),
                bankAccountId: result.bankAccountId,
                userId: receivedBy || undefined,
            });
        }
        catch (ledgerError) {
            console.error("[GeneralLedger] Falha ao lançar partidas dobradas de reembolso:", (ledgerError === null || ledgerError === void 0 ? void 0 : ledgerError.message) || ledgerError);
        }
        // Recibo já foi emitido DENTRO da transacção (passo 15) — aqui é apenas
        // propagado na resposta. (Fallback pós-commit mantido só para recibos
        // legados que porventura não tenham PDF: nunca toca em pagamentos novos.)
        let recibo = result.recibo || null;
        if (!(recibo === null || recibo === void 0 ? void 0 : recibo.pdf_url)) {
            try {
                const { generateReciboForTranzaction } = yield Promise.resolve().then(() => __importStar(require("../services/reciboService")));
                recibo = yield generateReciboForTranzaction({
                    tranzactionId: result.tranzactionId,
                    companyId: Number(companyId),
                    createdBy: receivedBy,
                });
            }
            catch (reciboError) {
                console.error("[Recibo] Falha ao completar o recibo do pagamento:", (reciboError === null || reciboError === void 0 ? void 0 : reciboError.message) || reciboError);
            }
        }
        // Notificação ao cliente
        try {
            const customer = yield CustomerModel_1.CustomerModel.findOne({ where: { accountNumber } });
            if (customer && companyId) {
                const extraApplied = result.overpayAppliedToNextInstallments || [];
                const extraMsg = extraApplied.length > 0
                    ? ` Inclui abatimento na(s) prestação(ões) ${extraApplied.map((e) => e.installmentOrder).join(", ")}.`
                    : "";
                yield NotificationModel_1.NotificationModel.create({
                    companyId,
                    recipientType: "customer",
                    recipientId: customer.id,
                    title: "Pagamento confirmado",
                    message: `O seu pagamento de ${Number(result.totalPaid).toLocaleString("pt-MZ", { minimumFractionDigits: 2 })} MZN foi registado com sucesso.${extraMsg}`,
                    type: "payment_received",
                    referenceId: result.tranzactionId,
                    isRead: false,
                });
            }
        }
        catch (err) {
            console.error("Erro ao criar notificação de pagamento:", err);
        }
        // Liquidação do crédito
        try {
            yield checkAndLiquidateLoan(result.realLoanId, Number(companyId), Number(accountNumber));
        }
        catch (err) {
            console.error("Erro ao verificar liquidação do crédito:", err);
        }
        // SMS
        try {
            yield (0, SmsGatewayService_1.enqueuePaymentSms)({
                companyId: Number(companyId),
                transactionId: result.tranzactionId,
                loanId: result.realLoanId,
                amortizationLoanId: Number(amortizationLoanId),
                accountNumber,
                paidAmount: result.totalPaid,
                latePaymentInterest: result.latePaymentInterest,
                paymentDate: payDate,
                reference: String(tranzactionReference),
                reciboNumeros: (recibo === null || recibo === void 0 ? void 0 : recibo.numero) ? [String(recibo.numero)] : null,
            });
        }
        catch (smsError) {
            console.error("Erro ao enfileirar SMS de pagamento:", smsError);
        }
        const responseBody = {
            success: true,
            message: "Payment updated successfully.",
            walletId: result.walletId || null,
            tranzactionId: result.tranzactionId,
            bank_account_id: result.bankAccountId,
            destination: result.destAccountName,
            allocation: {
                totalPaid: result.totalPaid,
                applied: result.appliedAmount,
                capital: result.totalCapitalAllocated,
                interest: result.totalInterestAllocated,
                lateInterest: result.latePaymentInterest,
                overpay: result.overpayAmount,
                overpayAppliedToNextInstallments: result.overpayAppliedToNextInstallments || [],
                overpayAsCredit: result.overpayAsCredit || 0,
                breakdown: result.breakdown || [],
            },
            recibo: recibo ? { id: Number(recibo.id), numero: recibo.numero, hash: recibo.hash || null, pdf_url: `/api/recibos/${Number(recibo.id)}/pdf`, pdf_path: recibo.pdf_url || null, qr_url: recibo.qr_url || null, valor_pago: result.totalPaid, alocacao_detalhe: { valor_digitado: result.totalPaid, itens: result.breakdown || [], credito_cliente: result.overpayAsCredit || 0 } } : null,
        };
        // Guarda a resposta para idempotência (retries devolvem isto)
        try {
            yield paymentsV2Models_1.IdempotencyKeyModel.update({ response_status: 201, response_body: responseBody }, { where: { idem_key: idemKey } });
        }
        catch ( /* best-effort */_g) { /* best-effort */ }
        return res.status(201).send(responseBody);
    }
    catch (error) {
        // Erros de negócio lançados como { http, payload }
        if ((error === null || error === void 0 ? void 0 : error.http) && (error === null || error === void 0 ? void 0 : error.payload)) {
            return res.status(error.http).json(error.payload);
        }
        // Corrida no índice único de referência (2 pedidos simultâneos)
        if (String(error === null || error === void 0 ? void 0 : error.name).includes("UniqueConstraint") || String((_f = error === null || error === void 0 ? void 0 : error.original) === null || _f === void 0 ? void 0 : _f.code) === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                code: "DUPLICATE_REFERENCE",
                message: "Referência de pagamento duplicada (ou chave de idempotência em uso).",
            });
        }
        console.error("[addTranzaction] Erro:", (error === null || error === void 0 ? void 0 : error.message) || error);
        return res.status(500).send({ success: false, message: "There was an error in the payment." });
    }
});
exports.addTranzaction = addTranzaction;
// ─────────────────────────────────────────────────────────────────────────────
// ESTORNO FORMAL — ADMIN da empresa (userRole 1) ou SuperAdmin (userRole 0);
// motivo obrigatório; reversão atómica de prestações (incl. overpay), crédito,
// recibo AT, extrato bancário, caixa diário e partidas dobradas.
// ─────────────────────────────────────────────────────────────────────────────
const reverseTranzaction = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _j, _k;
    // O JWT só carrega `id`; resolve-se o actor completo na BD (role, companyId, name).
    const actor = yield (0, requestActor_1.actorFromRequest)(req);
    if (!actor.id) {
        return res.status(401).json({
            success: false,
            code: "UNAUTHORIZED",
            message: "Sessão inválida. Volte a iniciar sessão.",
        });
    }
    const userRole = actor.role !== null ? Number(actor.role) : -1;
    // Permite SuperAdmin (0), Administrador (1) e Gestor Principal/Admin (2) — alinhado com middleware isAdmin
    if (![0, 1, 2].includes(userRole)) {
        return res.status(403).json({
            success: false,
            code: "FORBIDDEN",
            message: "Apenas Administradores podem estornar pagamentos.",
        });
    }
    const { id } = req.params;
    const reason = String(((_j = req.body) === null || _j === void 0 ? void 0 : _j.reason) || "").trim();
    const notifyCustomer = Boolean((_k = req.body) === null || _k === void 0 ? void 0 : _k.notifyCustomer);
    if (reason.length < 10) {
        return res.status(400).json({
            success: false,
            code: "REASON_REQUIRED",
            message: "Motivo obrigatório (mínimo 10 caracteres).",
        });
    }
    try {
        const result = yield db_1.db.transaction((t) => __awaiter(void 0, void 0, void 0, function* () {
            // 1. Transacção com lock exclusivo
            const tranzaction = yield TranzactionModel_1.TranzactionModel.findByPk(Number(id), {
                lock: t.LOCK.UPDATE,
                transaction: t,
            });
            if (!tranzaction) {
                throw { http: 404, payload: { success: false, message: "Pagamento não encontrado." } };
            }
            const txCompanyId = Number(tranzaction.getDataValue("companyId"));
            // Isolamento multi-empresa: Admin/Gestor Principal só pode estornar pagamentos da sua própria empresa
            if (userRole !== 0 && actor.companyId && Number(actor.companyId) !== txCompanyId) {
                throw {
                    http: 403,
                    payload: { success: false, code: "FORBIDDEN_TENANT", message: "Sem permissão para estornar pagamentos de outra instituição." },
                };
            }
            if (String(tranzaction.getDataValue("status") || "CONFIRMED").toUpperCase() === "REVERSED") {
                throw {
                    http: 409,
                    payload: { success: false, code: "ALREADY_REVERSED", message: "Este pagamento já foi estornado anteriormente." },
                };
            }
            // 2. Guarda: pagamento pertencente a uma renovação de contrato já concluída
            try {
                const { LoanRenewalModel } = yield Promise.resolve().then(() => __importStar(require("../database/models/LoanRenewalModel")));
                const linkedRenewal = yield LoanRenewalModel.findOne({
                    where: { tranzactionId: Number(id) },
                    transaction: t,
                });
                if (linkedRenewal) {
                    throw {
                        http: 409,
                        payload: {
                            success: false,
                            code: "RENEWAL_PAYMENT_REVERSAL_BLOCKED",
                            message: "Este pagamento está vinculado a uma renovação de contrato já concluída e não pode ser estornado directamente.",
                        },
                    };
                }
            }
            catch (renErr) {
                if (renErr === null || renErr === void 0 ? void 0 : renErr.http)
                    throw renErr;
                /* tabela loan_renewals indisponível — segue */
            }
            // 3. Guarda: crédito a favor (overpay) gerado por este pagamento já foi consumido?
            try {
                const generatedCredits = yield paymentsV2Models_1.CustomerCreditModel.findAll({
                    where: { source_payment_id: Number(id) },
                    transaction: t,
                });
                const consumedCredit = generatedCredits.find((c) => {
                    const st = String(c.getDataValue("status") || "").toUpperCase();
                    const amt = (0, money_1.round2)((0, money_1.num)(c.getDataValue("amount")));
                    const rem = (0, money_1.round2)((0, money_1.num)(c.getDataValue("remaining_amount")));
                    return st === "USED" || (st === "ACTIVE" && rem < amt - 0.01);
                });
                if (consumedCredit) {
                    throw {
                        http: 409,
                        payload: {
                            success: false,
                            code: "CREDIT_ALREADY_CONSUMED",
                            message: "O excedente (crédito a favor) gerado por este pagamento já foi utilizado noutra prestação.",
                        },
                    };
                }
            }
            catch (credErr) {
                if (credErr === null || credErr === void 0 ? void 0 : credErr.http)
                    throw credErr;
            }
            const amortizationLoanId = Number(tranzaction.getDataValue("amortizationLoanId"));
            const loanId = Number(tranzaction.getDataValue("loanId"));
            const customerId = Number(tranzaction.getDataValue("customerId")) || null;
            const accountNumber = Number(tranzaction.getDataValue("accountNumber"));
            const amount = (0, money_1.round2)((0, money_1.num)(tranzaction.getDataValue("amount")));
            const totalAmountVal = (0, money_1.round2)((0, money_1.num)(tranzaction.getDataValue("totalAmount")) || amount);
            const lateCharged = (0, money_1.round2)((0, money_1.num)(tranzaction.getDataValue("latePaymentInterest")));
            const paymentMethodCode = Number(tranzaction.getDataValue("paymentMethod")) || 1;
            const originalRef = String(tranzaction.getDataValue("tranzactionReference") || "").trim();
            const paymentDate = String(tranzaction.getDataValue("paymentDate") || "").slice(0, 10);
            const originalBankAccountId = Number(tranzaction.getDataValue("bank_account_id")) || 0;
            // 4. Prestação principal com lock
            const installment = yield AmortizationLoanModel_1.AmorizationLoanModel.findByPk(amortizationLoanId, {
                lock: t.LOCK.UPDATE,
                transaction: t,
            });
            if (!installment) {
                throw { http: 404, payload: { success: false, message: "Prestação da transacção não encontrada." } };
            }
            // Ler alocações ANTES de destruir (para reverter com exactidão prestação principal + prestações abatidas por overpay)
            const allAllocations = yield paymentsV2Models_1.PaymentAllocationModel.findAll({
                where: { payment_id: Number(id) },
                transaction: t,
            });
            const overpayByAmort = new Map();
            let primaryAllocBalance = 0;
            let primaryAllocLate = 0;
            let allocInterestTotal = 0;
            let allocCapitalTotal = 0;
            let allocLateTotal = 0;
            for (const alloc of allAllocations) {
                const aId = Number(alloc.getDataValue("amortization_loan_id"));
                const comp = String(alloc.getDataValue("component") || "").toUpperCase();
                const aVal = (0, money_1.round2)((0, money_1.num)(alloc.getDataValue("amount")));
                if (comp === "INTEREST")
                    allocInterestTotal = (0, money_1.round2)(allocInterestTotal + aVal);
                if (comp === "CAPITAL")
                    allocCapitalTotal = (0, money_1.round2)(allocCapitalTotal + aVal);
                if (comp === "LATE_INTEREST")
                    allocLateTotal = (0, money_1.round2)(allocLateTotal + aVal);
                if (aId === amortizationLoanId) {
                    if (comp === "LATE_INTEREST") {
                        primaryAllocLate = (0, money_1.round2)(primaryAllocLate + aVal);
                    }
                    else if (comp === "INTEREST" || comp === "CAPITAL") {
                        primaryAllocBalance = (0, money_1.round2)(primaryAllocBalance + aVal);
                    }
                }
                else if (aId && aVal > 0) {
                    const prev = overpayByAmort.get(aId) || { balance: 0, late: 0 };
                    if (comp === "LATE_INTEREST") {
                        prev.late = (0, money_1.round2)(prev.late + aVal);
                    }
                    else if (comp === "INTEREST" || comp === "CAPITAL") {
                        prev.balance = (0, money_1.round2)(prev.balance + aVal);
                    }
                    overpayByAmort.set(aId, prev);
                }
            }
            const installmentValue = (0, money_1.round2)((0, money_1.num)(installment.getDataValue("installment")));
            const paidAmount = (0, money_1.round2)((0, money_1.num)(installment.getDataValue("paidAmount")));
            const prevInstallmentStatus = Number(installment.getDataValue("status"));
            const prevMoraAmount = (0, money_1.round2)((0, money_1.num)(installment.getDataValue("mora_amount")));
            const effectivePrimaryLate = allAllocations.length > 0 ? primaryAllocLate : lateCharged;
            const paidTowardsBalance = allAllocations.length > 0
                ? primaryAllocBalance
                : (0, money_1.round2)(Math.max(0, (0, money_1.subMoney)(amount, lateCharged)));
            const newPaid = (0, money_1.round2)(Math.max(0, paidAmount - paidTowardsBalance));
            const newStatus = newPaid <= 0 ? 0 : (0, money_1.moneyGte)(newPaid, installmentValue) ? 1 : -1;
            const newMoraAmount = (0, money_1.round2)(Math.max(0, prevMoraAmount - effectivePrimaryLate));
            const reversedAt = new Date();
            // 5. Transacção → REVERSED + active_ref = NULL (liberta a referência para o cliente certo)
            yield tranzaction.update({
                status: "REVERSED",
                reversed_by: Number(actor.id) || null,
                reversed_at: reversedAt,
                reversal_reason: reason,
                active_ref: null,
            }, { transaction: t });
            // 6. Recibo original → ANULADO (nunca apagar; conformidade AT Moçambique)
            let reciboOriginalId = null;
            let reciboOriginalNumero = null;
            try {
                const reciboOriginal = yield ReciboModel_1.ReciboModel.findOne({
                    where: { tranzactionId: Number(id) },
                    transaction: t,
                });
                if (reciboOriginal) {
                    reciboOriginalId = Number(reciboOriginal.getDataValue("id"));
                    reciboOriginalNumero = String(reciboOriginal.getDataValue("numero") || "");
                    yield reciboOriginal.update({ status: "ANULADO", annulment_reason: reason }, { transaction: t });
                }
            }
            catch ( /* tabela recibo indisponível */_l) { /* tabela recibo indisponível */ }
            // 7. Restaura a prestação principal + dívida parcial
            yield installment.update(Object.assign({ status: newStatus, paidAmount: newPaid, remainingBalance: newPaid <= 0 ? installmentValue : (0, money_1.round2)(installmentValue - newPaid) }, (effectivePrimaryLate > 0 ? { mora_amount: newMoraAmount } : {})), { transaction: t });
            const { DebtModel } = yield Promise.resolve().then(() => __importStar(require("../database/models/DebtModel")));
            const syncInstallmentDebt = (targetAmortId, targetInstallmentValue, targetNewPaid, targetNewStatus, targetCustomerId) => __awaiter(void 0, void 0, void 0, function* () {
                if (targetNewStatus === 1) {
                    yield DebtModel.destroy({ where: { amortisationId: targetAmortId }, transaction: t });
                }
                else {
                    const debtAmount = (0, money_1.round2)(Math.max(0, targetInstallmentValue - targetNewPaid));
                    const existingDebt = yield DebtModel.findOne({
                        where: { amortisationId: targetAmortId },
                        transaction: t,
                    });
                    if (existingDebt) {
                        yield DebtModel.update({ debtAmount }, { where: { id: existingDebt.getDataValue("id") }, transaction: t });
                    }
                    else if (debtAmount > 0) {
                        yield DebtModel.create({
                            companyId: txCompanyId,
                            customerId: targetCustomerId || installment.getDataValue("customerId"),
                            accountNumber: String(accountNumber),
                            loanId,
                            amortisationId: targetAmortId,
                            debtAmount,
                            updatedBy: `Estorno por ${actor.name || `admin #${actor.id}`}`,
                            dateInserted: new Date().toISOString().slice(0, 10),
                        }, { transaction: t });
                    }
                }
            });
            yield syncInstallmentDebt(amortizationLoanId, installmentValue, newPaid, newStatus, customerId);
            // 8. Reverter prestações seguintes afectadas por excedente (overpay)
            const reversedExtraInstallments = [];
            for (const [extraAmortId, extraObj] of overpayByAmort.entries()) {
                const extraInst = yield AmortizationLoanModel_1.AmorizationLoanModel.findByPk(extraAmortId, {
                    lock: t.LOCK.UPDATE,
                    transaction: t,
                });
                if (!extraInst)
                    continue;
                const extraInstValue = (0, money_1.round2)((0, money_1.num)(extraInst.getDataValue("installment")));
                const extraPrevPaid = (0, money_1.round2)((0, money_1.num)(extraInst.getDataValue("paidAmount")));
                const extraPrevMora = (0, money_1.round2)((0, money_1.num)(extraInst.getDataValue("mora_amount")));
                const extraNewPaid = (0, money_1.round2)(Math.max(0, extraPrevPaid - extraObj.balance));
                const extraNewStatus = extraNewPaid <= 0 ? 0 : (0, money_1.moneyGte)(extraNewPaid, extraInstValue) ? 1 : -1;
                const extraNewMora = (0, money_1.round2)(Math.max(0, extraPrevMora - extraObj.late));
                yield extraInst.update(Object.assign({ status: extraNewStatus, paidAmount: extraNewPaid, remainingBalance: extraNewPaid <= 0 ? extraInstValue : (0, money_1.round2)(extraInstValue - extraNewPaid) }, (extraObj.late > 0 ? { mora_amount: extraNewMora } : {})), { transaction: t });
                yield syncInstallmentDebt(extraAmortId, extraInstValue, extraNewPaid, extraNewStatus, Number(extraInst.getDataValue("customerId")) || customerId);
                reversedExtraInstallments.push({
                    amortizationLoanId: extraAmortId,
                    amount: (0, money_1.round2)(extraObj.balance + extraObj.late),
                    newPaid: extraNewPaid,
                    newStatus: extraNewStatus,
                });
            }
            // 9. Alocações do pagamento estornadas
            yield paymentsV2Models_1.PaymentAllocationModel.destroy({ where: { payment_id: Number(id) }, transaction: t });
            // 10. Reabrir empréstimo se estava Liquidado (status = 3) e voltou a ter prestações em aberto
            let loanReopened = false;
            if (loanId) {
                const loan = yield LoanModel_1.LoanModel.findByPk(loanId, {
                    lock: t.LOCK.UPDATE,
                    transaction: t,
                });
                if (loan && Number(loan.getDataValue("status")) === 3) {
                    const unpaidCount = yield AmortizationLoanModel_1.AmorizationLoanModel.count({
                        where: { loanId, status: { [sequelize_1.Op.ne]: 1 } },
                        transaction: t,
                    });
                    if (unpaidCount > 0) {
                        yield loan.update({ status: 1 }, { transaction: t });
                        loanReopened = true;
                    }
                }
            }
            // 11. Mora: devolve accruals CHARGED cobrados por este pagamento a ACCRUED
            if (lateCharged > 0) {
                yield db_1.db.query(`UPDATE late_accruals
             SET status = 'ACCRUED'
           WHERE amortization_loan_id = ?
             AND status = 'CHARGED'
             AND id IN (
               SELECT sub.id FROM (
                 SELECT id FROM late_accruals
                  WHERE amortization_loan_id = ? AND status = 'CHARGED'
                  ORDER BY id DESC
                  LIMIT 100
               ) AS sub
             )`, { replacements: [amortizationLoanId, amortizationLoanId], transaction: t });
            }
            // 12. Crédito a favor gerado por este pagamento (overpay) → anula
            yield paymentsV2Models_1.CustomerCreditModel.update({ status: "CANCELLED", remaining_amount: 0 }, { where: { source_payment_id: Number(id), status: "ACTIVE" }, transaction: t });
            // 13. SALDO DA CONTA DE DESTINO + EXTRATO BANCÁRIO (bank_transactions) no mesmo commit
            let bankNewBalance = null;
            if (originalBankAccountId) {
                const { debitAccountInTransaction } = yield Promise.resolve().then(() => __importStar(require("../services/treasuryService")));
                try {
                    const debitRes = yield debitAccountInTransaction({
                        companyId: txCompanyId,
                        accountId: originalBankAccountId,
                        amount: totalAmountVal,
                        description: `Estorno do pagamento #${id} (Conta #${accountNumber}) — ${reason}`,
                        userId: Number(actor.id) || null,
                        referenceType: "tranzactions",
                        referenceId: Number(id),
                        transaction: t,
                    });
                    bankNewBalance = debitRes.newBalance;
                }
                catch (debitErr) {
                    // Se a conta antiga foi removida, regista aviso sem impedir estorno contabilístico
                    if ((debitErr === null || debitErr === void 0 ? void 0 : debitErr.code) !== "ACCOUNT_NOT_FOUND")
                        throw debitErr;
                }
                yield paymentsV2Models_1.AuditLogModel.create({
                    user_id: Number(actor.id) || null,
                    company_id: txCompanyId,
                    ip: clientIpOf(req),
                    action: "BANK_ACCOUNT_DEBIT",
                    entity: "accounts",
                    entity_id: originalBankAccountId,
                    before_data: null,
                    after_data: { tranzactionId: Number(id), amount: totalAmountVal, newBalance: bankNewBalance, reason },
                }, { transaction: t });
            }
            // 14. Auditoria append-only
            yield paymentsV2Models_1.AuditLogModel.create({
                user_id: Number(actor.id) || null,
                company_id: txCompanyId,
                ip: clientIpOf(req),
                action: "PAYMENT_REVERSE",
                entity: "tranzactions",
                entity_id: Number(id),
                before_data: {
                    status: "CONFIRMED",
                    amount: totalAmountVal,
                    paidAmount,
                    installmentStatus: prevInstallmentStatus,
                    reference: originalRef,
                },
                after_data: {
                    status: "REVERSED",
                    reason,
                    newPaid,
                    newStatus,
                    loanReopened,
                    reversedExtraInstallments,
                    reciboOriginalId,
                    reciboOriginalNumero,
                },
            }, { transaction: t });
            const effectiveTotalLate = allAllocations.length > 0 ? allocLateTotal : lateCharged;
            return {
                tranzactionId: Number(id),
                companyId: txCompanyId,
                loanId,
                amortizationLoanId,
                customerId,
                accountNumber,
                amountReversed: totalAmountVal,
                capitalReversed: (0, money_1.round2)(Math.max(0, totalAmountVal - effectiveTotalLate - allocInterestTotal)),
                interestReversed: allocInterestTotal,
                lateReversed: effectiveTotalLate,
                paymentMethodCode,
                treasuryMethod: (0, paymentMethodMap_1.methodToTreasury)(paymentMethodCode),
                paymentDate,
                originalRef,
                newPaid,
                newStatus,
                loanReopened,
                reversedExtraInstallments,
                reciboOriginalId,
                reciboOriginalNumero,
                bankAccountId: originalBankAccountId || null,
                bankNewBalance,
                reversedAt,
                reapplyDraft: {
                    amount: totalAmountVal,
                    paymentMethod: paymentMethodCode,
                    paymentDate,
                    tranzactionReference: originalRef,
                    bankAccountId: originalBankAccountId || null,
                },
            };
        }));
        // ── Pós-commit 1: movimento de SAÍDA (ESTORNO) no caixa (best-effort) ──
        try {
            const { registerMovement } = yield Promise.resolve().then(() => __importStar(require("../services/treasuryService")));
            if (result.amountReversed > 0) {
                yield registerMovement({
                    companyId: result.companyId,
                    userId: Number(actor.id) || null,
                    type: "SAIDA",
                    category: "ESTORNO",
                    amount: result.amountReversed,
                    paymentMethod: result.treasuryMethod,
                    bankAccountId: result.bankAccountId,
                    description: `Estorno do pagamento #${result.tranzactionId} (Conta #${result.accountNumber}) — ${reason}`,
                    reference: { type: "payment_reversal", id: result.tranzactionId },
                    loanId: result.loanId || null,
                    amortizationLoanId: result.amortizationLoanId || null,
                    tranzactionId: result.tranzactionId,
                    customerId: result.customerId,
                    automatic: true,
                    // Conta bancária já debitada atomicamente via debitAccountInTransaction
                    skipAccountLedger: true,
                    // Permite estorno mesmo fora do expediente (cai no caixa do sistema se fechado)
                    allowWithoutOpenRegister: true,
                });
            }
        }
        catch (cashError) {
            console.error("[CAIXA] Falha ao registar SAÍDA do estorno:", (cashError === null || cashError === void 0 ? void 0 : cashError.message) || cashError);
        }
        // ── Pós-commit 2: Razão Contabilístico (Partidas Dobradas Inversas) ──
        try {
            const { recordReversalLedger } = yield Promise.resolve().then(() => __importStar(require("../services/generalLedgerService")));
            yield recordReversalLedger({
                companyId: result.companyId,
                tranzactionId: result.tranzactionId,
                loanId: result.loanId,
                capital: result.capitalReversed,
                interest: result.interestReversed,
                lateInterest: result.lateReversed,
                paymentMethod: result.treasuryMethod,
                bankAccountId: result.bankAccountId,
                reason,
                userId: Number(actor.id) || undefined,
            });
        }
        catch (ledgerError) {
            console.error("[GeneralLedger] Falha ao lançar partidas dobradas de estorno:", (ledgerError === null || ledgerError === void 0 ? void 0 : ledgerError.message) || ledgerError);
        }
        // ── Pós-commit 3: Notificação interna opcional ao mutuário ──
        if (notifyCustomer && result.customerId) {
            try {
                yield NotificationModel_1.NotificationModel.create({
                    companyId: result.companyId,
                    recipientType: "customer",
                    recipientId: result.customerId,
                    title: "Estorno de Pagamento",
                    message: `O registo de pagamento no valor de ${result.amountReversed.toLocaleString("pt-MZ", { minimumFractionDigits: 2 })} MZN (ref. ${result.originalRef || "#" + result.tranzactionId}) foi anulado pela administração. Motivo: ${reason}.`,
                    type: "warning",
                    isRead: false,
                });
            }
            catch (notifErr) {
                console.warn("[reverseTranzaction] Aviso ao notificar mutuário:", (notifErr === null || notifErr === void 0 ? void 0 : notifErr.message) || notifErr);
            }
        }
        return res.status(200).json({
            success: true,
            message: "Pagamento estornado com sucesso. A referência encontra-se livre para reaplicação.",
            result,
        });
    }
    catch (error) {
        if ((error === null || error === void 0 ? void 0 : error.http) && (error === null || error === void 0 ? void 0 : error.payload))
            return res.status(error.http).json(error.payload);
        console.error("[reverseTranzaction] Erro:", (error === null || error === void 0 ? void 0 : error.message) || error);
        return res.status(500).json({ success: false, message: "Erro ao estornar o pagamento." });
    }
});
exports.reverseTranzaction = reverseTranzaction;
// ─────────────────────────────────────────────────────────────────────────────
// UPDATE — COM GUARDAS (recibo emitido → use estorno; REVERSED → imutável)
// ─────────────────────────────────────────────────────────────────────────────
const updateTranzaction = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _m;
    const { id } = req.params;
    // Guarda 1: recibo emitido → edição proibida (documento legal AT)
    try {
        const recibo = yield ReciboModel_1.ReciboModel.findOne({ where: { tranzactionId: Number(id) } });
        if (recibo) {
            return res.status(403).json({
                success: false,
                code: "RECEIPT_ALREADY_ISSUED",
                message: "Este pagamento já tem recibo emitido — use o estorno formal (POST /api/tranzaction/:id/reverse).",
            });
        }
    }
    catch ( /* tabela recibo indisponível — segue para as restantes guardas */_o) { /* tabela recibo indisponível — segue para as restantes guardas */ }
    // Guarda 2: transacção REVERSED é imutável
    let beforeData = null;
    try {
        const tranzaction = yield TranzactionModel_1.TranzactionModel.findByPk(Number(id));
        if (!tranzaction) {
            return res.status(404).json({ success: false, message: "Not found" });
        }
        if (String(tranzaction.getDataValue("status")) === "REVERSED") {
            return res.status(403).json({
                success: false,
                code: "REVERSED_IMMUTABLE",
                message: "Transacção anulada — imutável.",
            });
        }
        beforeData = {
            phoneNumber: tranzaction.getDataValue("phoneNumber"),
            description: tranzaction.getDataValue("description"),
            notes: tranzaction.getDataValue("notes"),
        };
    }
    catch ( /* segue */_p) { /* segue */ }
    // Guarda 3: whitelist de campos — valores monetários NUNCA por aqui
    const allowedFields = ["phoneNumber", "description", "notes", "receiptUrl"];
    const patch = {};
    for (const field of allowedFields) {
        if (((_m = req.body) === null || _m === void 0 ? void 0 : _m[field]) !== undefined)
            patch[field] = req.body[field];
    }
    if (Object.keys(patch).length === 0) {
        return res.status(400).json({
            success: false,
            code: "NO_VALID_FIELDS",
            message: "Nenhum campo editável enviado (valores monetários exigem estorno formal).",
        });
    }
    const tranzaction = yield TranzactionModel_1.TranzactionModel.update(patch, { where: { id } });
    // Auditoria da edição (best-effort)
    yield writeAudit(req, "PAYMENT_UPDATE", "tranzactions", Number(id), beforeData, patch, null);
    return tranzaction != null
        ? res.status(201).send({ success: true, message: "Payment updated successfully." })
        : res.status(500).send({ success: false, message: "Not found" });
});
exports.updateTranzaction = updateTranzaction;
/**
 * Verifica se todas as prestações de um crédito foram pagas (status = 1).
 * Se sim, actualiza o status do crédito para 3 (Liquidado) e notifica.
 * (Legado mantido — chamado pós-commit.)
 */
const checkAndLiquidateLoan = (loanId, companyId, accountNumber) => __awaiter(void 0, void 0, void 0, function* () {
    const allInstallments = yield AmortizationLoanModel_1.AmorizationLoanModel.findAll({
        where: { loanId },
    });
    if (allInstallments.length === 0)
        return;
    const allPaid = allInstallments.every((inst) => Number(inst.status) === 1);
    if (!allPaid)
        return;
    const loan = yield LoanModel_1.LoanModel.findByPk(loanId);
    if (!loan || Number(loan.status) === 3)
        return;
    yield LoanModel_1.LoanModel.update({ status: 3 }, { where: { id: loanId } });
    const loanAmount = Number(loan.amount).toLocaleString("pt-MZ");
    try {
        const customer = yield CustomerModel_1.CustomerModel.findOne({ where: { accountNumber } });
        if (customer) {
            yield NotificationModel_1.NotificationModel.create({
                companyId,
                recipientType: "customer",
                recipientId: customer.id,
                title: "Crédito liquidado",
                message: `Parabéns! O seu crédito de ${loanAmount} MZN foi totalmente liquidado. Todas as prestações foram pagas com sucesso.`,
                type: "loan_approved",
                referenceId: loanId,
                isRead: false,
            });
        }
    }
    catch (err) {
        console.error("Erro ao notificar cliente sobre liquidação:", err);
    }
    try {
        const admins = yield UserModel_1.UserModel.findAll({
            where: { companyId, userRole: 0 },
        });
        const bulkNotifs = [];
        for (const admin of admins) {
            bulkNotifs.push({
                companyId,
                recipientType: "admin",
                recipientId: admin.id,
                title: "Crédito liquidado",
                message: `O crédito de ${loanAmount} MZN (conta ${accountNumber}) foi totalmente liquidado.`,
                type: "payment_received",
                referenceId: loanId,
                isRead: false,
            });
        }
        if (bulkNotifs.length > 0) {
            yield NotificationModel_1.NotificationModel.bulkCreate(bulkNotifs);
        }
    }
    catch (err) {
        console.error("Erro ao notificar admins sobre liquidação:", err);
    }
    try {
        if (loan.creditManager) {
            yield NotificationModel_1.NotificationModel.create({
                companyId,
                recipientType: "gestor",
                recipientId: loan.creditManager,
                title: "Crédito liquidado",
                message: `O crédito de ${loanAmount} MZN (conta ${accountNumber}) foi totalmente liquidado.`,
                type: "payment_received",
                referenceId: loanId,
                isRead: false,
            });
        }
    }
    catch (err) {
        console.error("Erro ao notificar gestor sobre liquidação:", err);
    }
});
exports.checkAndLiquidateLoan = checkAndLiquidateLoan;
