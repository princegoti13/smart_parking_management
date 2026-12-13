import crypto from "crypto";
import QRCode from "qrcode";
import mongoose from "mongoose";
import { ParkingPass, PassType, IParkingPass } from "../models/ParkingPass.js";
import { env } from "../config/env.js";

function signPassPayload(passCode: string, nonce: string): string {
  return crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update(`${passCode}:${nonce}`)
    .digest("hex")
    .slice(0, 24);
}

export async function generateParkingPass(params: {
  passType: PassType;
  locationId: string | mongoose.Types.ObjectId;
  slotId?: string | mongoose.Types.ObjectId;
  userId?: string | mongoose.Types.ObjectId;
  bookingId?: string | mongoose.Types.ObjectId;
  sessionId?: string | mongoose.Types.ObjectId;
  visitorId?: string | mongoose.Types.ObjectId;
  subscriptionId?: string | mongoose.Types.ObjectId;
  registrationNumber: string;
  validFrom?: Date;
  expiresAt: Date;
  isDemoData?: boolean;
}): Promise<IParkingPass> {
  const randomSuffix = crypto.randomBytes(4).toString("hex").toUpperCase();
  const passCode = `PKP-${Date.now().toString(36).toUpperCase()}-${randomSuffix}`;
  const nonce = crypto.randomBytes(12).toString("hex");
  const signature = signPassPayload(passCode, nonce);
  const verificationToken = `${passCode}.${nonce}.${signature}`;

  // QR contains only opaque verification token & passCode — no PII
  const qrPayload = JSON.stringify({
    v: 1,
    code: passCode,
    token: verificationToken
  });

  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 280
  });

  const pass = await ParkingPass.create({
    passCode,
    passType: params.passType,
    verificationToken,
    locationId: params.locationId,
    slotId: params.slotId,
    userId: params.userId,
    bookingId: params.bookingId,
    sessionId: params.sessionId,
    visitorId: params.visitorId,
    subscriptionId: params.subscriptionId,
    registrationNumber: params.registrationNumber,
    validFrom: params.validFrom ?? new Date(),
    expiresAt: params.expiresAt,
    status: "ACTIVE",
    qrDataUrl,
    isDemoData: params.isDemoData ?? false
  });

  return pass;
}

export async function verifyQrPassToken(rawInput: string) {
  let token = rawInput.trim();
  let code = "";

  if (token.startsWith("{")) {
    try {
      const parsed = JSON.parse(token);
      token = parsed.token || "";
      code = parsed.code || "";
    } catch {
      return { valid: false, reason: "INVALID_QR_FORMAT", pass: null };
    }
  }

  const pass = await ParkingPass.findOne(
    token ? { $or: [{ verificationToken: token }, { passCode: token }] } : { passCode: code }
  )
    .populate("locationId", "name code address")
    .populate("slotId", "slotNumber category floorId zoneId")
    .populate("bookingId", "bookingCode status startTime endTime")
    .populate("sessionId", "ticketNumber status entryTime expectedExitTime")
    .populate("visitorId", "visitorName visitingFlatOrOffice approvalStatus");

  if (!pass) {
    return { valid: false, reason: "PASS_NOT_FOUND", pass: null };
  }

  // Verify HMAC integrity if token contains 3 parts
  const parts = pass.verificationToken.split(".");
  if (parts.length === 3) {
    const expectedSig = signPassPayload(parts[0], parts[1]);
    if (parts[2] !== expectedSig) {
      return { valid: false, reason: "TAMPERED_TOKEN", pass };
    }
  }

  if (pass.status === "REVOKED") {
    return { valid: false, reason: "PASS_REVOKED", pass };
  }
  if (pass.status === "USED") {
    return { valid: false, reason: "PASS_ALREADY_USED", pass };
  }
  if (pass.status === "EXPIRED" || pass.expiresAt < new Date()) {
    if (pass.status !== "EXPIRED") {
      pass.status = "EXPIRED";
      await pass.save();
    }
    return { valid: false, reason: "PASS_EXPIRED", pass };
  }

  return { valid: true, reason: "VALID", pass };
}
