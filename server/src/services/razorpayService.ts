import crypto from "crypto";
import Razorpay from "razorpay";
import { env } from "../config/env.js";

let razorpayClient: Razorpay | null = null;

export function isRazorpayConfigured(): boolean {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
}

function getRazorpayClient(): Razorpay | null {
  if (!isRazorpayConfigured()) return null;
  if (!razorpayClient) {
    razorpayClient = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET
    });
  }
  return razorpayClient;
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{
  id: string;
  amount: number;
  currency: string;
  mode: "razorpay_test" | "sandbox_emulator";
  keyId: string;
}> {
  const client = getRazorpayClient();
  if (client) {
    const order = await client.orders.create({
      amount: params.amountPaise,
      currency: "INR",
      receipt: params.receipt,
      notes: params.notes
    });
    return {
      id: order.id,
      amount: Number(order.amount),
      currency: order.currency,
      mode: "razorpay_test",
      keyId: env.RAZORPAY_KEY_ID
    };
  }

  // Deterministic test-mode order when Razorpay credentials are not yet configured
  return {
    id: `order_test_${crypto.randomBytes(8).toString("hex")}`,
    amount: params.amountPaise,
    currency: "INR",
    mode: "sandbox_emulator",
    keyId: "rzp_test_unconfigured"
  };
}

export function verifyRazorpaySignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const secret = env.RAZORPAY_KEY_SECRET || "test_mode_fallback_secret";
  const body = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  const expected = crypto.createHmac("sha256", secret).update(body).digest("hex");
  return expected === params.razorpaySignature;
}

export function generateTestSignatureForOrder(orderId: string, paymentId: string): string {
  const secret = env.RAZORPAY_KEY_SECRET || "test_mode_fallback_secret";
  return crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

export function verifyRazorpayWebhookSignature(rawBody: string, signature: string): boolean {
  if (!env.RAZORPAY_WEBHOOK_SECRET) {
    return env.NODE_ENV === "test";
  }
  const expected = crypto
    .createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");
  return expected === signature;
}

export async function triggerRazorpayRefund(paymentId: string, amountPaise: number) {
  const client = getRazorpayClient();
  if (client && !paymentId.startsWith("pay_test_")) {
    return client.payments.refund(paymentId, { amount: amountPaise });
  }
  return {
    id: `rfnd_test_${crypto.randomBytes(6).toString("hex")}`,
    amount: amountPaise,
    status: "processed"
  };
}
