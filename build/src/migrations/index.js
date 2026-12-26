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
exports.runMigrations = void 0;
const db_1 = require("../database/db");
const hasColumn = (table, column) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const [rows] = yield db_1.db.query(`SHOW COLUMNS FROM \`${table}\` LIKE '${column}'`);
        return rows.length > 0;
    }
    catch (_a) {
        return false;
    }
});
const hasTable = (table) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const [rows] = yield db_1.db.query(`SHOW TABLES LIKE '${table}'`);
        return rows.length > 0;
    }
    catch (_b) {
        return false;
    }
});
const hasForeignKey = (table, constraint) => __awaiter(void 0, void 0, void 0, function* () {
    const [rows] = yield db_1.db.query(`SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?`, { replacements: [table, constraint] });
    return rows.length > 0;
});
const addForeignKeyIfMissing = (table, constraint, column, referencedTable, referencedColumn, onDelete, results) => __awaiter(void 0, void 0, void 0, function* () {
    if (yield hasForeignKey(table, constraint)) {
        results.skipped += 1;
        return;
    }
    try {
        yield db_1.db.query(`ALTER TABLE \`${table}\` ADD CONSTRAINT \`${constraint}\`
       FOREIGN KEY (\`${column}\`) REFERENCES \`${referencedTable}\` (\`${referencedColumn}\`)
       ON UPDATE CASCADE ON DELETE ${onDelete}`);
        results.applied += 1;
        console.log(`[Migration] FK ${table}.${column} -> ${referencedTable}.${referencedColumn} adicionada`);
    }
    catch (error) {
        results.errors.push(`FK ${constraint}: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
        console.error(`[Migration] Erro na FK ${constraint}:`, (error === null || error === void 0 ? void 0 : error.message) || error);
    }
});
const dropForeignKeyIfExists = (table, constraint, results) => __awaiter(void 0, void 0, void 0, function* () {
    if (!(yield hasForeignKey(table, constraint)))
        return;
    try {
        yield db_1.db.query(`ALTER TABLE \`${table}\` DROP FOREIGN KEY \`${constraint}\``);
        results.applied += 1;
        console.log(`[Migration] FK ${constraint} removida`);
    }
    catch (error) {
        results.errors.push(`DROP FK ${constraint}: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
    }
});
const dropColumnIfExists = (table, column, results) => __awaiter(void 0, void 0, void 0, function* () {
    if (!(yield hasColumn(table, column)))
        return;
    try {
        yield db_1.db.query(`ALTER TABLE \`${table}\` DROP COLUMN \`${column}\``);
        results.applied += 1;
        console.log(`[Migration] Coluna ${table}.${column} removida`);
    }
    catch (error) {
        results.errors.push(`DROP ${table}.${column}: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
    }
});
const hasIndex = (table, indexName) => __awaiter(void 0, void 0, void 0, function* () {
    const [rows] = yield db_1.db.query(`SHOW INDEX FROM \`${table}\` WHERE Key_name = ?`, {
        replacements: [indexName],
    });
    return rows.length > 0;
});
const addUniqueIndexIfMissing = (table, indexName, columns, results) => __awaiter(void 0, void 0, void 0, function* () {
    if (yield hasIndex(table, indexName)) {
        results.skipped += 1;
        return;
    }
    try {
        yield db_1.db.query(`ALTER TABLE \`${table}\` ADD UNIQUE KEY \`${indexName}\` (${columns.map((column) => `\`${column}\``).join(", ")})`);
        results.applied += 1;
        console.log(`[Migration] Índice único ${table}.${indexName} adicionado`);
    }
    catch (error) {
        results.errors.push(`INDEX ${table}.${indexName}: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
        console.error(`[Migration] Erro no índice ${table}.${indexName}:`, (error === null || error === void 0 ? void 0 : error.message) || error);
    }
});
// Índice simples (não único) — ex.: idx_company_purpose_active em accounts.
const addIndexIfMissing = (table, indexName, columns, results) => __awaiter(void 0, void 0, void 0, function* () {
    if (yield hasIndex(table, indexName)) {
        results.skipped += 1;
        return;
    }
    try {
        yield db_1.db.query(`ALTER TABLE \`${table}\` ADD INDEX \`${indexName}\` (${columns.map((column) => `\`${column}\``).join(", ")})`);
        results.applied += 1;
        console.log(`[Migration] Índice ${table}.${indexName} adicionado`);
    }
    catch (error) {
        results.errors.push(`INDEX ${table}.${indexName}: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
        console.error(`[Migration] Erro no índice ${table}.${indexName}:`, (error === null || error === void 0 ? void 0 : error.message) || error);
    }
});
const addColumnIfMissing = (table, column, definition, results) => __awaiter(void 0, void 0, void 0, function* () {
    if (yield hasColumn(table, column)) {
        results.skipped += 1;
        return;
    }
    try {
        yield db_1.db.query(`ALTER TABLE \`${table}\` ADD COLUMN ${column} ${definition}`);
        results.applied += 1;
        console.log(`[Migration] Coluna ${table}.${column} adicionada`);
    }
    catch (error) {
        results.errors.push(`ALTER ${table}.${column}: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
        console.error(`[Migration] Erro em ${table}.${column}:`, (error === null || error === void 0 ? void 0 : error.message) || error);
    }
});
const columnType = (table, column) => __awaiter(void 0, void 0, void 0, function* () {
    var _c;
    try {
        const [rows] = yield db_1.db.query(`SHOW COLUMNS FROM \`${table}\` LIKE '${column}'`);
        return ((_c = rows[0]) === null || _c === void 0 ? void 0 : _c.Type) || null;
    }
    catch (_d) {
        return null;
    }
});
/**
 * MODIFY COLUMN apenas quando o tipo actual difere do desejado.
 * Antes isto corria em TODOS os arranques — cada MODIFY reconstrói a tabela
 * inteira (customer_loans pode ser grande) e várias instâncias arrancando em
 * paralelo enfileiravam ALTERs durante horas, bloqueando o servidor.
 */
const modifyColumnType = (table, column, definition, results) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const current = (yield columnType(table, column)) || "";
        const wantedType = definition.split(" ")[0].toUpperCase(); // ex.: DECIMAL(15,2)
        const currentUpper = current.toUpperCase();
        if (currentUpper.startsWith(wantedType)) {
            results.skipped += 1;
            return;
        }
        yield db_1.db.query(`ALTER TABLE \`${table}\` MODIFY COLUMN \`${column}\` ${definition}`);
        results.applied += 1;
        console.log(`[Migration] Tipo ${table}.${column} ajustado para ${definition}`);
    }
    catch (error) {
        results.errors.push(`MODIFY ${table}.${column}: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
        console.error(`[Migration] Erro ao ajustar ${table}.${column}:`, (error === null || error === void 0 ? void 0 : error.message) || error);
    }
});
const createTableIfMissing = (table, ddl, results) => __awaiter(void 0, void 0, void 0, function* () {
    if (yield hasTable(table)) {
        results.skipped += 1;
        return;
    }
    try {
        yield db_1.db.query(ddl);
        results.applied += 1;
        console.log(`[Migration] Tabela ${table} criada`);
    }
    catch (error) {
        results.errors.push(`CREATE ${table}: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
        console.error(`[Migration] Erro ao criar ${table}:`, (error === null || error === void 0 ? void 0 : error.message) || error);
    }
});
/**
 * Aplica todas as migrações (idempotente). Não lança excepções — devolve
 * um resumo com o número de migrações aplicadas, já existentes e erros.
 */
const runMigrations = () => __awaiter(void 0, void 0, void 0, function* () {
    var _e, _f, _g, _h, _j;
    const results = { applied: 0, skipped: 0, errors: [] };
    // ==================== COLUNAS ====================
    // Chave técnica da conta. Mantida nullable nesta fase para permitir a
    // reconciliação dos dados históricos antes de criar as FKs.
    yield addColumnIfMissing("customer_loans", "customerId", "INTEGER NULL", results);
    yield addColumnIfMissing("amortization_loans", "customerId", "INTEGER NULL", results);
    yield addColumnIfMissing("tranzactions", "customerId", "INTEGER NULL", results);
    yield addColumnIfMissing("customer_documents", "customerId", "INTEGER NULL", results);
    yield addColumnIfMissing("debts", "customerId", "INTEGER NULL", results);
    yield addColumnIfMissing("notifications", "userId", "INTEGER NULL", results);
    yield addColumnIfMissing("notifications", "customerId", "INTEGER NULL", results);
    // Identificação institucional para relatórios regulatórios (Banco de Moçambique)
    yield addColumnIfMissing("companies", "bairro", "VARCHAR(100) NULL", results);
    yield addColumnIfMissing("companies", "cidade", "VARCHAR(100) NULL", results);
    yield addColumnIfMissing("companies", "numberOfEmployees", "INTEGER NULL", results);
    yield addColumnIfMissing("companies", "activityStartDate", "VARCHAR(50) NULL", results);
    yield addColumnIfMissing("companies", "representedInstitutions", "VARCHAR(255) NULL", results);
    // Valores financeiros devem usar decimal para evitar erros de arredondamento
    // binário típicos de FLOAT.
    yield modifyColumnType("customer_loans", "amount", "DECIMAL(15,2) NOT NULL", results);
    yield modifyColumnType("customer_loans", "interestRate", "DECIMAL(8,4) NOT NULL", results);
    yield modifyColumnType("customer_loans", "administrativeFee", "DECIMAL(15,6) NOT NULL DEFAULT 0", results);
    yield modifyColumnType("amortization_loans", "amortization", "DECIMAL(15,2) NOT NULL", results);
    yield modifyColumnType("amortization_loans", "rateAmount", "DECIMAL(15,2) NOT NULL", results);
    yield modifyColumnType("amortization_loans", "installment", "DECIMAL(15,2) NOT NULL", results);
    yield modifyColumnType("amortization_loans", "remainingBalance", "DECIMAL(15,2) NULL", results);
    yield modifyColumnType("amortization_loans", "paidAmount", "DECIMAL(15,2) NULL DEFAULT 0", results);
    yield modifyColumnType("tranzactions", "amount", "DECIMAL(15,2) NOT NULL", results);
    yield addColumnIfMissing("tranzactions", "totalAmount", "DECIMAL(15,2) NULL", results);
    yield modifyColumnType("tranzactions", "latePaymentInterest", "DECIMAL(15,2) NOT NULL", results);
    yield modifyColumnType("tranzactions", "interestRateAmount", "DECIMAL(15,2) NOT NULL", results);
    yield modifyColumnType("tranzactions", "discountAmount", "DECIMAL(15,2) NULL DEFAULT 0", results);
    yield modifyColumnType("debts", "debtAmount", "DECIMAL(15,2) NOT NULL", results);
    yield modifyColumnType("interest_rates", "tax", "DECIMAL(8,4) NOT NULL", results);
    yield modifyColumnType("interest_rates", "administrativeFee", "DECIMAL(15,6) NOT NULL DEFAULT 0", results);
    yield modifyColumnType("loan_guarantees", "purchaseAmount", "DECIMAL(15,2) NULL", results);
    // DIAGNÓSTICO DA TAXA ADMINISTRATIVA (0,01% = 0.0001): a coluna TEM de ser
    // DECIMAL(15,6) nos dois lados. O log fica em cada arranque/deploy para que
    // um "volta a zero" possa ser atribuído ao schema (aqui) ou à aplicação.
    try {
        const [rateType, loanType] = yield Promise.all([
            columnType("interest_rates", "administrativeFee"),
            columnType("customer_loans", "administrativeFee"),
        ]);
        const okRate = String(rateType || "").toLowerCase().startsWith("decimal(15,6)");
        const okLoan = String(loanType || "").toLowerCase().startsWith("decimal(15,6)");
        const linha = `[Migration] administrativeFee — interest_rates=${rateType || "ausente"} · customer_loans=${loanType || "ausente"}`;
        if (okRate && okLoan) {
            console.log(linha);
        }
        else {
            console.warn(`${linha} — ATENÇÃO: precisão insuficiente para 0,01% (esperado DECIMAL(15,6)).`);
        }
    }
    catch (error) {
        results.errors.push(`DIAGNÓSTICO administrativeFee: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
    }
    // Credenciais enviadas (clientes) — enviar credenciais de acesso ao portal
    yield addColumnIfMissing("customers", "credentialsSent", "INTEGER DEFAULT 0", results);
    yield addColumnIfMissing("customers", "interestRateId", "INTEGER NULL", results);
    yield addColumnIfMissing("customers", "credentialsSentAt", "VARCHAR(255)", results);
    // Credenciais enviadas (utilizadores internos)
    yield addColumnIfMissing("users", "credentialsSent", "INTEGER DEFAULT 0", results);
    yield addColumnIfMissing("users", "credentialsSentAt", "VARCHAR(255)", results);
    // Taxa administrativa do crédito (fluxo dinâmico até ao contrato)
    yield addColumnIfMissing("customer_loans", "administrativeFee", "FLOAT NOT NULL DEFAULT 0", results);
    // Data real de desembolso do crédito (base do plano de amortização)
    yield addColumnIfMissing("customer_loans", "disbursementDate", "VARCHAR(255)", results);
    // Autorização de envio de SMS (só o Admin altera)
    yield addColumnIfMissing("companies", "smsEnabled", "INTEGER NOT NULL DEFAULT 1", results);
    // ==================== FLUXO DE SUBSCRIÇÃO (cadastro público de empresas) ====================
    // companies: ciclo de aprovação pelo Super Admin + dados do cadastro da landing.
    yield addColumnIfMissing("companies", "approval_status", "ENUM('PENDENTE','APROVADA','REJEITADA','SUSPENSA') NOT NULL DEFAULT 'PENDENTE'", results);
    yield addColumnIfMissing("companies", "nuit", "VARCHAR(20) NULL", results);
    yield addColumnIfMissing("companies", "phone", "VARCHAR(20) NULL", results);
    yield addColumnIfMissing("companies", "email", "VARCHAR(100) NULL", results);
    yield addColumnIfMissing("companies", "license_number", "VARCHAR(100) NULL", results);
    yield addColumnIfMissing("companies", "plan", "ENUM('STARTER','CRESCIMENTO','PROFISSIONAL') NOT NULL DEFAULT 'CRESCIMENTO'", results);
    yield addColumnIfMissing("companies", "requested_at", "DATETIME NULL DEFAULT CURRENT_TIMESTAMP", results);
    yield addColumnIfMissing("companies", "approved_at", "DATETIME NULL", results);
    yield addColumnIfMissing("companies", "approved_by", "INTEGER NULL", results);
    yield addColumnIfMissing("companies", "rejection_reason", "TEXT NULL", results);
    // Empresas já existentes na plataforma são consideradas aprovadas.
    try {
        yield db_1.db.query("UPDATE companies SET approval_status = 'APROVADA', approved_at = COALESCE(approved_at, NOW()) WHERE approval_status IS NULL OR approval_status = 'PENDENTE' AND created_at < NOW() - INTERVAL 1 DAY");
    }
    catch ( /* coluna created_at pode não existir — ignora */_k) { /* coluna created_at pode não existir — ignora */ }
    // users: is_active (conta de admin da empresa criada inactiva até aprovação)
    yield addColumnIfMissing("users", "is_active", "TINYINT(1) NOT NULL DEFAULT 1", results);
    // Chave para o plano de subscrição escolhido (FK lógica subscription_plans)
    yield addColumnIfMissing("companies", "plan_id", "INTEGER NULL", results);
    // ==================== TABELA: PLANOS DE SUBSCRIÇÃO ====================
    yield createTableIfMissing("subscription_plans", `CREATE TABLE IF NOT EXISTS subscription_plans (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(50) NOT NULL,
      slug VARCHAR(50) UNIQUE,
      price_mzn DECIMAL(10,2) NOT NULL,
      max_clients INT NOT NULL,
      features JSON,
      is_popular BOOLEAN DEFAULT FALSE,
      is_active BOOLEAN DEFAULT TRUE,
      created_at DATETIME DEFAULT NOW()
    )`, results);
    // Seed one-time dos 3 planos base (só insere quando a tabela está vazia)
    try {
        const [planCount] = yield db_1.db.query("SELECT COUNT(*) AS total FROM subscription_plans");
        if (Number((_e = planCount[0]) === null || _e === void 0 ? void 0 : _e.total) === 0) {
            yield db_1.db.query(`INSERT INTO subscription_plans (name, slug, price_mzn, max_clients, features, is_popular, is_active, created_at) VALUES
         ('Starter', 'starter', 2500, 100, '["Até 100 clientes","Relatórios BM","Suporte WhatsApp"]', 0, 1, NOW()),
         ('Crescimento', 'crescimento', 4500, 500, '["Até 500 clientes","Tudo do Starter","Caixa Multi-contas","Alertas SMS"]', 1, 1, NOW()),
         ('Profissional', 'profissional', 8500, 999999, '["Clientes ilimitados","Tudo do Crescimento","API Completa","Suporte Prioritário"]', 0, 1, NOW())`);
            results.applied += 1;
            console.log("[Migration] Planos de subscrição base criados (Starter, Crescimento, Profissional)");
        }
        else {
            results.skipped += 1;
        }
    }
    catch (error) {
        results.errors.push(`SEED subscription_plans: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
    }
    // Ocultar cláusula de seguro (VIGÉSIMA PRIMEIRA) no contrato de concessão
    yield addColumnIfMissing("companies", "contractHideInsuranceClause", "INTEGER NOT NULL DEFAULT 0", results);
    // Fotografia tipo passe do mutuário (auto-cadastro público no portal)
    yield addColumnIfMissing("customers", "passportPhotoUrl", "VARCHAR(255)", results);
    // Conta criada pelo próprio mutuário no portal (selo "Auto-cadastro" nas grelhas)
    yield addColumnIfMissing("customers", "isSelfRegistered", "INTEGER NOT NULL DEFAULT 0", results);
    // ==================== MUTUÁRIOS PF/PJ ====================
    // Tipo de mutuário: PF = pessoa física (padrão histórico), PJ = empresa.
    // Registos antigos ficam como PF; os campos de pessoa física passam a ser
    // opcionais porque as empresas não os têm.
    yield addColumnIfMissing("customers", "customerType", "ENUM('PF','PJ') NOT NULL DEFAULT 'PF'", results);
    // Dados da empresa (só preenchidos quando customerType = 'PJ')
    yield addColumnIfMissing("customers", "companyLegalRepresentative", "VARCHAR(255)", results);
    yield addColumnIfMissing("customers", "companyRepresentativeIdNumber", "VARCHAR(255)", results);
    yield addColumnIfMissing("customers", "companyRepresentativeIdExpiry", "VARCHAR(255)", results);
    yield addColumnIfMissing("customers", "companyRepresentativeIdIssuer", "VARCHAR(255)", results);
    yield addColumnIfMissing("customers", "companyLicenseNumber", "VARCHAR(255)", results);
    yield addColumnIfMissing("customers", "companyMainActivity", "VARCHAR(255)", results);
    // Género, estado civil e data de nascimento tornam-se opcionais para
    // acomodar mutuários do tipo Empresa (PJ).
    yield modifyColumnType("customers", "sex", "VARCHAR(255) NULL DEFAULT NULL", results);
    yield modifyColumnType("customers", "maritalStatus", "VARCHAR(255) NULL DEFAULT NULL", results);
    yield modifyColumnType("customers", "customerDateOfBirth", "VARCHAR(255) NULL DEFAULT NULL", results);
    // ==================== TABELAS ====================
    // Mensagens de WhatsApp (password reset / notificações)
    yield createTableIfMissing("whatsapp_messages", `CREATE TABLE IF NOT EXISTS whatsapp_messages (
      id INTEGER PRIMARY KEY AUTO_INCREMENT,
      companyId INTEGER NOT NULL,
      phone VARCHAR(50) NOT NULL,
      accountNumber VARCHAR(50),
      customerId INTEGER NULL,
      customerName VARCHAR(255),
      messageType VARCHAR(100) NOT NULL,
      messageBody TEXT NOT NULL,
      status VARCHAR(50) DEFAULT 'queued',
      direction VARCHAR(50) DEFAULT 'outbound',
      payloadJson TEXT,
      createdAt DATETIME,
      updatedAt DATETIME
    )`, results);
    // Fila de SMS (gateway BulkSMM) — essencial para o serviço de SMS
    yield createTableIfMissing("sms_queue", `CREATE TABLE IF NOT EXISTS sms_queue (
      id INTEGER PRIMARY KEY AUTO_INCREMENT,
      companyId INTEGER NOT NULL,
      accountNumber VARCHAR(255),
      customerId INTEGER NULL,
      loanId INTEGER,
      amortizationLoanId INTEGER,
      transactionId INTEGER,
      debtId INTEGER,
      customerName VARCHAR(255),
      phone VARCHAR(20) NOT NULL,
      messageType VARCHAR(60) NOT NULL,
      messageBody TEXT NOT NULL,
      payloadJson LONGTEXT,
      status VARCHAR(20) NOT NULL DEFAULT 'queued',
      retries INTEGER NOT NULL DEFAULT 0,
      gatewayMessageId VARCHAR(255),
      errorMessage VARCHAR(255),
      sentAt DATETIME,
      lastAttemptAt DATETIME,
      createdAt DATETIME,
      updatedAt DATETIME
    )`, results);
    // Caixa de entrada do gateway SMS (respostas recebidas)
    yield createTableIfMissing("sms_gateway_inbox", `CREATE TABLE IF NOT EXISTS sms_gateway_inbox (
      id INTEGER PRIMARY KEY AUTO_INCREMENT,
      deviceId VARCHAR(120) NOT NULL,
      senderPhone VARCHAR(30),
      receiverPhone VARCHAR(30),
      messageBody TEXT NOT NULL,
      receivedAt DATETIME NOT NULL,
      contentHash VARCHAR(64) NOT NULL UNIQUE,
      createdAt DATETIME,
      updatedAt DATETIME
    )`, results);
    yield addColumnIfMissing("whatsapp_messages", "customerId", "INTEGER NULL", results);
    yield addColumnIfMissing("sms_queue", "customerId", "INTEGER NULL", results);
    // ==================== RECONCILIAÇÃO ====================
    // Preenche a nova chave usando a relação legada apenas quando existe uma
    // correspondência inequívoca dentro da mesma empresa.
    const backfillCustomerIds = (table) => __awaiter(void 0, void 0, void 0, function* () {
        try {
            yield db_1.db.query(`
        UPDATE \`${table}\` target
        INNER JOIN customers customer
          ON customer.companyId = target.companyId
         AND CAST(customer.accountNumber AS CHAR) = CAST(target.accountNumber AS CHAR)
        SET target.customerId = customer.id
        WHERE target.customerId IS NULL
      `);
            console.log(`[Migration] customerId reconciliado em ${table}`);
        }
        catch (error) {
            results.errors.push(`BACKFILL ${table}.customerId: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
            console.error(`[Migration] Erro ao reconciliar ${table}.customerId:`, (error === null || error === void 0 ? void 0 : error.message) || error);
        }
    });
    yield backfillCustomerIds("customer_loans");
    yield backfillCustomerIds("amortization_loans");
    yield backfillCustomerIds("tranzactions");
    yield backfillCustomerIds("customer_documents");
    yield backfillCustomerIds("debts");
    yield backfillCustomerIds("whatsapp_messages");
    yield backfillCustomerIds("sms_queue");
    // ==================== CONSTRAINTS ====================
    yield dropForeignKeyIfExists("accounts", "fk_accounts_customer", results);
    yield dropForeignKeyIfExists("customer_loans", "fk_loans_account", results);
    yield dropForeignKeyIfExists("amortization_loans", "fk_amortization_account", results);
    yield dropForeignKeyIfExists("tranzactions", "fk_transactions_account", results);
    yield dropForeignKeyIfExists("customer_documents", "fk_documents_account", results);
    yield dropColumnIfExists("accounts", "customerId", results);
    yield dropColumnIfExists("customer_loans", "accountId", results);
    yield dropColumnIfExists("amortization_loans", "accountId", results);
    yield dropColumnIfExists("tranzactions", "accountId", results);
    yield dropColumnIfExists("customer_documents", "accountId", results);
    yield dropColumnIfExists("whatsapp_messages", "accountId", results);
    yield dropColumnIfExists("sms_queue", "accountId", results);
    yield addUniqueIndexIfMissing("accounts", "uq_accounts_company_number", ["companyId", "accountNumber"], results);
    yield addForeignKeyIfMissing("accounts", "fk_accounts_company", "companyId", "companies", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("customer_loans", "fk_loans_company", "companyId", "companies", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("customer_loans", "fk_loans_customer", "customerId", "customers", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("amortization_loans", "fk_amortization_loan", "loanId", "customer_loans", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("amortization_loans", "fk_amortization_customer", "customerId", "customers", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("tranzactions", "fk_transactions_installment", "amortizationLoanId", "amortization_loans", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("tranzactions", "fk_transactions_loan", "loanId", "customer_loans", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("tranzactions", "fk_transactions_customer", "customerId", "customers", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("customer_documents", "fk_documents_customer", "customerId", "customers", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("debts", "fk_debts_company", "companyId", "companies", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("debts", "fk_debts_customer", "customerId", "customers", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("debts", "fk_debts_loan", "loanId", "customer_loans", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("debts", "fk_debts_installment", "amortisationId", "amortization_loans", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("loan_guarantees", "fk_guarantees_loan", "loanId", "customer_loans", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("notifications", "fk_notifications_user", "userId", "users", "id", "SET NULL", results);
    yield addForeignKeyIfMissing("notifications", "fk_notifications_customer", "customerId", "customers", "id", "SET NULL", results);
    yield addForeignKeyIfMissing("districts", "fk_districts_province", "provinceId", "provinces", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("companies", "fk_companies_district", "districtId", "districts", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("companies", "fk_companies_province", "provinceId", "provinces", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("interest_rates", "fk_interest_rates_company", "companyId", "companies", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("customers", "fk_customers_interest_rate", "interestRateId", "interest_rates", "id", "SET NULL", results);
    yield addForeignKeyIfMissing("users", "fk_users_company", "companyId", "companies", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("user_logs", "fk_user_logs_company", "companyId", "companies", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("user_logs", "fk_user_logs_user", "userId", "users", "id", "RESTRICT", results);
    // ==================== CAIXA DIÁRIO (módulo isolado) ====================
    // Tabelas novas — não alteram nenhuma tabela existente. A tabela `accounts`
    // continua a ser apenas a conta bancária dos contratos (bankAccount), sem
    // ligação com o fluxo de caixa.
    yield createTableIfMissing("cash_registers", `CREATE TABLE IF NOT EXISTS cash_registers (
      id INTEGER PRIMARY KEY AUTO_INCREMENT,
      companyId INTEGER NOT NULL,
      userId INTEGER NOT NULL,
      opening_date VARCHAR(10) NOT NULL,
      opening_balance DECIMAL(15,2) NOT NULL DEFAULT 0,
      total_in DECIMAL(15,2) NOT NULL DEFAULT 0,
      total_out DECIMAL(15,2) NOT NULL DEFAULT 0,
      status ENUM('ABERTO','FECHADO') NOT NULL DEFAULT 'ABERTO',
      closing_balance_informed DECIMAL(15,2) NULL,
      closing_balance_calculated DECIMAL(15,2) NULL,
      difference DECIMAL(15,2) NULL,
      closed_at DATETIME NULL,
      closedBy INTEGER NULL,
      createdAt DATETIME,
      updatedAt DATETIME,
      INDEX idx_cash_registers_company_status (companyId, status)
    )`, results);
    yield createTableIfMissing("cash_movements", `CREATE TABLE IF NOT EXISTS cash_movements (
      id INTEGER PRIMARY KEY AUTO_INCREMENT,
      companyId INTEGER NOT NULL,
      cashRegisterId INTEGER NOT NULL,
      type ENUM('ENTRADA','SAIDA') NOT NULL,
      category ENUM('DESEMBOLSO','REEMBOLSO','JUROS_MORA','TAXA_ADMIN','INTERNET','LUZ','AGUA','COMBUSTIVEL','RENTABILIDADE','SALARIOS','REUNIAO','TRANSPORTE','OUTROS') NOT NULL,
      amount DECIMAL(15,2) NOT NULL,
      description VARCHAR(255) NOT NULL,
      loanId INTEGER NULL,
      amortizationLoanId INTEGER NULL,
      tranzactionId INTEGER NULL,
      customerId INTEGER NULL,
      isAutomatic BOOLEAN NOT NULL DEFAULT 0,
      createdBy INTEGER NULL,
      createdAt DATETIME,
      updatedAt DATETIME,
      INDEX idx_cash_movements_register (cashRegisterId),
      INDEX idx_cash_movements_tranzaction (tranzactionId)
    )`, results);
    // Regra de negócio: 1 caixa ABERTO por utilizador, por dia e por empresa.
    // O índice único inclui o status para permitir histórico de vários dias
    // (reabrir caixa noutro dia continua permitido).
    yield addUniqueIndexIfMissing("cash_registers", "uq_cash_registers_user_day_company", ["userId", "opening_date", "companyId", "status"], results);
    // ==================== CAIXA CENTRAL / TESOURARIA ====================
    // A tabela `accounts` passa a ser CARTEIRA REAL (saldo por banco) mantendo
    // a sua função anterior nos contratos. Migration é ALTER (nunca DROP) —
    // nenhum dado existente é apagado.
    // --- accounts: novas colunas de carteira real ---
    yield addColumnIfMissing("accounts", "bank_name", "VARCHAR(100) NOT NULL DEFAULT '' AFTER accountDescription", results);
    yield addColumnIfMissing("accounts", "bank_code", "VARCHAR(20) NULL AFTER bank_name", results);
    // Saldo real actual — gerido EXCLUSIVAMENTE pelo treasuryService.
    yield addColumnIfMissing("accounts", "balance", "DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER bank_code", results);
    yield addColumnIfMissing("accounts", "initial_balance", "DECIMAL(15,2) NULL DEFAULT 0.00 AFTER balance", results);
    yield addColumnIfMissing("accounts", "purpose", "ENUM('REEMBOLSO','DESEMBOLSO','MISTO','TAXAS','RESERVA') NOT NULL DEFAULT 'MISTO' AFTER initial_balance", results);
    yield addColumnIfMissing("accounts", "type", "ENUM('BANCO','CAIXA_FISICO','MOBILE_MONEY','EWALLET') NOT NULL DEFAULT 'BANCO' AFTER purpose", results);
    yield addColumnIfMissing("accounts", "is_default_reembolso", "TINYINT(1) NOT NULL DEFAULT 0 AFTER type", results);
    yield addColumnIfMissing("accounts", "is_default_desembolso", "TINYINT(1) NOT NULL DEFAULT 0 AFTER is_default_reembolso", results);
    yield addColumnIfMissing("accounts", "is_active", "TINYINT(1) NOT NULL DEFAULT 1 AFTER is_default_desembolso", results);
    yield addColumnIfMissing("accounts", "currency", "VARCHAR(3) NOT NULL DEFAULT 'MZN' AFTER is_active", results);
    yield addIndexIfMissing("accounts", "idx_company_purpose_active", ["companyId", "purpose", "is_active"], results);
    // Seed one-time do registo id=1 (FNB): corre apenas enquanto bank_name estiver
    // vazio — restarts seguintes NUNCA reescrevem o saldo já movimentado.
    try {
        if (yield hasColumn("accounts", "bank_name")) {
            const [seeded] = yield db_1.db.query("SELECT id FROM `accounts` WHERE id = 1 AND (bank_name IS NULL OR bank_name = '')");
            if (seeded.length > 0) {
                yield db_1.db.query("UPDATE `accounts` SET bank_name = 'FNB', purpose = 'MISTO', is_default_reembolso = 1, is_default_desembolso = 1, balance = 0, is_active = 1 WHERE id = 1");
                results.applied += 1;
                console.log("[Migration] accounts id=1 actualizado (FNB, MISTO, defaults)");
            }
        }
    }
    catch (error) {
        results.errors.push(`SEED accounts#1: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
    }
    // --- cash_registers: colunas do Caixa Central (CASH vs BANK) ---
    yield addColumnIfMissing("cash_registers", "opening_time", "DATETIME NULL", results);
    yield addColumnIfMissing("cash_registers", "closing_time", "DATETIME NULL", results);
    yield addColumnIfMissing("cash_registers", "total_cash_in", "DECIMAL(15,2) NOT NULL DEFAULT 0", results);
    yield addColumnIfMissing("cash_registers", "total_cash_out", "DECIMAL(15,2) NOT NULL DEFAULT 0", results);
    yield addColumnIfMissing("cash_registers", "total_bank_in", "DECIMAL(15,2) NOT NULL DEFAULT 0", results);
    yield addColumnIfMissing("cash_registers", "total_bank_out", "DECIMAL(15,2) NOT NULL DEFAULT 0", results);
    yield addColumnIfMissing("cash_registers", "notes", "TEXT NULL", results);
    yield addColumnIfMissing("cash_registers", "counted_open", "DECIMAL(15,2) NULL", results);
    // --- cash_movements: método de pagamento + conta bancária + referência ---
    yield addColumnIfMissing("cash_movements", "bankAccountId", "INTEGER NULL", results);
    yield addColumnIfMissing("cash_movements", "paymentMethod", "ENUM('CASH','BANK','MPESA','EMOLA') NOT NULL DEFAULT 'CASH'", results);
    yield addColumnIfMissing("cash_movements", "referenceType", "VARCHAR(50) NULL", results);
    yield addColumnIfMissing("cash_movements", "referenceId", "INTEGER NULL", results);
    // O ENUM de categorias passa a incluir movimentos bancários (superset —
    // mantém todos os valores antigos para não quebrar dados existentes).
    yield modifyColumnType("cash_movements", "category", "ENUM('DESEMBOLSO','REEMBOLSO','JUROS_MORA','TAXA_ADMIN','DEPOSITO_BANCO','LEVANTAMENTO_BANCO','TRANSFERENCIA','INTERNET','LUZ','AGUA','COMBUSTIVEL','RENTABILIDADE','SALARIOS','SALARIO','REUNIAO','TRANSPORTE','MATERIAL','OUTROS') NOT NULL", results);
    // ==================== CAIXA — CONFORMIDADE CONTABILIDADE MOÇAMBICANA ====================
    // 1. Contagem de numerário por denominação na abertura e no fecho;
    // 2. tipo_fechamento (fecho normal / com entrega ao cofre / com depósito / com divergência);
    // 3. Tipos oficiais de tesouraria em cash_movements (ENTREGA_COFRE, REFORCO_CAIXA,
    //    DEPOSITO_BANCARIO, DIFERENCA_CAIXA) — em vez de "sangria"/"suprimento";
    // 4. Tabela cash_differences (auto de ocorrência de quebra/sobra a justificar
    //    pelo Admin e a lançar na conta 58x — Quebras de Caixa).
    yield addColumnIfMissing("cash_registers", "denominations_open", "JSON NULL COMMENT 'Contagem por denominação na abertura { \"1000\": 3, ... }'", results);
    yield addColumnIfMissing("cash_registers", "denominations_close", "JSON NULL COMMENT 'Contagem por denominação no fecho (contagem cega do operador)'", results);
    yield addColumnIfMissing("cash_registers", "tipo_fechamento", "ENUM('NORMAL','ENTREGA_COFRE','DEPOSITO_BANCARIO','DIVERGENCIA') NULL", results);
    // Tipos OFICIAIS de tesouraria no ENUM de categorias do caixa (superset:
    // mantém todas as categorias anteriores para não quebrar histórico).
    yield modifyColumnType("cash_movements", "category", "ENUM('DESEMBOLSO','REEMBOLSO','ESTORNO','JUROS_MORA','TAXA_ADMIN','ENTREGA_COFRE','REFORCO_CAIXA','DEPOSITO_BANCARIO','DIFERENCA_CAIXA','DEPOSITO_BANCO','LEVANTAMENTO_BANCO','TRANSFERENCIA','INTERNET','LUZ','AGUA','COMBUSTIVEL','RENTABILIDADE','SALARIOS','SALARIO','REUNIAO','TRANSPORTE','MATERIAL','OUTROS') NOT NULL", results);
    yield createTableIfMissing("cash_differences", `CREATE TABLE IF NOT EXISTS cash_differences (
      id INTEGER PRIMARY KEY AUTO_INCREMENT,
      companyId INTEGER NOT NULL,
      cashRegisterId INTEGER NOT NULL,
      cashMovementId INTEGER NULL,
      userId INTEGER NULL,
      data_caixa VARCHAR(10) NULL,
      tipo ENUM('QUEBRA','SOBRA') NOT NULL,
      valor DECIMAL(15,2) NOT NULL,
      valor_contado DECIMAL(15,2) NULL,
      valor_apurado DECIMAL(15,2) NULL,
      conta_contabilistica VARCHAR(10) NOT NULL DEFAULT '58',
      status ENUM('PENDENTE','JUSTIFICADA') NOT NULL DEFAULT 'PENDENTE',
      observacao_operador TEXT NULL,
      justificacao TEXT NULL,
      justifiedBy INTEGER NULL,
      justifiedAt DATETIME NULL,
      createdAt DATETIME,
      updatedAt DATETIME,
      INDEX idx_cash_differences_company_status (companyId, status),
      INDEX idx_cash_differences_register (cashRegisterId)
    )`, results);
    // Observação/justificação do OPERADOR no auto de ocorrência (preenchida no
    // modal "Auto de Ocorrência - Diferença de Caixa" logo após o fecho cego).
    yield addColumnIfMissing("cash_differences", "observacao_operador", "TEXT NULL", results);
    // --- bank_transactions: extrato real de cada conta bancária ---
    yield createTableIfMissing("bank_transactions", `CREATE TABLE IF NOT EXISTS bank_transactions (
      id INTEGER PRIMARY KEY AUTO_INCREMENT,
      companyId INTEGER NOT NULL,
      accountId INTEGER NOT NULL,
      cashRegisterId INTEGER NULL,
      type ENUM('ENTRADA','SAIDA') NOT NULL,
      category ENUM('REEMBOLSO_BANCO','DESEMBOLSO_BANCO','DEPOSITO_CAIXA','LEVANTAMENTO_BANCO','TAXA_BANCARIA','ESTORNO','OUTROS') NOT NULL,
      amount DECIMAL(15,2) NOT NULL,
      balanceAfter DECIMAL(15,2) NOT NULL DEFAULT 0,
      description VARCHAR(255) NOT NULL,
      referenceType VARCHAR(50) NULL,
      referenceId INTEGER NULL,
      createdBy INTEGER NULL,
      createdAt DATETIME,
      updatedAt DATETIME,
      INDEX idx_bank_transactions_account (accountId, createdAt),
      INDEX idx_bank_transactions_register (cashRegisterId)
    )`, results);
    // ==================== CONTA DE COLECTA M-PESA (portal do mutuário) ====================
    // Toda empresa precisa de uma conta MOBILE_MONEY para receber os pagamentos
    // iniciados no portal do cliente. Se não tiver nenhuma, cria uma por defeito
    // (número placeholder editável nas Configurações → Contas Bancárias).
    try {
        if (yield hasColumn("accounts", "type")) {
            const companies = (yield db_1.db.query("SELECT id FROM companies"))[0];
            for (const company of companies) {
                const companyId = Number(company.id);
                const [existing] = yield db_1.db.query("SELECT id FROM `accounts` WHERE companyId = ? AND type = 'MOBILE_MONEY' LIMIT 1", { replacements: [companyId] });
                if (existing.length > 0)
                    continue;
                // Nome da empresa para a descrição (best-effort)
                let companyName = `Empresa ${companyId}`;
                try {
                    const [cRows] = yield db_1.db.query("SELECT companyName FROM companies WHERE id = ?", { replacements: [companyId] });
                    const cName = ((_f = cRows[0]) === null || _f === void 0 ? void 0 : _f.companyName) || ((_g = cRows[0]) === null || _g === void 0 ? void 0 : _g.companyName1);
                    if (cName)
                        companyName = String(cName);
                }
                catch ( /* usa o fallback */_l) { /* usa o fallback */ }
                yield db_1.db.query(`INSERT INTO accounts
             (companyId, accountNumber, accountDescription, accountHolder, bank_name, bank_code,
              balance, initial_balance, purpose, type, is_default_reembolso, is_default_desembolso,
              is_active, currency, createdBy, updatedBy, createdAt, updatedAt)
           VALUES
             (?, '258840000000', 'Colecta M-Pesa (portal)', ?, 'M-Pesa', NULL,
              0, 0, 'REEMBOLSO', 'MOBILE_MONEY', 1, 0,
              1, 'MZN', 'sistema', 'sistema', NOW(), NOW())`, { replacements: [companyId, companyName] });
                results.applied += 1;
                console.log(`[Migration] Conta de colecta M-Pesa criada para a empresa ${companyId} (${companyName})`);
            }
        }
    }
    catch (error) {
        results.errors.push(`SEED conta M-Pesa: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
        console.error("[Migration] Erro ao criar conta de colecta M-Pesa:", (error === null || error === void 0 ? void 0 : error.message) || error);
    }
    // ==================== REPARAÇÃO: TOTAIS DOS CAIXAS (bug de persistência) ====================
    // Bug histórico: recalculateRegisterTotals gravava chaves camelCase (totalIn,
    // totalCashIn, ...) num modelo com colunas snake_case (total_in, total_cash_in,
    // ...) — o update estático do Sequelize descartava as chaves desconhecidas e
    // os totais NUNCA eram persistidos (ficavam a 0 mesmo com movimentos).
    // Reparação one-time idempotente: recalcula os 6 totais de TODOS os caixas a
    // partir de cash_movements (fonte de verdade) e corrige fechos concluídos.
    try {
        if ((yield hasTable("cash_registers")) && (yield hasColumn("cash_registers", "total_cash_in"))) {
            const [fixed] = yield db_1.db.query(`UPDATE cash_registers cr
         LEFT JOIN (
           SELECT
             cashRegisterId,
             SUM(CASE WHEN type = 'ENTRADA' THEN amount ELSE 0 END) AS tin,
             SUM(CASE WHEN type = 'SAIDA'  THEN amount ELSE 0 END) AS tout,
             SUM(CASE WHEN type = 'ENTRADA' AND paymentMethod = 'CASH' THEN amount ELSE 0 END) AS cin,
             SUM(CASE WHEN type = 'SAIDA'  AND paymentMethod = 'CASH' THEN amount ELSE 0 END) AS cout,
             SUM(CASE WHEN type = 'ENTRADA' AND paymentMethod <> 'CASH' THEN amount ELSE 0 END) AS bin,
             SUM(CASE WHEN type = 'SAIDA'  AND paymentMethod <> 'CASH' THEN amount ELSE 0 END) AS bout
           FROM cash_movements
           GROUP BY cashRegisterId
         ) m ON m.cashRegisterId = cr.id
         SET
           cr.total_in      = ROUND(IFNULL(m.tin, 0), 2),
           cr.total_out     = ROUND(IFNULL(m.tout, 0), 2),
           cr.total_cash_in  = ROUND(IFNULL(m.cin, 0), 2),
           cr.total_cash_out = ROUND(IFNULL(m.cout, 0), 2),
           cr.total_bank_in  = ROUND(IFNULL(m.bin, 0), 2),
           cr.total_bank_out = ROUND(IFNULL(m.bout, 0), 2),
           cr.closing_balance_calculated = IF(cr.status = 'FECHADO',
             ROUND(IFNULL(cr.opening_balance, 0) + IFNULL(m.cin, 0) - IFNULL(m.cout, 0), 2),
             cr.closing_balance_calculated),
           cr.difference = IF(cr.status = 'FECHADO' AND cr.closing_balance_informed IS NOT NULL,
             ROUND(cr.closing_balance_informed - (IFNULL(cr.opening_balance, 0) + IFNULL(m.cin, 0) - IFNULL(m.cout, 0)), 2),
             cr.difference)`);
            const affected = Number(fixed === null || fixed === void 0 ? void 0 : fixed.affectedRows) || 0;
            if (affected > 0) {
                results.applied += 1;
                console.log(`[Migration] Totais de ${affected} caixa(s) recalculados a partir de cash_movements (reparação do bug de persistência)`);
            }
        }
    }
    catch (error) {
        results.errors.push(`REPARAÇÃO totais caixa: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
        console.error("[Migration] Erro ao reparar totais dos caixas:", (error === null || error === void 0 ? void 0 : error.message) || error);
    }
    // ==================== CAIXA: SALDO ZERO DISPONÍVEL NA ABERTURA ====================
    // "Zerar e tirar do rasto": o valor arrastado deixa de ser saldo disponível.
    // Os caixas ainda ABERTOS são zerados (opening_balance = 0) e o que estava
    // na gaveta passa a memorando físico (counted_open) — fecha sem sobras ou
    // quebras fantasma e ninguém ganha direito a esse valor. Caixas FECHADOS são
    // história: nunca se reescrevem. Idempotente (só corre com aberturas por
    // zerar) e aplicado no arranque (app.ts) e em `npm run migrate` — no VPS
    // (deploy.sh) e no Dokploy (Dockerfile → bootstrap) corre em cada deploy.
    try {
        if ((yield hasTable("cash_registers")) && (yield hasColumn("cash_registers", "counted_open"))) {
            const [fixed] = yield db_1.db.query(`UPDATE cash_registers
            SET counted_open = COALESCE(counted_open, opening_balance),
                opening_balance = 0
          WHERE status = 'ABERTO' AND opening_balance <> 0`);
            const affected = Number(fixed === null || fixed === void 0 ? void 0 : fixed.affectedRows) || 0;
            if (affected > 0) {
                results.applied += 1;
                console.log(`[Migration] ${affected} caixa(s) aberto(s) zerados: saldo inicial invalidado (saldo zero disponível)`);
            }
        }
    }
    catch (error) {
        results.errors.push(`CAIXA saldo zero: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
        console.error("[Migration] Erro ao zerar o saldo inicial dos caixas abertos:", (error === null || error === void 0 ? void 0 : error.message) || error);
    }
    // ==================== CARTEIRAS DE FINANCIAMENTO (DINHEIRO ANALÍTICO) ====================
    // Duas camadas de dinheiro: REAL (accounts purpose DESEMBOLSO/REEMBOLSO) e
    // ANALÍTICO (financing_wallets). Esta tabela NÃO guarda dinheiro físico —
    // serve de base de análise e para separar o relatório de cada financiador.
    //
    // NENHUM SEED — decisão do dono do sistema (01/10/2026): nenhuma migração,
    // arranque (app.ts/PM2/Docker) ou variável de ambiente cria carteiras.
    // O bloco de seed (KMAD/PME_12/COM_9/INT_8/INT_10 + conta do parceiro KMAD)
    // foi REMOVIDO do código. Carteiras só nascem pela interface do Admin
    // (POST /api/financing-wallets); as existentes na base de dados ficam intactas.
    yield createTableIfMissing("financing_wallets", `CREATE TABLE IF NOT EXISTS financing_wallets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      companyId INT NOT NULL,
      codigo VARCHAR(20) NOT NULL,
      nome VARCHAR(100) NOT NULL,
      descricao TEXT NULL,
      tipo ENUM('FINANCIAMENTO') NOT NULL DEFAULT 'FINANCIAMENTO',
      parceiro_nome VARCHAR(100) NULL,
      is_parceiro_externo TINYINT(1) NOT NULL DEFAULT 0,
      parceiro_email VARCHAR(100) NULL,
      parceiro_nuit VARCHAR(20) NULL,
      parceiro_contacto VARCHAR(20) NULL,
      allocated_amount DECIMAL(15,2) NULL,
      initial_disbursed_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      taxa_juro DECIMAL(8,4) NULL,
      cor_badge VARCHAR(20) NULL DEFAULT 'blue',
      is_ativa TINYINT(1) NOT NULL DEFAULT 1,
      tem_portal TINYINT(1) NOT NULL DEFAULT 0,
      portal_ativo TINYINT(1) NOT NULL DEFAULT 1,
      created_by INT NULL,
      created_at DATETIME NULL,
      updated_at DATETIME NULL,
      UNIQUE KEY unique_codigo_company (companyId, codigo),
      INDEX idx_financing_wallets_company_active (companyId, is_ativa)
    )`, results);
    // ==================== RECIBOS (NUMERAÇÃO SEQUENCIAL LEGAL — AT MOÇAMBIQUE) ====================
    yield createTableIfMissing("recibos", `CREATE TABLE IF NOT EXISTS recibos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      companyId INT NOT NULL,
      numero VARCHAR(50) NOT NULL,
      serie VARCHAR(20) NOT NULL DEFAULT 'REC',
      sequencia INT NOT NULL,
      ano INT NOT NULL,
      tranzactionId INT NULL,
      loanId INT NULL,
      customerId INT NULL,
      walletId INT NULL,
      customer_name VARCHAR(255) NULL,
      customer_nuit VARCHAR(30) NULL,
      customer_account VARCHAR(60) NULL,
      wallet_nome VARCHAR(100) NULL,
      metodo_pagamento VARCHAR(30) NULL,
      referencia VARCHAR(100) NULL,
      valor_pago DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      valor_capital DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      valor_juros DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      valor_mora DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      valor_desconto DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      saldo_restante DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      pdf_url VARCHAR(255) NULL,
      created_by INT NULL,
      created_at DATETIME NULL,
      updated_at DATETIME NULL,
      UNIQUE KEY unique_numero (numero),
      UNIQUE KEY unique_numero_company_ano (companyId, ano, sequencia),
      INDEX idx_recibos_loan (loanId),
      INDEX idx_recibos_wallet (walletId),
      INDEX idx_recibos_tranzaction (tranzactionId)
    )`, results);
    // Contador por empresa/ano — reservado com SELECT ... FOR UPDATE para que a
    // numeração legal nunca tenha saltos (ver services/reciboService.ts).
    yield createTableIfMissing("recibos_sequencia", `CREATE TABLE IF NOT EXISTS recibos_sequencia (
      companyId INT NOT NULL,
      ano INT NOT NULL,
      ultima_sequencia INT NOT NULL DEFAULT 0,
      PRIMARY KEY (companyId, ano)
    )`, results);
    // BACKFILL do contador: num servidor com recibos já emitidos mas SEM linha
    // na tabela de sequência (ex.: migração de base de dados antiga), o contador
    // a zero reiniciaria a numeração em REC-YYYY-00001 e DUPLICARIA números.
    // Sincroniza o contador com o maior sequencia REAL por empresa/ano — só
    // actua quando o contador está abaixo do máximo emitido (nunca recua).
    try {
        if (yield hasTable("recibos")) {
            const [recalcs] = yield db_1.db.query(`UPDATE recibos_sequencia s
           JOIN (
             SELECT companyId, ano, MAX(sequencia) AS max_seq
             FROM recibos
             GROUP BY companyId, ano
           ) r ON r.companyId = s.companyId AND r.ano = s.ano
           SET s.ultima_sequencia = r.max_seq
           WHERE s.ultima_sequencia < r.max_seq`);
            const n = Number((_h = recalcs === null || recalcs === void 0 ? void 0 : recalcs.affectedRows) !== null && _h !== void 0 ? _h : 0);
            if (n > 0)
                console.log(`[Migration] Contador de recibos sincronizado: ${n} contador(es) avançado(s) para o máximo já emitido.`);
            // Contador em falta para pares empresa/ano que JÁ têm recibos emitidos
            // (tabela acabada de criar neste arranque): cria já no máximo real.
            const [inserted] = yield db_1.db.query(`INSERT IGNORE INTO recibos_sequencia (companyId, ano, ultima_sequencia)
         SELECT companyId, ano, MAX(sequencia) FROM recibos GROUP BY companyId, ano`);
            const n2 = Number((_j = inserted === null || inserted === void 0 ? void 0 : inserted.affectedRows) !== null && _j !== void 0 ? _j : 0);
            if (n2 > 0)
                console.log(`[Migration] ${n2} contador(es) de recibos criado(s) já sincronizados com os recibos existentes.`);
        }
    }
    catch (error) {
        const msg = `[Migration] Backfill do contador de recibos falhou: ${(error === null || error === void 0 ? void 0 : error.message) || error}`;
        results.errors.push(msg);
        console.error(msg);
    }
    // --- colunas das carteiras analíticas nas entidades existentes ---
    yield addColumnIfMissing("users", "walletId", "INTEGER NULL", results);
    yield addColumnIfMissing("users", "is_parceiro", "TINYINT(1) NOT NULL DEFAULT 0", results);
    yield addColumnIfMissing("interest_rates", "walletId", "INTEGER NULL", results);
    // A taxa pode estar ligada a uma CONTA DE DESEMBOLSO (dinheiro real) em vez
    // de uma carteira analítica — nunca às duas ao mesmo tempo.
    yield addColumnIfMissing("interest_rates", "accountId", "INTEGER NULL", results);
    yield addColumnIfMissing("customer_loans", "walletId", "INTEGER NULL", results);
    yield addColumnIfMissing("customer_loans", "rate_type", "VARCHAR(20) NULL DEFAULT 'MENSAL'", results);
    yield addColumnIfMissing("tranzactions", "walletId", "INTEGER NULL", results);
    yield addColumnIfMissing("tranzactions", "mora_amount", "DECIMAL(15,2) NOT NULL DEFAULT 0.00", results);
    yield addColumnIfMissing("amortization_loans", "walletId", "INTEGER NULL", results);
    yield addColumnIfMissing("amortization_loans", "mora_amount", "DECIMAL(15,2) NOT NULL DEFAULT 0.00", results);
    yield addColumnIfMissing("amortization_loans", "mora_days", "INTEGER NOT NULL DEFAULT 0", results);
    // --- SELO ELECTRÓNICO DO RECIBO (hash AT + QR Code) ---
    yield addColumnIfMissing("recibos", "hash_at", "VARCHAR(128) NULL", results);
    yield addColumnIfMissing("recibos", "qr_code_url", "VARCHAR(255) NULL", results);
    yield addColumnIfMissing("recibos", "qr_content", "TEXT NULL", results);
    yield addColumnIfMissing("recibos", "at_validation_code", "VARCHAR(50) NULL", results);
    yield addColumnIfMissing("recibos", "software_certification", "VARCHAR(100) NULL", results);
    yield addColumnIfMissing("recibos", "metodo_pagamento_desc", "VARCHAR(100) NULL", results);
    yield addColumnIfMissing("recibos", "alocacao_detalhe", "JSON NULL", results);
    yield addIndexIfMissing("recibos", "idx_recibos_hash_at", ["hash_at"], results);
    yield addIndexIfMissing("users", "idx_users_walletId", ["walletId"], results);
    yield addIndexIfMissing("interest_rates", "idx_interest_rates_walletId", ["walletId"], results);
    yield addIndexIfMissing("interest_rates", "idx_interest_rates_accountId", ["accountId"], results);
    yield addIndexIfMissing("customer_loans", "idx_customer_loans_walletId", ["walletId"], results);
    yield addIndexIfMissing("tranzactions", "idx_tranzactions_walletId", ["walletId"], results);
    yield addIndexIfMissing("amortization_loans", "idx_amortization_walletId", ["walletId"], results);
    yield addForeignKeyIfMissing("financing_wallets", "fk_financing_wallets_company", "companyId", "companies", "id", "RESTRICT", results);
    yield addForeignKeyIfMissing("users", "fk_users_wallet", "walletId", "financing_wallets", "id", "SET NULL", results);
    yield addForeignKeyIfMissing("interest_rates", "fk_interest_rates_wallet", "walletId", "financing_wallets", "id", "SET NULL", results);
    yield addForeignKeyIfMissing("interest_rates", "fk_interest_rates_account", "accountId", "accounts", "id", "SET NULL", results);
    yield addForeignKeyIfMissing("customer_loans", "fk_loans_wallet", "walletId", "financing_wallets", "id", "SET NULL", results);
    yield addForeignKeyIfMissing("tranzactions", "fk_transactions_wallet", "walletId", "financing_wallets", "id", "SET NULL", results);
    yield addForeignKeyIfMissing("amortization_loans", "fk_amortization_wallet", "walletId", "financing_wallets", "id", "SET NULL", results);
    yield addForeignKeyIfMissing("recibos", "fk_recibos_company", "companyId", "companies", "id", "RESTRICT", results);
    // (SEED de carteiras REMOVIDO — ver nota acima. Nada popula financing_wallets.)
    // --- NORMALIZAÇÃO DE CHARSET (legado latin1 → utf8mb4) ---
    // As tabelas criadas no início do projecto ficaram em latin1_swedish_ci. Com
    // a conexão em utf8mb4, gravar texto acentuado falha com
    // "Conversion from collation utf8mb4_unicode_ci into latin1_swedish_ci
    // impossible for parameter" — era isto que impedia guardar a vinculação de
    // uma taxa de juro com nome acentuado (ex.: "Habitação"). A conversão
    // latin1 → utf8mb4 preserva os dados (cada byte latin1 é um code point).
    try {
        const [tabelasLatin1] = yield db_1.db.query(`SELECT TABLE_NAME FROM information_schema.tables
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_COLLATION NOT LIKE 'utf8mb4%'
          AND TABLE_TYPE = 'BASE TABLE'`);
        let convertidas = 0;
        for (const row of tabelasLatin1) {
            const tabela = String(row.TABLE_NAME || "");
            if (!/^[A-Za-z0-9_]+$/.test(tabela))
                continue;
            try {
                yield db_1.db.query(`ALTER TABLE \`${tabela}\` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
                convertidas += 1;
            }
            catch (tableError) {
                results.errors.push(`CHARSET ${tabela}: ${(tableError === null || tableError === void 0 ? void 0 : tableError.message) || tableError}`);
            }
        }
        if (convertidas > 0) {
            results.applied += 1;
            console.log(`[Migration] ${convertidas} tabela(s) convertidas para utf8mb4 (texto acentuado passa a gravar)`);
        }
        else {
            results.skipped += 1;
        }
    }
    catch (error) {
        results.errors.push(`CHARSET: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
        console.error("[Migration] Erro ao normalizar o charset:", (error === null || error === void 0 ? void 0 : error.message) || error);
    }
    // (BACKFILL de taxas → carteiras REMOVIDO: migrações nunca tocam em carteiras
    // nem nas suas vinculações; a origem do capital é gerida pelo Admin na interface.)
    // ==================== PAGAMENTOS V2 — CORE BANCÁRIO ====================
    // Idempotência, auditoria append-only, alocação de pagamentos, motor de
    // mora (regras por empresa + accrual diário) e crédito a favor do cliente.
    yield migratePaymentsV2(results);
    yield migrateMicrocredit(results);
    yield migrateMoraFreezeAndWriteOff(results);
    return results;
});
exports.runMigrations = runMigrations;
/**
 * PARAGEM DE MORA E SANEAMENTO / ABATE DE DÍVIDA (SITUAÇÃO EXTREMA / INCOBRÁVEL)
 * Adiciona colunas de congelamento/perdão de mora e write-off em `customer_loans`
 * e cria tabela de auditoria `loan_mora_events` para notas de esclarecimento.
 */
const migrateMoraFreezeAndWriteOff = (results) => __awaiter(void 0, void 0, void 0, function* () {
    yield addColumnIfMissing("customer_loans", "moraFrozen", "TINYINT(1) NOT NULL DEFAULT 0", results);
    yield addColumnIfMissing("customer_loans", "moraFrozenMode", "VARCHAR(20) NULL", results);
    yield addColumnIfMissing("customer_loans", "moraFrozenAt", "DATE NULL", results);
    yield addColumnIfMissing("customer_loans", "moraFrozenReason", "VARCHAR(60) NULL", results);
    yield addColumnIfMissing("customer_loans", "moraFrozenNote", "TEXT NULL", results);
    yield addColumnIfMissing("customer_loans", "moraFrozenBy", "INT NULL", results);
    yield addColumnIfMissing("customer_loans", "moraFrozenByName", "VARCHAR(150) NULL", results);
    yield addColumnIfMissing("customer_loans", "writtenOffAt", "DATETIME NULL", results);
    yield addColumnIfMissing("customer_loans", "writtenOffAmount", "DECIMAL(15,2) NULL", results);
    yield addColumnIfMissing("customer_loans", "writtenOffMora", "DECIMAL(15,2) NULL", results);
    yield addColumnIfMissing("customer_loans", "writtenOffReason", "VARCHAR(60) NULL", results);
    yield addColumnIfMissing("customer_loans", "writtenOffNote", "TEXT NULL", results);
    yield addColumnIfMissing("customer_loans", "writtenOffBy", "INT NULL", results);
    yield addColumnIfMissing("customer_loans", "writtenOffByName", "VARCHAR(150) NULL", results);
    if (!(yield hasTable("loan_mora_events"))) {
        try {
            yield db_1.db.query(`
        CREATE TABLE loan_mora_events (
          id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
          companyId INT NOT NULL,
          loanId INT NOT NULL,
          customerId INT NULL,
          accountNumber INT NULL,
          action VARCHAR(30) NOT NULL,
          reasonCode VARCHAR(60) NULL,
          note TEXT NOT NULL,
          effectiveDate DATE NOT NULL,
          moraAtAction DECIMAL(15,2) NOT NULL DEFAULT 0.00,
          principalAtAction DECIMAL(15,2) NOT NULL DEFAULT 0.00,
          userId INT NULL,
          userName VARCHAR(150) NULL,
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_lme_loan (loanId),
          INDEX idx_lme_company_account (companyId, accountNumber)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
            results.applied += 1;
            console.log("[Migration] Tabela loan_mora_events criada");
        }
        catch (error) {
            results.errors.push(`CREATE loan_mora_events: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
            console.error("[Migration] Erro ao criar loan_mora_events:", (error === null || error === void 0 ? void 0 : error.message) || error);
        }
    }
    else {
        results.skipped += 1;
    }
});
/**
 * PAGAMENTOS V2 — todas as estruturas novas do módulo de pagamentos.
 * Idempotente: cada bloco verifica a existência antes de criar.
 */
const migrateMicrocredit = (results) => __awaiter(void 0, void 0, void 0, function* () {
    yield createTableIfMissing("clientes_microcredito", `CREATE TABLE clientes_microcredito (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    nome VARCHAR(255) NOT NULL,
    tipo_doc VARCHAR(40) NULL,
    numero_doc VARCHAR(100) NULL,
    data_nascimento DATE NULL,
    sexo ENUM('Homem','Mulher','Outro') NOT NULL DEFAULT 'Outro',
    telefone VARCHAR(40) NULL,
    email VARCHAR(150) NULL,
    endereco VARCHAR(255) NULL,
    provincia VARCHAR(100) NULL,
    distrito VARCHAR(100) NULL,
    bairro VARCHAR(100) NULL,
    sector_actividade ENUM('Comércio','Agricultura','Pecuária','Indústria','Serviços','Consumo','Outros') NOT NULL DEFAULT 'Outros',
    estado ENUM('Activo','Inactivo') NOT NULL DEFAULT 'Activo',
    data_registo DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    criado_por INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_microclientes_tenant (tenant_id, estado),
    UNIQUE KEY uq_microclientes_document (tenant_id, numero_doc)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`, results);
    yield createTableIfMissing("creditos", `CREATE TABLE creditos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    cliente_id INT NOT NULL,
    codigo VARCHAR(40) NOT NULL,
    montante_capital DECIMAL(15,2) NOT NULL,
    taxa_juro_mensal DECIMAL(8,4) NOT NULL,
    prazo_meses INT NOT NULL,
    data_concessao DATE NOT NULL,
    data_vencimento DATE NOT NULL,
    sector_finalidade ENUM('Comércio','Agricultura','Pecuária','Indústria','Serviços','Consumo','Outros') NOT NULL DEFAULT 'Outros',
    estado ENUM('Vigente','Reembolsado','Em_Risco','Abatido','Atrasado') NOT NULL DEFAULT 'Vigente',
    capital_em_divida DECIMAL(15,2) NOT NULL DEFAULT 0,
    juro_em_divida DECIMAL(15,2) NOT NULL DEFAULT 0,
    total_em_divida DECIMAL(15,2) NOT NULL DEFAULT 0,
    juros_total DECIMAL(15,2) NOT NULL DEFAULT 0,
    capital_abatido DECIMAL(15,2) NOT NULL DEFAULT 0,
    juro_abatido DECIMAL(15,2) NOT NULL DEFAULT 0,
    data_abatimento DATE NULL,
    dias_atraso INT NOT NULL DEFAULT 0,
    classe_risco ENUM('I','II','III','IV') NULL,
    data_ultimo_pagamento DATE NULL,
    agente_id INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_microcredit_code (tenant_id, codigo),
    INDEX idx_microcredit_tenant_status (tenant_id, estado),
    INDEX idx_microcredit_period (tenant_id, data_concessao),
    CONSTRAINT fk_microcredit_client FOREIGN KEY (cliente_id) REFERENCES clientes_microcredito(id) ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`, results);
    yield createTableIfMissing("pagamentos_credito", `CREATE TABLE pagamentos_credito (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    credito_id INT NOT NULL,
    numero_prestacao INT NOT NULL,
    data_vencimento DATE NOT NULL,
    capital_previsto DECIMAL(15,2) NOT NULL,
    juro_previsto DECIMAL(15,2) NOT NULL,
    total_previsto DECIMAL(15,2) NOT NULL,
    data_pagamento DATE NULL,
    capital_pago DECIMAL(15,2) NOT NULL DEFAULT 0,
    juro_pago DECIMAL(15,2) NOT NULL DEFAULT 0,
    total_pago DECIMAL(15,2) NOT NULL DEFAULT 0,
    forma ENUM('M-Pesa','BCI','eMola','Dinheiro') NULL,
    estado ENUM('Pendente','Parcial','Pago') NOT NULL DEFAULT 'Pendente',
    dias_atraso INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_microinstallment_tenant_due (tenant_id, credito_id, data_vencimento),
    CONSTRAINT fk_microinstallment_credit FOREIGN KEY (credito_id) REFERENCES creditos(id) ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`, results);
    yield createTableIfMissing("microcredit_payment_events", `CREATE TABLE microcredit_payment_events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    credito_id INT NOT NULL,
    prestacao_id INT NOT NULL,
    data_pagamento DATE NOT NULL,
    capital_pago DECIMAL(15,2) NOT NULL DEFAULT 0,
    juro_pago DECIMAL(15,2) NOT NULL DEFAULT 0,
    forma ENUM('M-Pesa','BCI','eMola','Dinheiro') NOT NULL,
    registado_por INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_micropayment_tenant_date (tenant_id, data_pagamento),
    INDEX idx_micropayment_credit (tenant_id, credito_id),
    CONSTRAINT fk_microevent_credit FOREIGN KEY (credito_id) REFERENCES creditos(id) ON DELETE RESTRICT,
    CONSTRAINT fk_microevent_installment FOREIGN KEY (prestacao_id) REFERENCES pagamentos_credito(id) ON DELETE RESTRICT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`, results);
    yield createTableIfMissing("fontes_financiamento", `CREATE TABLE fontes_financiamento (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    tipo ENUM('Proprio','Alheio_Nacional','Alheio_Estrangeiro') NOT NULL,
    descricao VARCHAR(255) NOT NULL,
    montante DECIMAL(15,2) NOT NULL,
    data_entrada DATE NOT NULL,
    origem VARCHAR(255) NULL,
    categoria_periodo ENUM('Emprestimo','Donativo','Aumento_Capital') NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_microfinance_tenant_date (tenant_id, data_entrada)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`, results);
    yield createTableIfMissing("movimentos_financeiros_operador", `CREATE TABLE movimentos_financeiros_operador (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT NOT NULL,
    tipo ENUM('Caixa','Bancos','Outros_Activos') NOT NULL,
    mes TINYINT NOT NULL,
    data DATE NOT NULL,
    montante DECIMAL(15,2) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_micromovement_tenant_date (tenant_id, data)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`, results);
    yield createTableIfMissing("config_microcredito", `CREATE TABLE config_microcredito (
    tenant_id INT PRIMARY KEY,
    taxa_juro_min DECIMAL(8,4) NOT NULL DEFAULT 0,
    taxa_juro_max DECIMAL(8,4) NOT NULL DEFAULT 0,
    prazo_min INT NOT NULL DEFAULT 1,
    prazo_max INT NOT NULL DEFAULT 6,
    capital_inicial DECIMAL(15,2) NOT NULL DEFAULT 0,
    capital_actual DECIMAL(15,2) NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`, results);
    // As seis entidades do módulo usam a chave da empresa autenticada como tenant_id.
    for (const table of ["clientes_microcredito", "creditos", "pagamentos_credito", "microcredit_payment_events", "fontes_financiamento", "movimentos_financeiros_operador", "config_microcredito"]) {
        yield addIndexIfMissing(table, `idx_${table}_tenant`, ["tenant_id"], results);
    }
});
const migratePaymentsV2 = (results) => __awaiter(void 0, void 0, void 0, function* () {
    var _m, _o, _p, _q, _r, _s;
    // ── 1. IDEMPOTÊNCIA — header Idempotency-Key no POST de pagamento ──
    yield createTableIfMissing("idempotency_keys", `CREATE TABLE IF NOT EXISTS idempotency_keys (
      id INT AUTO_INCREMENT PRIMARY KEY,
      idem_key VARCHAR(80) NOT NULL,
      company_id INT NOT NULL,
      user_id INT NULL,
      endpoint VARCHAR(120) NOT NULL,
      response_status INT NULL,
      response_body JSON NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_idem_key (idem_key),
      INDEX idx_idem_created (created_at)
    )`, results);
    // ── 2. AUDITORIA APPEND-ONLY (sem UPDATE/DELETE por convenção do código) ──
    yield createTableIfMissing("audit_log", `CREATE TABLE IF NOT EXISTS audit_log (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NULL,
      company_id INT NULL,
      ip VARCHAR(64) NULL,
      action VARCHAR(60) NOT NULL,
      entity VARCHAR(60) NOT NULL,
      entity_id INT NULL,
      before_data JSON NULL,
      after_data JSON NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_audit_entity (entity, entity_id),
      INDEX idx_audit_user (user_id),
      INDEX idx_audit_created (created_at)
    )`, results);
    // ── 3. Colunas novas em tranzactions (quem recebeu, estorno, origem) ──
    yield addColumnIfMissing("tranzactions", "received_by", "INT NULL", results);
    yield addColumnIfMissing("tranzactions", "received_ip", "VARCHAR(64) NULL", results);
    yield addColumnIfMissing("tranzactions", "idem_key", "VARCHAR(80) NULL", results);
    yield addColumnIfMissing("tranzactions", "status", "VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED'", results);
    yield addColumnIfMissing("tranzactions", "reversed_by", "INT NULL", results);
    yield addColumnIfMissing("tranzactions", "reversed_at", "DATETIME NULL", results);
    yield addColumnIfMissing("tranzactions", "reversal_reason", "VARCHAR(255) NULL", results);
    yield addColumnIfMissing("tranzactions", "reversed_tranzaction_id", "INT NULL", results);
    yield addColumnIfMissing("tranzactions", "active_ref", "VARCHAR(120) NULL", results);
    yield addIndexIfMissing("tranzactions", "idx_tranz_idem", ["idem_key"], results);
    yield addIndexIfMissing("tranzactions", "idx_tranz_status", ["status"], results);
    // ── 4. Unicidade de referência por empresa + método APENAS para CONFIRMED ──
    // Usa coluna `active_ref` (NULL quando REVERSED) para que após um estorno a
    // referência M-Pesa/E-Mola/Banco fique imediatamente livre para reaplicação
    // no cliente correcto, preservando a referência original em `tranzactionReference`.
    try {
        yield db_1.db.query("UPDATE tranzactions SET tranzactionReference = NULL WHERE tranzactionReference = ''");
        yield db_1.db.query(`UPDATE tranzactions
          SET active_ref = CASE
            WHEN COALESCE(status, 'CONFIRMED') = 'REVERSED' THEN NULL
            WHEN tranzactionReference IS NULL OR TRIM(tranzactionReference) = '' THEN NULL
            ELSE LEFT(TRIM(tranzactionReference), 120)
          END
        WHERE (COALESCE(status, 'CONFIRMED') = 'REVERSED' AND active_ref IS NOT NULL)
           OR (COALESCE(status, 'CONFIRMED') <> 'REVERSED' AND active_ref IS NULL AND tranzactionReference IS NOT NULL AND TRIM(tranzactionReference) <> '')`);
        // Se ainda existir o índice antigo `uq_tranz_ref` (que bloqueava reutilização
        // de referência após estorno), remove-o antes de criar `uq_tranz_ref_active`.
        if (yield hasIndex("tranzactions", "uq_tranz_ref")) {
            yield db_1.db.query("ALTER TABLE `tranzactions` DROP INDEX `uq_tranz_ref`");
            results.applied += 1;
            console.log("[Migration] Índice antigo tranzactions.uq_tranz_ref removido (substituído por uq_tranz_ref_active)");
        }
    }
    catch (e) {
        console.warn("[Migration] Aviso na migração active_ref/uq_tranz_ref:", (e === null || e === void 0 ? void 0 : e.message) || e);
    }
    yield addUniqueIndexIfMissing("tranzactions", "uq_tranz_ref_active", ["companyId", "paymentMethod", "active_ref"], results);
    // ── 5. ALOCAÇÃO DE PAGAMENTOS — para onde foi cada cêntimo ──
    yield createTableIfMissing("payment_allocations", `CREATE TABLE IF NOT EXISTS payment_allocations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      payment_id INT NOT NULL,
      amortization_loan_id INT NOT NULL,
      component ENUM('PENALTY','LATE_INTEREST','INTEREST','CAPITAL') NOT NULL,
      amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_alloc_payment (payment_id),
      INDEX idx_alloc_amort (amortization_loan_id)
    )`, results);
    // ── 6. REGRAS DE MORA POR EMPRESA (motor configurável) ──
    yield createTableIfMissing("company_penalty_rules", `CREATE TABLE IF NOT EXISTS company_penalty_rules (
      id INT AUTO_INCREMENT PRIMARY KEY,
      company_id INT NOT NULL,
      forfeit_percent DECIMAL(5,4) NOT NULL DEFAULT 1.0000,
      grace_days INT NOT NULL DEFAULT 0,
      cap_percent DECIMAL(5,2) NOT NULL DEFAULT 100.00,
      base ENUM('INSTALLMENT','OUTSTANDING_BALANCE') NOT NULL DEFAULT 'INSTALLMENT',
      business_days_only TINYINT(1) NOT NULL DEFAULT 0,
      max_late_days INT NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NULL,
      UNIQUE KEY uq_penalty_company (company_id)
    )`, results);
    // max_late_days: limite de dias de mora (0 = ilimitado). Empresas antigas
    // que já têm a tabela (sem a coluna) recebem a coluna aqui.
    yield addColumnIfMissing("company_penalty_rules", "max_late_days", "INT NOT NULL DEFAULT 0", results);
    // BASE DE MORA = SALDO DEVEDOR (regra de negócio 2026-10): qualquer regra
    // antiga em INSTALLMENT passa a OUTSTANDING_BALANCE — a mora passa a incidir
    // sobre o saldo da prestação (installment − paidAmount), não sobre o valor
    // integral quando há pagamento parcial.
    try {
        if (yield hasTable("company_penalty_rules")) {
            const [needsBaseFix] = yield db_1.db.query(`SELECT COUNT(*) AS n FROM company_penalty_rules WHERE base <> 'OUTSTANDING_BALANCE'`);
            if (Number((_m = needsBaseFix[0]) === null || _m === void 0 ? void 0 : _m.n) > 0) {
                yield db_1.db.query(`UPDATE company_penalty_rules SET base = 'OUTSTANDING_BALANCE' WHERE base <> 'OUTSTANDING_BALANCE'`);
                results.applied += 1;
                console.log("[Migration] company_penalty_rules.base → OUTSTANDING_BALANCE (mora sobre o saldo devedor)");
            }
            else {
                results.skipped += 1;
            }
        }
    }
    catch (error) {
        results.errors.push(`FIX base OUTSTANDING_BALANCE: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
    }
    // Seed: 1 regra por empresa, herdando companies.forfeit; grace 0 = comportamento actual.
    try {
        if ((yield hasTable("company_penalty_rules")) && (yield hasTable("companies"))) {
            const [empresasSemRegra] = yield db_1.db.query(`SELECT c.id, c.forfeit FROM companies c
          WHERE NOT EXISTS (SELECT 1 FROM company_penalty_rules r WHERE r.company_id = c.id)`);
            let seeds = 0;
            for (const e of empresasSemRegra) {
                yield db_1.db.query(`INSERT INTO company_penalty_rules
             (company_id, forfeit_percent, grace_days, cap_percent, base, business_days_only, created_at)
           VALUES (?, ?, 0, 100.00, 'INSTALLMENT', 0, NOW())`, { replacements: [Number(e.id), Math.max(0, Math.min(10, Number(e.forfeit) || 0))] });
                seeds += 1;
            }
            if (seeds > 0) {
                results.applied += 1;
                console.log(`[Migration] ${seeds} regra(s) de mora criadas em company_penalty_rules (herdadas de companies.forfeit, grace 0)`);
            }
        }
    }
    catch (error) {
        results.errors.push(`SEED company_penalty_rules: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
    }
    // ── 7. ACCRUAL DIÁRIO DE MORA — mora registada, não re-calculada ao vivo ──
    yield createTableIfMissing("late_accruals", `CREATE TABLE IF NOT EXISTS late_accruals (
      id INT AUTO_INCREMENT PRIMARY KEY,
      amortization_loan_id INT NOT NULL,
      accrual_date DATE NOT NULL,
      days INT NOT NULL DEFAULT 1,
      base_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      rate DECIMAL(6,4) NOT NULL DEFAULT 0.0000,
      amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      status ENUM('ACCRUED','CHARGED','WAIVED') NOT NULL DEFAULT 'ACCRUED',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_accrual_day (amortization_loan_id, accrual_date),
      INDEX idx_accrual_status (status)
    )`, results);
    // ── 8. CRÉDITO A FAVOR DO CLIENTE (excesso de pagamento nunca é descartado) ──
    yield createTableIfMissing("customer_credits", `CREATE TABLE IF NOT EXISTS customer_credits (
      id INT AUTO_INCREMENT PRIMARY KEY,
      company_id INT NOT NULL,
      customer_id INT NOT NULL,
      account_number INT NOT NULL,
      amount DECIMAL(15,2) NOT NULL,
      remaining_amount DECIMAL(15,2) NOT NULL,
      source_payment_id INT NULL,
      status ENUM('ACTIVE','APPLIED','CANCELLED') NOT NULL DEFAULT 'ACTIVE',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NULL,
      INDEX idx_credit_customer (company_id, account_number, status)
    )`, results);
    // ── 9. Estorno/risco: recibo ganha estado (EMITIDO/ANULADO) + link ao estorno ──
    yield addColumnIfMissing("recibos", "status", "VARCHAR(20) NOT NULL DEFAULT 'EMITIDO'", results);
    yield addColumnIfMissing("recibos", "annulled_by_recibo_id", "INT NULL", results);
    yield addColumnIfMissing("recibos", "annulment_reason", "VARCHAR(255) NULL", results);
    // ── 10. DATAS REAIS (DATE) — fim das strings 'YYYY-MM-DD HH:MM:SS' ──
    // MySQL converte 'YYYY-MM-DD HH:MM:SS' e 'YYYY-MM-DD' para DATE truncando a
    // hora. Os models passam a DataTypes.DATEONLY (leitura sempre 'YYYY-MM-DD'),
    // eliminando bugs de fuso (GMT+2 Maputo) nos cálculos de mora.
    try {
        yield db_1.db.query("ALTER TABLE `amortization_loans` MODIFY COLUMN `dueDate` DATE NOT NULL");
        results.applied += 1;
        console.log("[Migration] amortization_loans.dueDate convertido para DATE");
    }
    catch (error) {
        if (!String(error === null || error === void 0 ? void 0 : error.message).includes("Unknown column")) {
            results.errors.push(`DATE dueDate: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
            console.error("[Migration] dueDate → DATE:", (error === null || error === void 0 ? void 0 : error.message) || error);
        }
    }
    try {
        yield db_1.db.query("ALTER TABLE `tranzactions` MODIFY COLUMN `paymentDate` DATE NOT NULL");
        results.applied += 1;
        console.log("[Migration] tranzactions.paymentDate convertido para DATE");
    }
    catch (error) {
        if (!String(error === null || error === void 0 ? void 0 : error.message).includes("Unknown column")) {
            results.errors.push(`DATE paymentDate: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
            console.error("[Migration] paymentDate → DATE:", (error === null || error === void 0 ? void 0 : error.message) || error);
        }
    }
    // ── 11. CONTA DE DESTINO DO PAGAMENTO (bank_account_id → accounts.id) ──
    // NULLABLE: caixas/pagamentos antigos continuam a funcionar (legado).
    yield addColumnIfMissing("cash_registers", "bank_account_id", "INT NULL", results);
    yield addColumnIfMissing("tranzactions", "bank_account_id", "INT NULL", results);
    yield addIndexIfMissing("tranzactions", "idx_tranz_bank_account", ["bank_account_id"], results);
    // Backfill: pagamentos sem conta herdam a conta do caixa do dia (mesma
    // empresa). Uma linha por corrida — corre só enquanto existirem NULL.
    try {
        const [faltam] = yield db_1.db.query(`SELECT COUNT(*) AS n FROM tranzactions
        WHERE bank_account_id IS NULL
          AND EXISTS (SELECT 1 FROM cash_registers WHERE cash_registers.companyId = tranzactions.companyId)`);
        if (Number((_o = faltam[0]) === null || _o === void 0 ? void 0 : _o.n) > 0) {
            yield db_1.db.query(`UPDATE tranzactions t
           LEFT JOIN cash_registers cr
             ON cr.companyId = t.companyId
            AND cr.opening_date = t.paymentDate
         SET t.bank_account_id = cr.bank_account_id
         WHERE t.bank_account_id IS NULL`);
            results.applied += 1;
            console.log("[Migration] tranzactions.bank_account_id preenchido a partir do caixa do dia (onde existia)");
        }
    }
    catch (error) {
        results.errors.push(`BACKFILL bank_account_id: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
    }
    // ── 12. PACOTE DE CONCESSÃO (documentos legais imutáveis) ──
    // Gerado UMA vez após o desembolso (Termo, Garantias, Contrato, Plano).
    // IMUTÁVEL: os PDFs ficam em storage + hash SHA-256 do conteúdo; nova
    // tentativa de geração é bloqueada (409). Regeneração só via invalidar
    // desembolso (que apaga a linha — o crédito volta a Pendentes).
    if (!(yield hasTable("concession_packages"))) {
        try {
            yield db_1.db.query(`
        CREATE TABLE IF NOT EXISTS concession_packages (
          id INT NOT NULL AUTO_INCREMENT,
          companyId INT NOT NULL,
          loanId INT NOT NULL,
          accountNumber VARCHAR(255) NULL,
          customerId INT NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'EMITIDO',
          package_hash CHAR(64) NULL,
          storage_dir VARCHAR(500) NULL,
          docs JSON NULL,
          created_by INT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_concession_loan (loanId),
          KEY idx_concession_company (companyId, accountNumber)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
            results.applied += 1;
            console.log("[Migration] tabela concession_packages criada (pacote de concessão imutável)");
        }
        catch (error) {
            results.errors.push(`concession_packages: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
            console.error("[Migration] Erro ao criar concession_packages:", (error === null || error === void 0 ? void 0 : error.message) || error);
        }
    }
    else {
        results.skipped += 1;
    }
    // ── 13. ALÇADAS DE APROVAÇÃO (SPRINT 5) ──
    // Separação APROVAR (decisão, sem mexer no caixa) / DESEMBOLSAR (movimenta
    // o caixa). Estados do crédito: RASCUNHO · AGUARDANDO_APROVACAO ·
    // APROVADO_PARCIALMENTE · APROVADO · REPROVADO · AGUARDANDO_DESEMBOLSO ·
    // DESEMBOLSADO. Mantém-se o `status` legado (0 pendente · 1 desembolsado ·
    // 2/-1 rejeitado · 3 liquidado) para dashboards e relatórios.
    yield addColumnIfMissing("customer_loans", "approvalState", "VARCHAR(30) NULL", results);
    // Backfill: deriva o estado de workflow do status legado (uma corrida — só
    // enquanto existirem NULL).
    try {
        const [pendentes] = yield db_1.db.query("SELECT COUNT(*) AS n FROM customer_loans WHERE approvalState IS NULL");
        if (Number((_p = pendentes[0]) === null || _p === void 0 ? void 0 : _p.n) > 0) {
            yield db_1.db.query(`UPDATE customer_loans
            SET approvalState = CASE
              WHEN status IN (1, 3) THEN 'DESEMBOLSADO'
              WHEN status IN (2, -1) THEN 'REPROVADO'
              ELSE 'AGUARDANDO_APROVACAO'
            END
          WHERE approvalState IS NULL`);
            results.applied += 1;
            console.log("[Migration] customer_loans.approvalState preenchido a partir do status legado");
        }
    }
    catch (error) {
        results.errors.push(`BACKFILL approvalState: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
    }
    // Tabela de regras de aprovação (alçadas). companyId NULL = regra global
    // (default); uma empresa pode ter as suas próprias linhas (têm precedência).
    if (!(yield hasTable("approval_rules"))) {
        try {
            yield db_1.db.query(`
        CREATE TABLE IF NOT EXISTS approval_rules (
          id INT NOT NULL AUTO_INCREMENT,
          companyId INT NULL,
          role VARCHAR(20) NOT NULL,
          minAmount DECIMAL(15,2) NOT NULL DEFAULT 0,
          maxAmount DECIMAL(15,2) NULL,
          requiredApprovals INT NOT NULL DEFAULT 1,
          distinctApprovers TINYINT(1) NOT NULL DEFAULT 0,
          description VARCHAR(255) NULL,
          active TINYINT(1) NOT NULL DEFAULT 1,
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_approval_rules_company (companyId, active)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
            results.applied += 1;
            console.log("[Migration] tabela approval_rules criada (alçadas de aprovação)");
        }
        catch (error) {
            results.errors.push(`approval_rules: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
            console.error("[Migration] Erro ao criar approval_rules:", (error === null || error === void 0 ? void 0 : error.message) || error);
        }
    }
    else {
        results.skipped += 1;
    }
    // Seed das regras globais (só se a tabela estiver vazia):
    //   APROVAÇÃO E DESEMBOLSO EXCLUSIVOS DO ADMIN (1 aprovação). O Gestor de
    //   Crédito apenas lança e valida a instrução do processo — sem alçada.
    try {
        const [ruleRows] = yield db_1.db.query("SELECT COUNT(*) AS n FROM approval_rules");
        if (Number((_q = ruleRows[0]) === null || _q === void 0 ? void 0 : _q.n) === 0) {
            yield db_1.db.query(`INSERT INTO approval_rules
           (companyId, role, minAmount, maxAmount, requiredApprovals, distinctApprovers, description, active)
         VALUES
           (NULL, 'ADMIN', 0, NULL, 1, 0, 'Administração — aprovação e desembolso exclusivos do Admin (1 aprovação)', 1)`);
            results.applied += 1;
            console.log("[Migration] regra global de alçadas semeada (aprovação exclusiva do Admin)");
        }
    }
    catch (error) {
        results.errors.push(`SEED approval_rules: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
    }
    // Linha do tempo de aprovação — quem fez o quê, quando (auditável).
    if (!(yield hasTable("loan_approvals"))) {
        try {
            yield db_1.db.query(`
        CREATE TABLE IF NOT EXISTS loan_approvals (
          id INT NOT NULL AUTO_INCREMENT,
          loanId INT NOT NULL,
          companyId INT NOT NULL,
          event VARCHAR(30) NOT NULL,
          actorId INT NULL,
          actorName VARCHAR(255) NULL,
          actorRole VARCHAR(60) NULL,
          amount DECIMAL(15,2) NULL,
          approvalsCount INT NULL,
          requiredApprovals INT NULL,
          notes TEXT NULL,
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_loan_approvals_loan (loanId, id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
            results.applied += 1;
            console.log("[Migration] tabela loan_approvals criada (linha do tempo de aprovações)");
        }
        catch (error) {
            results.errors.push(`loan_approvals: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
            console.error("[Migration] Erro ao criar loan_approvals:", (error === null || error === void 0 ? void 0 : error.message) || error);
        }
    }
    else {
        results.skipped += 1;
    }
    // ── 14. CARTEIRA POR GESTOR + COBRANÇA DE CAMPO (SPRINT 6) ──
    // Cada cliente e cada crédito pertencem a um Gestor (`creditManager`). O
    // Gestor só vê a sua carteira; o Admin vê tudo e o ranking por gestor.
    yield addColumnIfMissing("customers", "creditManager", "INT NULL", results);
    // Backfill: o cliente herda o gestor do seu crédito mais recente.
    try {
        const [semGestor] = yield db_1.db.query("SELECT COUNT(*) AS n FROM customers WHERE creditManager IS NULL");
        if (Number((_r = semGestor[0]) === null || _r === void 0 ? void 0 : _r.n) > 0) {
            yield db_1.db.query(`UPDATE customers c
           JOIN (
             SELECT l.customerId, l.creditManager
               FROM customer_loans l
              WHERE l.customerId IS NOT NULL
              ORDER BY l.id DESC
           ) AS ult ON ult.customerId = c.id
            SET c.creditManager = ult.creditManager
          WHERE c.creditManager IS NULL`);
            // Clientes sem crédito: gestor do crédito de quem os criou fica por NULL
            // (admin trata da atribuição na ficha do cliente).
            results.applied += 1;
            console.log("[Migration] customers.creditManager herdado do crédito mais recente");
            try {
                yield db_1.db.query("UPDATE customers SET creditManager = 358 WHERE creditManager = 353");
                yield db_1.db.query("UPDATE customer_loans SET creditManager = 358 WHERE creditManager = 353");
            }
            catch (_) { }
        }
    }
    catch (error) {
        results.errors.push(`BACKFILL customers.creditManager: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
    }
    // Cobrança de campo: visitas, chamadas, promessas de pagamento e recusas.
    if (!(yield hasTable("collection_activities"))) {
        try {
            yield db_1.db.query(`
        CREATE TABLE IF NOT EXISTS collection_activities (
          id INT NOT NULL AUTO_INCREMENT,
          companyId INT NOT NULL,
          customerId INT NULL,
          accountNumber BIGINT NOT NULL,
          loanId INT NULL,
          activityType VARCHAR(30) NOT NULL,
          activityDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          promisedDate DATE NULL,
          promisedAmount DECIMAL(15,2) NULL,
          notes TEXT NULL,
          latitude DECIMAL(10,7) NULL,
          longitude DECIMAL(10,7) NULL,
          gpsAccuracy DECIMAL(10,2) NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'REGISTADO',
          createdBy INT NULL,
          createdByName VARCHAR(255) NULL,
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_collection_company (companyId, activityDate),
          KEY idx_collection_account (accountNumber),
          KEY idx_collection_creator (createdBy, activityType),
          KEY idx_collection_promises (promisedDate, status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
            results.applied += 1;
            console.log("[Migration] tabela collection_activities criada (cobrança de campo)");
        }
        catch (error) {
            results.errors.push(`collection_activities: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
            console.error("[Migration] Erro ao criar collection_activities:", (error === null || error === void 0 ? void 0 : error.message) || error);
        }
    }
    else {
        results.skipped += 1;
    }
    // ── 16. ONBOARDING — progresso do checklist do primeiro dia ──
    // Uma linha por (utilizador, tarefa) concluída: é o que permite ao Admin ver
    // o que falta a cada colega e ao utilizador manter o progresso entre
    // dispositivos. O catálogo das tarefas vive no frontend.
    if (!(yield hasTable("onboarding_progress"))) {
        try {
            yield db_1.db.query(`
        CREATE TABLE IF NOT EXISTS onboarding_progress (
          id INT NOT NULL AUTO_INCREMENT,
          companyId INT NOT NULL,
          userId INT NOT NULL,
          taskId VARCHAR(60) NOT NULL,
          roleId INT NULL,
          completedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_onboarding_user_task (userId, taskId),
          KEY idx_onboarding_company (companyId, userId),
          KEY idx_onboarding_company_task (companyId, taskId)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
            results.applied += 1;
            console.log("[Migration] tabela onboarding_progress criada (checklist de onboarding)");
        }
        catch (error) {
            results.errors.push(`onboarding_progress: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
            console.error("[Migration] Erro ao criar onboarding_progress:", (error === null || error === void 0 ? void 0 : error.message) || error);
        }
    }
    else {
        results.skipped += 1;
    }
    // ── 15. ALÇADAS: aprovação e desembolso EXCLUSIVOS DO ADMIN ÚNICO ──
    // O Gestor de Crédito apenas lança e valida a instrução do processo;
    // quem aprova e desembolsa é o Admin (neste momento, um único). Normaliza as
    // regras globais herdadas da Sprint 5 (Gestor com alçada / Comitê de2).
    // Condicional → idempotente: só corre enquanto existir a configuração antiga.
    try {
        const [oldConfig] = yield db_1.db.query(`SELECT COUNT(*) AS n FROM approval_rules
        WHERE companyId IS NULL
          AND (role = 'GESTOR' OR (role = 'ADMIN' AND (maxAmount IS NOT NULL OR requiredApprovals > 1)))`);
        if (Number((_s = oldConfig[0]) === null || _s === void 0 ? void 0 : _s.n) > 0) {
            yield db_1.db.query("DELETE FROM approval_rules WHERE companyId IS NULL AND role = 'GESTOR'");
            yield db_1.db.query(`UPDATE approval_rules
            SET minAmount = 0, maxAmount = NULL, requiredApprovals = 1, distinctApprovers = 0,
                description = 'Administração — aprovação e desembolso exclusivos do Admin (1 aprovação)',
                active = 1
          WHERE companyId IS NULL AND role = 'ADMIN'`);
            results.applied += 1;
            console.log("[Migration] alçadas actualizadas: aprovação e desembolso exclusivos do Admin");
        }
    }
    catch (error) {
        results.errors.push(`ALCADAS admin único: ${(error === null || error === void 0 ? void 0 : error.message) || error}`);
    }
    // ── 17. MODO DE CAIXA — FÍSICO vs ELECTRÓNICO MANUAL ──
    // A empresa escolhe o modo em Configurações. Em ELECTRONIC não há exigência
    // de caixa aberto: o dia é gerido contra uma CONTA BANCÁRIA JÁ EXISTENTE
    // (tabela `accounts`, reutilizada — não se cria tabela nova) e o fecho é uma
    // reconciliação manual: saldo inicial + movimentos do dia vs saldo real lido
    // no banco. Em PHYSICAL tudo volta a exigir caixa aberto.
    yield addColumnIfMissing("companies", "cash_register_mode", "ENUM('PHYSICAL','ELECTRONIC') NOT NULL DEFAULT 'ELECTRONIC' COMMENT 'Modo de caixa: físico ou electrónico (reconciliação bancária manual)'", results);
    // Registos anteriores a esta coluna são caixas FÍSICOS.
    yield addColumnIfMissing("cash_registers", "mode", "ENUM('PHYSICAL','ELECTRONIC') NOT NULL DEFAULT 'PHYSICAL' AFTER status", results);
    yield addColumnIfMissing("cash_registers", "manual_balance_start", "DECIMAL(15,2) NULL AFTER bank_account_id", results);
    yield addColumnIfMissing("cash_registers", "manual_balance_end", "DECIMAL(15,2) NULL AFTER manual_balance_start", results);
    yield addColumnIfMissing("cash_registers", "observations", "TEXT NULL AFTER notes", results);
    // Idempotente: a coluna do fecho electrónico (diferença) e a FK lógica para
    // `accounts` podem já existir de migrações anteriores.
    yield addColumnIfMissing("cash_registers", "difference", "DECIMAL(15,2) NULL", results);
    yield addColumnIfMissing("cash_registers", "bank_account_id", "INT NULL", results);
    yield addIndexIfMissing("cash_registers", "idx_cash_registers_mode_day", ["companyId", "mode", "opening_date"], results);
    // FK real para a tabela de contas JÁ existente (`accounts`).
    yield addForeignKeyIfMissing("cash_registers", "fk_cash_registers_bank_account", "bank_account_id", "accounts", "id", "SET NULL", results);
    // ── 19. RENOVAÇÃO DE CRÉDITO POR PAGAMENTO DE JUROS (CRÉDITOS DE 1 PRESTAÇÃO) ──
    yield addColumnIfMissing("customer_loans", "renewalCount", "INT NOT NULL DEFAULT 0", results);
    yield createTableIfMissing("loan_renewals", `CREATE TABLE IF NOT EXISTS loan_renewals (
      id INT AUTO_INCREMENT PRIMARY KEY,
      companyId INT NOT NULL,
      loanId INT NOT NULL,
      customerId INT NOT NULL,
      accountNumber INT NOT NULL,
      fromInstallmentId INT NOT NULL,
      toInstallmentId INT NOT NULL,
      tranzactionId INT NULL,
      renewalNumber INT NOT NULL DEFAULT 1,
      principalAmount DECIMAL(15,2) NOT NULL,
      interestPaid DECIMAL(15,2) NOT NULL,
      moraCalculated DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      moraCharged DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      moraWaived DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      newInterestAmount DECIMAL(15,2) NOT NULL,
      newInstallmentAmount DECIMAL(15,2) NOT NULL,
      previousDueDate DATE NOT NULL,
      newDueDate DATE NOT NULL,
      renewalDate DATE NOT NULL,
      generatedDocFile VARCHAR(255) NULL,
      signedDocFile VARCHAR(255) NOT NULL,
      notes TEXT NULL,
      createdBy INT NULL,
      createdByName VARCHAR(150) NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_loan_renewals_loan (companyId, loanId),
      INDEX idx_loan_renewals_customer (companyId, accountNumber),
      INDEX idx_loan_renewals_from_inst (fromInstallmentId),
      INDEX idx_loan_renewals_to_inst (toInstallmentId)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`, results);
    // ── 18. M-PESA OPEN API: TRANSAÇÕES ASSÍNCRONAS E AUDITORIA ──
    yield createTableIfMissing("mpesa_transactions", `CREATE TABLE IF NOT EXISTS mpesa_transactions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      companyId INT NOT NULL,
      customerId INT NOT NULL,
      loanId INT NOT NULL,
      amortizationLoanId INT NOT NULL,
      accountNumber VARCHAR(64) NULL,
      transactionReference VARCHAR(64) NOT NULL,
      thirdPartyReference VARCHAR(64) NOT NULL,
      conversationId VARCHAR(128) NULL,
      originatorConversationId VARCHAR(128) NULL,
      msisdn VARCHAR(20) NOT NULL,
      amount DECIMAL(15,2) NOT NULL,
      excessAmount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      lateInterest DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      status ENUM('INITIATED', 'PENDING_PIN', 'SUCCESS', 'FAILED', 'TIMEOUT', 'CANCELLED') NOT NULL DEFAULT 'INITIATED',
      responseCode VARCHAR(32) NULL,
      responseDescription VARCHAR(255) NULL,
      mpesaReceipt VARCHAR(64) NULL,
      tranzactionId INT NULL,
      reciboId INT NULL,
      rawInitiateResponse TEXT NULL,
      rawCallbackPayload TEXT NULL,
      errorMessage TEXT NULL,
      queryCount INT NOT NULL DEFAULT 0,
      lastQueriedAt DATETIME NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_mpesa_ref (transactionReference),
      INDEX idx_mpesa_third_party (thirdPartyReference),
      INDEX idx_mpesa_conv_id (conversationId),
      INDEX idx_mpesa_status (status),
      INDEX idx_mpesa_customer (companyId, customerId),
      INDEX idx_mpesa_loan (companyId, loanId, amortizationLoanId)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`, results);
    // ── 20. WEBSITE INSTITUCIONAL DINÂMICO (CLACK MICROCRÉDITO, EI) ──
    yield createTableIfMissing("site_configs", `CREATE TABLE IF NOT EXISTS site_configs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      companyId INT NOT NULL DEFAULT 1,
      companyName VARCHAR(150) NOT NULL DEFAULT 'Clack Microcrédito, EI',
      tagline VARCHAR(255) NULL,
      heroTitle VARCHAR(255) NOT NULL,
      heroSubtitle TEXT NULL,
      heroBadge VARCHAR(150) NULL,
      heroPrimaryCtaText VARCHAR(100) NULL,
      heroPrimaryCtaLink VARCHAR(100) NULL,
      heroSecondaryCtaText VARCHAR(100) NULL,
      heroSecondaryCtaLink VARCHAR(100) NULL,
      heroImageUrl VARCHAR(255) NULL,
      statClients VARCHAR(50) NULL DEFAULT '+2.500',
      statClientsLabel VARCHAR(100) NULL DEFAULT 'Clientes Satisfeitos',
      statDisbursed VARCHAR(50) NULL DEFAULT '+45M MZN',
      statDisbursedLabel VARCHAR(100) NULL DEFAULT 'Crédito Concedido',
      statApproval VARCHAR(50) NULL DEFAULT '24 Horas',
      statApprovalLabel VARCHAR(100) NULL DEFAULT 'Aprovação Rápida',
      statSatisfaction VARCHAR(50) NULL DEFAULT '98%',
      statSatisfactionLabel VARCHAR(100) NULL DEFAULT 'Taxa de Satisfação',
      phone VARCHAR(50) NULL DEFAULT '258842724906',
      phoneSecondary VARCHAR(50) NULL DEFAULT '+258 84 272 4906',
      whatsapp VARCHAR(50) NULL DEFAULT '258842724906',
      email VARCHAR(150) NULL DEFAULT 'contacto@clackmicrocredito.com',
      address VARCHAR(255) NULL DEFAULT 'Av. 25 de Setembro, Maputo, Moçambique',
      workingHours VARCHAR(150) NULL DEFAULT 'Segunda a Sexta: 08:00 - 17:00 | Sábado: 08:00 - 12:30',
      mapUrl TEXT NULL,
      facebookUrl VARCHAR(255) NULL,
      instagramUrl VARCHAR(255) NULL,
      linkedinUrl VARCHAR(255) NULL,
      aboutHistory TEXT NULL,
      aboutMission TEXT NULL,
      aboutVision TEXT NULL,
      aboutValues TEXT NULL,
      defaultInterestRate DECIMAL(5,2) NOT NULL DEFAULT 15.00,
      minAmount DECIMAL(15,2) NOT NULL DEFAULT 1000.00,
      maxAmount DECIMAL(15,2) NOT NULL DEFAULT 300000.00,
      minTerm INT NOT NULL DEFAULT 1,
      maxTerm INT NOT NULL DEFAULT 12,
      sectionsEnabled TEXT NULL,
      isMaintenance TINYINT(1) NOT NULL DEFAULT 0,
      maintenanceTitle VARCHAR(255) NULL DEFAULT 'Website Temporariamente Indisponível',
      maintenanceMessage TEXT NULL,
      maintenanceUntil DATETIME NULL,
      metaTitle VARCHAR(255) NULL,
      metaDescription TEXT NULL,
      metaKeywords VARCHAR(255) NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_site_config_comp (companyId)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`, results);
    yield addColumnIfMissing("site_configs", "isMaintenance", "TINYINT(1) NOT NULL DEFAULT 0", results);
    yield addColumnIfMissing("site_configs", "maintenanceTitle", "VARCHAR(255) NULL DEFAULT 'Website Temporariamente Indisponível'", results);
    yield addColumnIfMissing("site_configs", "maintenanceMessage", "TEXT NULL", results);
    yield addColumnIfMissing("site_configs", "maintenanceUntil", "DATETIME NULL", results);
    yield createTableIfMissing("site_produtos", `CREATE TABLE IF NOT EXISTS site_produtos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      companyId INT NOT NULL DEFAULT 1,
      slug VARCHAR(100) NOT NULL,
      title VARCHAR(150) NOT NULL,
      badge VARCHAR(80) NULL,
      summary TEXT NOT NULL,
      description TEXT NULL,
      minAmount DECIMAL(15,2) NOT NULL DEFAULT 1000.00,
      maxAmount DECIMAL(15,2) NOT NULL DEFAULT 100000.00,
      minTerm INT NOT NULL DEFAULT 1,
      maxTerm INT NOT NULL DEFAULT 12,
      termType VARCHAR(20) NOT NULL DEFAULT 'MESES',
      interestRate DECIMAL(5,2) NOT NULL DEFAULT 15.00,
      requirements TEXT NULL,
      benefits TEXT NULL,
      icon VARCHAR(50) NULL DEFAULT 'payments',
      imageUrl VARCHAR(255) NULL,
      featured TINYINT(1) NOT NULL DEFAULT 0,
      isActive TINYINT(1) NOT NULL DEFAULT 1,
      sortOrder INT NOT NULL DEFAULT 0,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_site_prod_comp (companyId),
      INDEX idx_site_prod_active (isActive),
      INDEX idx_site_prod_order (sortOrder)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`, results);
    yield createTableIfMissing("site_depoimentos", `CREATE TABLE IF NOT EXISTS site_depoimentos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      companyId INT NOT NULL DEFAULT 1,
      clientName VARCHAR(150) NOT NULL,
      clientRole VARCHAR(150) NOT NULL,
      clientLocation VARCHAR(100) NULL,
      avatarUrl VARCHAR(255) NULL,
      rating INT NOT NULL DEFAULT 5,
      comment TEXT NOT NULL,
      productType VARCHAR(100) NULL,
      isActive TINYINT(1) NOT NULL DEFAULT 1,
      sortOrder INT NOT NULL DEFAULT 0,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_site_testim_comp (companyId),
      INDEX idx_site_testim_active (isActive)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`, results);
    yield createTableIfMissing("site_faqs", `CREATE TABLE IF NOT EXISTS site_faqs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      companyId INT NOT NULL DEFAULT 1,
      category VARCHAR(80) NOT NULL DEFAULT 'Geral',
      question VARCHAR(255) NOT NULL,
      answer TEXT NOT NULL,
      isActive TINYINT(1) NOT NULL DEFAULT 1,
      sortOrder INT NOT NULL DEFAULT 0,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_site_faqs_comp (companyId),
      INDEX idx_site_faqs_active (isActive),
      INDEX idx_site_faqs_cat (category)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`, results);
    yield createTableIfMissing("site_leads", `CREATE TABLE IF NOT EXISTS site_leads (
      id INT AUTO_INCREMENT PRIMARY KEY,
      companyId INT NOT NULL DEFAULT 1,
      name VARCHAR(150) NOT NULL,
      phone VARCHAR(30) NOT NULL,
      email VARCHAR(150) NULL,
      city VARCHAR(100) NULL,
      amount DECIMAL(15,2) NULL,
      term INT NULL,
      productSlug VARCHAR(100) NULL,
      message TEXT NULL,
      source VARCHAR(50) NOT NULL DEFAULT 'WEBSITE',
      status ENUM('NOVO', 'EM_CONTACTO', 'CONVERTIDO', 'ARQUIVADO') NOT NULL DEFAULT 'NOVO',
      notes TEXT NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_site_leads_comp (companyId),
      INDEX idx_site_leads_status (status),
      INDEX idx_site_leads_created (createdAt)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`, results);
    // ── SEED INICIAL DO WEBSITE INSTITUCIONAL CASO ESTEJA VAZIO ──
    try {
        const [cfgRows] = yield db_1.db.query("SELECT id FROM site_configs WHERE companyId = 1 LIMIT 1");
        if (cfgRows.length === 0) {
            yield db_1.db.query(`
        INSERT INTO site_configs (
          companyId, companyName, tagline, heroTitle, heroSubtitle, heroBadge,
          heroPrimaryCtaText, heroPrimaryCtaLink, heroSecondaryCtaText, heroSecondaryCtaLink,
          statClients, statClientsLabel, statDisbursed, statDisbursedLabel,
          statApproval, statApprovalLabel, statSatisfaction, statSatisfactionLabel,
          phone, phoneSecondary, whatsapp, email, address, workingHours,
          aboutHistory, aboutMission, aboutVision, aboutValues,
          defaultInterestRate, minAmount, maxAmount, minTerm, maxTerm,
          sectionsEnabled, metaTitle, metaDescription
        ) VALUES (
          1, 'Clack Microcrédito, EI', 'Crédito ágil e transparente em Moçambique',
          'Crédito Rápido, Justo e Sem Burocracia em Moçambique',
          'Impulsione o seu negócio ou resolva imprevistos com aprovação em até 24 horas. Desembolso imediato na sua conta bancária ou via M-Pesa com as melhores condições do mercado.',
          'Instituição de Microcrédito Autorizada',
          'Simular Crédito', '#simulador', 'Falar no WhatsApp', 'https://wa.me/258848353816?text=Ol%C3%A1!%20Gostaria%20de%20informa%C3%A7%C3%B5es%20sobre%20cr%C3%A9dito%20na%20Clack%20Microcr%C3%A9dito.',
          '+2.500', 'Clientes Atendidos', '+45M MZN', 'Capital Concedido',
          '24 Horas', 'Aprovação Rápida', '98%', 'Taxa de Satisfação',
          '258842724906', '+258 84 272 4906', '258842724906', 'zualofrancisco202@gmail.com',
          'Bairro de Incassane, Q. 3, Casa 4, Distrito Municipal Katembe - Cidade de Maputo - Moçambique',
          'Segunda a Sexta: 08:00 - 17:00 | Sábado: 08:00 - 12:30',
          'A Clack Microcrédito, EI é uma entidade moçambicana vocacionada para o fornecimento de soluções financeiras céleres, inclusivas e responsáveis para empreendedores, comerciantes e famílias.',
          'Democratizar o acesso a financiamento confiável e apoiar o desenvolvimento económico sustentável em Moçambique.',
          'Ser a principal referência em microcrédito ágil e digital, aliando inovação tecnológica à proximidade humana.',
          'Transparência inegociável, Rigor financeiro, Rapidez de resposta e Respeito pelo cliente.',
          15.00, 1000.00, 300000.00, 1, 12,
          '{\\"hero\\":true,\\"stats\\":true,\\"about\\":true,\\"products\\":true,\\"simulator\\":true,\\"steps\\":true,\\"requirements\\":true,\\"testimonials\\":true,\\"faq\\":true,\\"contact\\":true}',
          'Clack Microcrédito, EI | Crédito Rápido em Moçambique',
          'Soluções de microcrédito pessoal, comercial e empresarial com aprovação em 24h e desembolso via M-Pesa ou banco em Maputo e Moçambique.'
        )
      `);
            console.log("[Migration] Seed inicial site_configs inserido com sucesso.");
        }
        // Sincronizar dados dinâmicos da empresa e contactos oficiais
        try {
            yield db_1.db.query(`
        UPDATE site_configs 
        SET address = 'Bairro de Incassane, Q. 3, Casa 4, Distrito Municipal Katembe - Cidade de Maputo - Moçambique',
            email = 'zualofrancisco202@gmail.com',
            phone = '258842724906',
            whatsapp = '258842724906',
            phoneSecondary = '+258 84 272 4906'
        WHERE address LIKE '%Prédio Maryah%' OR email LIKE '%contacto@clackmicrocredito.com%'
      `);
            yield db_1.db.query(`
        UPDATE site_configs sc
        JOIN companies c ON c.id = sc.companyId
        SET sc.address = c.companyAddress,
            sc.email = c.companyEmail,
            sc.phone = c.companyPhone
        WHERE c.companyAddress IS NOT NULL AND c.companyAddress != ''
      `);
            yield db_1.db.query(`
        UPDATE companies
        SET companyPhone = '258842724906'
        WHERE companyPhone LIKE '%870740202%' OR companyPhone LIKE '%87 074 0202%' OR companyPhone IS NULL OR companyPhone = '';
      `);
            yield db_1.db.query(`
        UPDATE site_configs
        SET phone = '258842724906',
            whatsapp = '258842724906',
            phoneSecondary = '+258 84 272 4906'
        WHERE phone LIKE '%870740202%' OR whatsapp LIKE '%870740202%' OR phoneSecondary LIKE '%870740202%' OR phone IS NULL OR phone = '';
      `);
        }
        catch (e) {
            console.warn("[Migration] Aviso sincronizando site_configs:", e);
        }
        const [prodRows] = yield db_1.db.query("SELECT id FROM site_produtos WHERE companyId = 1 LIMIT 1");
        if (prodRows.length === 0) {
            yield db_1.db.query(`
        INSERT INTO site_produtos (
          companyId, slug, title, badge, summary, description,
          minAmount, maxAmount, minTerm, maxTerm, termType, interestRate,
          requirements, benefits, icon, featured, isActive, sortOrder
        ) VALUES 
        (
          1, 'credito-negocio', 'Crédito Negócio & PME', 'Mais Procurado',
          'Capital de giro para reforço de estoque, mercadorias, insumos ou expansão do seu comércio.',
          'Pensado especificamente para comerciantes formais e informais, mukheristas, feirantes e donos de pequenas e médias empresas que precisam de liquidez rápida para alavancar vendas.',
          5000.00, 300000.00, 1, 6, 'MESES', 15.00,
          'BI ou DIRE válido\\nComprovativo de atividade comercial (Alvará, Licença ou fotos da banca/loja)\\nExtrato bancário ou extrato M-Pesa dos últimos 3 meses',
          'Aprovação célere em até 24h\\nSem hipotecas de imóveis\\nDesembolso direto por M-Pesa ou Conta Bancária\\nPossibilidade de renovação com base no histórico',
          'storefront', 1, 1, 1
        ),
        (
          1, 'credito-pessoal', 'Crédito Pessoal & Família', 'Rápido & Prático',
          'Financiamento direto para despesas familiares, propinas, pequenas reformas ou emergências.',
          'Acesso imediato a fundos para cidadãos que exercem atividades produtivas ou possuem rendimentos mensais previsíveis.',
          2000.00, 100000.00, 1, 4, 'MESES', 15.00,
          'BI ou DIRE válido\\nNUIT pessoal\\nComprovativo de residência atualizado\\nContacto telefónico ativo',
          'Decisão rápida sem burocracia\\nPlanos de reembolso adaptados ao seu orçamento\\nAtendimento personalizado via balcão ou WhatsApp',
          'account_balance_wallet', 1, 1, 2
        ),
        (
          1, 'credito-funcionario', 'Crédito Funcionário / Salário', 'Taxa Preferencial',
          'Crédito com condições especiais para funcionários públicos e do setor privado.',
          'Destinado a trabalhadores com contrato e salário domiciliado, com prazos confortáveis e taxa de juros diferenciada.',
          3000.00, 150000.00, 1, 6, 'MESES', 12.00,
          'BI e NUIT\\nDeclaração de serviço / Vínculo laboral recente\\nÚltimos 3 recibos de vencimento\\nExtrato bancário dos últimos 3 meses',
          'Taxa reduzida a partir de 12% a.m.\\nPrazos flexíveis até 6 meses\\nRenovação facilitada\\nProcesso 100% digital',
          'badge', 1, 1, 3
        ),
        (
          1, 'credito-emergencia', 'Crédito Emergência 24H', 'Aprovação Flash',
          'Solução expressa para imprevistos urgentes de saúde, reparações urgentes ou viagens inadiáveis.',
          'Linha de crédito de resposta ultra-rápida prioritária com verificação documental instantânea.',
          1000.00, 50000.00, 1, 2, 'MESES', 18.00,
          'BI válido\\nComprovativo simples de rendimento\\nNúmero de telemóvel ativo (Vodacom / M-Pesa)',
          'Análise em até 4 horas\\nDesembolso instantâneo na carteira M-Pesa\\nDisponível 7 dias por semana',
          'bolt', 0, 1, 4
        )
      `);
            console.log("[Migration] Seed inicial site_produtos inserido com sucesso.");
        }
        const [testimRows] = yield db_1.db.query("SELECT id FROM site_depoimentos WHERE companyId = 1 LIMIT 1");
        if (testimRows.length === 0) {
            yield db_1.db.query(`
        INSERT INTO site_depoimentos (
          companyId, clientName, clientRole, clientLocation, rating, comment, productType, isActive, sortOrder
        ) VALUES 
        (
          1, 'Amélia Cossa', 'Proprietária de Mercearia', 'Maputo', 5,
          'O crédito da Clack salvou o meu negócio no final do ano. Consegui comprar mercadoria em quantidade e dobrar as vendas. O valor entrou no M-Pesa em poucas horas!',
          'Crédito Negócio', 1, 1
        ),
        (
          1, 'Carlos Mondlane', 'Funcionário do Estado', 'Matola', 5,
          'A clareza no cálculo das prestações foi o que mais me impressionou. Nada de taxas surpresa. Muito profissionais e o processo pelo WhatsApp foi super rápido.',
          'Crédito Funcionário', 1, 2
        ),
        (
          1, 'Helena Macuácua', 'Comerciante Informal', 'Zimpeto', 5,
          'Já renovei 3 vezes com a Clack Microcrédito. É muito bom ter uma instituição que realmente apoia quem trabalha por conta própria em Moçambique.',
          'Crédito Negócio', 1, 3
        )
      `);
            console.log("[Migration] Seed inicial site_depoimentos inserido com sucesso.");
        }
        const [faqRows] = yield db_1.db.query("SELECT id FROM site_faqs WHERE companyId = 1 LIMIT 1");
        if (faqRows.length === 0) {
            yield db_1.db.query(`
        INSERT INTO site_faqs (
          companyId, category, question, answer, isActive, sortOrder
        ) VALUES 
        (
          1, 'Geral', 'Quem pode solicitar crédito na Clack Microcrédito?',
          'Qualquer cidadão moçambicano ou residente legal a partir de 21 anos, com documento válido (BI ou DIRE) e que possua uma atividade geradora de rendimento (comércio, negócio próprio, prestação de serviços ou emprego formal/informal).',
          1, 1
        ),
        (
          1, 'Prazos', 'Quanto tempo demora a aprovação e o desembolso?',
          'Após o envio de todos os documentos solicitados, a nossa equipa analisa a proposta no mesmo dia. A aprovação ocorre em até 24 horas úteis e o desembolso é feito de imediato na sua conta bancária ou via M-Pesa.',
          1, 2
        ),
        (
          1, 'Pagamentos', 'Como faço para pagar as prestações mensais?',
          'Os reembolsos podem ser feitos de forma cómoda por M-Pesa, e-Mola ou transferência bancária (BCI, Millennium BIM, Standard Bank, Moza Banco). Enviamos lembretes antes da data de vencimento.',
          1, 3
        ),
        (
          1, 'Taxas', 'Qual é a taxa de juro aplicada?',
          'As taxas são competitivas e variam entre 12% e 18% ao mês dependendo da modalidade, prazo e perfil de risco. Não cobramos taxas ocultas nem comissões imprevistas.',
          1, 4
        ),
        (
          1, 'Garantias', 'É necessária alguma garantia para pedir empréstimo?',
          'Para a grande maioria dos valores de microcrédito não exigimos bens imóveis nem hipotecas. Podemos aceitar garantias móveis (equipamentos, veículos), avalistas idóneos ou histórico comprovado de movimentação financeira.',
          1, 5
        ),
        (
          1, 'Canais', 'Posso fazer o pedido totalmente à distância?',
          'Sim! Pode simular diretamente aqui no site e submeter a sua proposta ou enviar a documentação via WhatsApp para o nosso número oficial (+258 84 272 4906).',
          1, 6
        )
      `);
            console.log("[Migration] Seed inicial site_faqs inserido com sucesso.");
        }
    }
    catch (seedErr) {
        console.error("[Migration] Erro no seed inicial do website:", (seedErr === null || seedErr === void 0 ? void 0 : seedErr.message) || seedErr);
    }
});
