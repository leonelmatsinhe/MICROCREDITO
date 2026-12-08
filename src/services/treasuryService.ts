import { db } from "../database/db";
import { Op } from "sequelize";
import { AccountModel, ACCOUNT_PURPOSES, ACCOUNT_TYPES } from "../database/models/AccountModel";
import { CashRegisterModel } from "../database/models/CashRegisterModel";
import { CashMovementModel } from "../database/models/CashMovementModel";
import { BankTransactionModel } from "../database/models/BankTransactionModel";
import { CASH_LIMIT_EXEMPT_CATEGORIES } from "../database/models/CashMovementModel";
import { getCashLimitMzn, isCashLimitEnabled } from "../utils/cashLimit";

/**
 * TESOURARIA — SERVIÇO CENTRAL (único ponto que altera saldos reais).
 *
 * Todas as operações de dinheiro passam por registerMovement(), que dentro de
 * UMA transacção MySQL:
 *  1. valida o caixa ABERTO do dia (obrigatório mesmo para movimentos BANK —
 *     o caixa é o diário de auditoria);
 *  2. valida método/conta (BANK exige bankAccountId de conta activa);
 *  3. insere em cash_movements;
 *  4. se electrónico: insere em bank_transactions e actualiza accounts.balance
 *     (com bloqueio da linha SELECT ... FOR UPDATE para evitar corridas);
 *  5. recalcula os totais cash/bank do cash_register;
 *  6. COMMIT / ROLLBACK.
 *
 * Regra adicional: contas BANCO activas nunca ficam com saldo negativo.
 */

export type MovementInput = {
  companyId: number;
  userId?: number | null;
  type: "ENTRADA" | "SAIDA";
  category: string;
  amount: number;
  paymentMethod: "CASH" | "BANK" | "MPESA" | "EMOLA";
  bankAccountId?: number | null;
  description: string;
  reference?: { type?: string | null; id?: number | null };
  loanId?: number | null;
  amortizationLoanId?: number | null;
  tranzactionId?: number | null;
  customerId?: number | null;
  automatic?: boolean;
  /**
   * Pagamentos V2 (individual/bulk): o saldo da conta de destino já é
   * incrementado DENTRO da transacção SQL do próprio pagamento (passo 10.b de
   * addTranzaction / equivalente no bulk). Nesse caso o movimento de caixa
   * é registado (totais bank_*) mas o ledger da conta NÃO é tocado de novo —
   * evita crédito duplo do mesmo dinheiro.
   */
  skipAccountLedger?: boolean;
  /**
   * Portal do mutuário: o pagamento do cliente TEM de ser aceite mesmo fora
   * do expediente. Com esta flag, se não houver caixa ABERTO do dia, o
   * movimento cai no "Caixa do Sistema" (criado automaticamente) e fica
   * marcado para reconciliação quando um operador abrir o caixa real.
   */
  allowWithoutOpenRegister?: boolean;
};

// Métodos que movem dinheiro electrónico (totais bank_* do caixa).
export const isElectronic = (method: string): boolean =>
  method === "BANK" || method === "MPESA" || method === "EMOLA";

// Arredonda para 2 casas (dinheiro).
const round2 = (value: number) => Math.round(value * 100) / 100;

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
export const creditAccountInTransaction = async (params: {
  companyId: number;
  accountId: number;
  amount: number;
  description: string;
  userId?: number | null;
  cashRegisterId?: number | null;
  referenceType?: string | null;
  referenceId?: number | null;
  transaction: any;
}): Promise<{ newBalance: number }> => {
  const {
    companyId,
    accountId,
    amount,
    description,
    userId = null,
    cashRegisterId = null,
    referenceType = null,
    referenceId = null,
    transaction,
  } = params;

  const credit = round2(amount);
  if (!(credit > 0)) {
    throw { code: "INVALID_AMOUNT", message: "O valor a creditar deve ser maior que zero." };
  }

  const account: any = await AccountModel.findOne({
    where: { id: Number(accountId), companyId: Number(companyId) },
    transaction,
    lock: transaction?.LOCK ? transaction.LOCK.UPDATE : undefined,
  });
  if (!account) {
    throw { code: "ACCOUNT_NOT_FOUND", message: "Conta de destino não encontrada." };
  }

  const newBalance = round2((Number(account.getDataValue("balance")) || 0) + credit);
  await account.update({ balance: newBalance }, { transaction });

  await BankTransactionModel.create(
    {
      companyId: Number(companyId),
      accountId: Number(accountId),
      cashRegisterId: cashRegisterId ?? null,
      type: "ENTRADA",
      category: "REEMBOLSO_BANCO",
      amount: credit,
      balanceAfter: newBalance,
      description: String(description || "").slice(0, 255),
      referenceType: referenceType ?? null,
      referenceId: referenceId ?? null,
      createdBy: userId,
    },
    { transaction }
  );

  return { newBalance };
};

/**
 * DÉBITO ATÓMICO DA CONTA DE DESTINO (ESTORNO) — espelho exacto de
 * creditAccountInTransaction, chamado DENTRO da transacção SQL de estorno.
 *
 * Bloqueia a linha da conta (SELECT ... FOR UPDATE), decrementa o saldo e
 * cria o lançamento SAIDA (category: ESTORNO) no extrato real (bank_transactions)
 * — tudo no MESMO commit do estorno.
 */
export const debitAccountInTransaction = async (params: {
  companyId: number;
  accountId: number;
  amount: number;
  description: string;
  userId?: number | null;
  cashRegisterId?: number | null;
  referenceType?: string | null;
  referenceId?: number | null;
  transaction: any;
}): Promise<{ newBalance: number }> => {
  const {
    companyId,
    accountId,
    amount,
    description,
    userId = null,
    cashRegisterId = null,
    referenceType = null,
    referenceId = null,
    transaction,
  } = params;

  const debit = round2(amount);
  if (!(debit > 0)) {
    throw { code: "INVALID_AMOUNT", message: "O valor a debitar no estorno deve ser maior que zero." };
  }

  const account: any = await AccountModel.findOne({
    where: { id: Number(accountId), companyId: Number(companyId) },
    transaction,
    lock: transaction?.LOCK ? transaction.LOCK.UPDATE : undefined,
  });
  if (!account) {
    throw { code: "ACCOUNT_NOT_FOUND", message: "Conta de destino original não encontrada." };
  }

  const newBalance = round2((Number(account.getDataValue("balance")) || 0) - debit);
  await account.update({ balance: newBalance }, { transaction });

  await BankTransactionModel.create(
    {
      companyId: Number(companyId),
      accountId: Number(accountId),
      cashRegisterId: cashRegisterId ?? null,
      type: "SAIDA",
      category: "ESTORNO",
      amount: debit,
      balanceAfter: newBalance,
      description: String(description || "").slice(0, 255),
      referenceType: referenceType ?? null,
      referenceId: referenceId ?? null,
      createdBy: userId,
    },
    { transaction }
  );

  return { newBalance };
};

// Dia actual (YYYY-MM-DD) — igual ao resto do sistema.
export const todayKey = (): string => new Date().toISOString().slice(0, 10);

const sign = (type: string, amount: number): number =>
  type === "ENTRADA" ? round2(amount) : -round2(amount);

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
export const getOrCreateSystemRegister = async (companyId: number, transaction?: any): Promise<any> => {
  const existing: any = await CashRegisterModel.findOne({
    where: { companyId, userId: 0, status: "ABERTO", opening_date: todayKey() },
    order: [["id", "DESC"]],
    ...(transaction ? { transaction, lock: transaction.LOCK ? transaction.LOCK.UPDATE : undefined } : {}),
  });
  if (existing) return existing;

  try {
    const created: any = await CashRegisterModel.create(
      {
        companyId,
        userId: 0,
        opening_date: todayKey(),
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
      },
      ...(transaction ? [{ transaction }] : [])
    );
    console.log(`[TESOURARIA] Caixa do Sistema aberto automaticamente (empresa ${companyId}) — movimento fora de expediente`);
    return created;
  } catch (error: any) {
    // Corrida concorrente: outro processo criou entretanto — buscar e reutilizar.
    if (String(error?.name).includes("UniqueConstraint")) {
      const retry: any = await CashRegisterModel.findOne({
        where: { companyId, userId: 0, status: "ABERTO", opening_date: todayKey() },
        ...(transaction ? { transaction } : {}),
      });
      if (retry) return retry;
    }
    throw error;
  }
};

/**
 * REGISTO CENTRAL DE MOVIMENTOS — toda a lógica de dinheiro num só lugar.
 * Lança { code, message } em caso de regra violada (transacção revertida).
 */
export const registerMovement = async (input: MovementInput): Promise<any> => {
  const {
    companyId,
    userId = null,
    type,
    category,
    amount,
    paymentMethod,
    bankAccountId = null,
    description,
    reference,
    loanId = null,
    amortizationLoanId = null,
    tranzactionId = null,
    customerId = null,
    automatic = false,
    allowWithoutOpenRegister = false,
    skipAccountLedger = false,
  } = input;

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

  const transaction = await db.transaction();
  try {
    // ── Passo 1: caixa ABERTO do dia é obrigatório (diário de auditoria) ──
    let register: any = await CashRegisterModel.findOne({
      where: {
        companyId,
        status: "ABERTO",
        opening_date: todayKey(),
        // Movimentos automáticos podem chegar sem userId definido; nesse caso
        // aceita qualquer caixa aberto de hoje da empresa (o primeiro).
        ...(userId ? { userId } : {}),
      },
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
      register = await getOrCreateSystemRegister(companyId, transaction);
      usedSystemRegister = true;
    }

    // ── MODO ELECTRÓNICO: não exige caixa aberto ──
    // A empresa opera por conta bancária (saldo manual). O movimento continua
    // registado e auditável no Caixa do Sistema do dia.
    if (!register) {
      const { isElectronicCashMode } = await import("./cashModeService");
      if (await isElectronicCashMode(companyId)) {
        register = await getOrCreateSystemRegister(companyId, transaction);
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
    if (
      !isElectronic(paymentMethod) &&
      type === "ENTRADA" &&
      isCashLimitEnabled() &&
      !(CASH_LIMIT_EXEMPT_CATEGORIES as readonly string[]).includes(String(category))
    ) {
      const limite = getCashLimitMzn();
      // Posição física na gaveta: fundo de maneio contado na abertura
      // (counted_open — memorando; ver openingFundoMemo no cashRegisterService.
      // Registos antigos guardavam o fundo em opening_balance) + cash do dia.
      const fundoAbertura = register.getDataValue("counted_open");
      const naGaveta = round2(
        (Number(fundoAbertura != null ? fundoAbertura : register.getDataValue("opening_balance")) || 0) +
          (Number(register.getDataValue("total_cash_in")) || 0) -
          (Number(register.getDataValue("total_cash_out")) || 0)
      );
      const depoisDoMovimento = round2(naGaveta + round2(amount));
      if (depoisDoMovimento > limite) {
        throw {
          code: "CASH_LIMIT_EXCEEDED",
          message:
            `Limite de numerário em caixa excedido: ${depoisDoMovimento.toFixed(2)} MZN em gaveta ` +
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
    if (
      !isElectronic(paymentMethod) &&
      type === "SAIDA" &&
      !["DIFERENCA_CAIXA"].includes(String(category))
    ) {
      const fundoAbertura = register.getDataValue("counted_open");
      const naGaveta = round2(
        (Number(fundoAbertura != null ? fundoAbertura : register.getDataValue("opening_balance")) || 0) +
          (Number(register.getDataValue("total_cash_in")) || 0) -
          (Number(register.getDataValue("total_cash_out")) || 0)
      );
      if (round2(amount) > naGaveta) {
        throw {
          code: "INSUFFICIENT_CASH",
          message:
            `Numerário insuficiente na gaveta do caixa (disponível: ${naGaveta.toFixed(2)} MZN; solicitado: ${round2(amount).toFixed(2)} MZN). ` +
            `Efectue um REFORÇO DE CAIXA a partir do Cofre Central antes de realizar a saída.`,
          dinheiro_em_caixa: naGaveta,
          solicitado: round2(amount),
        };
      }
    }

    // ── Passo 2: validações de método/conta ──
    let account: any = null;
    if (isElectronic(paymentMethod)) {
      if (!bankAccountId) {
        throw { code: "BANK_ACCOUNT_REQUIRED", message: "Conta bancária obrigatória para pagamentos electrónicos." };
      }
      account = await AccountModel.findOne({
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

    const movement: any = await CashMovementModel.create(
      {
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
        referenceType: reference?.type ?? null,
        referenceId: reference?.id ?? null,
        isAutomatic: automatic,
        createdBy: userId,
      },
      { transaction }
    );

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

      await account.update({ balance: newBalance }, { transaction });

      await BankTransactionModel.create(
        {
          companyId,
          accountId: bankAccountId,
          cashRegisterId: register.getDataValue("id"),
          type,
          // Mapeia a categoria do caixa para a categoria do extrato bancário.
          category: mapToBankCategory(category),
          amount: round2(amount),
          balanceAfter: newBalance,
          description: finalDescription,
          referenceType: reference?.type ?? null,
          referenceId: reference?.id ?? null,
          createdBy: userId,
        },
        { transaction }
      );
    }

    // ── Passo 5: recalcular totais CASH/BANK do caixa (fonte de verdade) ──
    await recalculateRegisterTotals(register.getDataValue("id"), transaction);

    await transaction.commit();

    // ── RAZÃO CONTABILÍSTICO (Partidas Dobradas): Despesas Operacionais (OPEX) ──
    if (type === "SAIDA" && !["DESEMBOLSO", "DEPOSITO_BANCO"].includes(String(category))) {
      try {
        const { recordExpenseLedger } = await import("./generalLedgerService");
        await recordExpenseLedger({
          companyId,
          cashMovementId: movement.getDataValue("id"),
          category,
          amount,
          paymentMethod,
          bankAccountId,
          description: finalDescription,
          userId: userId || undefined,
        });
      } catch (ledgerErr: any) {
        console.error("[GeneralLedger] Erro ao lançar despesa no razão:", ledgerErr?.message || ledgerErr);
      }
    }

    if (automatic) {
      console.log(
        `[TESOURARIA] ${type}/${category}/${paymentMethod} ${round2(amount)} MZN — caixa #${register.getDataValue("id")}${usedSystemRegister ? " (SISTEMA/portal)" : ""}` +
        (account ? ` · conta #${bankAccountId}` : "")
      );
    }
    return movement;
  } catch (error: any) {
    await transaction.rollback();
    throw error;
  }
};

/**
 * Mapeia a categoria do caixa para a categoria do extrato bancário.
 * Categorias manuais em conta bancária são registadas como OUTROS no extrato.
 */
const mapToBankCategory = (category: string): string => {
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

export interface DisbursedLoanReversalItem {
  originalMovementId: number;
  originalCategory: string;
  reverseType: "ENTRADA" | "SAIDA";
  paymentMethod: string;
  bankAccountId: number | null;
  accountLabel: string;
  amount: number;
  newBalance: number | null;
}

export interface DisbursedLoanReversalResult {
  reversedCount: number;
  principalReturned: number;
  adminFeeReversed: number;
  items: DisbursedLoanReversalItem[];
}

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
export const reverseLoanDisbursementInTransaction = async (params: {
  companyId: number;
  loanId: number;
  accountNumber?: number | string | null;
  customerId?: number | null;
  userId?: number | null;
  reason?: string;
  transaction: any;
}): Promise<DisbursedLoanReversalResult> => {
  const {
    companyId,
    loanId,
    accountNumber = null,
    customerId = null,
    userId = null,
    reason = "Invalidação de crédito desembolsado",
    transaction,
  } = params;

  const originalMovements: any[] = (await CashMovementModel.findAll({
    where: {
      companyId: Number(companyId),
      loanId: Number(loanId),
      category: { [Op.in]: ["DESEMBOLSO", "TAXA_ADMIN"] },
      amortizationLoanId: null,
      tranzactionId: null,
    },
    order: [["id", "ASC"]],
    transaction,
  })) as any[];

  if (originalMovements.length === 0) {
    return { reversedCount: 0, principalReturned: 0, adminFeeReversed: 0, items: [] };
  }

  const existingReversals: any[] = (await CashMovementModel.findAll({
    where: {
      companyId: Number(companyId),
      loanId: Number(loanId),
      category: "ESTORNO",
      referenceType: "loan_disbursement_reversal",
    },
    attributes: ["referenceId"],
    transaction,
    raw: true,
  })) as any[];

  const alreadyReversedIds = new Set<number>(
    existingReversals.map((r: any) => Number(r.referenceId)).filter((n) => Number.isFinite(n) && n > 0)
  );

  const pendingMovements = originalMovements.filter(
    (m) => !alreadyReversedIds.has(Number(m.getDataValue("id")))
  );

  if (pendingMovements.length === 0) {
    return { reversedCount: 0, principalReturned: 0, adminFeeReversed: 0, items: [] };
  }

  // Resolver caixa do dia dentro da mesma transacção:
  // 1) caixa aberto do operador; 2) qualquer caixa aberto da empresa hoje; 3) Caixa do Sistema.
  let register: any = null;
  if (userId) {
    register = await CashRegisterModel.findOne({
      where: { companyId: Number(companyId), userId: Number(userId), status: "ABERTO", opening_date: todayKey() },
      order: [["id", "DESC"]],
      lock: transaction?.LOCK ? transaction.LOCK.UPDATE : undefined,
      transaction,
    });
  }
  if (!register) {
    register = await CashRegisterModel.findOne({
      where: { companyId: Number(companyId), status: "ABERTO", opening_date: todayKey() },
      order: [["id", "DESC"]],
      lock: transaction?.LOCK ? transaction.LOCK.UPDATE : undefined,
      transaction,
    });
  }
  if (!register) {
    register = await getOrCreateSystemRegister(Number(companyId), transaction);
  }
  const registerId = Number(register.getDataValue("id"));

  let principalReturned = 0;
  let adminFeeReversed = 0;
  const items: DisbursedLoanReversalItem[] = [];

  for (const orig of pendingMovements) {
    const origId = Number(orig.getDataValue("id"));
    const origType = String(orig.getDataValue("type") || "").toUpperCase();
    const origCategory = String(orig.getDataValue("category") || "").toUpperCase();
    const origMethod = String(orig.getDataValue("paymentMethod") || "CASH").toUpperCase();
    const origBankAccountId = orig.getDataValue("bankAccountId")
      ? Number(orig.getDataValue("bankAccountId"))
      : null;
    const origAmount = round2(Number(orig.getDataValue("amount")) || 0);
    if (!(origAmount > 0)) continue;

    // Movimento inverso exacto: SAIDA (desembolso) → ENTRADA; ENTRADA (taxa admin) → SAIDA
    const reverseType: "ENTRADA" | "SAIDA" = origType === "SAIDA" ? "ENTRADA" : "SAIDA";
    const description = (
      origCategory === "DESEMBOLSO"
        ? `Estorno de desembolso (devolução à origem) — crédito #${loanId} · conta ${accountNumber ?? loanId} (${reason})`
        : `Estorno de taxa administrativa — crédito #${loanId} · conta ${accountNumber ?? loanId} (${reason})`
    ).slice(0, 255);

    await CashMovementModel.create(
      {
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
        customerId: customerId ?? (orig.getDataValue("customerId") ? Number(orig.getDataValue("customerId")) : null),
        referenceType: "loan_disbursement_reversal",
        referenceId: origId,
        isAutomatic: true,
        createdBy: userId,
      },
      { transaction }
    );

    let accountLabel = "Caixa (Numerário)";
    let newBalance: number | null = null;

    if (isElectronic(origMethod) && origBankAccountId) {
      const account: any = await AccountModel.findOne({
        where: { id: origBankAccountId, companyId: Number(companyId) },
        transaction,
        lock: transaction?.LOCK ? transaction.LOCK.UPDATE : undefined,
      });
      if (account) {
        const current = Number(account.getDataValue("balance")) || 0;
        const delta = reverseType === "ENTRADA" ? origAmount : -origAmount;
        newBalance = round2(current + delta);
        await account.update({ balance: newBalance }, { transaction });

        await BankTransactionModel.create(
          {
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
          },
          { transaction }
        );

        const bankName = String(account.getDataValue("bank_name") || "Conta");
        const accNum = String(account.getDataValue("accountNumber") || "").trim();
        accountLabel = accNum ? `${bankName} (${accNum})` : bankName;
      }
    }

    if (origCategory === "DESEMBOLSO") {
      principalReturned = round2(principalReturned + origAmount);
    } else if (origCategory === "TAXA_ADMIN") {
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

  await recalculateRegisterTotals(registerId, transaction);

  return {
    reversedCount: items.length,
    principalReturned,
    adminFeeReversed,
    items,
  };
};

/**
 * Recalcula os 4 totais do caixa a partir dos movimentos persistidos
 * (total_in/out globais + total_cash_in/out + total_bank_in/out).
 * Exportado também para o cashRegisterService (fecho do caixa).
 */
export const recalculateRegisterTotals = async (registerId: number, transaction?: any): Promise<{
  totalIn: number; totalOut: number; totalCashIn: number; totalCashOut: number; totalBankIn: number; totalBankOut: number;
}> => {
  const rows: any[] = (await CashMovementModel.findAll({
    where: { cashRegisterId: registerId },
    attributes: ["type", "paymentMethod", "amount"],
    raw: true,
    ...(transaction ? { transaction } : {}),
  })) as any[];

  let totalIn = 0, totalOut = 0, totalCashIn = 0, totalCashOut = 0, totalBankIn = 0, totalBankOut = 0;
  rows.forEach((row) => {
    const amount = Number(row.amount) || 0;
    const electronic = isElectronic(String(row.paymentMethod));
    if (row.type === "ENTRADA") {
      totalIn += amount;
      if (electronic) totalBankIn += amount; else totalCashIn += amount;
    } else {
      totalOut += amount;
      if (electronic) totalBankOut += amount; else totalCashOut += amount;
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
  await CashRegisterModel.update(
    {
      total_in: totals.totalIn,
      total_out: totals.totalOut,
      total_cash_in: totals.totalCashIn,
      total_cash_out: totals.totalCashOut,
      total_bank_in: totals.totalBankIn,
      total_bank_out: totals.totalBankOut,
    },
    {
      where: { id: registerId },
      ...(transaction ? { transaction } : {}),
    }
  );
  return totals;
};

/**
 * TRANSFERÊNCIA entre duas contas da carteira (ex.: FNB → BCI).
 * Cria SAIDA na origem + ENTRADA no destino, ambas categoria TRANSFERENCIA,
 * na mesma transacção. Respeita saldo não-negativo na origem.
 */
export const transferBetweenAccounts = async (params: {
  companyId: number;
  userId?: number | null;
  fromAccountId: number;
  toAccountId: number;
  amount: number;
  description?: string;
}): Promise<any> => {
  const { companyId, userId = null, fromAccountId, toAccountId, amount } = params;
  if (fromAccountId === toAccountId) {
    throw { code: "INVALID_TRANSFER", message: "Origem e destino têm de ser contas diferentes." };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw { code: "INVALID_AMOUNT", message: "O valor da transferência deve ser maior que zero." };
  }

  // Origem: SAIDA / TRANSFERENCIA (valida saldo dentro do registerMovement).
  const out = await registerMovement({
    companyId,
    userId,
    type: "SAIDA",
    category: "TRANSFERENCIA",
    amount,
    paymentMethod: "BANK",
    bankAccountId: fromAccountId,
    description: params.description?.trim() || `Transferência para conta #${toAccountId}`,
    reference: { type: "accounts", id: toAccountId },
    automatic: true,
  });

  // Destino: ENTRADA / TRANSFERENCIA.
  await registerMovement({
    companyId,
    userId,
    type: "ENTRADA",
    category: "TRANSFERENCIA",
    amount,
    paymentMethod: "BANK",
    bankAccountId: toAccountId,
    description: params.description?.trim() || `Transferência recebida da conta #${fromAccountId}`,
    reference: { type: "accounts", id: fromAccountId },
    automatic: true,
  });

  return out;
};

/**
 * DEPÓSITO de dinheiro físico no banco (casa de moeda CASH→BANK).
 * Cria SAIDA/CASH (DEPOSITO_BANCO) + ENTRADA/BANK (DEPOSITO_CAIXA) na mesma
 * transacção lógica. O caixa ABERTO é validado pelas duas chamadas.
 */
export const transferCashToBank = async (params: {
  companyId: number;
  userId?: number | null;
  toAccountId: number;
  amount: number;
  description?: string;
}): Promise<any> => {
  const { companyId, userId = null, toAccountId, amount } = params;
  if (!Number.isFinite(amount) || amount <= 0) {
    throw { code: "INVALID_AMOUNT", message: "O valor do depósito deve ser maior que zero." };
  }

  // Passo 1 — sai dinheiro físico da gaveta.
  const out = await registerMovement({
    companyId,
    userId,
    type: "SAIDA",
    category: "DEPOSITO_BANCO",
    amount,
    paymentMethod: "CASH",
    description: params.description?.trim() || `Depósito no banco (conta #${toAccountId})`,
    reference: { type: "accounts", id: toAccountId },
    automatic: true,
  });

  // Passo 2 — entra dinheiro electrónico na conta.
  await registerMovement({
    companyId,
    userId,
    type: "ENTRADA",
    category: "DEPOSITO_BANCO",
    amount,
    paymentMethod: "BANK",
    bankAccountId: toAccountId,
    description: params.description?.trim() || `Depósito em dinheiro (do caixa do dia)`,
    reference: { type: "cash_movements", id: Number(out?.getDataValue?.("id")) || null },
    automatic: true,
  });

  return out;
};

/**
 * LEVANTAMENTO de dinheiro físico no banco (BANK→CASH).
 * SAIDA/BANK na conta + ENTRADA/CASH no caixa.
 */
export const transferBankToCash = async (params: {
  companyId: number;
  userId?: number | null;
  fromAccountId: number;
  amount: number;
  description?: string;
}): Promise<any> => {
  const { companyId, userId = null, fromAccountId, amount } = params;
  if (!Number.isFinite(amount) || amount <= 0) {
    throw { code: "INVALID_AMOUNT", message: "O valor do levantamento deve ser maior que zero." };
  }

  // Passo 1 — sai dinheiro electrónico da conta (valida saldo).
  const out = await registerMovement({
    companyId,
    userId,
    type: "SAIDA",
    category: "LEVANTAMENTO_BANCO",
    amount,
    paymentMethod: "BANK",
    bankAccountId: fromAccountId,
    description: params.description?.trim() || `Levantamento em dinheiro (conta #${fromAccountId})`,
    reference: { type: "accounts", id: fromAccountId },
    automatic: true,
  });

  // Passo 2 — entra dinheiro físico na gaveta.
  await registerMovement({
    companyId,
    userId,
    type: "ENTRADA",
    category: "LEVANTAMENTO_BANCO",
    amount,
    paymentMethod: "CASH",
    description: params.description?.trim() || `Levantamento em dinheiro recebido`,
    reference: { type: "bank_movements", id: Number(out?.getDataValue?.("id")) || null },
    automatic: true,
  });

  return out;
};

/**
 * Saldo agregado da carteira (para o card "Saldo em Bancos" do dashboard):
 * soma accounts.balance por tipo, opcionalmente só activas.
 */
export const getWalletTotals = async (companyId: number): Promise<{
  bank: number; cash: number; mobile: number; ewallet: number; total: number;
}> => {
  const accounts: any[] = (await AccountModel.findAll({
    where: { companyId, is_active: 1 },
    attributes: ["type", "balance"],
    raw: true,
  })) as any[];

  const totals = { bank: 0, cash: 0, mobile: 0, ewallet: 0, total: 0 };
  accounts.forEach((a) => {
    const balance = Number(a.balance) || 0;
    const type = String(a.type);
    if (type === "BANCO") totals.bank += balance;
    else if (type === "CAIXA_FISICO") totals.cash += balance;
    else if (type === "MOBILE_MONEY") totals.mobile += balance;
    else totals.ewallet += balance;
    totals.total += balance;
  });

  return {
    bank: round2(totals.bank),
    cash: round2(totals.cash),
    mobile: round2(totals.mobile),
    ewallet: round2(totals.ewallet),
    total: round2(totals.total),
  };
};

// Re-exportações para os controladores não importarem múltiplos módulos.
export { ACCOUNT_PURPOSES, ACCOUNT_TYPES };
