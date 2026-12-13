import mongoose, { Schema, Document } from "mongoose";
import { normalizePlateNumber } from "../utils/plate.js";
import { VehicleType } from "./ParkingSlot.js";

export type SubscriptionPlan = "DAILY" | "WEEKLY" | "MONTHLY" | "RESIDENT_PERMANENT";
export type SubscriptionStatus = "ACTIVE" | "EXPIRED" | "CANCELLED" | "PENDING_PAYMENT";

export interface ISubscription extends Document {
  subscriptionCode: string;
  userId: mongoose.Types.ObjectId;
  locationId: mongoose.Types.ObjectId;
  vehicleId: mongoose.Types.ObjectId;
  registrationNumber: string;
  vehicleType: VehicleType;
  assignedSlotId?: mongoose.Types.ObjectId;
  planType: SubscriptionPlan;
  amountPaise: number;
  startDate: Date;
  endDate: Date;
  status: SubscriptionStatus;
  autoRenew: boolean;
  paymentId?: mongoose.Types.ObjectId;
  reminderSent: boolean;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionSchema = new Schema<ISubscription>(
  {
    subscriptionCode: { type: String, required: true, uppercase: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation", required: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle", required: true },
    registrationNumber: {
      type: String,
      required: true,
      set: (v: string) => normalizePlateNumber(v)
    },
    vehicleType: {
      type: String,
      enum: ["TWO_WHEELER", "FOUR_WHEELER", "EV", "COMMERCIAL"],
      required: true
    },
    assignedSlotId: { type: Schema.Types.ObjectId, ref: "ParkingSlot" },
    planType: {
      type: String,
      enum: ["DAILY", "WEEKLY", "MONTHLY", "RESIDENT_PERMANENT"],
      required: true
    },
    amountPaise: { type: Number, required: true, min: 0 },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ["ACTIVE", "EXPIRED", "CANCELLED", "PENDING_PAYMENT"],
      default: "ACTIVE"
    },
    autoRenew: { type: Boolean, default: false },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment" },
    reminderSent: { type: Boolean, default: false },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "subscriptions" }
);

subscriptionSchema.index({ subscriptionCode: 1 }, { unique: true });
subscriptionSchema.index({ userId: 1, status: 1 });
subscriptionSchema.index({ registrationNumber: 1, locationId: 1, status: 1 });
subscriptionSchema.index({ endDate: 1 });

export const Subscription = mongoose.model<ISubscription>("Subscription", subscriptionSchema);
