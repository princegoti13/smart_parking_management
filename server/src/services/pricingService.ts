import mongoose from "mongoose";
import { PricingRule, IPricingRule } from "../models/PricingRule.js";
import { Coupon } from "../models/Coupon.js";
import { VehicleType } from "../models/ParkingSlot.js";
import { isWeekendInTimezone } from "../utils/timezone.js";
import { env } from "../config/env.js";

export interface FeeCalculationResult {
  durationMinutes: number;
  billableHours: number;
  hourlyRatePaise: number;
  baseSubtotalPaise: number;
  overtimePaise: number;
  discountPaise: number;
  taxPaise: number;
  totalPaise: number;
  appliedRuleId?: mongoose.Types.ObjectId;
  appliedRuleName: string;
  taxPercent: number;
  graceMinutes: number;
  freeMinutes: number;
  overtimeRatePaise: number;
  dailyCapPaise: number;
  couponCode?: string;
}

export async function findApplicablePricingRule(
  locationId: string | mongoose.Types.ObjectId,
  vehicleType: VehicleType,
  isVisitor = false
): Promise<IPricingRule | null> {
  const locId = new mongoose.Types.ObjectId(String(locationId));
  // Try location + visitor specific, then location + non-visitor, then global fallback
  let rule = await PricingRule.findOne({
    locationId: locId,
    vehicleType,
    isVisitorRule: isVisitor,
    isActive: true
  });
  if (!rule && isVisitor) {
    rule = await PricingRule.findOne({
      locationId: locId,
      vehicleType,
      isVisitorRule: false,
      isActive: true
    });
  }
  if (!rule) {
    rule = await PricingRule.findOne({
      locationId: { $exists: false },
      vehicleType,
      isActive: true
    });
  }
  if (!rule) {
    rule = await PricingRule.findOne({
      locationId: null,
      vehicleType,
      isActive: true
    });
  }
  return rule;
}

function getDefaultHourlyPaise(vehicleType: VehicleType): number {
  switch (vehicleType) {
    case "TWO_WHEELER":
      return 2000; // Rs 20/hr
    case "FOUR_WHEELER":
      return 4000; // Rs 40/hr
    case "EV":
      return 5000; // Rs 50/hr
    case "COMMERCIAL":
      return 7000; // Rs 70/hr
    default:
      return 4000;
  }
}

export async function calculateBookingFee(params: {
  locationId: string | mongoose.Types.ObjectId;
  vehicleType: VehicleType;
  startTime: Date;
  endTime: Date;
  slotHourlyRatePaise?: number;
  couponCode?: string;
  isVisitor?: boolean;
}): Promise<FeeCalculationResult> {
  const rule = await findApplicablePricingRule(
    params.locationId,
    params.vehicleType,
    params.isVisitor ?? false
  );

  const rawMinutes = Math.max(
    1,
    Math.ceil((params.endTime.getTime() - params.startTime.getTime()) / 60000)
  );
  const freeMinutes = rule?.freeDurationMinutes ?? 0;
  const graceMinutes = rule?.gracePeriodMinutes ?? 15;
  const taxPercent = rule?.taxPercent ?? 18;
  const baseHourly =
    params.slotHourlyRatePaise ?? rule?.hourlyRatePaise ?? getDefaultHourlyPaise(params.vehicleType);

  let multiplier = 1;
  const localDateStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: env.APP_TIMEZONE
  }).format(params.startTime);

  if (rule?.holidays?.includes(localDateStr)) {
    multiplier = rule.holidayMultiplier;
  } else if (isWeekendInTimezone(params.startTime) && rule) {
    multiplier = rule.weekendMultiplier;
  }

  const effectiveHourly = Math.round(baseHourly * multiplier);
  const dailyCapPaise = rule?.maxDailyCapPaise ?? effectiveHourly * 10;

  let billableMinutes = Math.max(0, rawMinutes - freeMinutes);
  if (billableMinutes > 0 && rawMinutes <= freeMinutes + graceMinutes && freeMinutes > 0) {
    billableMinutes = 0;
  }

  const billableHours = billableMinutes === 0 ? 0 : Math.max(1, Math.ceil(billableMinutes / 60));

  // Cap per 24-hour day
  const days = Math.max(1, Math.ceil(billableHours / 24));
  const rawSubtotal = billableHours * effectiveHourly;
  const baseSubtotalPaise = Math.min(rawSubtotal, days * dailyCapPaise);

  let discountPaise = 0;
  let appliedCoupon: string | undefined;

  if (params.couponCode) {
    const coupon = await Coupon.findOne({
      code: params.couponCode.toUpperCase().trim(),
      isActive: true,
      validFrom: { $lte: new Date() },
      validUntil: { $gte: new Date() }
    });
    if (
      coupon &&
      coupon.usedCount < coupon.usageLimit &&
      baseSubtotalPaise >= coupon.minOrderPaise &&
      (coupon.applicableLocations.length === 0 ||
        coupon.applicableLocations.some((id) => id.toString() === String(params.locationId)))
    ) {
      if (coupon.discountType === "PERCENT") {
        discountPaise = Math.round((baseSubtotalPaise * coupon.discountValue) / 100);
        if (coupon.maxDiscountPaise) {
          discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
        }
      } else {
        discountPaise = coupon.discountValue;
      }
      discountPaise = Math.min(discountPaise, baseSubtotalPaise);
      appliedCoupon = coupon.code;
    }
  }

  const taxableAmount = Math.max(0, baseSubtotalPaise - discountPaise);
  const taxPaise = Math.round((taxableAmount * taxPercent) / 100);
  const totalPaise = taxableAmount + taxPaise;

  return {
    durationMinutes: rawMinutes,
    billableHours,
    hourlyRatePaise: effectiveHourly,
    baseSubtotalPaise,
    overtimePaise: 0,
    discountPaise,
    taxPaise,
    totalPaise,
    appliedRuleId: rule?._id,
    appliedRuleName: rule?.name ?? "Standard Parking Tariff",
    taxPercent,
    graceMinutes,
    freeMinutes,
    overtimeRatePaise: rule?.overtimeHourlyRatePaise ?? Math.round(effectiveHourly * 1.5),
    dailyCapPaise,
    couponCode: appliedCoupon
  };
}

export function calculateSessionCheckoutFee(params: {
  entryTime: Date;
  exitTime: Date;
  expectedExitTime?: Date;
  snapshot: {
    hourlyRatePaise: number;
    graceMinutes: number;
    freeMinutes: number;
    overtimeRatePaise: number;
    dailyCapPaise: number;
    taxPercent: number;
  };
  isSubscriptionCovered?: boolean;
  prepaidPaise?: number;
}) {
  const durationMinutes = Math.max(
    1,
    Math.ceil((params.exitTime.getTime() - params.entryTime.getTime()) / 60000)
  );

  if (params.isSubscriptionCovered) {
    return {
      durationMinutes,
      subtotalPaise: 0,
      overtimePaise: 0,
      taxPaise: 0,
      totalPaise: 0,
      amountDuePaise: 0
    };
  }

  const { hourlyRatePaise, graceMinutes, freeMinutes, overtimeRatePaise, dailyCapPaise, taxPercent } =
    params.snapshot;

  let regularMinutes = Math.max(0, durationMinutes - freeMinutes);
  let overtimeMinutes = 0;

  if (params.expectedExitTime && params.exitTime > params.expectedExitTime) {
    const excessMinutes = Math.ceil(
      (params.exitTime.getTime() - params.expectedExitTime.getTime()) / 60000
    );
    if (excessMinutes > graceMinutes) {
      overtimeMinutes = excessMinutes;
      regularMinutes = Math.max(0, regularMinutes - overtimeMinutes);
    }
  }

  const regularHours = regularMinutes === 0 ? 0 : Math.max(1, Math.ceil(regularMinutes / 60));
  const days = Math.max(1, Math.ceil(durationMinutes / (60 * 24)));
  const subtotalPaise = Math.min(regularHours * hourlyRatePaise, days * dailyCapPaise);

  const overtimeHours = overtimeMinutes === 0 ? 0 : Math.ceil(overtimeMinutes / 60);
  const overtimePaise = overtimeHours * overtimeRatePaise;

  const taxable = subtotalPaise + overtimePaise;
  const taxPaise = Math.round((taxable * taxPercent) / 100);
  const totalPaise = taxable + taxPaise;
  const amountDuePaise = Math.max(0, totalPaise - (params.prepaidPaise ?? 0));

  return {
    durationMinutes,
    subtotalPaise,
    overtimePaise,
    taxPaise,
    totalPaise,
    amountDuePaise
  };
}
