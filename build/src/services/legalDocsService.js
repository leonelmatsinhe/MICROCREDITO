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
exports.renderLegalDoc = exports.buildDeclaracaoGarantias = exports.buildTermoCompromisso = exports.buildContratoConcessao = exports.buildPlanoAmortizacao = exports.buildExtractoCredito = exports.loadLegalDocsData = void 0;
const pdfkit_1 = __importDefault(require("pdfkit"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const LoanModel_1 = require("../database/models/LoanModel");
const CustomerModel_1 = require("../database/models/CustomerModel");
const CompanyModel_1 = require("../database/models/CompanyModel");
const AmortizationLoanModel_1 = require("../database/models/AmortizationLoanModel");
const GuarateeAssessmentModel_1 = require("../database/models/GuarateeAssessmentModel");
const AccountModel_1 = require("../database/models/AccountModel");
const TranzactionModel_1 = require("../database/models/TranzactionModel");
const calculateLateAmount_1 = require("../utils/calculateLateAmount");
const lateInterestService_1 = require("../services/lateInterestService");
const COLORS = {
    primary: "#1565c0",
    navy: "#1a237e",
    red: "#c62828",
    green: "#2e7d32",
    orange: "#f57c00",
    grey: "#666666",
    lightGrey: "#999999",
    grid: "#e0e0e0",
    headerFill: "#e8eaf6",
    zebra: "#f5f5f5",
};
// ── Formatação (idêntica ao Intl pt-MZ do frontend, incluindo a regra CLDR
//    de agrupamento só a partir de 5 dígitos: "2179,11" mas "10 279,11") ──
const groupInteger = (int) => int.length >= 5 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, " ") : int;
const fmtVal = (value) => {
    const n = Math.round((Number(value) || 0) * 100) / 100;
    const [int, dec] = Math.abs(n).toFixed(2).split(".");
    const sign = n < 0 ? "-" : "";
    return `${sign}${groupInteger(int)},${dec}`;
};
const fmtMoney = (value) => {
    const n = Math.round((Number(value) || 0) * 100) / 100;
    const [int, dec] = Math.abs(n).toFixed(2).split(".");
    const sign = n < 0 ? "-" : "";
    return `${sign}${groupInteger(int)},${dec} MZN`;
};
const fmtDateShort = (dateStr) => {
    if (!dateStr)
        return "-";
    const raw = String(dateStr).trim();
    const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
        return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime()))
        return "-";
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};
// Número por extenso (português) — espelho de web-app-v2/src/utils/formatters.js
const numberToWords = (num) => {
    if (num === 0)
        return "zero";
    const ones = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove",
        "dez", "onze", "doze", "treze", "catorze", "quinze", "dezasseis", "dezassete", "dezoito", "dezanove"];
    const tens = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
    const hundreds = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos",
        "seiscentos", "setecentos", "oitocentos", "novecentos"];
    const convertGroup = (n) => {
        if (n === 0)
            return "";
        if (n < 20)
            return ones[n];
        if (n < 100) {
            return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? " e " + ones[n % 10] : "");
        }
        if (n < 1000) {
            const h = Math.floor(n / 100);
            const remainder = n % 100;
            return hundreds[h] + (remainder !== 0 ? " e " + convertGroup(remainder) : "");
        }
        return "";
    };
    const intPart = Math.floor(Math.abs(num));
    const decPart = Math.round((Math.abs(num) - intPart) * 100);
    if (intPart === 0 && decPart === 0)
        return "zero";
    let result = "";
    let remaining = intPart;
    let groupIndex = 0;
    while (remaining > 0) {
        const group = remaining % 1000;
        if (group !== 0) {
            let groupText = convertGroup(group);
            if (groupIndex === 2 && group === 1) {
                groupText = "um milhão";
            }
            else if (groupIndex > 2) {
                groupText += " mil";
            }
            else if (groupIndex === 1) {
                groupText = group === 1 ? "mil" : groupText + " mil";
            }
            if (result !== "") {
                groupText += group < 100 && remaining >= 1000 ? " e " : "";
            }
            result = groupText + (result !== "" ? " e " : "") + result;
        }
        remaining = Math.floor(remaining / 1000);
        groupIndex++;
    }
    return result;
};
const getGenderRaw = (cu) => String((cu === null || cu === void 0 ? void 0 : cu.sex) ||
    (cu === null || cu === void 0 ? void 0 : cu.customerGender) ||
    (typeof (cu === null || cu === void 0 ? void 0 : cu.getDataValue) === "function" && (cu.getDataValue("sex") || cu.getDataValue("customerGender"))) ||
    "").toLowerCase().trim();
const convertGender = (cu) => {
    const g = getGenderRaw(cu);
    return g === "f" || g === "feminino" || g === "mulher" ? "A MUTUÁRIA" : "O MUTUÁRIO";
};
const convertGenderLabel = (cu) => {
    const g = getGenderRaw(cu);
    return g === "f" || g === "feminino" || g === "mulher" ? "Mulher" : "Homem";
};
/** Caminho local do logotipo (companies.companyLogo → uploads/...), como no reciboService. */
const companyLogoPath = (logo) => {
    if (!logo)
        return null;
    const fileName = path_1.default.basename(String(logo));
    const candidates = [
        path_1.default.join(process.cwd(), "uploads", "img", fileName),
        path_1.default.join(process.cwd(), "uploads", "documents", fileName),
        path_1.default.join(process.cwd(), "uploads", fileName),
    ];
    return candidates.find((c) => fs_1.default.existsSync(c)) || null;
};
/** Cabeçalho da empresa: dados à esquerda, logo à direita, linha azul, título centrado.
 *  Espaçamento determinístico (lineBreak:false não avança doc.y de forma fiável). */
const drawCompanyHeader = (ctx, title) => {
    const { doc, left, right, company: c } = ctx;
    let y = doc.page.margins.top;
    const logoFile = companyLogoPath(c.companyLogo);
    const textWidth = right - left - (logoFile ? 100 : 0);
    const line = (text, size, bold, color, gap) => {
        doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size).fillColor(color);
        doc.text(text, left, y, { width: textWidth, lineBreak: false });
        y += size * 1.25 + gap;
    };
    line(String(c.companyName || "Empresa"), 14, true, COLORS.primary, 3);
    if (c.companyAddress)
        line(String(c.companyAddress), 8, false, "#444444", 2);
    line(`NUIT: ${c.companyNuit || ""}`, 8, false, "#444444", 2);
    line(`Tel: ${c.companyPhone || ""} | Email: ${c.companyEmail || ""}`, 8, false, "#444444", 2);
    if (c.companyWebsite)
        line(`Website: ${c.companyWebsite}`, 8, false, "#444444", 2);
    if (logoFile) {
        try {
            doc.image(logoFile, right - 85, doc.page.margins.top, { fit: [85, 70] });
        }
        catch ( /* logo inválido — ignora */_a) { /* logo inválido — ignora */ }
    }
    const lineY = Math.max(y + 8, doc.page.margins.top + 72);
    doc.save().moveTo(left, lineY).lineTo(right, lineY).lineWidth(2).strokeColor(COLORS.primary).stroke().restore();
    const titleY = lineY + 10;
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#000000");
    doc.text(String(title).toUpperCase(), left, titleY, { width: right - left, align: "center", lineBreak: false });
    return titleY + 13 * 1.3 + 10;
};
/** Tabela com grelha, header colorido, zebra e quebra de página com header repetido. */
const drawTable = (ctx, opts) => {
    var _a, _b, _c, _d, _e;
    const { doc, contentBottom } = ctx;
    const fs_ = (_a = opts.fontSize) !== null && _a !== void 0 ? _a : 7;
    const padY = (_b = opts.padY) !== null && _b !== void 0 ? _b : 3;
    const padX = (_c = opts.padX) !== null && _c !== void 0 ? _c : 4;
    const gridColor = (_d = opts.gridColor) !== null && _d !== void 0 ? _d : COLORS.grid;
    const rowHeight = (cells) => {
        let h = 0;
        cells.forEach((cell, i) => {
            var _a;
            const fSize = (_a = cell.fontSize) !== null && _a !== void 0 ? _a : fs_;
            doc.font(cell.bold || (cell.rich || []).some(p => p.bold) ? "Helvetica-Bold" : "Helvetica").fontSize(fSize);
            const text = cell.rich ? cell.rich.map(p => p.text).join("") : (cell.text || "");
            const textH = doc.heightOfString(text, { width: opts.widths[i] - 2 * padX });
            h = Math.max(h, textH);
        });
        return h + 2 * padY;
    };
    const drawRow = (cells, rowY, bg) => {
        const h = rowHeight(cells);
        if (rowY + h > contentBottom) {
            // GUARD anti-loop: se a página actual não for a última do buffer, não há
            // mais linhas esperadas — o addPage() só pagina UMA vez por linha. Sem
            // isto, um contentBottom desactualizado (página trocada fora do drawTable)
            // gerava páginas até esgotar a heap (OOM).
            doc.addPage();
            ctx.contentBottom = doc.page.height - doc.page.margins.bottom - (doc.page.margins.left === doc.page.margins.right ? 20 : 20);
            rowY = doc.page.margins.top;
        }
        let x = opts.x;
        if (bg) {
            doc.save().rect(opts.x, rowY, opts.widths.reduce((s, w) => s + w, 0), h).fill(bg).restore();
        }
        cells.forEach((cell, i) => {
            var _a;
            const w = opts.widths[i];
            const cellBg = cell.fillColor || null;
            if (cellBg)
                doc.save().rect(x, rowY, w, h).fill(cellBg).restore();
            const fSize = (_a = cell.fontSize) !== null && _a !== void 0 ? _a : fs_;
            const align = cell.align || opts.aligns[i] || "left";
            const color = cell.color || "#000000";
            const textY = rowY + padY;
            const textW = w - 2 * padX;
            if (cell.rich) {
                doc.x = x + padX;
                doc.y = textY;
                cell.rich.forEach((part, idx) => {
                    const isLast = idx === cell.rich.length - 1;
                    doc.font(part.bold ? "Helvetica-Bold" : "Helvetica").fontSize(fSize).fillColor(part.color || color);
                    doc.text(part.text, { width: textW, align, continued: !isLast });
                });
            }
            else {
                doc.font(cell.bold ? "Helvetica-Bold" : "Helvetica").fontSize(fSize).fillColor(color);
                doc.text(cell.text || "", x + padX, textY, { width: textW, align });
            }
            // grelha vertical
            doc.save().moveTo(x, rowY).lineTo(x, rowY + h).lineWidth(0.5).strokeColor(gridColor).stroke().restore();
            x += w;
        });
        // linha inferior + fecho à direita
        doc.save()
            .moveTo(x, rowY).lineTo(x, rowY + h)
            .moveTo(opts.x, rowY + h).lineTo(x, rowY + h)
            .lineWidth(0.5).strokeColor(gridColor).stroke().restore();
        // Repor cursor X à margem esquerda após o loop de células
        doc.x = ctx.left;
        return rowY + h;
    };
    let y = opts.y;
    const drawHeader = (rowY) => {
        if (!opts.header)
            return rowY;
        const headerCells = opts.header.map((t, i) => {
            var _a;
            return ({
                text: t,
                bold: true,
                fillColor: opts.headerBg || COLORS.headerFill,
                color: opts.headerTextColor || "#000000",
                fontSize: (_a = opts.headerFontSize) !== null && _a !== void 0 ? _a : fs_,
            });
        });
        return drawRow(headerCells, rowY, null);
    };
    if (opts.header)
        y = drawHeader(y);
    opts.rows.forEach((cells, idx) => {
        const zebraBg = opts.zebra && idx % 2 === 1 ? COLORS.zebra : null;
        y = drawRow(cells, y, zebraBg);
    });
    if (opts.outerLine) {
        doc.save()
            .moveTo(opts.x, opts.y).lineTo(opts.x + opts.widths.reduce((s, w) => s + w, 0), opts.y)
            .moveTo(opts.x, y).lineTo(opts.x + opts.widths.reduce((s, w) => s + w, 0), y)
            .lineWidth((_e = opts.outerWidth) !== null && _e !== void 0 ? _e : 1).strokeColor(opts.outerLine).stroke().restore();
    }
    return y;
};
/** Rodapé em todas as páginas — TEXTO SIMPLES (sem QR nem hash, que ficam
 *  no metadado/QR do pacote e não sobre o conteúdo): esquerda "Documento
 *  processado por computador em dd/mm/aaaa hh:mm", direita "Empresa | Pág. i/n". */
const drawFooters = (ctx, seal) => {
    const { doc, company } = ctx;
    const range = doc.bufferedPageRange();
    const emit = (seal === null || seal === void 0 ? void 0 : seal.emitidoEm) || new Date();
    const stamp = `Documento processado por computador em ${fmtDateShort(emit)} ${emit.toTimeString().slice(0, 5)}`;
    for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const savedBottom = doc.page.margins.bottom;
        doc.page.margins.bottom = 10;
        const y = doc.page.height - 26;
        doc.font("Helvetica").fontSize(7).fillColor(COLORS.grey);
        doc.text(stamp, doc.page.margins.left, y, { lineBreak: false });
        const label = `${company.companyName || ""} | Pág. ${i - range.start + 1}/${range.count}`;
        const labelW = doc.widthOfString(label);
        doc.text(label, doc.page.width - doc.page.margins.right - labelW, y, { lineBreak: false });
        doc.page.margins.bottom = savedBottom;
    }
};
/** Parágrafo justificado simples — line-height 1.6 (legibilidade pedida). */
const para = (ctx, text, opts = {}) => {
    var _a;
    const { doc } = ctx;
    const size = (_a = opts.size) !== null && _a !== void 0 ? _a : 8;
    doc.x = ctx.left;
    doc.font("Helvetica").fontSize(size).fillColor("#000000");
    doc.text(text, ctx.left, doc.y, { width: ctx.right - ctx.left, align: opts.align || "justify", lineGap: size * 0.6 });
    if (opts.gap)
        doc.moveDown(opts.gap);
};
/** Parágrafo com segmentos mistos (bold incluído), prefixo "1. ". */
const numberedPara = (ctx, parts) => {
    const { doc } = ctx;
    doc.x = ctx.left;
    doc.moveDown(0.2);
    const all = [{ text: "1. ", bold: true }, ...parts.map(p => (typeof p === "string" ? { text: p } : p))];
    all.forEach((part, idx) => {
        doc.font(part.bold ? "Helvetica-Bold" : "Helvetica").fontSize(8).fillColor(part.color || "#000000");
        const isLast = idx === all.length - 1;
        doc.text(part.text, { width: ctx.right - ctx.left, align: "justify", continued: !isLast, lineGap: 8 * 0.6 });
    });
    doc.moveDown(0.2);
};
const clauseHeader = (ctx, name, subtitle) => {
    const { doc } = ctx;
    doc.moveDown(0.8);
    let y = doc.y + 8;
    if (y + 45 > ctx.contentBottom) {
        doc.addPage();
        y = doc.page.margins.top;
    }
    const width = ctx.right - ctx.left;
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#000000");
    doc.text(`CLÁUSULA ${name}`, ctx.left, y, { width, align: "center", lineBreak: false });
    y += 10 * 1.3;
    doc.fontSize(9).text(subtitle, ctx.left, y, { width, align: "center", lineBreak: false });
    doc.y = y + 9 * 1.35 + 4;
};
const plainTextCell = (text, extra = {}) => (Object.assign({ text }, extra));
const loadLegalDocsData = (loanId) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c;
    const loan = yield LoanModel_1.LoanModel.findByPk(loanId);
    if (!loan)
        return null;
    const companyId = Number(loan.getDataValue("companyId"));
    const company = yield CompanyModel_1.CompanyModel.findByPk(companyId);
    const customer = yield CustomerModel_1.CustomerModel.findOne({
        where: { accountNumber: loan.getDataValue("accountNumber"), companyId },
    });
    const amorts = yield AmortizationLoanModel_1.AmorizationLoanModel.findAll({
        where: { loanId },
        order: [["dueDate", "ASC"], ["id", "ASC"]],
    });
    // Motor V2 (company_penalty_rules) — invalidação/limitação + histórico de pagamentos
    const { forfeit, maxLateDays, capPercent, graceDays, businessDaysOnly } = yield (0, lateInterestService_1.getLegacyPenaltyParams)(companyId);
    const { loadInstallmentPaymentHistories } = yield Promise.resolve().then(() => __importStar(require("./lateInterestService")));
    const legalPaymentsMap = yield loadInstallmentPaymentHistories(amorts.map((a) => Number(a.getDataValue ? a.getDataValue("id") : a.id)));
    const legalMoraFreeze = {
        loanStatus: Number(loan.getDataValue("status")),
        moraFrozen: Boolean(loan.getDataValue("moraFrozen")),
        moraFrozenMode: loan.getDataValue("moraFrozenMode") || null,
        moraFrozenAt: loan.getDataValue("moraFrozenAt") ? String(loan.getDataValue("moraFrozenAt")).slice(0, 10) : null,
    };
    const amortizations = (0, calculateLateAmount_1.installmentPanification)(amorts, forfeit, undefined, {
        maxLateDays,
        capPercent,
        graceDays,
        businessDaysOnly,
        paymentsByInstallment: legalPaymentsMap,
        moraFreeze: legalMoraFreeze,
    });
    const guarantees = yield GuarateeAssessmentModel_1.GuarateeAssessmentModel.findAll({
        where: { loanId },
        order: [["id", "DESC"]],
    });
    const accounts = yield AccountModel_1.AccountModel.findAll({ where: { companyId } });
    let transactions = [];
    try {
        transactions = yield TranzactionModel_1.TranzactionModel.findAll({
            where: { loanId, companyId, status: "CONFIRMED" },
            order: [["paymentDate", "ASC"], ["id", "ASC"]],
        });
    }
    catch (tErr) {
        console.error("[LegalDocs] Erro ao carregar transações:", tErr);
    }
    let rawManager = String(loan.getDataValue("creditManager") ||
        ((_a = customer === null || customer === void 0 ? void 0 : customer.getDataValue) === null || _a === void 0 ? void 0 : _a.call(customer, "creditManager")) ||
        "").trim();
    let creditManagerName = "";
    if (/^\d+$/.test(rawManager)) {
        try {
            const { UserModel } = yield Promise.resolve().then(() => __importStar(require("../database/models/UserModel")));
            const gestor = yield UserModel.findByPk(Number(rawManager), { raw: true });
            creditManagerName = String((gestor === null || gestor === void 0 ? void 0 : gestor.name) || (gestor === null || gestor === void 0 ? void 0 : gestor.userName) || "").trim();
        }
        catch ( /* tenta fallback de query directa */_d) { /* tenta fallback de query directa */ }
        if (!creditManagerName || /^\d+$/.test(creditManagerName)) {
            try {
                const { db } = yield Promise.resolve().then(() => __importStar(require("../database/db")));
                const [rows] = yield db.query("SELECT name FROM users WHERE id = ? LIMIT 1", {
                    replacements: [Number(rawManager)],
                });
                if (rows && ((_b = rows[0]) === null || _b === void 0 ? void 0 : _b.name)) {
                    creditManagerName = String(rows[0].name).trim();
                }
            }
            catch ( /* ignora se falhar */_e) { /* ignora se falhar */ }
        }
    }
    else if (rawManager && !/^\d+$/.test(rawManager)) {
        creditManagerName = rawManager;
    }
    if (!creditManagerName || /^\d+$/.test(creditManagerName)) {
        creditManagerName = String(((_c = company === null || company === void 0 ? void 0 : company.getDataValue) === null || _c === void 0 ? void 0 : _c.call(company, "companyManager")) || (company === null || company === void 0 ? void 0 : company.companyManager) || "Direcção de Crédito").trim();
    }
    return { loan, customer, company, amortizations, guarantees, accounts, transactions, creditManagerName };
});
exports.loadLegalDocsData = loadLegalDocsData;
// ── 1. EXTRACTO DE CONTA DO CRÉDITO (PADRÃO BANCÁRIO & BANCO DE MOÇAMBIQUE) ───
const buildExtractoCredito = (ctx, data) => {
    var _a, _b, _c, _d;
    const { doc, left, right } = ctx;
    const { loan, customer: cu, amortizations, transactions = [] } = data;
    const width = right - left;
    let y = drawCompanyHeader(ctx, "Extracto de Conta do Crédito");
    let gestorDisplay = String(data.creditManagerName || "").trim();
    if (!gestorDisplay || /^\d+$/.test(gestorDisplay)) {
        const rawVal = String(loan.getDataValue("creditManager") || "").trim();
        gestorDisplay = (!rawVal || /^\d+$/.test(rawVal))
            ? String(((_a = data.company) === null || _a === void 0 ? void 0 : _a.companyManager) || ((_b = ctx.company) === null || _b === void 0 ? void 0 : _b.companyManager) || "Direcção de Crédito")
            : rawVal;
    }
    // 1. DADOS DO MUTUÁRIO & ENQUADRAMENTO DA OPERAÇÃO
    doc.font("Helvetica-Bold").fontSize(9).fillColor(COLORS.navy);
    doc.text("1. IDENTIFICAÇÃO DO MUTUÁRIO & ENQUADRAMENTO DO CONTRATO", left, y, { lineBreak: false });
    y += 9 * 1.3 + 4;
    const w4 = width / 4;
    y = drawTable(ctx, {
        x: left, y, widths: [w4, w4, w4, w4], aligns: ["left", "left", "left", "left"],
        rows: [
            [
                { rich: [{ text: "Mutuário: ", bold: true }, { text: String((cu === null || cu === void 0 ? void 0 : cu.customerName) || "—") }] },
                { rich: [{ text: "N.º de Conta: ", bold: true }, { text: String((cu === null || cu === void 0 ? void 0 : cu.accountNumber) || loan.getDataValue("accountNumber") || "—") }] },
                { rich: [{ text: "Telefone: ", bold: true }, { text: String((cu === null || cu === void 0 ? void 0 : cu.customerPhone) ? `+258 ${cu.customerPhone}` : "—") }] },
                { rich: [{ text: "NUIT: ", bold: true }, { text: String((cu === null || cu === void 0 ? void 0 : cu.customerNuit) || "—") }] },
            ],
            [
                { rich: [{ text: "Operação / Contrato: ", bold: true }, { text: `CR-${loan.getDataValue("id")}` }] },
                { rich: [{ text: "Sector BM (Secção 2.1.3): ", bold: true }, { text: String(loan.getDataValue("loanDescription") || "Comércio") }] },
                { rich: [{ text: "Data de Concessão: ", bold: true }, { text: fmtDateShort(loan.getDataValue("disbursementDate") || loan.getDataValue("dateCreated")) }] },
                { rich: [{ text: "Gestor de Crédito: ", bold: true }, { text: gestorDisplay || "—" }] },
            ],
        ],
        fontSize: 8, padY: 4, outerLine: COLORS.navy, outerWidth: 1, gridColor: "#e2e8f0",
    });
    y += 8;
    // 2. PARÂMETROS FINANCEIROS E LIQUIDAÇÃO REAL
    const capitalInicial = Math.round((parseFloat(loan.getDataValue("amount")) || 0) * 100) / 100;
    const totalInterestContractual = Math.round(amortizations.reduce((s, r) => s + (parseFloat(r.rateAmount) || 0), 0) * 100) / 100;
    const contractTotal = Math.round((capitalInicial + totalInterestContractual) * 100) / 100;
    const taxaMensal = parseFloat(loan.getDataValue("interestRate")) || 0;
    // TAEG anualizada
    let taegAnual = null;
    if (capitalInicial > 0 && amortizations.length > 0) {
        const pv = (i) => amortizations.reduce((s, r, idx) => s + (parseFloat(r.installment) || 0) / Math.pow(1 + i, idx + 1), 0);
        let lo = 0.0000001, hi = 1;
        for (let k = 0; k < 80; k++) {
            const mid = (lo + hi) / 2;
            if (pv(mid) > capitalInicial)
                lo = mid;
            else
                hi = mid;
        }
        const iMensal = (lo + hi) / 2;
        taegAnual = Math.round((Math.pow(1 + iMensal, 12) - 1) * 10000) / 100;
    }
    const totalPaid = Math.round(amortizations.reduce((s, r) => s + (parseFloat(r.paidAmount) || 0), 0) * 100) / 100;
    const moraTotal = Math.round(amortizations.reduce((s, r) => s + (Number(r.status) === 1 ? 0 : (parseFloat(r.latePaymentInterest) || 0)), 0) * 100) / 100;
    const capitalPago = Math.round(amortizations.reduce((s, r) => {
        const pago = parseFloat(r.paidAmount) || 0;
        const juro = parseFloat(r.rateAmount) || 0;
        const amort = parseFloat(r.amortization) || 0;
        return s + Math.max(0, Math.min(amort, pago - juro));
    }, 0) * 100) / 100;
    const capitalEmDivida = Math.max(0, Math.round((capitalInicial - capitalPago) * 100) / 100);
    const jurosPagos = Math.round(amortizations.reduce((s, r) => {
        const pago = parseFloat(r.paidAmount) || 0;
        const juro = parseFloat(r.rateAmount) || 0;
        return s + Math.min(juro, pago);
    }, 0) * 100) / 100;
    const jurosEmDivida = Math.max(0, Math.round((totalInterestContractual - jurosPagos) * 100) / 100);
    // TOTAL EXIGÍVEL HOJE PARA QUITAÇÃO (Capital + Juros Contratuais + Mora)
    const totalExigivel = Math.round((capitalEmDivida + jurosEmDivida + moraTotal) * 100) / 100;
    const paidCount = amortizations.filter(r => Number(r.status) === 1).length;
    const pendingCount = amortizations.length - paidCount;
    const hoje = new Date().toISOString().slice(0, 10);
    const atrasadas = amortizations.filter(r => Number(r.status) !== 1 && String(r.dueDate || "").slice(0, 10) < hoje);
    const maxLateDays = Math.max(0, ...amortizations.map(r => Number(r.status) === 1 ? 0 : (Number(r.lateDays) || 0)));
    const isLiquidado = totalExigivel <= 0 || (amortizations.length > 0 && paidCount === amortizations.length) || Number((_d = (_c = data.loan) === null || _c === void 0 ? void 0 : _c.getDataValue) === null || _d === void 0 ? void 0 : _d.call(_c, "status")) === 3;
    // Classe de Risco Banco de Moçambique
    const classeRiscoBM = isLiquidado ? "Liquidado" :
        maxLateDays <= 0 ? "Normal (Em dia)" :
            maxLateDays <= 30 ? `Classe I (${maxLateDays} dias em atraso)` :
                maxLateDays <= 90 ? `Classe II - Sub-standard (${maxLateDays} dias)` :
                    maxLateDays <= 365 ? `Classe III - Duvidoso (${maxLateDays} dias)` :
                        `Classe IV - Prejuízo (${maxLateDays} dias)`;
    // 2. PAINEL DE POSIÇÃO FINANCEIRA & COMPOSIÇÃO DA DÍVIDA
    doc.font("Helvetica-Bold").fontSize(9).fillColor(COLORS.navy);
    doc.text("2. POSIÇÃO FINANCEIRA GLOBAL & COMPOSIÇÃO DA DÍVIDA (DATA DE EMISSÃO)", left, y, { lineBreak: false });
    y += 9 * 1.3 + 4;
    const w5 = width / 5;
    // 2.1 Posição dos Saldos
    y = drawTable(ctx, {
        x: left, y, widths: [w5, w5, w5, w5, w5], aligns: ["center", "center", "center", "center", "center"],
        rows: [
            ["Capital Financiado", "Capital em Dívida (Saldo Vivo)", "Juros Contratuais em Dívida", "Juros de Mora Acumulados", "Total Liquidado / Pago"].map(t => plainTextCell(t, { bold: true, fontSize: 7, fillColor: "#f8fafc", color: t.includes("Mora") ? COLORS.red : t.includes("Pago") ? COLORS.green : COLORS.navy })),
            [
                plainTextCell(fmtMoney(capitalInicial), { bold: true, fontSize: 8.5 }),
                plainTextCell(fmtMoney(capitalEmDivida), { bold: true, fontSize: 8.5, color: capitalEmDivida > 0 ? COLORS.red : COLORS.green }),
                plainTextCell(fmtMoney(jurosEmDivida), { bold: true, fontSize: 8.5, color: jurosEmDivida > 0 ? COLORS.orange : COLORS.green }),
                plainTextCell(fmtMoney(moraTotal), { bold: true, fontSize: 8.5, color: moraTotal > 0 ? COLORS.red : COLORS.green }),
                plainTextCell(fmtMoney(totalPaid), { bold: true, fontSize: 8.5, color: COLORS.green }),
            ],
        ],
        padY: 4, outerLine: "#cbd5e1", outerWidth: 1, gridColor: "#e2e8f0",
    });
    y += 4;
    // 2.2 Destaque de Quitação Total & Enquadramento Regulamentar
    const boxW1 = Math.round(width * 0.58);
    const boxW2 = width - boxW1;
    y = drawTable(ctx, {
        x: left, y, widths: [boxW1, boxW2], aligns: ["left", "right"],
        rows: [
            [
                plainTextCell("TOTAL EXIGÍVEL HOJE (QUITAÇÃO TOTAL CONTRATUAL)\n" +
                    "Montante para desvinculação integral e cancelamento de dívida à data deste extracto.\n" +
                    `Prestações: ${paidCount} liquidada(s) de ${amortizations.length} (${pendingCount} pendente(s) ou em atraso)`, { fontSize: 7.5, bold: false, fillColor: "#fff7ed", color: COLORS.navy }),
                plainTextCell(`${fmtMoney(totalExigivel)}\n` +
                    `Classificação BM: ${classeRiscoBM}\n` +
                    `Taxa: ${(taxaMensal * 100).toFixed(1)}% a.m. | TAEG: ${taegAnual || 0}% a.a.`, { fontSize: 8, bold: true, fillColor: "#fff7ed", color: totalExigivel > 0 ? COLORS.red : COLORS.green, align: "right" }),
            ]
        ],
        padY: 4, outerLine: COLORS.orange, outerWidth: 1,
    });
    y += 8;
    // 3. QUADRO DAS PRESTAÇÕES & LIQUIDAÇÃO CONTRATUAL
    doc.font("Helvetica-Bold").fontSize(9).fillColor(COLORS.navy);
    doc.text(`3. QUADRO DAS PRESTAÇÕES & LIQUIDAÇÃO CONTRATUAL (${amortizations.length} prestações · Valores em Meticais/MZN)`, left, y, { lineBreak: false });
    y += 9 * 1.3 + 4;
    const planWidths = [32, 52, 56, 48, 56, 52, 52, 65, 110];
    const planRows = amortizations.map((row) => {
        const st = Number(row.status);
        const prestacao = parseFloat(row.installment) || 0;
        const pago = parseFloat(row.paidAmount) || 0;
        const mora = st === 1 ? 0 : (parseFloat(row.latePaymentInterest) || 0);
        const due = String(row.dueDate || "").slice(0, 10);
        const diasAtraso = Number(row.lateDays) || 0;
        let saldoPrestacao = 0;
        let estadoLabel = "";
        let estadoColor = COLORS.green;
        if (st === 1) {
            saldoPrestacao = 0;
            estadoLabel = row.lastPaymentDate ? `LIQUIDADA (${fmtDateShort(row.lastPaymentDate)})` : "LIQUIDADA";
            estadoColor = COLORS.green;
        }
        else if (pago > 0) {
            saldoPrestacao = Math.max(0, Math.round((prestacao - pago + mora) * 100) / 100);
            estadoLabel = `PARCIAL (${fmtMoney(pago)} pago)`;
            estadoColor = COLORS.orange;
        }
        else if (due && due < hoje) {
            saldoPrestacao = Math.round((prestacao + mora) * 100) / 100;
            estadoLabel = `ATRASADO (${diasAtraso} dias)`;
            estadoColor = COLORS.red;
        }
        else {
            saldoPrestacao = prestacao;
            estadoLabel = "PENDENTE";
            estadoColor = COLORS.orange;
        }
        return [
            plainTextCell(`${row.installmentOrder}ª`, { align: "center", fontSize: 8 }),
            plainTextCell(fmtDateShort(row.dueDate), { align: "center", fontSize: 8 }),
            plainTextCell(fmtVal(row.amortization), { align: "right", fontSize: 8 }),
            plainTextCell(fmtVal(row.rateAmount), { align: "right", fontSize: 8 }),
            plainTextCell(fmtVal(prestacao), { align: "right", bold: true, fontSize: 8 }),
            plainTextCell(fmtVal(pago), { align: "right", fontSize: 8, color: pago > 0 ? COLORS.green : COLORS.grey }),
            plainTextCell(fmtVal(mora), { align: "right", fontSize: 8, color: mora > 0 ? COLORS.red : COLORS.grey }),
            plainTextCell(fmtVal(saldoPrestacao), { align: "right", bold: true, fontSize: 8, color: saldoPrestacao > 0 ? COLORS.red : COLORS.green }),
            plainTextCell(estadoLabel, { align: "center", bold: true, color: estadoColor, fontSize: 7 }),
        ];
    });
    // TOTAIS
    let totalEstadoLabel = "PENDENTE";
    let totalEstadoColor = COLORS.orange;
    if (isLiquidado) {
        totalEstadoLabel = "LIQUIDADO";
        totalEstadoColor = COLORS.green;
    }
    else if (atrasadas.length > 0) {
        totalEstadoLabel = `${atrasadas.length} EM ATRASO`;
        totalEstadoColor = COLORS.red;
    }
    else if (totalPaid > 0) {
        totalEstadoLabel = "EM DIA";
        totalEstadoColor = COLORS.green;
    }
    else {
        totalEstadoLabel = "PENDENTE";
        totalEstadoColor = COLORS.orange;
    }
    planRows.push([
        plainTextCell("TOTAL", { bold: true, color: COLORS.navy, align: "center", fontSize: 7.5 }),
        plainTextCell("", {}),
        plainTextCell(fmtVal(capitalInicial), { align: "right", bold: true, fontSize: 8 }),
        plainTextCell(fmtVal(totalInterestContractual), { align: "right", bold: true, fontSize: 8 }),
        plainTextCell(fmtVal(contractTotal), { align: "right", bold: true, fontSize: 8 }),
        plainTextCell(fmtVal(totalPaid), { align: "right", bold: true, fontSize: 8, color: COLORS.green }),
        plainTextCell(fmtVal(moraTotal), { align: "right", bold: true, fontSize: 8, color: moraTotal > 0 ? COLORS.red : COLORS.green }),
        plainTextCell(fmtVal(totalExigivel), { align: "right", bold: true, fontSize: 8.5, color: totalExigivel > 0 ? COLORS.red : COLORS.green }),
        plainTextCell(totalEstadoLabel, { align: "center", bold: true, color: totalEstadoColor, fontSize: 8 }),
    ]);
    y = drawTable(ctx, {
        x: left, y, widths: planWidths, aligns: ["center", "center", "right", "right", "right", "right", "right", "right", "center"],
        header: ["N.º", "Vencimento", "Capital", "Juros", "Prestação", "Amortizado", "Juros Mora", "Saldo Exigível", "Estado & Situação"],
        headerBg: COLORS.navy, headerTextColor: "#ffffff",
        rows: planRows, zebra: true, gridColor: "#cfd8dc",
    });
    y += 8;
    // 4. HISTÓRICO DE PAGAMENTOS E MOVIMENTOS FINANCEIROS
    if (y + 55 > ctx.contentBottom) {
        doc.addPage();
        ctx.contentBottom = doc.page.height - doc.page.margins.bottom - 20;
        y = doc.page.margins.top;
    }
    doc.font("Helvetica-Bold").fontSize(9).fillColor(COLORS.navy);
    doc.text("4. HISTÓRICO DE PAGAMENTOS & MOVIMENTOS FINANCEIROS REGISTADOS", left, y, { lineBreak: false });
    y += 9 * 1.3 + 4;
    if (transactions && transactions.length > 0) {
        const txWidths = [55, 65, 95, 55, 48, 48, 65, 92];
        const txRows = transactions.map((t) => [
            plainTextCell(fmtDateShort(t.paymentDate), { align: "center", fontSize: 8 }),
            plainTextCell(String(t.tranzactionReference || `TX-${t.id}`), { align: "center", bold: true, fontSize: 8 }),
            plainTextCell(String(t.description || "Pagamento de Prestação"), { align: "left", fontSize: 7 }),
            plainTextCell(fmtVal(Math.max(0, (parseFloat(t.amount) || 0) - (parseFloat(t.interestRateAmount) || 0))), { align: "right", fontSize: 8 }),
            plainTextCell(fmtVal(parseFloat(t.interestRateAmount) || 0), { align: "right", fontSize: 8 }),
            plainTextCell(fmtVal(parseFloat(t.mora_amount) || parseFloat(t.latePaymentInterest) || 0), { align: "right", fontSize: 8 }),
            plainTextCell(fmtVal(parseFloat(t.totalAmount) || parseFloat(t.amount) || 0), { align: "right", bold: true, fontSize: 8, color: COLORS.green }),
            plainTextCell(String(t.staffName || "Operador"), { align: "center", fontSize: 7 }),
        ]);
        y = drawTable(ctx, {
            x: left, y, widths: txWidths, aligns: ["center", "center", "left", "right", "right", "right", "right", "center"],
            header: ["Data", "Recibo / Ref.", "Descrição / Canal", "Capital", "Juro", "Mora", "Total Pago", "Operador"],
            headerBg: "#334155", headerTextColor: "#ffffff",
            rows: txRows, zebra: true, gridColor: "#cfd8dc",
        });
        y += 8;
    }
    else {
        y = drawTable(ctx, {
            x: left, y, widths: [width], aligns: ["center"],
            rows: [[plainTextCell("Nenhum pagamento ou amortização financeira registada para este contrato até à presente data de emissão.", { align: "center", fontSize: 8, color: COLORS.grey, fillColor: "#f8fafc" })]],
            outerLine: "#e2e8f0", padY: 5,
        });
        y += 8;
    }
    // 4.b NOTA DE ESCLARECIMENTO — PARAGEM DE MORA / SANEAMENTO DE DÍVIDA
    const isMoraFrozenDoc = Boolean(loan === null || loan === void 0 ? void 0 : loan.moraFrozen) || Number(loan === null || loan === void 0 ? void 0 : loan.status) === 4;
    if (isMoraFrozenDoc) {
        if (y + 75 > ctx.contentBottom) {
            doc.addPage();
            ctx.contentBottom = doc.page.height - doc.page.margins.bottom - 20;
            y = doc.page.margins.top;
        }
        const modeRaw = Number(loan === null || loan === void 0 ? void 0 : loan.status) === 4 ? "WRITE_OFF" : String((loan === null || loan === void 0 ? void 0 : loan.moraFrozenMode) || "FREEZE").toUpperCase();
        const modeTitle = modeRaw === "WRITE_OFF"
            ? "NOTA DE ESCLARECIMENTO — DÍVIDA SANEADA / ABATIDA COMO INCOBRÁVEL"
            : modeRaw === "WAIVE"
                ? "NOTA DE ESCLARECIMENTO — CONTAGEM DE MORA PARADA E MORA PERDOADA/ZERADA"
                : "NOTA DE ESCLARECIMENTO — CONTAGEM DE MORA DIÁRIA PARADA (CONGELADA)";
        const noteBody = String((loan === null || loan === void 0 ? void 0 : loan.writtenOffNote) || (loan === null || loan === void 0 ? void 0 : loan.moraFrozenNote) || "Sem observação registada.").trim();
        const cutDate = (loan === null || loan === void 0 ? void 0 : loan.moraFrozenAt) ? String(loan.moraFrozenAt).slice(0, 10) : "—";
        const responsible = String((loan === null || loan === void 0 ? void 0 : loan.writtenOffByName) || (loan === null || loan === void 0 ? void 0 : loan.moraFrozenByName) || "Equipa de Crédito").trim();
        const extraAmounts = modeRaw === "WRITE_OFF"
            ? `\nSaldo devedor saneado: ${Number((loan === null || loan === void 0 ? void 0 : loan.writtenOffAmount) || 0).toFixed(2)} MZN  |  Mora encerrada: ${Number((loan === null || loan === void 0 ? void 0 : loan.writtenOffMora) || 0).toFixed(2)} MZN`
            : "";
        y = drawTable(ctx, {
            x: left,
            y,
            widths: [width],
            aligns: ["left"],
            rows: [
                [
                    plainTextCell(`${modeTitle}\n` +
                        `Data de corte da paragem: ${cutDate}  |  Responsável: ${responsible}${extraAmounts}\n` +
                        `Esclarecimento / Motivo: ${noteBody}`, { align: "left", fontSize: 8, bold: false }),
                ],
            ],
            padY: 6,
            outerWidth: 0.75,
        });
        y += 8;
    }
    // 5. AUTENTICAÇÃO, TERMOS LEGAIS E ASSINATURAS
    if (y + 65 > ctx.contentBottom) {
        doc.addPage();
        ctx.contentBottom = doc.page.height - doc.page.margins.bottom - 20;
        y = doc.page.margins.top;
    }
    const colSign = (width - 40) / 2;
    const companyObj = data.company || ctx.company;
    const companyName = String((companyObj === null || companyObj === void 0 ? void 0 : companyObj.companyName) ||
        (typeof (companyObj === null || companyObj === void 0 ? void 0 : companyObj.getDataValue) === "function" && companyObj.getDataValue("companyName")) ||
        "Mais Mola").trim();
    const labelInst = companyName ? `PELA INSTITUIÇÃO FINANCEIRA (${companyName})` : "PELA INSTITUIÇÃO FINANCEIRA";
    y = drawTable(ctx, {
        x: left, y, widths: [colSign, 40, colSign], aligns: ["center", "center", "center"],
        rows: [
            [
                plainTextCell("O MUTUÁRIO (Tomei Conhecimento)\n\n\n_____________________________________________\n" + String((cu === null || cu === void 0 ? void 0 : cu.customerName) || ""), { align: "center", fontSize: 8, bold: true }),
                plainTextCell("", {}),
                plainTextCell(`${labelInst}\n\n\n_____________________________________________\nDirecção de Crédito & Operações`, { align: "center", fontSize: 8, bold: true }),
            ],
        ],
        padY: 5, outerWidth: 0,
    });
    y += 10;
    doc.font("Helvetica").fontSize(7).fillColor(COLORS.grey);
    doc.text(`Documento processado por computador em ${new Date().toLocaleString("pt-MZ")}. ` +
        "O presente Extracto de Conta reflecte a posição viva e fidedigna do crédito à data e hora da sua emissão, em estrita observância ao Regulamento de Microcrédito e normas prudenciais do Banco de Moçambique.", left, y, { width, align: "center" });
};
exports.buildExtractoCredito = buildExtractoCredito;
// ── 1.1 PLANO DE AMORTIZAÇÃO INICIAL (teórico, gerado no desembolso) ───
const buildPlanoAmortizacao = (ctx, data) => {
    const { doc, left, right } = ctx;
    const { loan, customer: cu, amortizations } = data;
    const width = right - left;
    let y = drawCompanyHeader(ctx, "Plano de Amortização");
    doc.font("Helvetica-Bold").fontSize(9).fillColor(COLORS.navy);
    doc.text("DADOS DO CLIENTE", left, y, { lineBreak: false });
    y += 9 * 1.3 + 5;
    y = drawTable(ctx, {
        x: left, y, widths: [width / 4, width / 4, width / 4, width / 4], aligns: ["left", "left", "left", "left"],
        rows: [[
                { rich: [{ text: "Nome: ", bold: true }, { text: String((cu === null || cu === void 0 ? void 0 : cu.customerName) || "") }] },
                { rich: [{ text: "Conta: ", bold: true }, { text: String((cu === null || cu === void 0 ? void 0 : cu.accountNumber) || loan.getDataValue("accountNumber") || "") }] },
                { rich: [{ text: "Telefone: ", bold: true }, { text: `258${String((cu === null || cu === void 0 ? void 0 : cu.customerPhone) || "")}` }] },
                { rich: [{ text: "NUIT: ", bold: true }, { text: String((cu === null || cu === void 0 ? void 0 : cu.customerNuit) || "") }] },
            ]],
        fontSize: 8, padY: 4, outerLine: COLORS.navy, outerWidth: 1,
    });
    y += 10;
    const totalInterest = amortizations.reduce((s, r) => s + (parseFloat(r.rateAmount) || 0), 0);
    const contractTotal = amortizations.reduce((s, r) => s + (parseFloat(r.installment) || 0), 0);
    const capital = parseFloat(loan.getDataValue("amount")) || 0;
    const nInst = amortizations.length;
    let taegAnual = null;
    if (capital > 0 && nInst > 0) {
        const pv = (i) => amortizations.reduce((s, r, idx) => s + (parseFloat(r.installment) || 0) / Math.pow(1 + i, idx + 1), 0);
        let lo = 0.0000001, hi = 1;
        for (let k = 0; k < 80; k++) {
            const mid = (lo + hi) / 2;
            if (pv(mid) > capital)
                lo = mid;
            else
                hi = mid;
        }
        const iMensal = (lo + hi) / 2;
        taegAnual = Math.round((Math.pow(1 + iMensal, 12) - 1) * 10000) / 100;
    }
    doc.font("Helvetica-Bold").fontSize(9).fillColor(COLORS.navy);
    doc.text("RESUMO DO CRÉDITO", left, y, { lineBreak: false });
    y += 9 * 1.3 + 5;
    const cw = width / 6;
    y = drawTable(ctx, {
        x: left, y, widths: [cw, cw, cw, cw, cw, cw], aligns: ["center", "center", "center", "center", "center", "center"],
        rows: [
            ["Capital Financiado", "Taxa de Juros", "Nº Prestações", "Total Juros", "Total Dívida", "TAEG (a.a.)"].map(t => plainTextCell(t, { bold: true, fontSize: 7, color: COLORS.grey, fillColor: "#fafafa" })),
            [
                plainTextCell(fmtMoney(loan.getDataValue("amount")), { bold: true, fontSize: 9 }),
                plainTextCell(`${((parseFloat(loan.getDataValue("interestRate")) || 0) * 100).toFixed(1)}%`, { bold: true, fontSize: 9 }),
                plainTextCell(String(loan.getDataValue("numberOfInstallments") || 0), { bold: true, fontSize: 9 }),
                plainTextCell(fmtMoney(totalInterest), { bold: true, fontSize: 9 }),
                plainTextCell(fmtMoney(contractTotal), { bold: true, fontSize: 9, color: COLORS.red }),
                plainTextCell(taegAnual != null ? `${taegAnual.toLocaleString("pt-MZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : "—", { bold: true, fontSize: 9, color: COLORS.navy }),
            ],
        ],
        padY: 4, outerLine: COLORS.navy, outerWidth: 1,
    });
    y += 10;
    const amortizacaoOf = (row) => {
        const prestacao = parseFloat(row.installment) || 0;
        const juros = parseFloat(row.rateAmount) || 0;
        return row.amortization != null ? parseFloat(row.amortization) || 0 : Math.max(0, Math.round((prestacao - juros) * 100) / 100);
    };
    const capitalExato = Math.round((parseFloat(loan.getDataValue("amount")) || 0) * 100) / 100;
    let amortList = amortizations.map(amortizacaoOf);
    const somaAtual = Math.round(amortList.reduce((s, v) => s + v, 0) * 100) / 100;
    const diff = Math.round((capitalExato - somaAtual) * 100) / 100;
    if (Math.abs(diff) >= 0.01 && amortList.length > 0) {
        amortList[amortList.length - 1] = Math.round((amortList[amortList.length - 1] + diff) * 100) / 100;
    }
    let saldoCapitalLinha = capitalExato;
    const saldoPorLinha = amortList.map((amort, idx) => {
        saldoCapitalLinha = Math.max(0, Math.round((saldoCapitalLinha - amort) * 100) / 100);
        return idx === amortList.length - 1 ? 0 : saldoCapitalLinha;
    });
    const planWidths = [40, 82, 75, 82, 84, 80, 80];
    const concessaoDateStr = fmtDateShort(loan.getDataValue("disbursementDate") || loan.getDataValue("dateCreated"));
    doc.font("Helvetica-Bold").fontSize(9).fillColor(COLORS.navy);
    doc.text(`PLANO DE AMORTIZAÇÃO (${amortizations.length} prestações) — Data de Concessão: ${concessaoDateStr}`, left, y, { lineBreak: false });
    y += 9 * 1.3 + 5;
    const planRows = amortizations.map((row, idx) => {
        var _a, _b;
        const amortCell = fmtMoney((_a = amortList[idx]) !== null && _a !== void 0 ? _a : amortizacaoOf(row));
        return [
            plainTextCell(String(row.installmentOrder || ""), { align: "center" }),
            plainTextCell(amortCell, { align: "right" }),
            plainTextCell(fmtMoney(parseFloat(row.rateAmount) || 0), { align: "right" }),
            plainTextCell(fmtMoney(parseFloat(row.installment) || 0), { align: "right", bold: true }),
            plainTextCell(fmtMoney((_b = saldoPorLinha[idx]) !== null && _b !== void 0 ? _b : 0), { align: "right", color: COLORS.green }),
            plainTextCell(fmtDateShort(row.dueDate), { align: "center" }),
            plainTextCell("CONTRATADO", { align: "center", bold: true, color: COLORS.primary, fontSize: 7 }),
        ];
    });
    const saldoFinal = saldoPorLinha.length > 0 ? saldoPorLinha[saldoPorLinha.length - 1] : 0;
    planRows.push([
        plainTextCell("TOTAIS", { bold: true, color: COLORS.navy }),
        plainTextCell(fmtMoney(capitalExato), { align: "right", bold: true }),
        plainTextCell(fmtMoney(totalInterest), { align: "right", bold: true, color: COLORS.navy }),
        plainTextCell(fmtMoney(contractTotal), { align: "right", bold: true }),
        plainTextCell(fmtMoney(saldoFinal), { align: "right", bold: true, color: COLORS.green }),
        plainTextCell("", {}),
        plainTextCell("", {}),
    ]);
    y = drawTable(ctx, {
        x: left, y, widths: planWidths, aligns: ["center", "right", "right", "right", "right", "center", "center"],
        header: ["Ordem", "Amortização", "Juros", "Prestação", "Saldo Previsto", "Vencimento", "Estado"],
        headerBg: COLORS.navy, headerTextColor: "#ffffff",
        rows: planRows, zebra: true, gridColor: "#cfd8dc",
    });
    let fy = doc.y + 10;
    if (fy > ctx.contentBottom) {
        doc.addPage();
        ctx.contentBottom = doc.page.height - doc.page.margins.bottom - 20;
        fy = doc.page.margins.top;
    }
    doc.font("Helvetica").fontSize(7).fillColor(COLORS.grey);
    doc.text(`Documento processado por computador em ${new Date().toLocaleString("pt-MZ")}. ` +
        "Plano inicial de amortização contratual anexo ao pacote de concessão de crédito.", left, fy, { width, align: "left" });
};
exports.buildPlanoAmortizacao = buildPlanoAmortizacao;
// ── 2. CONTRATO DE CONCESSÃO (20 cláusulas + vigésima primeira) ────────
const buildContratoConcessao = (ctx, data) => {
    const { doc, left, right } = ctx;
    const { loan: l, customer: cu, company: c, amortizations: plan, guarantees, accounts } = data;
    const width = right - left;
    let y = drawCompanyHeader(ctx, "Contrato de Concessão de Empréstimo");
    const amount = parseFloat(l.getDataValue("amount")) || 0;
    const rate = ((parseFloat(l.getDataValue("interestRate")) || 0) * 100).toFixed(1);
    const adminFeeRate = parseFloat(l.getDataValue("administrativeFee")) || 0;
    const preparationFee = Math.round(amount * adminFeeRate * 100) / 100;
    const adminFeePct = (adminFeeRate * 100).toFixed(1);
    const companyName = String(c.getDataValue("companyName") || "Mais Mola");
    const companyAbbr = companyName.replace(/\s+/g, "").substring(0, 10).toUpperCase();
    const showInsuranceClause = Number(c.getDataValue("contractHideInsuranceClause") || 0) !== 1;
    const numInstallments = l.getDataValue("numberOfInstallments");
    const isPJ = String((cu === null || cu === void 0 ? void 0 : cu.getDataValue("customerType")) || "PF") === "PJ";
    // Entre: Mutuante & Mutuário
    doc.font("Helvetica-Bold").fontSize(8).fillColor("#000000");
    doc.text("\nEntre:\n", { width, align: "left" });
    para(ctx, `${companyName}, uma instituição financeira licenciada pelo Banco de Moçambique, titular do NUIT ${c.getDataValue("companyNuit") || ""}, com sede em ${c.getDataValue("companyAddress") || ""}, doravante designada por Mutuante ou Credora`);
    doc.font("Helvetica").fontSize(8).fillColor("#000000");
    doc.text("\n&\n", { width, align: "center" });
    para(ctx, isPJ
        ? `${cu.getDataValue("customerName") || ""}, titular do NUIT ${cu.getDataValue("customerNuit") || ""}, com sede em ${cu.getDataValue("customerAddress") || ""}, titular do Alvará nº ${cu.getDataValue("companyLicenseNumber") || ""}, que exerce actividade de ${cu.getDataValue("companyMainActivity") || ""}, neste acto representada pelo seu representante legal ${cu.getDataValue("companyLegalRepresentative") || ""}, portador do BI nº ${cu.getDataValue("companyRepresentativeIdNumber") || ""}, de ora em diante designada O MUTUÁRIO.`
        : `${cu.getDataValue("customerName") || ""}, portador do B.I número ${cu.getDataValue("customerNationalId") || ""}, residente no ${cu.getDataValue("customerAddress") || ""}, de ora em diante denominado ${convertGender(cu)}.`);
    // CLÁUSULA PRIMEIRA
    clauseHeader(ctx, "PRIMEIRA", "(Objecto, Montante e Forma de Desenvolvimento do Capital)");
    numberedPara(ctx, [
        "O presente contrato tem por objecto, regular a concessão de um empréstimo, em forma de mútuo que o Mutuante disponibiliza ao Mutuário e, este último confessa-se para todos os efeitos legais, devedor do Mutuante, no montante de capital de ",
        { text: `${fmtMoney(amount)} (${numberToWords(amount)} meticais)`, bold: true },
        ", acrescidos de juros acordados de ",
        { text: `${rate}%`, bold: true },
        ", irão vencendo nos termos e condições indicados nas cláusulas que se seguem.",
    ]);
    clauseHeader(ctx, "SEGUNDA", "(Forma de Desembolso e Entrada em Vigor do Contrato)");
    numberedPara(ctx, ["O valor do empréstimo foi entregue ao Mutuário, através do desembolso directo na conta do Mutuário."]);
    numberedPara(ctx, ["O presente contrato entra imediatamente em vigor na data da sua assinatura."]);
    clauseHeader(ctx, "TERCEIRA", "(Prazo)");
    numberedPara(ctx, [`O presente contrato é celebrado por um período de ${numInstallments} ${Number(numInstallments) === 1 ? "mês" : "meses"}, contados a partir da data da disponibilização do capital mutuado.`]);
    clauseHeader(ctx, "QUARTA", "(Taxas de Juros e Plano de Pagamento)");
    numberedPara(ctx, [`O montante desembolsado e que constitui a dívida confessada, no presente contrato, vence juros remuneratórios de ${rate}%, sendo estes calculados mensalmente sobre o capital em dívida e pagáveis conjuntamente com o reembolso do capital.`]);
    numberedPara(ctx, ["O reembolso do capital e juros será efectuado de acordo com o plano de amortização constante do presente contrato, conforme tabela abaixo:"]);
    // Plano de Pagamento das Prestações
    doc.moveDown(0.6);
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#000000");
    doc.text("Plano de Pagamento das Prestações", { width, align: "center" });
    doc.moveDown(0.5);
    if (plan.length > 0) {
        const totalInterest = plan.reduce((s, r) => s + (parseFloat(r.rateAmount) || 0), 0);
        const totalInstallment = plan.reduce((s, r) => s + (parseFloat(r.installment) || 0), 0);
        const cw = width / 5;
        y = drawTable(ctx, {
            x: left, y: doc.y, widths: [cw, cw, cw, cw, cw], aligns: ["center", "center", "center", "center", "center"],
            header: ["Capital Financiado", "Taxa de Juro", "Nº Prestações", "Total de Juros", "Total a Pagar"],
            rows: [[
                    plainTextCell(fmtMoney(amount), { bold: true, fontSize: 10, fillColor: "#ffffff" }),
                    plainTextCell(`${rate}%`, { bold: true, fontSize: 10, fillColor: "#ffffff" }),
                    plainTextCell(String(numInstallments), { bold: true, fontSize: 10, fillColor: "#ffffff" }),
                    plainTextCell(fmtMoney(totalInterest), { bold: true, fontSize: 10, fillColor: "#ffffff" }),
                    plainTextCell(fmtMoney(totalInstallment), { bold: true, fontSize: 10, fillColor: "#ffffff", color: "#1565c0" }),
                ]],
            padY: 4,
        });
        doc.y = y + 8;
        const pw = [45, 100, 90, 100, 100, width - 435];
        // ── SALDO (PADRÃO MBR): CAPITAL remanescente por linha — nunca o
        // remainingBalance da BD nem a dívida total. A diferença de arredondamento
        // da amortização (± cêntimos) vai para a ÚLTIMA prestação (ajuste = capital
        // anterior na última linha) → Σ amortização = capital exacto e o saldo da
        // última linha fecha sempre em 0,00.
        const amortList = plan.map((a) => parseFloat(a.amortization) || 0);
        const somaAmort = Math.round(amortList.reduce((s, v) => s + v, 0) * 100) / 100;
        const diffAmort = Math.round((amount - somaAmort) * 100) / 100;
        if (Math.abs(diffAmort) >= 0.01 && amortList.length > 0) {
            amortList[amortList.length - 1] = Math.round((amortList[amortList.length - 1] + diffAmort) * 100) / 100;
        }
        let saldoCapital = amount;
        const planRows = plan.map((a, idx) => {
            var _a;
            const amort = (_a = amortList[idx]) !== null && _a !== void 0 ? _a : (parseFloat(a.amortization) || 0);
            saldoCapital = Math.max(0, Math.round((saldoCapital - amort) * 100) / 100);
            const isLast = idx === plan.length - 1;
            const saldo = isLast ? 0 : saldoCapital;
            return [
                plainTextCell(`${idx + 1}ª`, { align: "center" }),
                plainTextCell(fmtMoney(amort), { align: "right" }),
                plainTextCell(fmtMoney(parseFloat(a.rateAmount) || 0), { align: "right" }),
                plainTextCell(fmtMoney(parseFloat(a.installment) || 0), { align: "right", bold: true }),
                plainTextCell(fmtMoney(saldo), { align: "right", color: saldo > 0 ? "#000000" : COLORS.green }),
                plainTextCell(fmtDateShort(a.dueDate), { align: "center" }),
            ];
        });
        planRows.push([
            plainTextCell("Total", { align: "center", bold: true }),
            plainTextCell(fmtMoney(amount), { align: "right", bold: true }),
            plainTextCell(fmtMoney(totalInterest), { align: "right", bold: true }),
            plainTextCell(fmtMoney(totalInstallment), { align: "right", bold: true }),
            plainTextCell("0,00 MZN", { align: "right", bold: true, color: COLORS.green }),
            plainTextCell("", {}),
        ]);
        y = drawTable(ctx, {
            x: left, y: doc.y, widths: pw, aligns: ["center", "right", "right", "right", "right", "center"],
            header: ["Ordem", "Amortização", "Juros", "Prestação", "Saldo", "Vencimento"],
            headerBg: "#f0f0f0", headerTextColor: "#000000",
            rows: planRows, padY: 2.5,
        });
        doc.y = y + 8;
    }
    else {
        doc.y += 10;
    }
    clauseHeader(ctx, "QUINTA", "(Reembolso e Local)");
    para(ctx, "As rendas mensais de capital e juros a amortizar serão pagas pelo Mutuário ao Mutuante, através de crédito a efectuar nas seguintes contas:");
    doc.moveDown(0.3);
    if (accounts.length > 0) {
        const aw = [30, (width - 60) * 0.36, (width - 60) * 0.34, 0];
        aw[3] = width - 30 - aw[1] - aw[2];
        y = drawTable(ctx, {
            x: left, y: doc.y, widths: aw, aligns: ["center", "left", "left", "center"],
            header: ["#", "Banco", "Titular", "Nº Conta"],
            rows: accounts.map((acc, idx) => [
                plainTextCell(String(idx + 1), { align: "center" }),
                plainTextCell(String(acc.getDataValue("accountDescription") || "--")),
                plainTextCell(String(acc.getDataValue("accountHolder") || "--")),
                plainTextCell(String(acc.getDataValue("accountNumber") || "--"), { align: "center", bold: true }),
            ]),
            padY: 2.5,
        });
        doc.y = y + 4;
    }
    else {
        doc.font("Helvetica-Oblique").fontSize(8).fillColor(COLORS.lightGrey);
        doc.text("(Sem contas registadas)", { width, align: "left" });
        doc.font("Helvetica").fontSize(8).fillColor("#000000");
    }
    clauseHeader(ctx, "SEXTA", "(Prova de Reembolso)");
    para(ctx, "O talão de depósito ou nota de transferência bancária servem como prova de reembolso da prestação devida.");
    clauseHeader(ctx, "SÉTIMA", "(Comissão de Preparos)");
    numberedPara(ctx, [
        "Pela operação o Mutuário ",
        adminFeeRate > 0
            ? { text: `paga uma taxa de preparos de ${fmtMoney(preparationFee)} (${numberToWords(preparationFee)} meticais), correspondentes a ${adminFeePct}% sobre o capital do empréstimo, sendo estes liquidados de uma só vez na data do desembolso do capital.`, bold: true }
            : "está isento do pagamento da taxa de preparos administrativos.",
    ]);
    clauseHeader(ctx, "OITAVA", "(Mora e Incumprimento)");
    numberedPara(ctx, [`A mora pela amortização de qualquer prestação vencida implica a aplicação de juros moratórios de ${c.getDataValue("forfeit") || 0.1}% por dia, a calcular sobre o capital e juros das prestações vencidas.`]);
    clauseHeader(ctx, "NONA", "(Garantias do Empréstimo)");
    para(ctx, "Para este empréstimo, o Mutuário apresenta como garantias:");
    doc.moveDown(0.2);
    if (guarantees.length > 0) {
        guarantees.forEach(g => {
            doc.font("Helvetica").fontSize(8).fillColor("#000000");
            doc.text(`•  ${g.getDataValue("guaranteeDescription") || g.getDataValue("description") || "Sem descrição"}`, left + 12, doc.y, { width: width - 12 });
        });
    }
    else {
        doc.font("Helvetica-Oblique").fontSize(8).fillColor(COLORS.lightGrey);
        doc.text("•  (Sem garantias registadas)", left + 12, doc.y, { width: width - 12 });
    }
    doc.font("Helvetica").fontSize(8).fillColor("#000000");
    clauseHeader(ctx, "DÉCIMA", "(Futuro Uso das Garantias)");
    para(ctx, "As garantias descritas na cláusula nona poderão ser usadas em futuros créditos, mediante solicitação de novo empréstimo.");
    clauseHeader(ctx, "DÉCIMA PRIMEIRA", "(Pari Passu)");
    para(ctx, "Caso venha a ocorrer uma situação em que o Mutuário não possa cumprir pontualmente e integralmente com todas as suas obrigações, o Mutuante concorre em igualdade de circunstância com os restantes credores.");
    clauseHeader(ctx, "DÉCIMA SEGUNDA", "(Entrega Voluntária dos Bens)");
    numberedPara(ctx, ["Em caso de incumprimento do presente pelo Mutuário, o Mutuante reserva-se ao direito de se fazer pelas garantias assumidas sem recurso aos tribunais."]);
    clauseHeader(ctx, "DÉCIMA TERCEIRA", "(Execução das Garantias)");
    numberedPara(ctx, ["O bem poderá ser executado logo que vencida qualquer uma das prestações e que o Mutuário tenha efectuado a sua completa e integral liquidação."]);
    clauseHeader(ctx, "DÉCIMA QUARTA", "(Exigibilidade do Crédito)");
    numberedPara(ctx, ["O Crédito objecto do presente contrato considera-se vencido e automaticamente todo o capital e juros em dívida nos seguintes casos: falta de pagamento de uma ou mais prestações vencidas, aplicação para fins diferentes daqueles pelos quais o financiamento foi destinado."]);
    clauseHeader(ctx, "DÉCIMA QUINTA", "(Endereços)");
    para(ctx, "Todas as comunicações entre o Mutuante e o Mutuário deverão ser efectuadas por escrito, e dirigidas para os endereços constantes no Contrato.");
    clauseHeader(ctx, "DÉCIMA SEXTA", "(Despesas)");
    numberedPara(ctx, ["Todas as despesas inerentes à execução do presente contrato, incluindo o valor de impostos de selo, correm por conta e responsabilidade do Mutuário."]);
    clauseHeader(ctx, "DÉCIMA SÉTIMA", "(Liquidação Antecipada)");
    numberedPara(ctx, ["Em caso de reembolso antecipado da totalidade ou da parte do capital em dívida, o mesmo deverá ser efectuado nas datas do vencimento das prestações."]);
    clauseHeader(ctx, "DÉCIMA OITAVA", "(Acordo)");
    para(ctx, "O presente contrato vai ser assinado em duplicado, ficando uma à disposição do Mutuante e outra do Mutuário.");
    clauseHeader(ctx, "DÉCIMA NONA", "(Foro)");
    para(ctx, "Em caso de litígio o foro competente é o Tribunal Judicial da Cidade de Maputo, com expressa renúncia a qualquer outro.");
    clauseHeader(ctx, "VIGÉSIMA", "(Disposições Finais)");
    para(ctx, "O presente contrato é regido pela legislação moçambicana em vigor.");
    // Vigésima primeira (seguro) — ocultável por empresa
    if (showInsuranceClause) {
        buildInsuranceClause(ctx, data, { companyName, companyAbbr, amount, rate, numInstallments });
    }
    // Data e assinaturas — duas colunas no mesmo Y, com página nova se não couber
    doc.moveDown(2);
    doc.font("Helvetica").fontSize(8).fillColor("#000000");
    doc.text(`Maputo, aos ${fmtDateShort(l.getDataValue("disbursementDate") || l.getDataValue("dateCreated"))}`, { width, align: "center" });
    doc.moveDown(3);
    const SIG_H = 70;
    let signY = doc.y + 10;
    if (signY + SIG_H > ctx.contentBottom) {
        doc.addPage();
        signY = doc.page.margins.top;
    }
    const half = width / 2;
    const DOTTED = "…………………………………………";
    const managerNameContract = String(data.creditManagerName || c.getDataValue("companyManager") || "Gestor de Crédito").trim();
    const leftSig = `${DOTTED}\n\n${managerNameContract}\n\n(O MUTUANTE)`;
    const rightSig = isPJ
        ? `${DOTTED}\n\nPela MUTUÁRIA\n${cu.getDataValue("customerName") || ""}\nRepresentada por: ${cu.getDataValue("companyLegalRepresentative") || ""}\nBI: ${cu.getDataValue("companyRepresentativeIdNumber") || ""}`
        : `${DOTTED}\n\n${cu.getDataValue("customerName") || ""}\n\n(${convertGender(cu).trim()})`;
    doc.font("Helvetica").fontSize(8).fillColor("#000000");
    doc.text(leftSig, left + 20, signY, { width: half - 40, align: "center" });
    doc.text(rightSig, left + half + 20, signY, { width: half - 40, align: "center" });
};
exports.buildContratoConcessao = buildContratoConcessao;
// ── 3. TERMO DE COMPROMISSO ────────────────────────────────────────────
const buildTermoCompromisso = (ctx, data) => {
    var _a, _b;
    const { doc, left, right } = ctx;
    const { loan: l, customer: cu, company: c } = data;
    const width = right - left;
    drawCompanyHeader(ctx, "Termo de Compromisso de Recebimento de Crédito");
    doc.y += 10;
    const amount = parseFloat(l.getDataValue("amount")) || 0;
    const isPJ = String((cu === null || cu === void 0 ? void 0 : cu.getDataValue("customerType")) || "PF") === "PJ";
    const coName = String((c === null || c === void 0 ? void 0 : c.companyName) ||
        (typeof (c === null || c === void 0 ? void 0 : c.getDataValue) === "function" && c.getDataValue("companyName")) ||
        ((_a = ctx.company) === null || _a === void 0 ? void 0 : _a.companyName) ||
        (typeof ((_b = ctx.company) === null || _b === void 0 ? void 0 : _b.getDataValue) === "function" && ctx.company.getDataValue("companyName")) ||
        "Mais Mola").trim();
    doc.font("Helvetica").fontSize(10).fillColor("#000000");
    if (isPJ) {
        doc.text("Pelo presente, nós ", { width, align: "justify", continued: true, lineGap: 6 });
        doc.font("Helvetica-Bold").text(cu.getDataValue("customerName") || "", { continued: true });
        doc.font("Helvetica").text(", NUIT ", { continued: true });
        doc.font("Helvetica-Bold").text(cu.getDataValue("customerNuit") || "", { continued: true });
        doc.font("Helvetica").text(", representada por ", { continued: true });
        doc.font("Helvetica-Bold").text(cu.getDataValue("companyLegalRepresentative") || "", { continued: true });
        doc.font("Helvetica").text(", com BI nº ", { continued: true });
        doc.font("Helvetica-Bold").text(cu.getDataValue("companyRepresentativeIdNumber") || "", { continued: true });
        doc.font("Helvetica").text(", declaramos que recebemos na data de hoje o valor de ", { continued: true });
        doc.font("Helvetica-Bold").text(`${fmtMoney(amount)} (${numberToWords(amount)} meticais)`, { continued: true });
        doc.font("Helvetica").text(` da ${coName}.`, { align: "justify" });
    }
    else {
        // TERMO (PF) — texto limpo numa linha justificada: o bug antigo quebrava a
        // linha dentro do nº do BI (pdfmake com segmentos sublinhados justificados).
        // Um único doc.text com os realces via rich-inline resolve.
        const bi = String(cu.getDataValue("customerNationalId") || "").trim();
        doc.text("Pelo presente, eu ", { width, align: "justify", continued: true, lineGap: 6 });
        doc.font("Helvetica-Bold").text(cu.getDataValue("customerName") || "", { continued: true });
        doc.font("Helvetica").text(", Cidadão(ã) portador do BI nº ", { continued: true });
        doc.font("Helvetica-Bold").text(bi, { continued: true });
        doc.font("Helvetica").text(", ", { continued: true });
        doc.font("Helvetica-Bold").text("declaro que Recebi ", { continued: true });
        doc.font("Helvetica").text(" na data de hoje, o valor de ", { continued: true });
        doc.font("Helvetica-Bold").text(`${fmtMoney(amount)} (${numberToWords(amount)} meticais)`, { continued: true });
        doc.font("Helvetica").text(", em:", { align: "justify" });
    }
    doc.moveDown(0.6);
    // CHECKBOXES da forma de recebimento — TEXTO SIMPLES numa linha ("( X )" no
    // método real), sem caixas desenhadas: o posicionamento manual com ZapfDingbats
    // sobreponha-se ao texto e partia a linha. O desembolso do sistema é directo
    // na conta do Mutuário (cláusula segunda) → Transferência por omissão.
    const methodRaw = String((l.getDataValue("paymentMethod") || l.getDataValue("payment_method") || "TRANSFER") || "TRANSFER").toUpperCase();
    const methodIsCheque = methodRaw.includes("CHEQUE") || methodRaw === "2";
    const methodIsTransfer = methodRaw.includes("TRANSFER") || methodRaw === "BANK" || methodRaw === "3" || methodRaw === "MPESA" || methodRaw === "EMOLA";
    const methodIsCash = !methodIsCheque && !methodIsTransfer;
    const mark = (on) => (on ? "( X )" : "(     )");
    doc.font("Helvetica").fontSize(10).fillColor("#000000");
    doc.text(`Cheque ${mark(methodIsCheque)}        Numerário ${mark(methodIsCash)}        Transferência ${mark(methodIsTransfer)}`, { width, align: "left" });
    doc.moveDown(0.3);
    doc.font("Helvetica").text("da ", { continued: true });
    doc.font("Helvetica-Bold").text(coName, { continued: true });
    doc.font("Helvetica").text(".", { align: "justify" });
    doc.moveDown(0.8);
    para(ctx, "Sendo expressão da verdade e sem qualquer coação, firmo presente.", { size: 10 });
    doc.moveDown(1.2);
    doc.font("Helvetica").fontSize(10).fillColor("#000000");
    doc.text(`Maputo, ${fmtDateShort(l.getDataValue("disbursementDate") || l.getDataValue("dateCreated"))}`, { width, align: "center" });
    doc.moveDown(3);
    doc.text("……………………………………………………………………………………", { width, align: "center" });
    doc.moveDown(0.4);
    doc.font("Helvetica-Bold").fontSize(9);
    if (isPJ) {
        doc.text(String(cu.getDataValue("customerName") || ""), { width, align: "center" });
        doc.font("Helvetica").fontSize(8);
        doc.text(`Representada por: ${cu.getDataValue("companyLegalRepresentative") || ""}`, { width, align: "center" });
    }
    else {
        doc.text(`(${cu.getDataValue("customerName") || ""})`, { width, align: "center" });
    }
};
exports.buildTermoCompromisso = buildTermoCompromisso;
// ── 4. DECLARAÇÃO DE GARANTIAS ─────────────────────────────────────────
const buildDeclaracaoGarantias = (ctx, data) => __awaiter(void 0, void 0, void 0, function* () {
    var _f, _g, _h;
    const { doc, left, right } = ctx;
    const { loan: l, customer: cu, company: c, guarantees } = data;
    const width = right - left;
    const coNameG = String((c === null || c === void 0 ? void 0 : c.companyName) ||
        (typeof (c === null || c === void 0 ? void 0 : c.getDataValue) === "function" && c.getDataValue("companyName")) ||
        ((_f = ctx.company) === null || _f === void 0 ? void 0 : _f.companyName) ||
        (typeof ((_g = ctx.company) === null || _g === void 0 ? void 0 : _g.getDataValue) === "function" && ctx.company.getDataValue("companyName")) ||
        "Mais Mola").trim();
    let y = drawCompanyHeader(ctx, "Declaração de Garantias");
    doc.x = left;
    doc.y = y + 4;
    // ── 1. IDENTIFICAÇÃO DO MUTUÁRIO & CONTRATO ────────────────────────────
    doc.font("Helvetica-Bold").fontSize(9.5).fillColor(COLORS.navy);
    doc.text("1. IDENTIFICAÇÃO DO MUTUÁRIO & ENQUADRAMENTO DO CONTRATO", left, doc.y, { width, align: "left" });
    doc.y += 4;
    const isPJ = String((cu === null || cu === void 0 ? void 0 : cu.getDataValue("customerType")) || "PF") === "PJ";
    const customerNameStr = String((cu === null || cu === void 0 ? void 0 : cu.getDataValue("customerName")) || "—");
    const accountNumStr = String((cu === null || cu === void 0 ? void 0 : cu.getDataValue("accountNumber")) || l.getDataValue("accountNumber") || "—");
    const phoneRaw = String((cu === null || cu === void 0 ? void 0 : cu.getDataValue("customerPhone")) || "").trim();
    const phoneStr = phoneRaw ? (phoneRaw.startsWith("+") ? phoneRaw : `+${phoneRaw}`) : "—";
    const nuitStr = String((cu === null || cu === void 0 ? void 0 : cu.getDataValue("customerNuit")) || "—");
    const biStr = String((cu === null || cu === void 0 ? void 0 : cu.getDataValue("customerNationalId")) || "—");
    const addressStr = String((cu === null || cu === void 0 ? void 0 : cu.getDataValue("customerAddress")) || "—");
    const rawLoanId = l.getDataValue("id") || l.id;
    const loanIdStr = rawLoanId ? `CR-${rawLoanId}` : `Conta #${accountNumStr}`;
    const loanAmountForCoverage = parseFloat(l.getDataValue("amount")) || 0;
    const w2 = width / 2;
    const clientRows = isPJ
        ? [
            [
                { rich: [{ text: "Empresa Mutuária: ", bold: true }, { text: customerNameStr.toUpperCase() }] },
                { rich: [{ text: "N.º de Cliente / Conta: ", bold: true }, { text: accountNumStr }] },
            ],
            [
                { rich: [{ text: "NUIT: ", bold: true }, { text: nuitStr }] },
                { rich: [{ text: "Alvará: ", bold: true }, { text: String((cu === null || cu === void 0 ? void 0 : cu.getDataValue("companyLicenseNumber")) || "—") }] },
            ],
            [
                { rich: [{ text: "Representante Legal: ", bold: true }, { text: String((cu === null || cu === void 0 ? void 0 : cu.getDataValue("companyLegalRepresentative")) || "—") }] },
                { rich: [{ text: "Telemóvel: ", bold: true }, { text: phoneStr }] },
            ],
            [
                { rich: [{ text: "Sede / Morada: ", bold: true }, { text: addressStr }] },
                { rich: [{ text: "Contrato / Capital: ", bold: true }, { text: `${loanIdStr} (${fmtMoney(loanAmountForCoverage)})` }] },
            ],
        ]
        : [
            [
                { rich: [{ text: `${convertGender(cu).replace(/^O |^A /, "")}: `, bold: true }, { text: customerNameStr.toUpperCase() }] },
                { rich: [{ text: "N.º do Cliente / Conta: ", bold: true }, { text: accountNumStr }] },
            ],
            [
                { rich: [{ text: "Documento (BI): ", bold: true }, { text: biStr }] },
                { rich: [{ text: "NUIT: ", bold: true }, { text: nuitStr }] },
            ],
            [
                { rich: [{ text: "Telemóvel: ", bold: true }, { text: phoneStr }] },
                { rich: [{ text: "Contrato / Capital: ", bold: true }, { text: `${loanIdStr} (${fmtMoney(loanAmountForCoverage)})` }] },
            ],
            [
                { rich: [{ text: "Morada / Residência: ", bold: true }, { text: addressStr }] },
                { rich: [{ text: "Data de Concessão: ", bold: true }, { text: fmtDateShort(l.getDataValue("disbursementDate") || l.getDataValue("dateCreated")) }] },
            ],
        ];
    y = drawTable(ctx, {
        x: left,
        y: doc.y,
        widths: [w2, w2],
        aligns: ["left", "left"],
        rows: clientRows,
        fontSize: 8.5,
        padY: 4.5,
        padX: 6,
        outerLine: COLORS.navy,
        outerWidth: 1,
        gridColor: "#dce1e7",
    });
    doc.x = left;
    doc.y = y + 14;
    // ── 2. RELAÇÃO E AVALIAÇÃO DOS BENS DADOS EM GARANTIA ──────────────────
    doc.font("Helvetica-Bold").fontSize(9.5).fillColor(COLORS.navy);
    doc.text("2. RELAÇÃO E AVALIAÇÃO DOS BENS DADOS EM GARANTIA", left, doc.y, { width, align: "left" });
    doc.y += 4;
    const totalGuaranteeAmount = guarantees.reduce((s, g) => s + (parseFloat(g.getDataValue("purchaseAmount") || g.getDataValue("purchaseValue")) || 0), 0);
    const coveragePct = loanAmountForCoverage > 0
        ? Math.round((totalGuaranteeAmount / loanAmountForCoverage) * 1000) / 10
        : 0;
    if (guarantees.length === 0) {
        y = drawTable(ctx, {
            x: left,
            y: doc.y,
            widths: [width],
            aligns: ["center"],
            rows: [[plainTextCell("Nenhum bem móvel ou imóvel registado — avaliação total: 0,00 MZN", { align: "center", fontSize: 9, color: COLORS.grey, fillColor: "#f8fafc" })]],
            outerLine: "#cbd5e1",
            padY: 8,
        });
        doc.x = left;
        doc.y = y + 10;
    }
    else {
        const guarRows = guarantees.map((g, i) => [
            plainTextCell(String(i + 1), { align: "center", bold: true }),
            plainTextCell(String(g.getDataValue("guaranteeDescription") || g.getDataValue("description") || "--")),
            plainTextCell(fmtDateShort(g.getDataValue("createdAt") || g.getDataValue("dateCreated")), { align: "center" }),
            plainTextCell(fmtMoney(g.getDataValue("purchaseAmount") || g.getDataValue("purchaseValue") || 0), { align: "right", bold: true }),
        ]);
        // Linha de Total na própria tabela
        guarRows.push([
            plainTextCell("", { fillColor: "#f1f5f9" }),
            plainTextCell("VALOR TOTAL DOS BENS DADOS EM GARANTIA", { bold: true, color: COLORS.navy, fillColor: "#f1f5f9" }),
            plainTextCell(`Cobertura: ${coveragePct.toLocaleString("pt-MZ", { maximumFractionDigits: 1 })}%`, { align: "center", bold: true, color: coveragePct >= 100 ? COLORS.green : COLORS.orange, fillColor: "#f1f5f9" }),
            plainTextCell(fmtMoney(totalGuaranteeAmount), { align: "right", bold: true, color: COLORS.navy, fillColor: "#f1f5f9", fontSize: 9 }),
        ]);
        const gw = [32, Math.round((width - 32) * 0.50), Math.round((width - 32) * 0.22), 0];
        gw[3] = width - gw[0] - gw[1] - gw[2];
        y = drawTable(ctx, {
            x: left,
            y: doc.y,
            widths: gw,
            aligns: ["center", "left", "center", "right"],
            header: ["#", "Descrição Detalhada do Bem", "Data de Registo", "Valor Avaliado (MZN)"],
            headerBg: COLORS.navy,
            headerTextColor: "#ffffff",
            rows: guarRows,
            zebra: true,
            fontSize: 8.5,
            padY: 5,
            padX: 6,
            gridColor: "#cbd5e1",
        });
        doc.x = left;
        doc.y = y + 8;
    }
    // Quadro-resumo do valor por extenso e cobertura
    y = drawTable(ctx, {
        x: left,
        y: doc.y,
        widths: [width],
        aligns: ["left"],
        rows: [[
                {
                    fillColor: "#f8fafc",
                    fontSize: 8.5,
                    rich: [
                        { text: "Avaliação Global: ", bold: true, color: COLORS.navy },
                        { text: `${fmtMoney(totalGuaranteeAmount)} (${numberToWords(totalGuaranteeAmount)} meticais)`, bold: true },
                        { text: `  —  Rácio de cobertura de ${coveragePct.toLocaleString("pt-MZ", { maximumFractionDigits: 1 })}% sobre o capital financiado (${fmtMoney(loanAmountForCoverage)}).` },
                    ],
                },
            ]],
        padY: 5,
        padX: 6,
        outerLine: COLORS.primary,
        outerWidth: 1,
        gridColor: "#e2e8f0",
    });
    doc.x = left;
    doc.y = y + 14;
    // ── 3. DECLARAÇÃO DE PROPRIEDADE, FIEL DEPOSITÁRIO E COMPROMISSO LEGAL ─
    doc.font("Helvetica-Bold").fontSize(9.5).fillColor(COLORS.navy);
    doc.text("3. DECLARAÇÃO DE PROPRIEDADE, FIEL DEPOSITÁRIO E COMPROMISSO LEGAL", left, doc.y, { width, align: "left" });
    doc.y += 5;
    para(ctx, `1. Por ser expressão da verdade, declaro sob compromisso de honra que todas as informações por mim prestadas ao Gestor de Crédito são verdadeiras, e que os bens móveis/imóveis acima descritos e avaliados são de minha legítima e exclusiva propriedade, encontrando-se livres de quaisquer ónus, encargos ou penhoras, servindo de garantia real para a satisfação integral da obrigação prevista no Contrato de Concessão de Empréstimo celebrado com a ${coNameG}.`, { size: 9, gap: 0.4 });
    para(ctx, `2. Na qualidade de Fiel Depositário(a) dos bens dados em garantia, comprometo-me a conservá-los em perfeito estado de funcionamento e a não os vender, doar, alienar, transferir, ocultar ou onerar a terceiros sem autorização prévia e por escrito da ${coNameG}, até à completa e integral liquidação do capital mutuado, juros remuneratórios e eventuais encargos moratórios.`, { size: 9, gap: 0.4 });
    para(ctx, `3. Em caso de incumprimento contratual das prestações acordadas, autorizo expressamente a ${coNameG} a proceder à recolha, apreensão e execução extrajudicial ou judicial dos referidos bens para amortização ou liquidação do saldo devedor, nos termos da Cláusula Décima Segunda e Décima Terceira do Contrato de Concessão de Empréstimo e da legislação aplicável na República de Moçambique.`, { size: 9, gap: 0.8 });
    // Local e Data
    doc.x = left;
    doc.moveDown(0.6);
    doc.font("Helvetica-Bold").fontSize(9).fillColor("#000000");
    doc.text(`Maputo, aos ${fmtDateShort(l.getDataValue("disbursementDate") || l.getDataValue("dateCreated"))}`, left, doc.y, { width, align: "center" });
    doc.moveDown(1.8);
    // ── 4. ASSINATURAS ─────────────────────────────────────────────────────
    const SIG_H = 75;
    let signY = doc.y + 6;
    if (signY + SIG_H > ctx.contentBottom) {
        doc.addPage();
        ctx.contentBottom = doc.page.height - doc.page.margins.bottom - 24;
        signY = doc.page.margins.top + 10;
    }
    let gestorNome = String(data.creditManagerName || "").trim();
    if (!gestorNome || /^\d+$/.test(gestorNome)) {
        gestorNome = String(((_h = c === null || c === void 0 ? void 0 : c.getDataValue) === null || _h === void 0 ? void 0 : _h.call(c, "companyManager")) || (c === null || c === void 0 ? void 0 : c.companyManager) || "Gestor de Crédito").trim();
    }
    const colSign = (width - 40) / 2;
    const isFem = convertGender(cu).includes("MUTUÁRIA");
    const mutuarioRole = isPJ
        ? `Representada por: ${(cu === null || cu === void 0 ? void 0 : cu.getDataValue("companyLegalRepresentative")) || ""}`
        : `${convertGender(cu).trim()} / FIEL ${isFem ? "DEPOSITÁRIA" : "DEPOSITÁRIO"}`;
    y = drawTable(ctx, {
        x: left,
        y: signY,
        widths: [colSign, 40, colSign],
        aligns: ["center", "center", "center"],
        rows: [
            [
                plainTextCell(`PELA INSTITUIÇÃO FINANCEIRA (${coNameG})\n\n\n_____________________________________________\n${gestorNome}\n(Gestor de Crédito / Verificador)`, { align: "center", fontSize: 8.5, bold: true }),
                plainTextCell("", {}),
                plainTextCell(`DECLARO QUE LI E CONCORDO\n\n\n_____________________________________________\n${customerNameStr}\n(${mutuarioRole})`, { align: "center", fontSize: 8.5, bold: true }),
            ],
        ],
        padY: 6,
        outerWidth: 0,
        gridColor: "#ffffff",
    });
    doc.x = left;
    doc.y = y + 8;
});
exports.buildDeclaracaoGarantias = buildDeclaracaoGarantias;
// ── Cláusula vigésima primeira (seguro) — texto integral do frontend ───
const buildInsuranceClause = (ctx, data, info) => {
    const { doc, left } = ctx;
    const { customer: cu, loan: l } = data;
    const width = ctx.right - ctx.left;
    const { companyName, companyAbbr, amount, rate, numInstallments } = info;
    const point = (title, num, text) => {
        doc.x = left;
        if (title && num) {
            doc.font("Helvetica-Bold").fontSize(8).fillColor("#000000");
            doc.moveDown(0.5);
            doc.text(title, { width });
            doc.font("Helvetica-Bold").fontSize(8);
            doc.text(`${num.trim()} `, { continued: true });
            doc.font("Helvetica").text(text, { width, align: "justify", lineGap: 4.8 });
        }
        else {
            doc.font("Helvetica-Bold").fontSize(8).fillColor("#000000");
            doc.text(`${String(num || title).trim()} `, { continued: true });
            doc.font("Helvetica").text(text, { width, align: "justify", lineGap: 4.8 });
        }
    };
    const list = (items) => {
        items.forEach(t => {
            doc.font("Helvetica").fontSize(8).fillColor("#000000");
            doc.text(`      ${t}`, left + 10, doc.y, { width: width - 10 });
        });
        doc.x = left;
    };
    doc.moveDown(0.8);
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#000000");
    doc.text("CLÁUSULA VIGÉSIMA PRIMEIRA", { width, align: "center", lineBreak: false });
    doc.fontSize(9).text("(Protecção do Empréstimo, Seguro, Garantias e Recuperação do Crédito)", { width, align: "center", lineBreak: false });
    point("1. Finalidade do Empréstimo", "1.1.", `O crédito concedido ao MUTUÁRIO integra o montante global do valor disponibilizado, destinado ao financiamento das actividades de geração de renda, dos beneficiários elegíveis definidos, celebrado entre a KMAD e a ${companyName} (${companyAbbr}).`);
    point("", "1.2.", "O MUTUÁRIO reconhece que os recursos recebidos constituem capital destinado à concessão de crédito e que a sua utilização, reembolso e recuperação deverão observar as condições estabelecidas no presente contrato.");
    point("2. Obrigatoriedade do seguro antes do desembolso", "2.1.", "A contratação e activação do seguro obrigatório constituem condição suspensiva para o desembolso do crédito.");
    point("", "2.2.", `A ${companyName} não efectuará qualquer desembolso ao MUTUÁRIO enquanto não estiver comprovada a existência de uma apólice de seguro válida e activa, emitida por uma seguradora legalmente autorizada a operar na República de Moçambique.`);
    point("", "2.3.", "O seguro deverá abranger, conforme disponibilidade e condições da seguradora:");
    list(["a) Morte do MUTUÁRIO;", "b) Invalidez permanente total;", "c) Incapacidade temporária para o trabalho;", "d) Desemprego involuntário, quando aplicável; e", "e) Outras coberturas consideradas necessárias para a protecção do crédito."]);
    point("", "2.4.", `A ${companyName} deverá ser indicada como beneficiária preferencial da indemnização até ao limite do saldo devedor, relativamente às coberturas directamente relacionadas com o crédito.`);
    point("3. Protecção do capital", "3.1.", "O MUTUÁRIO reconhece que a preservação do capital constitui condição essencial do financiamento.");
    point("", "3.2.", `O MUTUÁRIO obriga-se a utilizar os recursos exclusivamente para a finalidade aprovada pela ${companyName} e definida no respectivo processo de crédito.`);
    point("", "3.3.", `É expressamente proibida a utilização do financiamento para fins diferentes dos aprovados, salvo autorização prévia e escrita da ${companyName}.`);
    point("", "3.4.", "O incumprimento das obrigações de utilização, conservação ou reembolso do capital poderá determinar a exigência do reembolso antecipado do saldo devedor, sem prejuízo de outros direitos previstos no contrato e na legislação aplicável.");
    point("4. Garantias do crédito", "4.1.", `Como condição para a concessão do financiamento, o MUTUÁRIO deverá prestar as garantias exigidas pela ${companyName}, adequadas ao montante, prazo, finalidade e perfil de risco do crédito.`);
    point("", "4.2.", "As garantias poderão incluir, conforme aplicável:");
    list(["a) Garantia pessoal/fiança;", "b) Aval;", "c) Penhor de bens móveis, equipamentos, mercadorias ou outros activos;", "d) Hipoteca ou outra garantia real legalmente admissível;", "e) Cessão de créditos ou de receitas provenientes de contratos; e", `f) Outras garantias aceites pela ${companyName}.`]);
    point("", "4.3.", `A existência de seguro não elimina nem substitui as garantias exigidas pela ${companyName}, salvo decisão expressa da ${companyName} em sentido contrário.`);
    point("", "4.4.", "Sempre que o financiamento seja garantido por um bem susceptível de seguro, o MUTUÁRIO deverá manter o referido bem devidamente seguro durante toda a vigência do crédito.");
    point("5. Seguro dos bens dados em garantia", "5.1.", "Os bens dados em garantia deverão, sempre que a sua natureza o permita, estar cobertos por seguro adequado contra os principais riscos associados ao activo.");
    point("", "5.2.", `A ${companyName} deverá ser indicada como beneficiária preferencial da indemnização até ao limite do saldo devedor, sempre que legalmente admissível.`);
    point("", "5.3.", "Em caso de destruição, perda ou dano do bem dado em garantia, a indemnização do seguro deverá ser utilizada, conforme aplicável, para:");
    list(["a) reposição ou reparação do bem; ou", `b) amortização ou liquidação do saldo devedor perante a ${companyName}.`]);
    point("6. Morte ou invalidez permanente do mutuário", "6.1.", `Em caso de morte ou invalidez permanente total do MUTUÁRIO decorrente de evento coberto pela apólice, a ${companyName} comunicará o sinistro à seguradora e adoptará as medidas necessárias para acionar a cobertura.`);
    point("", "6.2.", `O valor da indemnização será aplicado prioritariamente na liquidação do saldo devedor do MUTUÁRIO perante a ${companyName}, até ao limite do capital seguro.`);
    point("", "6.3.", "Caso a indemnização seja superior ao saldo devedor, o remanescente será destinado ao beneficiário legalmente competente, nos termos da apólice e da legislação aplicável.");
    point("", "6.4.", "Caso a indemnização seja inferior ao saldo devedor ou o sinistro seja recusado pela seguradora por motivo previsto na apólice, o saldo não coberto continuará a ser devido pelo MUTUÁRIO ou pelos responsáveis legalmente obrigados.");
    point("7. Incapacidade temporária", "7.1.", "Quando esta cobertura estiver expressamente contratada, a incapacidade temporária poderá permitir o pagamento das prestações do crédito pela seguradora durante o período previsto na apólice.");
    point("", "7.2.", `A incapacidade temporária não implica automaticamente a suspensão das obrigações do MUTUÁRIO perante a ${companyName}, salvo quando o pagamento pela seguradora estiver confirmado e abranger a respectiva prestação.`);
    point("8. Desemprego involuntário", "8.1.", "Quando contratada esta cobertura, o desemprego involuntário do MUTUÁRIO poderá dar lugar ao pagamento das prestações do crédito pela seguradora, dentro dos limites, períodos de carência e condições estabelecidas na apólice.");
    point("", "8.2.", "O desemprego voluntário, abandono do emprego, despedimento por justa causa ou outras situações expressamente excluídas pela apólice não serão considerados eventos cobertos.");
    point("9. Incumprimento e recuperação do crédito", "9.1.", "O não pagamento de qualquer prestação na data de vencimento constituirá incumprimento nos termos definidos no contrato de crédito.");
    point("", "9.2.", `Verificado o incumprimento, a ${companyName} poderá adoptar medidas de recuperação, incluindo:`);
    list(["a) Contacto e notificação do MUTUÁRIO;", "b) Plano de regularização ou reestruturação, quando justificável;", "c) Acionamento das garantias constituídas;", "d) Acionamento do seguro, quando o incumprimento resultar de evento coberto;", "e) Execução das garantias legalmente admissíveis; e", "f) Recurso às demais vias extrajudiciais ou judiciais disponíveis."]);
    point("", "9.3.", `A ${companyName} deverá procurar recuperar o crédito de forma proporcional e adequada, tendo em consideração a preservação do Capital e os direitos do MUTUÁRIO.`);
    point("10. Obrigação de comunicação de alterações", "10.1.", `O MUTUÁRIO obriga-se a comunicar imediatamente à ${companyName}, qualquer alteração relevante que possa afectar a sua capacidade de pagamento, incluindo perda de emprego, incapacidade para trabalhar, redução significativa dos rendimentos, perda ou deterioração dos bens dados em garantia, ou qualquer outro facto relevante para o cumprimento do contrato.`);
    point("", "10.2.", "O MUTUÁRIO deverá igualmente comunicar qualquer alteração, cancelamento, suspensão ou não renovação da apólice de seguro.");
    point("11. Manutenção das garantias e seguros", "11.1.", `Durante toda a vigência do crédito, o MUTUÁRIO deverá assegurar a manutenção das garantias e seguros exigidos pela ${companyName}.`);
    point("", "11.2.", `A ${companyName} poderá solicitar, a qualquer momento, comprovativos da validade das garantias e das apólices de seguro.`);
    point("", "11.3.", "A falta de manutenção das garantias ou do seguro obrigatório poderá constituir incumprimento contratual, e dar lugar às medidas previstas no presente contrato.");
    point("12. Proibição de levantamento ou transferência de garantias", "12.1.", `Sem autorização prévia e escrita da ${companyName}, o MUTUÁRIO não poderá vender, transferir, alienar, onerar, dar novamente em garantia ou praticar qualquer acto que possa reduzir o valor dos bens dados em garantia.`);
    point("", "12.2.", "Qualquer violação desta obrigação poderá determinar o vencimento antecipado do crédito, nos termos do presente contrato e da legislação aplicável.");
    point("13. Vencimento antecipado", "13.1.", `Sem prejuízo das disposições legais aplicáveis, a ${companyName} poderá declarar antecipadamente vencido o crédito quando se verifique, designadamente:`);
    list(["a) Utilização indevida dos fundos;", "b) Prestação de informações falsas ou materialmente incorrectas;", "c) Incumprimento reiterado das prestações;", "d) Cancelamento ou inexistência do seguro obrigatório;", "e) Deterioração ou desaparecimento das garantias sem reposição adequada;", "f) Alienação não autorizada de bens dados em garantia; ou", "g) Ocorrência de qualquer outro facto grave que comprometa significativamente a recuperação do crédito."]);
    point("", "13.2.", "Declarado o vencimento antecipado, o MUTUÁRIO deverá proceder ao pagamento integral do saldo devedor, acrescido dos encargos contratualmente devidos e legalmente admissíveis.");
    point("14. Aplicação dos valores recuperados", "14.1.", `Os valores recebidos pela ${companyName} provenientes de pagamentos do MUTUÁRIO, indemnizações de seguros, execução de garantias ou outras formas de recuperação serão aplicados na regularização das obrigações do crédito, observando a ordem de imputação prevista no contrato e na legislação aplicável.`);
    point("", "14.2.", `A ${companyName} manterá registos adequados dos valores desembolsados, recebidos, recuperados e eventualmente indemnizados pela seguradora, de modo a permitir o acompanhamento da utilização e recuperação do capital.`);
    point("15. Responsabilidade pela sustentabilidade do Fundo", "15.1.", "O MUTUÁRIO reconhece que o cumprimento pontual das suas obrigações contribui directamente para a preservação e continuidade do Fundo KMAD.");
    point("", "15.2.", `O MUTUÁRIO compromete-se, por isso, a cumprir rigorosamente as condições do financiamento, permitindo que os valores recuperados possam, nos termos do contrato com a ${companyName} e das regras aplicáveis ao uso do capital, continuar a beneficiar outros membros elegíveis da comunidade.`);
    point("", "15.3.", `A presente cláusula não prejudica os direitos da ${companyName} decorrentes dos Contratos celebrados com os clientes, nem limita as obrigações da ${companyName} perante os seus clientes relativamente à administração, controlo, pagamento das prestações e preservação dos recursos disponibilizados.`);
    // Tabela de informação do mutuário
    doc.moveDown(1.2);
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#000000");
    doc.text("Tabela de Prestação de Informação do Mutuário", { width, align: "center" });
    doc.moveDown(0.6);
    const plan = data.amortizations;
    const firstInstallment = plan[0] || {};
    const lastInstallment = plan[plan.length - 1] || {};
    const installValue = parseFloat(firstInstallment.installment) || 0;
    const lastDue = lastInstallment.dueDate ? fmtDateShort(lastInstallment.dueDate) : "-";
    const iw = width / 2;
    const y = drawTable(ctx, {
        x: left, y: doc.y, widths: [iw, iw], aligns: ["left", "left"],
        header: ["Item", "Informação"],
        rows: [
            [plainTextCell("Mutuário"), plainTextCell(String((cu === null || cu === void 0 ? void 0 : cu.getDataValue("customerName")) || "-"))],
            [plainTextCell("Valor do crédito"), plainTextCell(fmtMoney(amount))],
            [plainTextCell("Prazo"), plainTextCell(`${numInstallments} meses`)],
            [plainTextCell("Taxa"), plainTextCell(`${rate}% ao mês`)],
            [plainTextCell("Finalidade"), plainTextCell("-")],
            [plainTextCell("Garantia"), plainTextCell("-")],
            [plainTextCell("Seguro de vida/crédito"), plainTextCell("Não")],
            [plainTextCell("Capital seguro"), plainTextCell(fmtMoney(amount))],
            [plainTextCell("Seguro do bem"), plainTextCell("Não")],
            [plainTextCell("Beneficiário"), plainTextCell(`${companyName} até ao saldo devedor`)],
            [plainTextCell("Prestação mensal"), plainTextCell(fmtMoney(installValue))],
            [plainTextCell("Data do desembolso"), plainTextCell(fmtDateShort(l.getDataValue("disbursementDate") || l.getDataValue("dateCreated")))],
            [plainTextCell("Data do vencimento"), plainTextCell(lastDue)],
        ],
        fontSize: 8, padY: 3,
    });
    doc.y = y + 15;
};
// ── Pipeline: cria o doc, chama o builder, devolve o Buffer ────────────
const LANDSCAPE_DOCS = new Set(["extracto", "plano"]);
const renderLegalDoc = (tipo, data, seal) => __awaiter(void 0, void 0, void 0, function* () {
    const landscape = LANDSCAPE_DOCS.has(tipo);
    const doc = new pdfkit_1.default({
        size: "A4",
        layout: landscape ? "landscape" : "portrait",
        margins: {
            top: landscape ? 30 : 40,
            bottom: landscape ? 44 : 52,
            left: landscape ? 30 : 40,
            right: landscape ? 30 : 40,
        },
        bufferPages: true,
    });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    const done = new Promise((resolve) => doc.on("end", resolve));
    const ctx = {
        doc,
        left: doc.page.margins.left,
        right: doc.page.width - doc.page.margins.right,
        contentBottom: doc.page.height - doc.page.margins.bottom - 10,
        company: data.company,
    };
    switch (tipo) {
        case "contrato":
            (0, exports.buildContratoConcessao)(ctx, data);
            break;
        case "termo":
            (0, exports.buildTermoCompromisso)(ctx, data);
            break;
        case "garantias":
            yield (0, exports.buildDeclaracaoGarantias)(ctx, data);
            break;
        case "extracto":
        case "plano": // Plano Inicial = extracto no estado do desembolso (imutável no pacote)
            (0, exports.buildExtractoCredito)(ctx, data);
            break;
        default: throw new Error(`Tipo de documento desconhecido: ${tipo}`);
    }
    drawFooters(ctx, seal);
    doc.end();
    yield done;
    return Buffer.concat(chunks);
});
exports.renderLegalDoc = renderLegalDoc;
