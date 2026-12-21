import { DataTypes } from "sequelize";
import { db } from "../db";

export const LoanMoraEventModel = db.define(
  "loan_mora_events",
  {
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
    loanId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    customerId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    accountNumber: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    action: {
      type: DataTypes.STRING(30),
      allowNull: false,
      comment: "FREEZE_MORA | WAIVE_MORA | RESUME_MORA | WRITE_OFF",
    },
    reasonCode: {
      type: DataTypes.STRING(60),
      allowNull: true,
    },
    note: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    effectiveDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      get() {
        const raw = this.getDataValue("effectiveDate");
        return raw ? String(raw).slice(0, 10) : null;
      },
    },
    moraAtAction: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
    },
    principalAtAction: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    userName: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "loan_mora_events",
    updatedAt: false,
  }
);
