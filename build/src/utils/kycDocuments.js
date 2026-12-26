"use strict";
/**
 * KYC — validação de dados obrigatórios e arquivo opcional de documentos do mutuário.
 *
 * Usada por:
 *  - GET /api/document/checklist/:accountNumber (endpoint de auditoria);
 *  - bloqueio de concessão/desembolso em POST /api/loan e POST /api/createInstallmentsLoan;
 *  - feedback em tempo real na aba "Documentos & KYC" do mutuário.
 *
 * Regra de negócio:
 *  - OBRIGATÓRIOS para concessão e desembolso: Número do BI e Rendimentos mensais
 *    (campos cadastrais do mutuário).
 *  - OPCIONAIS (não bloqueiam o desembolso): NUIT (exibido como "N/D" quando vazio)
 *    e envio de fotos ou ficheiros (BI, NUIT, Comprovativo de rendimentos,
 *    Declaração do bairro, Foto tipo passe, Contrato autenticado).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluateKyc = exports.toCanonicalDocumentName = exports.KYC_REQUIRED_FIELD_LABELS = exports.KYC_FULL_DOCUMENTS = exports.KYC_BASE_DOCUMENTS = void 0;
// Tipos de documentos de apoio (todos opcionais em formato foto/ficheiro).
exports.KYC_BASE_DOCUMENTS = [
    "BI / Passaporte / Carta de condução",
    "NUIT",
    "Comprovativo de rendimentos",
];
// Lista completa (6) de documentos opcionais apresentada na aba de documentos.
exports.KYC_FULL_DOCUMENTS = [
    ...exports.KYC_BASE_DOCUMENTS,
    "Declaração do bairro",
    "Foto tipo passe",
    "Contrato autenticado",
];
// Campos cadastrais obrigatórios para concessão e desembolso de crédito.
exports.KYC_REQUIRED_FIELD_LABELS = {
    bi: "Número do BI",
    nuit: "NUIT",
    monthlySalary: "Rendimentos mensais",
};
// Alias históricos guardados na BD antes da padronização — reconhecidos como
// equivalentes para não bloquear mutuários antigos por diferença de texto.
const KYC_ALIASES = {
    "BI / Passaporte / Carta de condução": [
        "bi",
        "bilhete de identidade",
        "passaporte",
        "carta de condução",
        "carta de conducao",
        "documento de identificação",
        "documento de identificacao",
    ],
    "NUIT": ["nuit"],
    "Comprovativo de rendimentos": [
        "comprovativo de rendimento",
        "comprovativo de rendimentos",
        "comprovativo rendimento",
        "rendimentos",
    ],
    "Declaração do bairro": ["declaração do bairro", "declaracao do bairro", "declaração de bairro", "declaracao de bairro"],
    "Foto tipo passe": ["foto", "foto tipo passe", "fotografia", "foto passe"],
    "Contrato autenticado": ["contrato", "contrato autenticado"],
};
const normalize = (value) => String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
// Normaliza alias → nome canónico
const canonicalByNormalized = {};
for (const canonical of exports.KYC_FULL_DOCUMENTS) {
    canonicalByNormalized[normalize(canonical)] = canonical;
    for (const alias of KYC_ALIASES[canonical] || []) {
        canonicalByNormalized[normalize(alias)] = canonical;
    }
}
/** Devolve o nome canónico do documento ou null se desconhecido. */
const toCanonicalDocumentName = (documentName) => {
    return canonicalByNormalized[normalize(documentName)] || null;
};
exports.toCanonicalDocumentName = toCanonicalDocumentName;
const parsePositiveSalary = (raw) => {
    if (raw === null || raw === undefined)
        return null;
    const cleaned = String(raw).trim().replace(/\s+/g, "").replace(",", ".");
    if (!cleaned)
        return null;
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? num : null;
};
/**
 * Avalia os requisitos KYC para concessão/desembolso:
 *  - Obrigatórios: Número do BI e Rendimentos mensais (> 0) no cadastro do mutuário.
 *  - Opcionais (não bloqueantes): NUIT (N/D se ausente) e fotos/ficheiros em customer_documents.
 */
const evaluateKyc = (documents, customer) => {
    const present = new Set();
    const attached = [];
    for (const doc of documents || []) {
        if (!(doc === null || doc === void 0 ? void 0 : doc.documentFileUrl))
            continue;
        attached.push(doc);
        const canonical = (0, exports.toCanonicalDocumentName)(doc.documentName);
        if (canonical)
            present.add(canonical);
    }
    const isPJ = String((customer === null || customer === void 0 ? void 0 : customer.customerType) || "").toUpperCase() === "PJ";
    const biValue = isPJ
        ? String((customer === null || customer === void 0 ? void 0 : customer.companyRepresentativeIdNumber) || (customer === null || customer === void 0 ? void 0 : customer.customerNationalId) || "").trim()
        : String((customer === null || customer === void 0 ? void 0 : customer.customerNationalId) || "").trim();
    const salaryValue = parsePositiveSalary(customer === null || customer === void 0 ? void 0 : customer.customerMonthlySalary);
    const requiredFields = [
        {
            key: "bi",
            label: exports.KYC_REQUIRED_FIELD_LABELS.bi,
            filled: biValue.length > 0,
            value: biValue || null,
        },
        {
            key: "monthlySalary",
            label: exports.KYC_REQUIRED_FIELD_LABELS.monthlySalary,
            filled: salaryValue !== null,
            value: salaryValue,
        },
    ];
    const missing = requiredFields.filter((f) => !f.filled).map((f) => f.label);
    return {
        complete: missing.length === 0,
        missing,
        requiredFields,
        present: [...present],
        documents: attached,
        total: attached.length,
    };
};
exports.evaluateKyc = evaluateKyc;
