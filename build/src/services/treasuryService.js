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
exports.ACCOUNT_TYPES = exports.ACCOUNT_PURPOSES = exports.getWalletTotals = exports.transferBankToCash = exports.transferCashToBank = exports.transferBetweenAccounts = exports.recalculateRegisterTotals = exports.reverseLoanDisbursementInTransaction = exports.registerMovement = exports.getOrCreateSystemRegister = exports.todayKey = exports.debitAccountInTransaction = exports.creditAccountInTransaction = exports.isElectronic = void 0;
const db_1 = require("../database/db");
const sequelize_1 = require("sequelize");
const AccountModel_1 = require("../database/models/AccountModel");
Object.defineProperty(exports, "ACCOUNT_PURPOSES", { enumerable: true, get: function () { return AccountModel_1.ACCOUNT_PURPOSES; } });
Object.defineProperty(exports, "ACCOUNT_TYPES", { enumerable: true, get: function () { return AccountModel_1.ACCOUNT_TYPES; } });
const CashRegisterModel_1 = require("../database/models/CashRegisterModel");
const CashMovementModel_1 = require("../database/models/CashMovementModel");
const BankTransactionModel_1 = require("../database/models/BankTransactionModel");
const CashMovementModel_2 = require("../database/models/CashMovementModel");
const cashLimit_1 = require("../utils/cashLimit");
// Métodos que movem dinheiro electrónico (totais bank_* do caixa).
const isElectronic = (method) => method === "BANK" || method === "MPESA" || method === "EMOLA";
exports.isElectronic = isElectronic;
// Arredonda para 2 casas (dinheiro).
const round2 = (value) => Math.round(value * 100) / 100;
/**
 * CRÉDITO ATÓMICO DA CONTA DE DESTINO — chamado DENTRO da transacção SQL do
 * pagamento (passo 10.b de addTranzaction / loop de addTranzactionBulk).
 *
 * Bloqueia a linha da conta (SELECT ... FOR UPDATE), incrementa o saldo e
 * cria o lançamento no extrato real (bank_transactions) — tudo no MESMO
 * commit do pagamento (se algo falhar, rollback desfaz saldo e extrato).
 * O movimento de caixa correspondente é registado pós-commit pelo
 * recordPayment com skipAccountLedger → sem crédito duplicado do mesmo dinheiro.
 */
const creditAccountInTransaction = (params) => __awaiter(void 0, void 0, void 0, function* () {
    const { companyId, accountId, amount, description, userId = null, cashRegisterId = null, referenceType = null, referenceId = null, transaction, } = params;
    const credit = round2(amount);
    if (!(credit > 0)) {
        throw { code: "INVALID_AMOUNT", message: "O valor a creditar deve ser maior que zero." };
    }
    const account = yield AccountModel_1.AccountModel.findOne({
        where: { id: Number(accountId), companyId: Number(companyId) },
        transaction,
        lock: (transaction === null || transaction === void 0 ? void 0 : transaction.LOCK) ? transaction.LOCK.UPDATE : undefined,
    });
    if (!account) {
        throw { code: "ACCOUNT_NOT_FOUND", message: "Conta de destino não encontrada." };
    }
    const newBalance = round2((Number(account.getDataValue("balance")) || 0) + credit);
    yield account.update({ balance: newBalance }, { transaction });
    yield BankTransactionModel_1.BankTransactionModel.create({
        companyId: Number(companyId),
        accountId: Number(accountId),
        cashRegisterId: cashRegisterId !== null && cashRegisterId !== void 0 ? cashRegisterId : null,
        type: "ENTRADA",
        category: "REEMBOLSO_BANCO",
        amount: credit,
        balanceAfter: newBalance,
        description: String(description || "").slice(0, 255),
        referenceType: referenceType !== null && referenceType !== void 0 ? referenceType : null,
        referenceId: referenceId !== null && referenceId !== void 0 ? referenceId : null,
        createdBy: userId,
    }, { transaction });
    return { newBalance };
});
exports.creditAccountInTransaction = creditAccountInTransaction;
/**
 * DÉBITO ATÓMICO DA CONTA DE DESTINO (ESTORNO) — espelho exacto de
 * creditAccountInTransaction, chamado DENTRO da transacção SQL de estorno.
 *
 * Bloqueia a linha da conta (SELECT ... FOR UPDATE), decrementa o saldo e
 * cria o lançamento SAIDA (category: ESTORNO) no extrato real (bank_transactions)
 * — tudo no MESMO commit do estorno.
 */
const debitAccountInTransaction = (params) => __awaiter(void 0, void 0, void 0, function* () {
    const { companyId, accountId, amount, description, userId = null, cashRegisterId = null, referenceType = null, referenceId = null, transaction, } = params;
    const debit = round2(amount);
    if (!(debit > 0)) {
        throw { code: "INVALID_AMOUNT", message: "O valor a debitar no estorno deve ser maior que zero." };
    }
    const account = yield AccountModel_1.AccountModel.findOne({
        where: { id: Number(accountId), companyId: Number(companyId) },
        transaction,
        lock: (transaction === null || transaction === void 0 ? void 0 : transaction.LOCK) ? transaction.LOCK.UPDATE : undefined,
    });
    if (!account) {
        throw { code: "ACCOUNT_NOT_FOUND", message: "Conta de destino original não encontrada." };
    }
    const newBalance = round2((Number(account.getDataValue("balance")) || 0) - debit);
    yield account.update({ balance: newBalance }, { transaction });
    yield BankTransactionModel_1.BankTransactionModel.create({
        companyId: Number(companyId),
        accountId: Number(accountId),
        cashRegisterId: cashRegisterId !== null && cashRegisterId !== void 0 ? cashRegisterId : null,
        type: "SAIDA",
        category: "ESTORNO",
        amount: debit,
        balanceAfter: newBalance,
        description: String(description || "").slice(0, 255),
        referenceType: referenceType !== null && referenceType !== void 0 ? referenceType : null,
        referenceId: referenceId !== null && referenceId !== void 0 ? referenceId : null,
        createdBy: userId,
    }, { transaction });
    return { newBalance };
});
exports.debitAccountInTransaction = debitAccountInTransaction;
// Dia actual (YYYY-MM-DD) — igual ao resto do sistema.
const todayKey = () => new Date().toISOString().slice(0, 10);
exports.todayKey = todayKey;
const sign = (type, amount) => type === "ENTRADA" ? round2(amount) : -round2(amount);
/**
 * CAIXA DO SISTEMA — caixa técnico para movimentos que chegam FORA do
 * expediente (pagamentos do portal do mutuário em M-Pesa/transferência).
 *
 * Características:
 *  - userId = 0 (não é de nenhum operador — não conta no índice único deles);
 *  - opening_balance = 0 e opening_date = hoje;
 *  - status ABERTO até ser reconciliado: quando um operador abrir o caixa
 *    real do dia, o admin pode fechar este no Histórico (o valor contado
 *    bate com o calculado porque só tem dinheiro electrónico).
 * Idempotente: se já existir um Caixa do Sistema hoje, reutiliza-o.
 */
const getOrCreateSystemRegister = (companyId, transaction) => __awaiter(void 0, void 0, void 0, function* () {
    const existing = yield CashRegisterModel_1.CashRegisterModel.findOne(Object.assign({ where: { companyId, userId: 0, status: "ABERTO", opening_date: (0, exports.todayKey)() }, order: [["id", "DESC"]] }, (transaction ? { transaction, lock: transaction.LOCK ? transaction.LOCK.UPDATE : undefined } : {})));
    if (existing)
        return existing;
    try {
        const created = yield CashRegisterModel_1.CashRegisterModel.create({
            companyId,
            userId: 0,
            opening_date: (0, exports.todayKey)(),
            opening_time: new Date(),
            opening_balance: 0,
            total_in: 0,
            total_out: 0,
            total_cash_in: 0,
            total_cash_out: 0,
            total_bank_in: 0,
            total_bank_out: 0,
            status: "ABERTO",
            notes: "Caixa técnico do portal — pagamentos recebidos fora do expediente. Reconciliar no fecho do caixa real.",
        }, ...(transaction ? [{ transaction }] : []));
        console.log(`[TESOURARIA] Caixa do Sistema aberto automaticamente (empresa ${companyId}) — movimento fora de expediente`);
        return created;
    }
    catch (error) {
        // Corrida concorrente: outro processo criou entretanto — buscar e reutilizar.
        if (String(error === null || error === void 0 ? void 0 : error.name).includes("UniqueConstraint")) {
            const retry = yield CashRegisterModel_1.CashRegisterModel.findOne(Object.assign({ where: { companyId, userId: 0, status: "ABERTO", opening_date: (0, exports.todayKey)() } }, (transaction ? { transaction } : {})));
            if (retry)
                return retry;
        }
        throw error;
    }
});
exports.getOrCreateSystemRegister = getOrCreateSystemRegister;
/**
 * REGISTO CENTRAL DE MOVIMENTOS — toda a lógica de dinheiro num só lugar.
 * Lança { code, message } em caso de regra violada (transacção revertida).
 */
const registerMovement = (input) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d;
    const { companyId, userId = null, type, category, amount, paymentMethod, bankAccountId = null, description, reference, loanId = null, amortizationLoanId = null, tranzactionId = null, customerId = null, automatic = false, allowWithoutOpenRegister = false, skipAccountLedger = false, } = input;
    // ── Validações de entrada ──
    if (type !== "ENTRADA" && type !== "SAIDA") {
        throw { code: "INVALID_TYPE", message: "Tipo inválido (ENTRADA ou SAIDA)." };
    }
    if (!Number.isFinite(amount) || amount <= 0) {
        throw { code: "INVALID_AMOUNT", message: "O valor deve ser maior que zero." };
    }
    if (!description || !String(description).trim()) {
        throw { code: "INVALID_DESCRIPTION", message: "A descrição é obrigatória." };
    }
    const transaction = yield db_1.db.transaction();
    try {
        // ── Passo 1: caixa ABERTO do dia é obrigatório (diário de auditoria) ──
        let register = yield CashRegisterModel_1.CashRegisterModel.findOne({
            where: Object.assign({ companyId, status: "ABERTO", opening_date: (0, exports.todayKey)() }, (userId ? { userId } : {})),
            order: [["id", "DESC"]],
            lock: transaction.LOCK ? transaction.LOCK.UPDATE : undefined,
            transaction,
        });
        // ── PORTAL DO MUTUÁRIO: pagamento nunca é rejeitado por caixa fechado ──
        // O dinheiro electrónico (M-Pesa/transferência) entrou na conta bancária
        // independentemente do expediente. O movimento cai no "Caixa do Sistema"
        // do dia (aberto automaticamente) e aparece marcado para reconciliação.
        let usedSystemRegister = false;
        if (!register && allowWithoutOpenRegister) {
            register = yield (0, exports.getOrCreateSystemRegister)(companyId, transaction);
            usedSystemRegister = true;
        }
        // ── MODO ELECTRÓNICO: não exige caixa aberto ──
        // A empresa opera por conta bancária (saldo manual). O movimento continua
        // registado e auditável no Caixa do Sistema do dia.
        if (!register) {
            const { isElectronicCashMode } = yield Promise.resolve().then(() => __importStar(require("./cashModeService")));
            if (yield isElectronicCashMode(companyId)) {
                register = yield (0, exports.getOrCreateSystemRegister)(companyId, transaction);
                usedSystemRegister = true;
            }
        }
        if (!register) {
            throw { code: "CAIXA_FECHADO", message: "Abra o caixa do dia para continuar" };
        }
        // ── LIMITE DE NUMERÁRIO EM CAIXA (circular do Banco de Moçambique) ──
        // Dinheiro físico a entrar na gaveta não pode empurrar o saldo acima do
        // limite da instalação. Quando ultrapassa, o operador tem de ENTREGAR o
        // excedente ao Cofre Central/Tesoureiro (ENTREGA_COFRE, com comprovativo
        // assinado) ou depositá-lo no banco (DEPOSITO_BANCARIO, guia de depósito)
        // ANTES de continuar a operar. As próprias regularizações (entrega,
        // depósito, diferença de caixa) e as transferências estão isentas — são a
        // forma de cumprir a regra. A linha do caixa está bloqueada por
        // SELECT ... FOR UPDATE nesta transacção, logo o cálculo é à prova de corrida.
        if (!(0, exports.isElectronic)(paymentMethod) &&
            type === "ENTRADA" &&
            (0, cashLimit_1.isCashLimitEnabled)() &&
            !CashMovementModel_2.CASH_LIMIT_EXEMPT_CATEGORIES.includes(String(category))) {
            const limite = (0, cashLimit_1.getCashLimitMzn)();
            // Posição física na gaveta: fundo de maneio contado na abertura
            // (counted_open — memorando; ver openingFundoMemo no cashRegisterService.
            // Registos antigos guardavam o fundo em opening_balance) + cash do dia.
            const fundoAbertura = register.getDataValue("counted_open");
            const naGaveta = round2((Number(fundoAbertura != null ? fundoAbertura : register.getDataValue("opening_balance")) || 0) +
                (Number(register.getDataValue("total_cash_in")) || 0) -
                (Number(register.getDataValue("total_cash_out")) || 0));
            const depoisDoMovimento = round2(naGaveta + round2(amount));
            if (depoisDoMovimento > limite) {
                throw {
                    code: "CASH_LIMIT_EXCEEDED",
                    message: `Limite de numerário em caixa excedido: ${depoisDoMovimento.toFixed(2)} MZN em gaveta ` +
                        `(limite ${limite.toFixed(2)} MZN). Registe uma ENTREGA_COFRE (entrega do excedente ao ` +
                        `Cofre Central/Tesoureiro, com comprovativo assinado) ou um DEPOSITO_BANCARIO ` +
                        `(guia de depósito do excedente no banco) antes de continuar a operar.`,
                    limite,
                    dinheiro_em_caixa: naGaveta,
                    excedente: round2(depoisDoMovimento - limite),
                };
            }
        }
        // ── VALIDAÇÃO DE SALDO FÍSICO NA GAVETA (SAÍDA DE NUMERÁRIO) ──
        if (!(0, exports.isElectronic)(paymentMethod) &&
            type === "SAIDA" &&
            !["DIFERENCA_CAIXA"].includes(String(category))) {
            const fundoAbertura = register.getDataValue("counted_open");
            const naGaveta = round2((Number(fundoAbertura != null ? fundoAbertura : register.getDataValue("opening_balance")) || 0) +
                (Number(register.getDataValue("total_cash_in")) || 0) -
                (Number(register.getDataValue("total_cash_out")) || 0));
            if (round2(amount) > naGaveta) {
                throw {
                    code: "INSUFFICIENT_CASH",
                    message: `Numerário insuficiente na gaveta do caixa (disponível: ${naGaveta.toFixed(2)} MZN; solicitado: ${round2(amount).toFixed(2)} MZN). ` +
                        `Efectue um REFORÇO DE CAIXA a partir do Cofre Central antes de realizar a saída.`,
                    dinheiro_em_caixa: naGaveta,
                    solicitado: round2(amount),
                };
            }
        }
        // ── Passo 2: validações de método/conta ──
        let account = null;
        if ((0, exports.isElectronic)(paymentMethod)) {
            if (!bankAccountId) {
                throw { code: "BANK_ACCOUNT_REQUIRED", message: "Conta bancária obrigatória para pagamentos electrónicos." };
            }
            account = yield AccountModel_1.AccountModel.findOne({
                where: { id: bankAccountId, companyId },
                transaction,
                lock: transaction.LOCK ? transaction.LOCK.UPDATE : undefined,
            });
            if (!account) {
                throw { code: "ACCOUNT_NOT_FOUND", message: "Conta bancária não encontrada." };
            }
            if (!Number(account.getDataValue("is_active"))) {
                throw { code: "ACCOUNT_INACTIVE", message: "A conta bancária está inactiva." };
            }
        }
        // ── Passo 3: inserir em cash_movements ──
        // Movimentos do Caixa do Sistema ganham a etiqueta no início da descrição
        // (visível na tabela e no PDF) — nunca se misturam com o dinheiro da gaveta.
        const finalDescription = usedSystemRegister
            ? `[Portal — fora de expediente] ${String(description).trim()}`
            : String(description).trim();
        const movement = yield CashMovementModel_1.CashMovementModel.create({
            companyId,
            cashRegisterId: register.getDataValue("id"),
            bankAccountId: account ? bankAccountId : null,
            type,
            paymentMethod,
            category,
            amount: round2(amount),
            description: finalDescription,
            loanId,
            amortizationLoanId,
            tranzactionId,
            customerId,
            referenceType: (_a = reference === null || reference === void 0 ? void 0 : reference.type) !== null && _a !== void 0 ? _a : null,
            referenceId: (_b = reference === null || reference === void 0 ? void 0 : reference.id) !== null && _b !== void 0 ? _b : null,
            isAutomatic: automatic,
            createdBy: userId,
        }, { transaction });
        // ── Passo 4: dinheiro electrónico → bank_transactions + saldo real ──
        // (skipAccountLedger: o saldo já foi creditado na transacção do pagamento)
        if (account && !skipAccountLedger) {
            const current = Number(account.getDataValue("balance")) || 0;
            const delta = sign(type, amount);
            const newBalance = round2(current + delta);
            // Contas BANCO activas nunca ficam negativas.
            if (newBalance < 0 && String(account.getDataValue("type")) === "BANCO" && Number(account.getDataValue("is_active"))) {
                throw {
                    code: "INSUFFICIENT_FUNDS",
                    message: `Saldo insuficiente em ${account.getDataValue("bank_name")} ${account.getDataValue("accountNumber")} (disponível: ${current.toFixed(2)} MZN).`,
                };
            }
            yield account.update({ balance: newBalance }, { transaction });
            yield BankTransactionModel_1.BankTransactionModel.create({
                companyId,
                accountId: bankAccountId,
                cashRegisterId: register.getDataValue("id"),
                type,
                // Mapeia a categoria do caixa para a categoria do extrato bancário.
                category: mapToBankCategory(category),
                amount: round2(amount),
                balanceAfter: newBalance,
                description: finalDescription,
                referenceType: (_c = reference === null || reference === void 0 ? void 0 : reference.type) !== null && _c !== void 0 ? _c : null,
                referenceId: (_d = reference === null || reference === void 0 ? void 0 : reference.id) !== null && _d !== void 0 ? _d : null,
                createdBy: userId,
            }, { transaction });
        }
        // ── Passo 5: recalcular totais CASH/BANK do caixa (fonte de verdade) ──
        yield (0, exports.recalculateRegisterTotals)(register.getDataValue("id"), transaction);
        yield transaction.commit();
        // ── RAZÃO CONTABILÍSTICO (Partidas Dobradas): Despesas Operacionais (OPEX) ──
        if (type === "SAIDA" && !["DESEMBOLSO", "DEPOSITO_BANCO"].includes(String(category))) {
            try {
                const { recordExpenseLedger } = yield Promise.resolve().then(() => __importStar(require("./generalLedgerService")));
                yield recordExpenseLedger({
                    companyId,
                    cashMovementId: movement.getDataValue("id"),
                    category,
                    amount,
                    paymentMethod,
                    bankAccountId,
                    description: finalDescription,
                    userId: userId || undefined,
                });
            }
            catch (ledgerErr) {
                console.error("[GeneralLedger] Erro ao lançar despesa no razão:", (ledgerErr === null || ledgerErr === void 0 ? void 0 : ledgerErr.message) || ledgerErr);
            }
        }
        if (automatic) {
            console.log(`[TESOURARIA] ${type}/${category}/${paymentMethod} ${round2(amount)} MZN — caixa #${register.getDataValue("id")}${usedSystemRegister ? " (SISTEMA/portal)" : ""}` +
                (account ? ` · conta #${bankAccountId}` : ""));
        }
        return movement;
    }
    catch (error) {
        yield transaction.rollback();
        throw error;
    }
});
exports.registerMovement = registerMovement;
/**
 * Mapeia a categoria do caixa para a categoria do extrato bancário.
 * Categorias manuais em conta bancária são registadas como OUTROS no extrato.
 */
const mapToBankCategory = (category) => {
    switch (category) {
        case "DESEMBOLSO": return "DESEMBOLSO_BANCO";
        case "REEMBOLSO":
        case "JUROS_MORA":
        case "TAXA_ADMIN": return "REEMBOLSO_BANCO";
        case "DEPOSITO_BANCO": return "DEPOSITO_CAIXA";
        case "LEVANTAMENTO_BANCO": return "LEVANTAMENTO_BANCO";
        case "ESTORNO": return "ESTORNO";
        default: return "OUTROS";
    }
};
/**
 * ESTORNO ATÓMICO DE DESEMBOLSO (Invalidação ou Eliminação de crédito aprovado/desembolsado).
 *
 * Localiza todos os movimentos originais do desembolso em `cash_movements`
 * (`DESEMBOLSO` e `TAXA_ADMIN` sem prestação/transacção associada) que ainda não
 * foram estornados e devolve/reverte os valores exactamente nas contas de origem:
 *  - DESEMBOLSO (SAIDA original)  → ENTRADA (ESTORNO) devolvendo o capital à conta de origem / caixa;
 *  - TAXA_ADMIN (ENTRADA original) → SAIDA (ESTORNO) revertendo a taxa na conta de destino original.
 *
 * Corre DENTRO da transacção SQL da invalidação/eliminação (100% atómico e idempotente).
 */
const reverseLoanDisbursementInTransaction = (params) => __awaiter(void 0, void 0, void 0, function* () {
    const { companyId, loanId, accountNumber = null, customerId = null, userId = null, reason = "Invalidação de crédito desembolsado", transaction, } = params;
    const originalMovements = (yield CashMovementModel_1.CashMovementModel.findAll({
        where: {
            companyId: Number(companyId),
            loanId: Number(loanId),
            category: { [sequelize_1.Op.in]: ["DESEMBOLSO", "TAXA_ADMIN"] },
            amortizationLoanId: null,
            tranzactionId: null,
        },
        order: [["id", "ASC"]],
        transaction,
    }));
    if (originalMovements.length === 0) {
        return { reversedCount: 0, principalReturned: 0, adminFeeReversed: 0, items: [] };
    }
    const existingReversals = (yield CashMovementModel_1.CashMovementModel.findAll({
        where: {
            companyId: Number(companyId),
            loanId: Number(loanId),
            category: "ESTORNO",
            referenceType: "loan_disbursement_reversal",
        },
        attributes: ["referenceId"],
        transaction,
        raw: true,
    }));
    const alreadyReversedIds = new Set(existingReversals.map((r) => Number(r.referenceId)).filter((n) => Number.isFinite(n) && n > 0));
    const pendingMovements = originalMovements.filter((m) => !alreadyReversedIds.has(Number(m.getDataValue("id"))));
    if (pendingMovements.length === 0) {
        return { reversedCount: 0, principalReturned: 0, adminFeeReversed: 0, items: [] };
    }
    // Resolver caixa do dia dentro da mesma transacção:
    // 1) caixa aberto do operador; 2) qualquer caixa aberto da empresa hoje; 3) Caixa do Sistema.
    let register = null;
    if (userId) {
        register = yield CashRegisterModel_1.CashRegisterModel.findOne({
            where: { companyId: Number(companyId), userId: Number(userId), status: "ABERTO", opening_date: (0, exports.todayKey)() },
            order: [["id", "DESC"]],
            lock: (transaction === null || transaction === void 0 ? void 0 : transaction.LOCK) ? transaction.LOCK.UPDATE : undefined,
            transaction,
        });
    }
    if (!register) {
        register = yield CashRegisterModel_1.CashRegisterModel.findOne({
            where: { companyId: Number(companyId), status: "ABERTO", opening_date: (0, exports.todayKey)() },
            order: [["id", "DESC"]],
            lock: (transaction === null || transaction === void 0 ? void 0 : transaction.LOCK) ? transaction.LOCK.UPDATE : undefined,
            transaction,
        });
    }
    if (!register) {
        register = yield (0, exports.getOrCreateSystemRegister)(Number(companyId), transaction);
    }
    const registerId = Number(register.getDataValue("id"));
    let principalReturned = 0;
    let adminFeeReversed = 0;
    const items = [];
    for (const orig of pendingMovements) {
        const origId = Number(orig.getDataValue("id"));
        const origType = String(orig.getDataValue("type") || "").toUpperCase();
        const origCategory = String(orig.getDataValue("category") || "").toUpperCase();
        const origMethod = String(orig.getDataValue("paymentMethod") || "CASH").toUpperCase();
        const origBankAccountId = orig.getDataValue("bankAccountId")
            ? Number(orig.getDataValue("bankAccountId"))
            : null;
        const origAmount = round2(Number(orig.getDataValue("amount")) || 0);
        if (!(origAmount > 0))
            continue;
        // Movimento inverso exacto: SAIDA (desembolso) → ENTRADA; ENTRADA (taxa admin) → SAIDA
        const reverseType = origType === "SAIDA" ? "ENTRADA" : "SAIDA";
        const description = (origCategory === "DESEMBOLSO"
            ? `Estorno de desembolso (devolução à origem) — crédito #${loanId} · conta ${accountNumber !== null && accountNumber !== void 0 ? accountNumber : loanId} (${reason})`
            : `Estorno de taxa administrativa — crédito #${loanId} · conta ${accountNumber !== null && accountNumber !== void 0 ? accountNumber : loanId} (${reason})`).slice(0, 255);
        yield CashMovementModel_1.CashMovementModel.create({
            companyId: Number(companyId),
            cashRegisterId: registerId,
            bankAccountId: origBankAccountId,
            type: reverseType,
            paymentMethod: origMethod,
            category: "ESTORNO",
            amount: origAmount,
            description,
            loanId: Number(loanId),
            amortizationLoanId: null,
            tranzactionId: null,
            customerId: customerId !== null && customerId !== void 0 ? customerId : (orig.getDataValue("customerId") ? Number(orig.getDataValue("customerId")) : null),
            referenceType: "loan_disbursement_reversal",
            referenceId: origId,
            isAutomatic: true,
            createdBy: userId,
        }, { transaction });
        let accountLabel = "Caixa (Numerário)";
        let newBalance = null;
        if ((0, exports.isElectronic)(origMethod) && origBankAccountId) {
            const account = yield AccountModel_1.AccountModel.findOne({
                where: { id: origBankAccountId, companyId: Number(companyId) },
                transaction,
                lock: (transaction === null || transaction === void 0 ? void 0 : transaction.LOCK) ? transaction.LOCK.UPDATE : undefined,
            });
            if (account) {
                const current = Number(account.getDataValue("balance")) || 0;
                const delta = reverseType === "ENTRADA" ? origAmount : -origAmount;
                newBalance = round2(current + delta);
                yield account.update({ balance: newBalance }, { transaction });
                yield BankTransactionModel_1.BankTransactionModel.create({
                    companyId: Number(companyId),
                    accountId: origBankAccountId,
                    cashRegisterId: registerId,
                    type: reverseType,
                    category: "ESTORNO",
                    amount: origAmount,
                    balanceAfter: newBalance,
                    description,
                    referenceType: "loan_disbursement_reversal",
                    referenceId: origId,
                    createdBy: userId,
                }, { transaction });
                const bankName = String(account.getDataValue("bank_name") || "Conta");
                const accNum = String(account.getDataValue("accountNumber") || "").trim();
                accountLabel = accNum ? `${bankName} (${accNum})` : bankName;
            }
        }
        if (origCategory === "DESEMBOLSO") {
            principalReturned = round2(principalReturned + origAmount);
        }
        else if (origCategory === "TAXA_ADMIN") {
            adminFeeReversed = round2(adminFeeReversed + origAmount);
        }
        items.push({
            originalMovementId: origId,
            originalCategory: origCategory,
            reverseType,
            paymentMethod: origMethod,
            bankAccountId: origBankAccountId,
            accountLabel,
            amount: origAmount,
            newBalance,
        });
    }
    yield (0, exports.recalculateRegisterTotals)(registerId, transaction);
    return {
        reversedCount: items.length,
        principalReturned,
        adminFeeReversed,
        items,
    };
});
exports.reverseLoanDisbursementInTransaction = reverseLoanDisbursementInTransaction;
/**
 * Recalcula os 4 totais do caixa a partir dos movimentos persistidos
 * (total_in/out globais + total_cash_in/out + total_bank_in/out).
 * Exportado também para o cashRegisterService (fecho do caixa).
 */
const recalculateRegisterTotals = (registerId, transaction) => __awaiter(void 0, void 0, void 0, function* () {
    const rows = (yield CashMovementModel_1.CashMovementModel.findAll(Object.assign({ where: { cashRegisterId: registerId }, attributes: ["type", "paymentMethod", "amount"], raw: true }, (transaction ? { transaction } : {}))));
    let totalIn = 0, totalOut = 0, totalCashIn = 0, totalCashOut = 0, totalBankIn = 0, totalBankOut = 0;
    rows.forEach((row) => {
        const amount = Number(row.amount) || 0;
        const electronic = (0, exports.isElectronic)(String(row.paymentMethod));
        if (row.type === "ENTRADA") {
            totalIn += amount;
            if (electronic)
                totalBankIn += amount;
            else
                totalCashIn += amount;
        }
        else {
            totalOut += amount;
            if (electronic)
                totalBankOut += amount;
            else
                totalCashOut += amount;
        }
    });
    const totals = {
        totalIn: round2(totalIn),
        totalOut: round2(totalOut),
        totalCashIn: round2(totalCashIn),
        totalCashOut: round2(totalCashOut),
        totalBankIn: round2(totalBankIn),
        totalBankOut: round2(totalBankOut),
    };
    // IMPORTANTE: as colunas da tabela são snake_case (total_in, total_cash_in,
    // ...). O update estático do Sequelize INTERSECTA as chaves com os atributos
    // do modelo e descarta silenciosamente as desconhecidas — usar as chaves
    // camelCase aqui fazia o update correr sem gravar NADA (bug dos totais a 0).
    yield CashRegisterModel_1.CashRegisterModel.update({
        total_in: totals.totalIn,
        total_out: totals.totalOut,
        total_cash_in: totals.totalCashIn,
        total_cash_out: totals.totalCashOut,
        total_bank_in: totals.totalBankIn,
        total_bank_out: totals.totalBankOut,
    }, Object.assign({ where: { id: registerId } }, (transaction ? { transaction } : {})));
    return totals;
});
exports.recalculateRegisterTotals = recalculateRegisterTotals;
/**
 * TRANSFERÊNCIA entre duas contas da carteira (ex.: FNB → BCI).
 * Cria SAIDA na origem + ENTRADA no destino, ambas categoria TRANSFERENCIA,
 * na mesma transacção. Respeita saldo não-negativo na origem.
 */
const transferBetweenAccounts = (params) => __awaiter(void 0, void 0, void 0, function* () {
    var _e, _f;
    const { companyId, userId = null, fromAccountId, toAccountId, amount } = params;
    if (fromAccountId === toAccountId) {
        throw { code: "INVALID_TRANSFER", message: "Origem e destino têm de ser contas diferentes." };
    }
    if (!Number.isFinite(amount) || amount <= 0) {
        throw { code: "INVALID_AMOUNT", message: "O valor da transferência deve ser maior que zero." };
    }
    // Origem: SAIDA / TRANSFERENCIA (valida saldo dentro do registerMovement).
    const out = yield (0, exports.registerMovement)({
        companyId,
        userId,
        type: "SAIDA",
        category: "TRANSFERENCIA",
        amount,
        paymentMethod: "BANK",
        bankAccountId: fromAccountId,
        description: ((_e = params.description) === null || _e === void 0 ? void 0 : _e.trim()) || `Transferência para conta #${toAccountId}`,
        reference: { type: "accounts", id: toAccountId },
        automatic: true,
    });
    // Destino: ENTRADA / TRANSFERENCIA.
    yield (0, exports.registerMovement)({
        companyId,
        userId,
        type: "ENTRADA",
        category: "TRANSFERENCIA",
        amount,
        paymentMethod: "BANK",
        bankAccountId: toAccountId,
        description: ((_f = params.description) === null || _f === void 0 ? void 0 : _f.trim()) || `Transferência recebida da conta #${fromAccountId}`,
        reference: { type: "accounts", id: fromAccountId },
        automatic: true,
    });
    return out;
});
exports.transferBetweenAccounts = transferBetweenAccounts;
/**
 * DEPÓSITO de dinheiro físico no banco (casa de moeda CASH→BANK).
 * Cria SAIDA/CASH (DEPOSITO_BANCO) + ENTRADA/BANK (DEPOSITO_CAIXA) na mesma
 * transacção lógica. O caixa ABERTO é validado pelas duas chamadas.
 */
const transferCashToBank = (params) => __awaiter(void 0, void 0, void 0, function* () {
    var _g, _h, _j;
    const { companyId, userId = null, toAccountId, amount } = params;
    if (!Number.isFinite(amount) || amount <= 0) {
        throw { code: "INVALID_AMOUNT", message: "O valor do depósito deve ser maior que zero." };
    }
    // Passo 1 — sai dinheiro físico da gaveta.
    const out = yield (0, exports.registerMovement)({
        companyId,
        userId,
        type: "SAIDA",
        category: "DEPOSITO_BANCO",
        amount,
        paymentMethod: "CASH",
        description: ((_g = params.description) === null || _g === void 0 ? void 0 : _g.trim()) || `Depósito no banco (conta #${toAccountId})`,
        reference: { type: "accounts", id: toAccountId },
        automatic: true,
    });
    // Passo 2 — entra dinheiro electrónico na conta.
    yield (0, exports.registerMovement)({
        companyId,
        userId,
        type: "ENTRADA",
        category: "DEPOSITO_BANCO",
        amount,
        paymentMethod: "BANK",
        bankAccountId: toAccountId,
        description: ((_h = params.description) === null || _h === void 0 ? void 0 : _h.trim()) || `Depósito em dinheiro (do caixa do dia)`,
        reference: { type: "cash_movements", id: Number((_j = out === null || out === void 0 ? void 0 : out.getDataValue) === null || _j === void 0 ? void 0 : _j.call(out, "id")) || null },
        automatic: true,
    });
    return out;
});
exports.transferCashToBank = transferCashToBank;
/**
 * LEVANTAMENTO de dinheiro físico no banco (BANK→CASH).
 * SAIDA/BANK na conta + ENTRADA/CASH no caixa.
 */
const transferBankToCash = (params) => __awaiter(void 0, void 0, void 0, function* () {
    var _k, _l, _m;
    const { companyId, userId = null, fromAccountId, amount } = params;
    if (!Number.isFinite(amount) || amount <= 0) {
        throw { code: "INVALID_AMOUNT", message: "O valor do levantamento deve ser maior que zero." };
    }
    // Passo 1 — sai dinheiro electrónico da conta (valida saldo).
    const out = yield (0, exports.registerMovement)({
        companyId,
        userId,
        type: "SAIDA",
        category: "LEVANTAMENTO_BANCO",
        amount,
        paymentMethod: "BANK",
        bankAccountId: fromAccountId,
        description: ((_k = params.description) === null || _k === void 0 ? void 0 : _k.trim()) || `Levantamento em dinheiro (conta #${fromAccountId})`,
        reference: { type: "accounts", id: fromAccountId },
        automatic: true,
    });
    // Passo 2 — entra dinheiro físico na gaveta.
    yield (0, exports.registerMovement)({
        companyId,
        userId,
        type: "ENTRADA",
        category: "LEVANTAMENTO_BANCO",
        amount,
        paymentMethod: "CASH",
        description: ((_l = params.description) === null || _l === void 0 ? void 0 : _l.trim()) || `Levantamento em dinheiro recebido`,
        reference: { type: "bank_movements", id: Number((_m = out === null || out === void 0 ? void 0 : out.getDataValue) === null || _m === void 0 ? void 0 : _m.call(out, "id")) || null },
        automatic: true,
    });
    return out;
});
exports.transferBankToCash = transferBankToCash;
/**
 * Saldo agregado da carteira (para o card "Saldo em Bancos" do dashboard):
 * soma accounts.balance por tipo, opcionalmente só activas.
 */
const getWalletTotals = (companyId) => __awaiter(void 0, void 0, void 0, function* () {
    const accounts = (yield AccountModel_1.AccountModel.findAll({
        where: { companyId, is_active: 1 },
        attributes: ["type", "balance"],
        raw: true,
    }));
    const totals = { bank: 0, cash: 0, mobile: 0, ewallet: 0, total: 0 };
    accounts.forEach((a) => {
        const balance = Number(a.balance) || 0;
        const type = String(a.type);
        if (type === "BANCO")
            totals.bank += balance;
        else if (type === "CAIXA_FISICO")
            totals.cash += balance;
        else if (type === "MOBILE_MONEY")
            totals.mobile += balance;
        else
            totals.ewallet += balance;
        totals.total += balance;
    });
    return {
        bank: round2(totals.bank),
        cash: round2(totals.cash),
        mobile: round2(totals.mobile),
        ewallet: round2(totals.ewallet),
        total: round2(totals.total),
    };
});
exports.getWalletTotals = getWalletTotals;
