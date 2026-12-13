import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { Payment } from "../models/Payment.js";
import { Booking } from "../models/Booking.js";
import { ParkingSession } from "../models/ParkingSession.js";
import { Subscription } from "../models/Subscription.js";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { AppError, parsePagination, sendSuccess } from "../utils/response.js";
import {
  createRazorpayOrder,
  verifyRazorpaySignature,
  verifyRazorpayWebhookSignature,
  triggerRazorpayRefund,
  generateTestSignatureForOrder
} from "../services/razorpayService.js";
import { createInvoiceForPayment } from "../services/invoiceService.js";
import { createNotification } from "../services/notificationService.js";
import { emitLocationEvent, emitUserEvent } from "../sockets/socketService.js";
import { env } from "../config/env.js";

const router = Router();

const createOrderSchema = z.object({
  referenceType: z.enum(["BOOKING", "SESSION", "SUBSCRIPTION"]),
  referenceId: z.string().min(1),
  paymentMethod: z.enum(["UPI", "DEBIT_CARD", "CREDIT_CARD", "NET_BANKING"]).default("UPI")
});

const verifyPaymentSchema = z.object({
  paymentId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1)
});

// Razorpay idempotent webhook (no user auth middleware; verified via webhook secret HMAC)
router.post("/webhook", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = String(req.headers["x-razorpay-signature"] || "");
    const rawBody = JSON.stringify(req.body);
    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      throw new AppError("Invalid webhook signature", 401, "INVALID_WEBHOOK_SIGNATURE");
    }

    const eventId = String(req.headers["x-razorpay-event-id"] || req.body?.event_id || "");
    const eventType = String(req.body?.event || "");
    const orderId = req.body?.payload?.payment?.entity?.order_id;
    const rzpPaymentId = req.body?.payload?.payment?.entity?.id;

    if (!orderId) {
      return sendSuccess(res, { ignored: true });
    }

    const payment = await Payment.findOne({ razorpayOrderId: orderId });
    if (!payment) {
      return sendSuccess(res, { ignored: true });
    }

    // Idempotent check
    if (eventId && payment.webhookEventIds.includes(eventId)) {
      return sendSuccess(res, { duplicate: true, paymentId: payment._id });
    }

    if (eventType === "payment.captured" && payment.status !== "SUCCESS") {
      payment.status = "SUCCESS";
      payment.razorpayPaymentId = rzpPaymentId;
      payment.paidAt = new Date();
      if (eventId) payment.webhookEventIds.push(eventId);
      await payment.save();
      await finalizeReferencePayment(payment);
    } else if (eventType === "payment.failed" && payment.status === "PENDING") {
      payment.status = "FAILED";
      payment.failureReason = req.body?.payload?.payment?.entity?.error_description || "Payment failed";
      if (eventId) payment.webhookEventIds.push(eventId);
      await payment.save();
    }

    return sendSuccess(res, { processed: true });
  } catch (err) {
    next(err);
  }
});

async function finalizeReferencePayment(payment: any) {
  let desc = "Smart Parking Charge";
  if (payment.referenceType === "BOOKING" && payment.bookingId) {
    await Booking.updateOne(
      { _id: payment.bookingId },
      { $set: { paymentStatus: "PAID", paymentId: payment._id } }
    );
    desc = `Parking Reservation Payment`;
  } else if (payment.referenceType === "SESSION" && payment.sessionId) {
    await ParkingSession.updateOne(
      { _id: payment.sessionId },
      { $set: { paymentStatus: "PAID", paymentId: payment._id } }
    );
    desc = `Parking Session Payment`;
  } else if (payment.referenceType === "SUBSCRIPTION" && payment.subscriptionId) {
    await Subscription.updateOne(
      { _id: payment.subscriptionId },
      { $set: { status: "ACTIVE", paymentId: payment._id } }
    );
    desc = `Parking Subscription Pass`;
  }

  await createInvoiceForPayment(payment, desc);
  if (payment.userId) {
    await createNotification({
      userId: payment.userId,
      title: "Payment Confirmed",
      message: `Payment ${payment.transactionId} of ₹${(payment.totalAmountPaise / 100).toFixed(2)} succeeded.`,
      category: "PAYMENT",
      actionUrl: "/user/payments"
    });
    emitUserEvent(payment.userId.toString(), "payment:confirmed", { payment });
  }
  if (payment.locationId) {
    emitLocationEvent(payment.locationId.toString(), "payment:confirmed", { paymentId: payment._id });
  }
}

router.use(authenticate);

router.get("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter: Record<string, unknown> = {};
    if (req.user!.role === "USER") {
      filter.userId = req.user!._id;
    } else if (req.user!.role === "SECURITY_GUARD" && req.user!.assignedLocation) {
      filter.locationId = req.user!.assignedLocation;
    } else if (req.query.locationId) {
      filter.locationId = req.query.locationId;
    }
    if (req.query.status) filter.status = req.query.status;
    if (req.query.paymentMethod) filter.paymentMethod = req.query.paymentMethod;

    const [payments, total] = await Promise.all([
      Payment.find(filter)
        .populate("userId", "fullName email")
        .populate("locationId", "name code")
        .populate("invoiceId", "invoiceNumber totalPaise")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Payment.countDocuments(filter)
    ]);

    return sendSuccess(res, { payments }, 200, undefined, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    next(err);
  }
});

router.post("/orders", validateBody(createOrderSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { referenceType, referenceId, paymentMethod } = req.body;
    let amountPaise = 0;
    let taxPaise = 0;
    let discountPaise = 0;
    let totalAmountPaise = 0;
    let locationId: any;
    let ownerId: any = req.user!._id;

    if (referenceType === "BOOKING") {
      const booking = await Booking.findById(referenceId);
      if (!booking) throw new AppError("Booking not found", 404, "NOT_FOUND");
      if (req.user!.role === "USER" && booking.userId.toString() !== req.user!._id.toString()) {
        throw new AppError("Forbidden", 403, "FORBIDDEN");
      }
      if (booking.paymentStatus === "PAID") {
        throw new AppError("Booking is already paid", 409, "ALREADY_PAID");
      }
      amountPaise = booking.pricingSnapshot.estimatedSubtotalPaise;
      taxPaise = booking.pricingSnapshot.taxPaise;
      discountPaise = booking.pricingSnapshot.discountPaise;
      totalAmountPaise = booking.pricingSnapshot.totalPaise;
      locationId = booking.locationId;
      ownerId = booking.userId;
    } else if (referenceType === "SESSION") {
      const session = await ParkingSession.findById(referenceId);
      if (!session) throw new AppError("Parking session not found", 404, "NOT_FOUND");
      amountPaise = session.calculatedSubtotalPaise || session.pricingSnapshot.hourlyRatePaise;
      taxPaise = session.taxPaise || Math.round((amountPaise * session.pricingSnapshot.taxPercent) / 100);
      totalAmountPaise = session.totalAmountPaise || amountPaise + taxPaise;
      locationId = session.locationId;
      ownerId = session.userId ?? req.user!._id;
    } else {
      const sub = await Subscription.findById(referenceId);
      if (!sub) throw new AppError("Subscription not found", 404, "NOT_FOUND");
      amountPaise = sub.amountPaise;
      taxPaise = Math.round((amountPaise * 18) / 100);
      totalAmountPaise = amountPaise + taxPaise;
      locationId = sub.locationId;
      ownerId = sub.userId;
    }

    const txnId = `TXN-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const order = await createRazorpayOrder({
      amountPaise: Math.max(100, totalAmountPaise),
      receipt: txnId,
      notes: { referenceType, referenceId }
    });

    const payment = await Payment.create({
      transactionId: txnId,
      userId: ownerId,
      locationId,
      referenceType,
      bookingId: referenceType === "BOOKING" ? referenceId : undefined,
      sessionId: referenceType === "SESSION" ? referenceId : undefined,
      subscriptionId: referenceType === "SUBSCRIPTION" ? referenceId : undefined,
      amountPaise,
      taxPaise,
      discountPaise,
      totalAmountPaise,
      paymentMethod,
      provider: "RAZORPAY",
      status: "PENDING",
      razorpayOrderId: order.id
    });

    // Only expose testSignature helper when in non-production sandbox emulator mode so test-mode checkout can compute valid HMAC
    const sandboxTestPaymentId =
      order.mode === "sandbox_emulator" && env.NODE_ENV !== "production"
        ? `pay_test_${Date.now().toString(36)}`
        : undefined;
    const sandboxTestSignature = sandboxTestPaymentId
      ? generateTestSignatureForOrder(order.id, sandboxTestPaymentId)
      : undefined;

    return sendSuccess(
      res,
      {
        payment,
        order,
        sandboxTestParams: sandboxTestPaymentId
          ? { razorpayPaymentId: sandboxTestPaymentId, razorpaySignature: sandboxTestSignature }
          : undefined
      },
      201,
      "Payment order created"
    );
  } catch (err) {
    next(err);
  }
});

router.post("/verify", validateBody(verifyPaymentSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { paymentId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
    const payment = await Payment.findById(paymentId);
    if (!payment) throw new AppError("Payment record not found", 404, "NOT_FOUND");
    if (payment.status === "SUCCESS") {
      return sendSuccess(res, { payment, alreadyProcessed: true }, 200, "Payment already verified");
    }

    const isValid = verifyRazorpaySignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature
    });
    if (!isValid) {
      payment.status = "FAILED";
      payment.failureReason = "Invalid Razorpay signature verification";
      await payment.save();
      throw new AppError("Payment signature verification failed", 400, "INVALID_SIGNATURE");
    }

    payment.status = "SUCCESS";
    payment.razorpayPaymentId = razorpayPaymentId;
    payment.razorpaySignature = razorpaySignature;
    payment.paidAt = new Date();
    await payment.save();

    await finalizeReferencePayment(payment);
    return sendSuccess(res, { payment }, 200, "Payment verified and completed");
  } catch (err) {
    next(err);
  }
});

router.post("/:id/fail", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) throw new AppError("Payment not found", 404, "NOT_FOUND");
    if (payment.status === "SUCCESS") {
      throw new AppError("Cannot fail an already completed payment", 409, "ALREADY_PAID");
    }
    payment.status = "FAILED";
    payment.failureReason = req.body.reason || "Cancelled by user";
    await payment.save();
    return sendSuccess(res, { payment }, 200, "Payment marked as failed");
  } catch (err) {
    next(err);
  }
});

router.post("/:id/refund", authorize("ADMIN"), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) throw new AppError("Payment not found", 404, "NOT_FOUND");
    if (payment.status !== "SUCCESS") {
      throw new AppError("Only successful payments can be refunded", 400, "NOT_REFUNDABLE");
    }

    const refundAmount = req.body.amountPaise
      ? Math.min(payment.totalAmountPaise, Number(req.body.amountPaise))
      : payment.totalAmountPaise;

    if (payment.razorpayPaymentId) {
      await triggerRazorpayRefund(payment.razorpayPaymentId, refundAmount);
    }

    payment.refundedAmountPaise = refundAmount;
    payment.status = refundAmount < payment.totalAmountPaise ? "PARTIALLY_REFUNDED" : "REFUNDED";
    payment.refundReason = req.body.reason || "Admin authorized refund";
    payment.refundedAt = new Date();
    await payment.save();

    if (payment.bookingId) {
      await Booking.updateOne(
        { _id: payment.bookingId },
        { $set: { paymentStatus: "REFUNDED", refundStatus: "REFUNDED" } }
      );
    }

    return sendSuccess(res, { payment }, 200, "Refund processed");
  } catch (err) {
    next(err);
  }
});

export default router;
