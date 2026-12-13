import mongoose, { Schema, Document } from "mongoose";

export interface IInvoice extends Document {
  invoiceNumber: string;
  paymentId: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId;
  locationId?: mongoose.Types.ObjectId;
  customerName: string;
  customerEmail?: string;
  lineItems: Array<{
    description: string;
    quantity: number;
    unitPricePaise: number;
    amountPaise: number;
  }>;
  subtotalPaise: number;
  discountPaise: number;
  taxPaise: number;
  totalPaise: number;
  issuedAt: Date;
  status: "ISSUED" | "REFUNDED" | "VOID";
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const invoiceSchema = new Schema<IInvoice>(
  {
    invoiceNumber: { type: String, required: true, uppercase: true, trim: true },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation" },
    customerName: { type: String, required: true, trim: true },
    customerEmail: { type: String, trim: true },
    lineItems: [
      {
        description: { type: String, required: true },
        quantity: { type: Number, required: true, default: 1 },
        unitPricePaise: { type: Number, required: true },
        amountPaise: { type: Number, required: true }
      }
    ],
    subtotalPaise: { type: Number, required: true, min: 0 },
    discountPaise: { type: Number, default: 0, min: 0 },
    taxPaise: { type: Number, default: 0, min: 0 },
    totalPaise: { type: Number, required: true, min: 0 },
    issuedAt: { type: Date, default: Date.now },
    status: { type: String, enum: ["ISSUED", "REFUNDED", "VOID"], default: "ISSUED" },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "invoices" }
);

invoiceSchema.index({ invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ paymentId: 1 }, { unique: true });
invoiceSchema.index({ userId: 1, issuedAt: -1 });

export const Invoice = mongoose.model<IInvoice>("Invoice", invoiceSchema);
