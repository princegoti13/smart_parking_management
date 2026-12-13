import { describe, it, expect } from "vitest";
import { normalizePlateNumber, isValidIndianPlate, formatPlateForDisplay } from "../utils/plate.js";
import { rupeesToPaise, paiseToRupees } from "../utils/currency.js";
import { calculateSessionCheckoutFee } from "../services/pricingService.js";
import { classifyComplaintText } from "../services/aiService.js";
import { generateTestSignatureForOrder, verifyRazorpaySignature } from "../services/razorpayService.js";

describe("Unit Tests — Normalization, Currency, Pricing, AI Classifier, Razorpay HMAC", () => {
  it("normalizes Indian vehicle registration plates", () => {
    expect(normalizePlateNumber("mh 12 - ab 1234")).toBe("MH12AB1234");
    expect(normalizePlateNumber("  gj-01-xy-9999 ")).toBe("GJ01XY9999");
    expect(isValidIndianPlate("MH12AB1234")).toBe(true);
    expect(isValidIndianPlate("INVALID")).toBe(false);
    expect(formatPlateForDisplay("MH12AB1234")).toBe("MH 12 AB 1234");
  });

  it("converts currency precisely in integer paise", () => {
    expect(rupeesToPaise(49.99)).toBe(4999);
    expect(paiseToRupees(14160)).toBe(141.6);
  });

  it("calculates checkout fees with overtime and tax accurately", () => {
    const entry = new Date("2026-12-01T08:00:00Z");
    const expected = new Date("2026-12-01T10:00:00Z");
    const exit = new Date("2026-12-01T11:30:00Z"); // 1.5h overtime past grace

    const res = calculateSessionCheckoutFee({
      entryTime: entry,
      expectedExitTime: expected,
      exitTime: exit,
      snapshot: {
        hourlyRatePaise: 4000,
        graceMinutes: 15,
        freeMinutes: 0,
        overtimeRatePaise: 6000,
        dailyCapPaise: 40000,
        taxPercent: 18
      }
    });

    expect(res.durationMinutes).toBe(210);
    expect(res.overtimePaise).toBe(12000); // 2h overtime ceiling
    expect(res.totalPaise).toBeGreaterThan(res.subtotalPaise);
  });

  it("classifies complaints into accurate category & priority", () => {
    const dmg = classifyComplaintText("Scratch on car door", "My vehicle got a dent in basement B1");
    expect(dmg.suggestedCategory).toBe("VEHICLE_DAMAGE");
    expect(dmg.suggestedPriority).toBe("CRITICAL");

    const ev = classifyComplaintText("EV charger tripping", "Charger failed mid session");
    expect(ev.suggestedCategory).toBe("EV_CHARGING_ISSUE");
  });

  it("verifies Razorpay HMAC-SHA256 signatures accurately", () => {
    const orderId = "order_test_123";
    const paymentId = "pay_test_456";
    const validSig = generateTestSignatureForOrder(orderId, paymentId);
    expect(
      verifyRazorpaySignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: validSig
      })
    ).toBe(true);
    expect(
      verifyRazorpaySignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: "tampered_signature"
      })
    ).toBe(false);
  });
});
