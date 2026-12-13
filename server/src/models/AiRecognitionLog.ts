import mongoose, { Schema, Document } from "mongoose";
import { normalizePlateNumber } from "../utils/plate.js";

export interface IAiRecognitionLog extends Document {
  guardId?: mongoose.Types.ObjectId;
  locationId?: mongoose.Types.ObjectId;
  imageUrl?: string;
  rawText: string;
  normalizedPlate: string;
  confidence: number;
  matchedVehicleId?: mongoose.Types.ObjectId;
  matchedBookingId?: mongoose.Types.ObjectId;
  wasConfirmedByGuard: boolean;
  correctedPlate?: string;
  engineUsed: "FASTAPI_OPENCV_OCR" | "NODE_FALLBACK" | "MANUAL";
  processingTimeMs: number;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const aiRecognitionLogSchema = new Schema<IAiRecognitionLog>(
  {
    guardId: { type: Schema.Types.ObjectId, ref: "User" },
    locationId: { type: Schema.Types.ObjectId, ref: "ParkingLocation" },
    imageUrl: { type: String },
    rawText: { type: String, default: "" },
    normalizedPlate: {
      type: String,
      default: "",
      set: (v: string) => normalizePlateNumber(v)
    },
    confidence: { type: Number, default: 0, min: 0, max: 1 },
    matchedVehicleId: { type: Schema.Types.ObjectId, ref: "Vehicle" },
    matchedBookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    wasConfirmedByGuard: { type: Boolean, default: false },
    correctedPlate: { type: String },
    engineUsed: {
      type: String,
      enum: ["FASTAPI_OPENCV_OCR", "NODE_FALLBACK", "MANUAL"],
      default: "FASTAPI_OPENCV_OCR"
    },
    processingTimeMs: { type: Number, default: 0 },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true, collection: "ai_recognition_logs" }
);

aiRecognitionLogSchema.index({ createdAt: -1 });
aiRecognitionLogSchema.index({ normalizedPlate: 1 });

export const AiRecognitionLog = mongoose.model<IAiRecognitionLog>(
  "AiRecognitionLog",
  aiRecognitionLogSchema
);
