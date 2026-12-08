/**
 * Espelho frontend de src/utils/kycDocuments.ts (backend).
 * Mantém a lista de documentos opcionais (fotos/ficheiros) e a validação dos
 * 3 dados obrigatórios (Número do BI, NUIT e Rendimentos mensais) sincronizados
 * com o servidor.
 */

export const KYC_REQUIRED_FIELD_LABELS = {
  bi: 'Número do BI',
  nuit: 'NUIT',
  monthlySalary: 'Rendimentos mensais'
}

export const KYC_BASE_DOCUMENTS = [
  'BI / Passaporte / Carta de condução',
  'NUIT',
  'Comprovativo de rendimentos'
]

export const KYC_FULL_DOCUMENTS = [
  ...KYC_BASE_DOCUMENTS,
  'Declaração do bairro',
  'Foto tipo passe',
  'Contrato autenticado'
]

function parsePositiveSalary(raw) {
  if (raw === null || raw === undefined) return null
  const cleaned = String(raw).trim().replace(/\s+/g, '').replace(',', '.')
  if (!cleaned) return null
  const num = Number(cleaned)
  return Number.isFinite(num) && num > 0 ? num : null
}

/**
 * Avalia os 3 campos obrigatórios (BI, NUIT, Rendimentos mensais) no frontend
 * com a mesma regra do backend. Fotos/ficheiros são opcionais.
 */
export function evaluateCustomerKycFields(customer) {
  const isPJ = String(customer?.customerType || '').toUpperCase() === 'PJ'
  const biValue = isPJ
    ? String(customer?.companyRepresentativeIdNumber || customer?.customerNationalId || '').trim()
    : String(customer?.customerNationalId || '').trim()
  const nuitValue = String(customer?.customerNuit || '').trim()
  const salaryValue = parsePositiveSalary(customer?.customerMonthlySalary)

  const requiredFields = [
    { key: 'bi', label: KYC_REQUIRED_FIELD_LABELS.bi, filled: biValue.length > 0, value: biValue || null },
    { key: 'nuit', label: KYC_REQUIRED_FIELD_LABELS.nuit, filled: nuitValue.length > 0, value: nuitValue || null },
    { key: 'monthlySalary', label: KYC_REQUIRED_FIELD_LABELS.monthlySalary, filled: salaryValue !== null, value: salaryValue }
  ]
  const missing = requiredFields.filter(f => !f.filled).map(f => f.label)
  return {
    complete: missing.length === 0,
    missing,
    requiredFields
  }
}

const KYC_ALIASES = {
  'BI / Passaporte / Carta de condução': ['bi', 'bilhete de identidade', 'passaporte', 'carta de condução', 'carta de conducao', 'documento de identificação', 'documento de identificacao'],
  'NUIT': ['nuit'],
  'Comprovativo de rendimentos': ['comprovativo de rendimento', 'comprovativo de rendimentos', 'comprovativo rendimento', 'rendimentos'],
  'Declaração do bairro': ['declaração do bairro', 'declaracao do bairro', 'declaração de bairro', 'declaracao de bairro'],
  'Foto tipo passe': ['foto', 'foto tipo passe', 'fotografia', 'foto passe'],
  'Contrato autenticado': ['contrato', 'contrato autenticado']
}

const normalize = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

const canonicalByNormalized = {}
for (const canonical of KYC_FULL_DOCUMENTS) {
  canonicalByNormalized[normalize(canonical)] = canonical
  for (const alias of KYC_ALIASES[canonical] || []) {
    canonicalByNormalized[normalize(alias)] = canonical
  }
}

/** Nome canónico do documento ou null se desconhecido (igual ao backend). */
export function toCanonicalDocumentName(documentName) {
  return canonicalByNormalized[normalize(documentName)] || null
}
