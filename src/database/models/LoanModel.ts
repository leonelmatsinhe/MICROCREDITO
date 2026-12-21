import { DataTypes } from "sequelize";
import { db } from "../db";

export const LoanModel = db.define("customer_loans", {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    allowNull: false,
    primaryKey: true,
  },
  companyId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  creditManager: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  accountNumber: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  customerId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  amount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false,
  },
  numberOfInstallments: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  interestRate: {
    type: DataTypes.DECIMAL(8, 4),
    allowNull: false,
  },
  administrativeFee: {
    type: DataTypes.DECIMAL(15, 6),
    allowNull: false,
    defaultValue: 0,
    comment: "Taxa de preparos administrativos (fracção, ex.: 0.01 = 1%; 0.0001 = 0.01%) aplicada na concessão; 0 = isento.",
  },
  loanDescription: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  capacityExcessObservation: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  dateCreated: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  disbursementDate: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: "Data real de desembolso do crédito (base do plano de amortização)",
  },
  status: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  approvalState: {
    type: DataTypes.STRING(30),
    allowNull: true,
    comment:
      "Estado do ciclo de aprovação/desembolso (SPRINT 5): RASCUNHO · AGUARDANDO_APROVACAO · " +
      "APROVADO_PARCIALMENTE · APROVADO · REPROVADO · AGUARDANDO_DESEMBOLSO · DESEMBOLSADO",
  },
  borrowerInfo: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  walletId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    comment: "Carteira de financiamento (analítica) de origem do capital deste crédito",
  },
  renewalCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    comment: "Número de renovações efectuadas (apenas aplicável a créditos de 1 prestação)",
  },
  moraFrozen: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    comment: "Indica se a contagem de juros de mora diária está parada/congelada",
  },
  moraFrozenMode: {
    type: DataTypes.STRING(20),
    allowNull: true,
    comment: "FREEZE (congelada até à data) | WAIVE (perdoada/zerada) | WRITE_OFF (dívida saneada/incobrável)",
  },
  moraFrozenAt: {
    type: DataTypes.DATEONLY,
    allowNull: true,
    get() {
      const raw = this.getDataValue("moraFrozenAt");
      return raw ? String(raw).slice(0, 10) : null;
    },
    comment: "Data de corte (YYYY-MM-DD) a partir da qual os juros de mora deixaram de contar",
  },
  moraFrozenReason: {
    type: DataTypes.STRING(60),
    allowNull: true,
    comment: "Categoria do motivo da paragem da mora",
  },
  moraFrozenNote: {
    type: DataTypes.TEXT,
    allowNull: true,
    comment: "Nota de esclarecimento obrigatória sobre a paragem da mora",
  },
  moraFrozenBy: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  moraFrozenByName: {
    type: DataTypes.STRING(150),
    allowNull: true,
  },
  writtenOffAt: {
    type: DataTypes.DATE,
    allowNull: true,
    comment: "Data/hora do saneamento/abate definitivo (status = 4)",
  },
  writtenOffAmount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: true,
    comment: "Saldo devedor (capital + juros contratuais) saneado/abatido",
  },
  writtenOffMora: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: true,
    comment: "Juros de mora encerrados/perdoados no saneamento",
  },
  writtenOffReason: {
    type: DataTypes.STRING(60),
    allowNull: true,
  },
  writtenOffNote: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  writtenOffBy: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  writtenOffByName: {
    type: DataTypes.STRING(150),
    allowNull: true,
  },
});
