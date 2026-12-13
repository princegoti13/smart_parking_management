import mongoose, { Schema, Document } from "mongoose";

export interface ICoupon extends Document {
  code: string;
  description: string;
  discountType: "PERCENT" | "FLAT_PAISE";
  discountValue: number;
  maxDiscountPaise?: number;
  minOrderPaise: number;
  validFrom: Date;
  validUntil: Date;
  usageLimit: number;
  usedCount: number;
  applicableLocations: mongoose.Types.ObjectId[];
  isActive: boolean;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const couponSchema = new Schema<ICoupon>(
  {
    code: { type: String, required: true, uppercase: true, trim: true },
    description: { type: String, required: true, trim: true },
    discountType: { type: String, enum: ["PERCENT", "FLAT_PAISE"], required: true },
    discountValue: { type: Number, required: true, min: 1 },
    maxDiscountPaise: { type: Number, min: 0 },
    minOrderPaise: { type: Number, default: 0, min: 0 },
    validFrom: { type: Date, required: true },
    validUntil: { type: Date, required: true },
    usageLimit: { type: Number, default: 100, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    applicableLocations: [{ type: Schema.Types.ObjectId, ref: "ParkingLocation" }],
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "coupons" }
);

couponSchema.index({ code: 1 }, { unique: true });
couponSchema.index({ isActive: 1, validUntil: 1 });

export const Coupon = mongoose.model<ICoupon>("Coupon", couponSchema);
