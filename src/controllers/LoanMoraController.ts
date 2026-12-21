import { Request, Response } from "express";
import { Op } from "sequelize";
import { db } from "../database/db";
import { LoanModel } from "../database/models/LoanModel";
import { AmorizationLoanModel } from "../database/models/AmortizationLoanModel";
import { LoanMoraEventModel } from "../database/models/LoanMoraEventModel";
import { getCurrentUser } from "../middlewares/roles";
import {
  getLegacyPenaltyParams,
  loadInstallmentPaymentHistories,
  MoraFreezeConfig,
} from "../services/lateInterestService";
import { installmentPanification } from "../utils/calculateLateAmount";
import { round2, num } from "../utils/money";

export const MORA_REASON_LABELS: Record<string, string> = {
  SITUACAO_EXTREMA: "Situação financeira extrema do mutuário",
  COBRANCA_IMPOSSIVEL: "Cobrança tornou-se impossível",
  FALECIMENTO: "Falecimento do mutuário",
  DOENCA_GRAVE: "Doença grave ou invalidez",
  INSOLVENCIA: "Insolvência comprovada / perda de rendimento",
  DESAPARECIMENTO: "Mutuário incontactável / paradeiro desconhecido",
  ACORDO_SANEAMENTO: "Acordo de saneamento / reestruturação",
  RETOMA_COBRANCA: "Retoma da contagem de mora",
  OUTRO: "Outro motivo justificado",
};

const ALLOWED_ACTIONS = ["FREEZE_MORA", "WAIVE_MORA", "RESUME_MORA", "WRITE_OFF"] as const;
type MoraAction = (typeof ALLOWED_ACTIONS)[number];

/**
 * Permissões: Super Admin (0), Administrador (1) e Gestor de Crédito (3).
 */
const canManageMoraAndWriteOff = (user: any): boolean => {
  const role = Number(user?.userRole);
  return [0, 1, 3].includes(role);
};

const todayIso = () => new Date().toISOString().slice(0, 10);

/**
 * POST /api/loan/:id/mora-action
 * Executa paragem de contagem de mora diária (congelar ou perdoar/zerar),
 * retoma de contagem, ou saneamento/abate definitivo da dívida (incobrável),
 * sempre exigindo nota de esclarecimento obrigatória e gravando histórico auditável.
 */
export const executeLoanMoraAction = async (req: Request, res: Response) => {
  const user = getCurrentUser(req);
  if (!user || !canManageMoraAndWriteOff(user)) {
    return res.status(403).json({
      success: false,
      message: "Apenas Administradores e Gestores de Crédito podem parar a mora ou sanear a dívida.",
    });
  }

  const loanId = Number(req.params.id);
  if (!Number.isInteger(loanId) || loanId <= 0) {
    return res.status(400).json({ success: false, message: "ID de crédito inválido." });
  }

  const rawAction = String(req.body?.action || "").trim().toUpperCase() as MoraAction;
  if (!ALLOWED_ACTIONS.includes(rawAction)) {
    return res.status(400).json({
      success: false,
      message: "Acção inválida. Use FREEZE_MORA, WAIVE_MORA, RESUME_MORA ou WRITE_OFF.",
    });
  }

  const note = String(req.body?.note || "").trim();
  if (note.length < 10) {
    return res.status(400).json({
      success: false,
      message: "A nota de esclarecimento é obrigatória (mínimo 10 caracteres).",
    });
  }

  const reasonCode = String(req.body?.reasonCode || "SITUACAO_EXTREMA").trim().toUpperCase().slice(0, 60);
  const today = todayIso();
  const requestedDate = req.body?.effectiveDate ? String(req.body.effectiveDate).slice(0, 10) : today;
  const effectiveDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate <= today ? requestedDate : today;

  const t = await db.transaction();
  try {
    const loan: any = await LoanModel.findByPk(loanId, { transaction: t });
    if (!loan) {
      await t.rollback();
      return res.status(404).json({ success: false, message: "Crédito não encontrado." });
    }

    const userCompanyId = Number(user.companyId);
    const loanCompanyId = Number(loan.getDataValue("companyId"));
    if (Number(user.userRole) !== 0 && userCompanyId !== loanCompanyId) {
      await t.rollback();
      return res.status(403).json({ success: false, message: "Sem permissão para operar créditos de outra empresa." });
    }

    const loanStatus = Number(loan.getDataValue("status"));
    if (loanStatus !== 1) {
      await t.rollback();
      const statusHint =
        loanStatus === 4
          ? "Este crédito já foi saneado/abatido como incobrável."
          : loanStatus === 3
            ? "Este crédito já se encontra liquidado."
            : "Apenas créditos activos podem ter a mora parada ou ser saneados.";
      return res.status(400).json({ success: false, message: statusHint });
    }

    if (rawAction === "RESUME_MORA" && !loan.getDataValue("moraFrozen")) {
      await t.rollback();
      return res.status(400).json({ success: false, message: "A contagem de mora deste crédito já está activa." });
    }

    // Carregar prestações em aberto (0 = pendente, -1 = pago parcial)
    const openInstallments: any[] = await AmorizationLoanModel.findAll({
      where: { loanId, status: { [Op.in]: [0, -1] } },
      order: [["dueDate", "ASC"], ["id", "ASC"]],
      transaction: t,
      raw: true,
    });

    const openIds = openInstallments.map((i) => Number(i.id));
    const penaltyParams = await getLegacyPenaltyParams(loanCompanyId);
    const paymentsMap = await loadInstallmentPaymentHistories(openIds, t);

    // Calcula o estado exacto da mora e do saldo devedor no momento da acção
    const currentFreezeCfg: MoraFreezeConfig = {
      loanStatus,
      moraFrozen: Boolean(loan.getDataValue("moraFrozen")),
      moraFrozenMode: loan.getDataValue("moraFrozenMode") || null,
      moraFrozenAt: loan.getDataValue("moraFrozenAt") ? String(loan.getDataValue("moraFrozenAt")).slice(0, 10) : null,
    };

    const refForCalc = rawAction === "FREEZE_MORA" ? effectiveDate : today;
    const freezeForCalc = rawAction === "FREEZE_MORA" ? null : currentFreezeCfg;
    const plan = installmentPanification(openInstallments, penaltyParams.forfeit, refForCalc, {
      maxLateDays: penaltyParams.maxLateDays,
      capPercent: penaltyParams.capPercent,
      graceDays: penaltyParams.graceDays,
      businessDaysOnly: penaltyParams.businessDaysOnly,
      paymentsByInstallment: paymentsMap,
      moraFreeze: freezeForCalc,
    });

    const principalAtAction = round2(
      plan.reduce((s: number, inst: any) => s + Math.max(0, num(inst.installment) - num(inst.paidAmount)), 0)
    );
    const moraAtAction = round2(
      plan.reduce((s: number, inst: any) => s + Math.max(0, num(inst.latePaymentInterest)), 0)
    );

    const userId = Number(user.id) || null;
    const userName = String(user.name || user.email || "Utilizador").slice(0, 150);

    if (rawAction === "FREEZE_MORA") {
      await loan.update(
        {
          moraFrozen: true,
          moraFrozenMode: "FREEZE",
          moraFrozenAt: effectiveDate,
          moraFrozenReason: reasonCode,
          moraFrozenNote: note,
          moraFrozenBy: userId,
          moraFrozenByName: userName,
        },
        { transaction: t }
      );
      if (openIds.length > 0) {
        try {
          const ph = openIds.map(() => "?").join(",");
          await db.query(
            `UPDATE late_accruals SET status = 'WAIVED'
              WHERE amortization_loan_id IN (${ph}) AND accrual_date > ? AND status = 'ACCRUED'`,
            { replacements: [...openIds, effectiveDate], transaction: t }
          );
        } catch { /* tabela opcional */ }
      }
    } else if (rawAction === "WAIVE_MORA") {
      await loan.update(
        {
          moraFrozen: true,
          moraFrozenMode: "WAIVE",
          moraFrozenAt: effectiveDate,
          moraFrozenReason: reasonCode,
          moraFrozenNote: note,
          moraFrozenBy: userId,
          moraFrozenByName: userName,
        },
        { transaction: t }
      );
      if (openIds.length > 0) {
        try {
          const ph = openIds.map(() => "?").join(",");
          await db.query(
            `UPDATE late_accruals SET status = 'WAIVED'
              WHERE amortization_loan_id IN (${ph}) AND status = 'ACCRUED'`,
            { replacements: openIds, transaction: t }
          );
        } catch { /* tabela opcional */ }
      }
    } else if (rawAction === "RESUME_MORA") {
      await loan.update(
        {
          moraFrozen: false,
          moraFrozenMode: null,
          moraFrozenAt: null,
          moraFrozenReason: null,
          moraFrozenNote: null,
          moraFrozenBy: null,
          moraFrozenByName: null,
        },
        { transaction: t }
      );
    } else if (rawAction === "WRITE_OFF") {
      await loan.update(
        {
          status: 4, // 4 = Saneado / Incobrável (Write-off)
          moraFrozen: true,
          moraFrozenMode: "WRITE_OFF",
          moraFrozenAt: effectiveDate,
          moraFrozenReason: reasonCode,
          moraFrozenNote: note,
          moraFrozenBy: userId,
          moraFrozenByName: userName,
          writtenOffAt: new Date(),
          writtenOffAmount: principalAtAction,
          writtenOffMora: moraAtAction,
          writtenOffReason: reasonCode,
          writtenOffNote: note,
          writtenOffBy: userId,
          writtenOffByName: userName,
        },
        { transaction: t }
      );

      if (openIds.length > 0) {
        // Marca todas as prestações pendentes/parciais como status = 2 (Saneado/Abatido)
        await AmorizationLoanModel.update(
          { status: 2 },
          { where: { id: { [Op.in]: openIds } }, transaction: t }
        );
        try {
          const ph = openIds.map(() => "?").join(",");
          await db.query(
            `UPDATE late_accruals SET status = 'WAIVED'
              WHERE amortization_loan_id IN (${ph}) AND status = 'ACCRUED'`,
            { replacements: openIds, transaction: t }
          );
        } catch { /* tabela opcional */ }
      }
    }

    const event = await LoanMoraEventModel.create(
      {
        companyId: loanCompanyId,
        loanId,
        customerId: Number(loan.getDataValue("customerId")) || null,
        accountNumber: Number(loan.getDataValue("accountNumber")) || null,
        action: rawAction,
        reasonCode,
        note,
        effectiveDate,
        moraAtAction,
        principalAtAction,
        userId,
        userName,
      },
      { transaction: t }
    );

    // Registo complementar na auditoria geral do sistema (best-effort)
    try {
      await db.query(
        `INSERT INTO audit_log (company_id, user_id, action, entity_type, entity_id, details, created_at)
         VALUES (?, ?, ?, 'customer_loans', ?, ?, NOW())`,
        {
          replacements: [
            loanCompanyId,
            userId,
            `LOAN_${rawAction}`,
            loanId,
            JSON.stringify({
              reasonCode,
              note,
              effectiveDate,
              moraAtAction,
              principalAtAction,
              userName,
            }),
          ],
          transaction: t,
        }
      );
    } catch { /* audit_log pode ter schema diferente ou não existir */ }

    await t.commit();

    const actionMessages: Record<MoraAction, string> = {
      FREEZE_MORA: `Contagem de juros de mora parada a partir de ${effectiveDate} (mora congelada em ${moraAtAction.toFixed(2)} MZN).`,
      WAIVE_MORA: `Contagem de juros de mora parada e mora acumulada (${moraAtAction.toFixed(2)} MZN) perdoada/zerada.`,
      RESUME_MORA: "Contagem de juros de mora retomada para este crédito.",
      WRITE_OFF: `Dívida saneada/abatida como incobrável (${principalAtAction.toFixed(2)} MZN de saldo + ${moraAtAction.toFixed(2)} MZN de mora).`,
    };

    return res.status(200).json({
      success: true,
      message: actionMessages[rawAction],
      result: {
        loan: loan.toJSON ? loan.toJSON() : loan,
        event: event.toJSON ? event.toJSON() : event,
      },
    });
  } catch (error: any) {
    await t.rollback();
    console.error("[LoanMoraController] Erro em executeLoanMoraAction:", error);
    return res.status(500).json({
      success: false,
      message: error?.message || "Erro ao executar acção de mora/saneamento.",
    });
  }
};

/**
 * GET /api/loan/:id/mora-events
 * Lista o histórico de eventos de paragem de mora / saneamento de um crédito.
 */
export const getLoanMoraEvents = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    const loanId = Number(req.params.id);
    if (!Number.isInteger(loanId) || loanId <= 0) {
      return res.status(400).json({ success: false, message: "ID de crédito inválido." });
    }

    const loan: any = await LoanModel.findByPk(loanId, { raw: true });
    if (!loan) {
      return res.status(404).json({ success: false, message: "Crédito não encontrado." });
    }
    if (user && Number(user.userRole) !== 0 && Number(user.companyId) !== Number(loan.companyId)) {
      return res.status(403).json({ success: false, message: "Sem permissão." });
    }

    const events = await LoanMoraEventModel.findAll({
      where: { loanId },
      order: [["createdAt", "DESC"], ["id", "DESC"]],
      raw: true,
    });

    return res.status(200).json({
      success: true,
      result: {
        moraFrozen: Boolean(Number(loan.moraFrozen) === 1),
        moraFrozenMode: loan.moraFrozenMode || null,
        moraFrozenAt: loan.moraFrozenAt ? String(loan.moraFrozenAt).slice(0, 10) : null,
        moraFrozenReason: loan.moraFrozenReason || null,
        moraFrozenNote: loan.moraFrozenNote || null,
        moraFrozenByName: loan.moraFrozenByName || null,
        writtenOffAt: loan.writtenOffAt || null,
        writtenOffAmount: loan.writtenOffAmount != null ? num(loan.writtenOffAmount) : null,
        writtenOffMora: loan.writtenOffMora != null ? num(loan.writtenOffMora) : null,
        writtenOffReason: loan.writtenOffReason || null,
        writtenOffNote: loan.writtenOffNote || null,
        writtenOffByName: loan.writtenOffByName || null,
        events,
      },
    });
  } catch (error: any) {
    console.error("[LoanMoraController] Erro em getLoanMoraEvents:", error);
    return res.status(500).json({ success: false, message: "Erro ao consultar histórico de mora." });
  }
};

/**
 * GET /api/customer/:accountNumber/mora-events
 * Lista todos os eventos de paragem de mora / saneamento de um mutuário.
 */
export const getCustomerMoraEvents = async (req: Request, res: Response) => {
  try {
    const user = getCurrentUser(req);
    const accountNumber = Number(req.params.accountNumber);
    if (!Number.isInteger(accountNumber) || accountNumber <= 0) {
      return res.status(400).json({ success: false, message: "Número de conta inválido." });
    }

    const where: any = { accountNumber };
    if (user && Number(user.userRole) !== 0 && Number(user.companyId) > 0) {
      where.companyId = Number(user.companyId);
    }

    const events = await LoanMoraEventModel.findAll({
      where,
      order: [["createdAt", "DESC"], ["id", "DESC"]],
      raw: true,
    });

    return res.status(200).json({ success: true, result: events });
  } catch (error: any) {
    console.error("[LoanMoraController] Erro em getCustomerMoraEvents:", error);
    return res.status(500).json({ success: false, message: "Erro ao consultar histórico de mora do mutuário." });
  }
};
