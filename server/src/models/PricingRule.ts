import mongoose, { Schema, Document } from "mongoose";
import { VehicleType } from "./ParkingSlot.js";

export interface IPricingRule extends Document {
  name: string;
  locationId?: mongoose.Types.ObjectId;
  vehicleType: VehicleType;
  isVisitorRule: boolean;
  hourlyRatePaise: number;
  dailyRatePaise: number;
  weeklyPassPaise: number;
  monthlyPassPaise: number;
  weekendMultiplier: number;
  holidayMultiplier: number;
  gracePeriodMinutes: number;
  freeDurationMinutes: number;
  overtimeHourlyRatePaise: number;
  lostPassChargePaise: number;
  maxDailyCapPaise: number;
  taxPercent: number;
  holidays: string[]; // YYYY-MM-DD in local timezone
  isActive: boolean;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const pricingRuleSchema = new Schema<IPricingRule>(
  {
    name: { type: String, required: true, trim: true },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation" },
    vehicleType: {
      type: String,
      enum: ["TWO_WHEELER", "FOUR_WHEELER", "EV", "COMMERCIAL"],
      required: true
    },
    isVisitorRule: { type: Boolean, default: false },
    hourlyRatePaise: { type: Number, required: true, min: 0 },
    dailyRatePaise: { type: Number, required: true, min: 0 },
    weeklyPassPaise: { type: Number, required: true, min: 0 },
    monthlyPassPaise: { type: Number, required: true, min: 0 },
    weekendMultiplier: { type: Number, default: 1.0, min: 0.5, max: 5 },
    holidayMultiplier: { type: Number, default: 1.25, min: 0.5, max: 5 },
    gracePeriodMinutes: { type: Number, default: 15, min: 0 },
    freeDurationMinutes: { type: Number, default: 0, min: 0 },
    overtimeHourlyRatePaise: { type: Number, default: 5000, min: 0 },
    lostPassChargePaise: { type: Number, default: 20000, min: 0 },
    maxDailyCapPaise: { type: Number, default: 50000, min: 0 },
    taxPercent: { type: Number, default: 18, min: 0, max: 50 },
    holidays: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "pricing_rules" }
);

pricingRuleSchema.index({ locationId: 1, vehicleType: 1, isVisitorRule: 1, isActive: 1 });

export const PricingRule = mongoose.model<IPricingRule>("PricingRule", pricingRuleSchema);
