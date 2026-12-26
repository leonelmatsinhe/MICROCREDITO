"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LoanModel = void 0;
const sequelize_1 = require("sequelize");
const db_1 = require("../db");
exports.LoanModel = db_1.db.define("customer_loans", {
    id: {
        type: sequelize_1.DataTypes.INTEGER,
        autoIncrement: true,
        allowNull: false,
        primaryKey: true,
    },
    companyId: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
    },
    creditManager: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
    },
    accountNumber: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
    },
    customerId: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
    },
    amount: {
        type: sequelize_1.DataTypes.DECIMAL(15, 2),
        allowNull: false,
    },
    numberOfInstallments: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
    },
    interestRate: {
        type: sequelize_1.DataTypes.DECIMAL(8, 4),
        allowNull: false,
    },
    administrativeFee: {
        type: sequelize_1.DataTypes.DECIMAL(15, 6),
        allowNull: false,
        defaultValue: 0,
        comment: "Taxa de preparos administrativos (fracção, ex.: 0.01 = 1%; 0.0001 = 0.01%) aplicada na concessão; 0 = isento.",
    },
    loanDescription: {
        type: sequelize_1.DataTypes.STRING,
        allowNull: false,
    },
    capacityExcessObservation: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
    dateCreated: {
        type: sequelize_1.DataTypes.STRING,
        allowNull: false,
    },
    disbursementDate: {
        type: sequelize_1.DataTypes.STRING,
        allowNull: true,
        comment: "Data real de desembolso do crédito (base do plano de amortização)",
    },
    status: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
    },
    approvalState: {
        type: sequelize_1.DataTypes.STRING(30),
        allowNull: true,
        comment: "Estado do ciclo de aprovação/desembolso (SPRINT 5): RASCUNHO · AGUARDANDO_APROVACAO · " +
            "APROVADO_PARCIALMENTE · APROVADO · REPROVADO · AGUARDANDO_DESEMBOLSO · DESEMBOLSADO",
    },
    borrowerInfo: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
    walletId: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: true,
        comment: "Carteira de financiamento (analítica) de origem do capital deste crédito",
    },
    renewalCount: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        comment: "Número de renovações efectuadas (apenas aplicável a créditos de 1 prestação)",
    },
    moraFrozen: {
        type: sequelize_1.DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        comment: "Indica se a contagem de juros de mora diária está parada/congelada",
    },
    moraFrozenMode: {
        type: sequelize_1.DataTypes.STRING(20),
        allowNull: true,
        comment: "FREEZE (congelada até à data) | WAIVE (perdoada/zerada) | WRITE_OFF (dívida saneada/incobrável)",
    },
    moraFrozenAt: {
        type: sequelize_1.DataTypes.DATEONLY,
        allowNull: true,
        get() {
            const raw = this.getDataValue("moraFrozenAt");
            return raw ? String(raw).slice(0, 10) : null;
        },
        comment: "Data de corte (YYYY-MM-DD) a partir da qual os juros de mora deixaram de contar",
    },
    moraFrozenReason: {
        type: sequelize_1.DataTypes.STRING(60),
        allowNull: true,
        comment: "Categoria do motivo da paragem da mora",
    },
    moraFrozenNote: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
        comment: "Nota de esclarecimento obrigatória sobre a paragem da mora",
    },
    moraFrozenBy: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: true,
    },
    moraFrozenByName: {
        type: sequelize_1.DataTypes.STRING(150),
        allowNull: true,
    },
    writtenOffAt: {
        type: sequelize_1.DataTypes.DATE,
        allowNull: true,
        comment: "Data/hora do saneamento/abate definitivo (status = 4)",
    },
    writtenOffAmount: {
        type: sequelize_1.DataTypes.DECIMAL(15, 2),
        allowNull: true,
        comment: "Saldo devedor (capital + juros contratuais) saneado/abatido",
    },
    writtenOffMora: {
        type: sequelize_1.DataTypes.DECIMAL(15, 2),
        allowNull: true,
        comment: "Juros de mora encerrados/perdoados no saneamento",
    },
    writtenOffReason: {
        type: sequelize_1.DataTypes.STRING(60),
        allowNull: true,
    },
    writtenOffNote: {
        type: sequelize_1.DataTypes.TEXT,
        allowNull: true,
    },
    writtenOffBy: {
        type: sequelize_1.DataTypes.INTEGER,
        allowNull: true,
    },
    writtenOffByName: {
        type: sequelize_1.DataTypes.STRING(150),
        allowNull: true,
    },
});
