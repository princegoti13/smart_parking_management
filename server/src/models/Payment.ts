import mongoose, { Schema, Document } from "mongoose";

export type PaymentMethod = "UPI" | "DEBIT_CARD" | "CREDIT_CARD" | "NET_BANKING" | "CASH";
export type PaymentStatus = "PENDING" | "SUCCESS" | "FAILED" | "REFUNDED" | "PARTIALLY_REFUNDED";
export type PaymentReferenceType = "BOOKING" | "SESSION" | "SUBSCRIPTION";

export interface IPayment extends Document {
  transactionId: string;
  userId?: mongoose.Types.ObjectId;
  locationId?: mongoose.Types.ObjectId;
  referenceType: PaymentReferenceType;
  bookingId?: mongoose.Types.ObjectId;
  sessionId?: mongoose.Types.ObjectId;
  subscriptionId?: mongoose.Types.ObjectId;
  amountPaise: number;
  taxPaise: number;
  discountPaise: number;
  totalAmountPaise: number;
  refundedAmountPaise: number;
  currency: string;
  paymentMethod: PaymentMethod;
  provider: "RAZORPAY" | "CASH" | "INTERNAL";
  status: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  webhookEventIds: string[];
  collectedByGuardId?: mongoose.Types.ObjectId;
  failureReason?: string;
  refundReason?: string;
  paidAt?: Date;
  refundedAt?: Date;
  invoiceId?: mongoose.Types.ObjectId;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    transactionId: { type: String, required: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation" },
    referenceType: {
      type: String,
      enum: ["BOOKING", "SESSION", "SUBSCRIPTION"],
      required: true
    },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    sessionId: { type: Schema.Types.ObjectId, ref: "ParkingSession" },
    subscriptionId: { type: Schema.Types.ObjectId, ref: "Subscription" },
    amountPaise: { type: Number, required: true, min: 0 },
    taxPaise: { type: Number, required: true, default: 0, min: 0 },
    discountPaise: { type: Number, required: true, default: 0, min: 0 },
    totalAmountPaise: { type: Number, required: true, min: 0 },
    refundedAmountPaise: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: "INR" },
    paymentMethod: {
      type: String,
      enum: ["UPI", "DEBIT_CARD", "CREDIT_CARD", "NET_BANKING", "CASH"],
      required: true
    },
    provider: {
      type: String,
      enum: ["RAZORPAY", "CASH", "INTERNAL"],
      required: true
    },
    status: {
      type: String,
      enum: ["PENDING", "SUCCESS", "FAILED", "REFUNDED", "PARTIALLY_REFUNDED"],
      default: "PENDING"
    },
    razorpayOrderId: { type: String },
    razorpayPaymentId: { type: String },
    razorpaySignature: { type: String },
    webhookEventIds: { type: [String], default: [] },
    collectedByGuardId: { type: Schema.Types.ObjectId, ref: "User" },
    failureReason: { type: String },
    refundReason: { type: String },
    paidAt: { type: Date },
    refundedAt: { type: Date },
    invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice" },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "payments" }
);

paymentSchema.index({ transactionId: 1 }, { unique: true });
paymentSchema.index(
  { razorpayOrderId: 1 },
  { unique: true, partialFilterExpression: { razorpayOrderId: { $type: "string" } } }
);
paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ locationId: 1, status: 1, paidAt: -1 });
paymentSchema.index({ sessionId: 1, status: 1 });
paymentSchema.index({ bookingId: 1, status: 1 });

export const Payment = mongoose.model<IPayment>("Payment", paymentSchema);
