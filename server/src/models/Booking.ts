import mongoose, { Schema, Document } from "mongoose";
import { normalizePlateNumber } from "../utils/plate.js";
import { VehicleType } from "./ParkingSlot.js";

export type BookingStatus =
  | "PENDING"
  | "CONFIRMED"
  | "CHECKED_IN"
  | "COMPLETED"
  | "CANCELLED"
  | "EXPIRED"
  | "NO_SHOW";

export interface IPricingSnapshot {
  baseRatePaise: number;
  hourlyRatePaise: number;
  taxPercent: number;
  discountPaise: number;
  couponCode?: string;
  estimatedSubtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  appliedRuleId?: mongoose.Types.ObjectId;
  appliedRuleName?: string;
}

export interface IBooking extends Document {
  bookingCode: string;
  userId: mongoose.Types.ObjectId;
  locationId: mongoose.Types.ObjectId;
  slotId: mongoose.Types.ObjectId;
  vehicleId?: mongoose.Types.ObjectId;
  registrationNumber: string;
  vehicleType: VehicleType;
  startTime: Date;
  endTime: Date;
  status: BookingStatus;
  requiresApproval: boolean;
  approvedBy?: mongoose.Types.ObjectId;
  approvedAt?: Date;
  cancellationReason?: string;
  cancelledBy?: mongoose.Types.ObjectId;
  cancelledAt?: Date;
  refundStatus: "NONE" | "PENDING" | "REFUNDED" | "FAILED";
  pricingSnapshot: IPricingSnapshot;
  paymentId?: mongoose.Types.ObjectId;
  paymentStatus: "UNPAID" | "PAID" | "REFUNDED";
  qrPassId?: mongoose.Types.ObjectId;
  isManualBooking: boolean;
  notes?: string;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const bookingSchema = new Schema<IBooking>(
  {
    bookingCode: { type: String, required: true, uppercase: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation", required: true },
    slotId: { type: Schema.Types.ObjectId, ref: "ParkingSlot", required: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle" },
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
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    status: {
      type: String,
      enum: ["PENDING", "CONFIRMED", "CHECKED_IN", "COMPLETED", "CANCELLED", "EXPIRED", "NO_SHOW"],
      default: "CONFIRMED",
      required: true
    },
    requiresApproval: { type: Boolean, default: false },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    approvedAt: { type: Date },
    cancellationReason: { type: String, trim: true },
    cancelledBy: { type: Schema.Types.ObjectId, ref: "User" },
    cancelledAt: { type: Date },
    refundStatus: {
      type: String,
      enum: ["NONE", "PENDING", "REFUNDED", "FAILED"],
      default: "NONE"
    },
    pricingSnapshot: {
      baseRatePaise: { type: Number, required: true, default: 0 },
      hourlyRatePaise: { type: Number, required: true, default: 0 },
      taxPercent: { type: Number, required: true, default: 18 },
      discountPaise: { type: Number, required: true, default: 0 },
      couponCode: { type: String },
      estimatedSubtotalPaise: { type: Number, required: true, default: 0 },
      taxPaise: { type: Number, required: true, default: 0 },
      totalPaise: { type: Number, required: true, default: 0 },
      appliedRuleId: { type: Schema.Types.ObjectId, ref: "PricingRule" },
      appliedRuleName: { type: String }
    },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment" },
    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PAID", "REFUNDED"],
      default: "UNPAID"
    },
    qrPassId: { type: Schema.Types.ObjectId, ref: "ParkingPass" },
    isManualBooking: { type: Boolean, default: false },
    notes: { type: String, trim: true },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "bookings" }
);

bookingSchema.index({ bookingCode: 1 }, { unique: true });
bookingSchema.index({ userId: 1, startTime: -1 });
bookingSchema.index({ locationId: 1, startTime: 1, endTime: 1 });
bookingSchema.index({ slotId: 1, status: 1, startTime: 1, endTime: 1 });
bookingSchema.index({ registrationNumber: 1, status: 1 });

export const Booking = mongoose.model<IBooking>("Booking", bookingSchema);
