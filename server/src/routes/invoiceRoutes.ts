import { Router, Response, NextFunction } from "express";
import { Invoice } from "../models/Invoice.js";
import { Payment } from "../models/Payment.js";
import { authenticate, AuthenticatedRequest } from "../middleware/auth.js";
import { AppError, sendSuccess } from "../utils/response.js";
import { streamInvoicePdf } from "../services/invoiceService.js";

const router = Router();
router.use(authenticate);

router.get("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === "USER") filter.userId = req.user!._id;
    const invoices = await Invoice.find(filter)
      .populate("paymentId", "transactionId paymentMethod status paidAt")
      .sort({ issuedAt: -1 })
      .limit(100);
    return sendSuccess(res, { invoices });
  } catch (err) {
    next(err);
  }
});

router.get("/:id/pdf", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) throw new AppError("Invoice not found", 404, "NOT_FOUND");
    if (req.user!.role === "USER" && invoice.userId?.toString() !== req.user!._id.toString()) {
      throw new AppError("Forbidden", 403, "FORBIDDEN");
    }
    const payment = await Payment.findById(invoice.paymentId);
    if (!payment) throw new AppError("Associated payment not found", 404, "NOT_FOUND");

    const buffer = await streamInvoicePdf(invoice, payment);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${invoice.invoiceNumber}.pdf"`);
    return res.send(buffer);
  } catch (err) {
    next(err);
  }
});

export default router;
