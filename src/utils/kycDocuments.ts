/**
 * KYC — validação de dados obrigatórios e arquivo opcional de documentos do mutuário.
 *
 * Usada por:
 *  - GET /api/document/checklist/:accountNumber (endpoint de auditoria);
 *  - bloqueio de concessão/desembolso em POST /api/loan e POST /api/createInstallmentsLoan;
 *  - feedback em tempo real na aba "Documentos & KYC" do mutuário.
 *
 * Regra de negócio:
 *  - OBRIGATÓRIOS para concessão e desembolso: Número do BI, NUIT e Rendimentos mensais
 *    (campos cadastrais do mutuário).
 *  - OPCIONAIS: envio de fotos ou ficheiros (BI, NUIT, Comprovativo de rendimentos,
 *    Declaração do bairro, Foto tipo passe, Contrato autenticado).
 */

// Tipos de documentos de apoio (todos opcionais em formato foto/ficheiro).
export const KYC_BASE_DOCUMENTS = [
  "BI / Passaporte / Carta de condução",
  "NUIT",
  "Comprovativo de rendimentos",
] as const;

// Lista completa (6) de documentos opcionais apresentada na aba de documentos.
export const KYC_FULL_DOCUMENTS = [
  ...KYC_BASE_DOCUMENTS,
  "Declaração do bairro",
  "Foto tipo passe",
  "Contrato autenticado",
] as const;

// Campos cadastrais obrigatórios para concessão e desembolso de crédito.
export const KYC_REQUIRED_FIELD_LABELS = {
  bi: "Número do BI",
  nuit: "NUIT",
  monthlySalary: "Rendimentos mensais",
} as const;

// Alias históricos guardados na BD antes da padronização — reconhecidos como
// equivalentes para não bloquear mutuários antigos por diferença de texto.
const KYC_ALIASES: Record<string, string[]> = {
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

const normalize = (value: string) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

// Normaliza alias → nome canónico
const canonicalByNormalized: Record<string, string> = {};
for (const canonical of KYC_FULL_DOCUMENTS) {
  canonicalByNormalized[normalize(canonical)] = canonical;
  for (const alias of KYC_ALIASES[canonical] || []) {
    canonicalByNormalized[normalize(alias)] = canonical;
  }
}

/** Devolve o nome canónico do documento ou null se desconhecido. */
export const toCanonicalDocumentName = (documentName: string): string | null => {
  return canonicalByNormalized[normalize(documentName)] || null;
};

export interface KycDocumentRow {
  id?: number | string;
  documentName: string;
  documentFileUrl?: string | null;
}

export interface KycCustomerData {
  customerType?: string | null;
  customerNationalId?: string | null;
  companyRepresentativeIdNumber?: string | null;
  customerNuit?: string | null;
  customerMonthlySalary?: string | number | null;
}

export interface KycRequiredFieldItem {
  key: "bi" | "nuit" | "monthlySalary";
  label: string;
  filled: boolean;
  value: string | number | null;
}

export interface KycEvaluation {
  complete: boolean;
  missing: string[];
  requiredFields: KycRequiredFieldItem[];
  present: string[];
  documents: KycDocumentRow[];
  total: number;
}

const parsePositiveSalary = (raw: unknown): number | null => {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).trim().replace(/\s+/g, "").replace(",", ".");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
};

/**
 * Avalia os requisitos KYC para concessão/desembolso:
 *  - Obrigatórios: Número do BI, NUIT e Rendimentos mensais (> 0) no cadastro do mutuário.
 *  - Opcionais: documentos em foto/ficheiro em customer_documents (listados para apoio).
 */
export const evaluateKyc = (
  documents: KycDocumentRow[],
  customer?: KycCustomerData | null
): KycEvaluation => {
  const present = new Set<string>();
  const attached: KycDocumentRow[] = [];

  for (const doc of documents || []) {
    if (!doc?.documentFileUrl) continue;
    attached.push(doc);
    const canonical = toCanonicalDocumentName(doc.documentName);
    if (canonical) present.add(canonical);
  }

  const isPJ = String(customer?.customerType || "").toUpperCase() === "PJ";
  const biValue = isPJ
    ? String(customer?.companyRepresentativeIdNumber || customer?.customerNationalId || "").trim()
    : String(customer?.customerNationalId || "").trim();
  const nuitValue = String(customer?.customerNuit || "").trim();
  const salaryValue = parsePositiveSalary(customer?.customerMonthlySalary);

  const requiredFields: KycRequiredFieldItem[] = [
    {
      key: "bi",
      label: KYC_REQUIRED_FIELD_LABELS.bi,
      filled: biValue.length > 0,
      value: biValue || null,
    },
    {
      key: "nuit",
      label: KYC_REQUIRED_FIELD_LABELS.nuit,
      filled: nuitValue.length > 0,
      value: nuitValue || null,
    },
    {
      key: "monthlySalary",
      label: KYC_REQUIRED_FIELD_LABELS.monthlySalary,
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
