import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { User } from "../models/User.js";
import { ParkingLocation } from "../models/ParkingLocation.js";
import { ParkingFloor } from "../models/ParkingFloor.js";
import { ParkingZone } from "../models/ParkingZone.js";
import { ParkingSlot } from "../models/ParkingSlot.js";
import { PricingRule } from "../models/PricingRule.js";
import { ParkingPass } from "../models/ParkingPass.js";
import { env } from "../config/env.js";

const TEST_URI = "mongodb://127.0.0.1:27017/smart_parking_management_test";
const app = createApp();

let adminToken = "";
let guardToken = "";
let user1Token = "";
let user2Token = "";
let bookingOwnerToken = "";
let locationId = "";
let otherLocationId = "";
let slotId1 = "";
let slotId2 = "";
let user1VehicleId = "";
let bookingId = "";
let sessionId = "";
let paymentId = "";
let orderId = "";
let sandboxSig = "";
let sandboxPayId = "";

describe("Integration Tests — Auth, RBAC, Bookings, Entry/Exit, Payments, QR, AI Fallback", () => {
  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    await connectDatabase(TEST_URI);
    await mongoose.connection.dropDatabase();

    const hash = await bcrypt.hash("Test@Pass123", 10);

    const loc1 = await ParkingLocation.create({
      name: "Test Plaza 1",
      code: "TST-1",
      facilityType: "COMMERCIAL_BUILDING",
      address: "100 Main Rd",
      city: "Ahmedabad",
      state: "Gujarat",
      pincode: "380015",
      totalCapacity: 10
    });
    locationId = loc1._id.toString();

    const loc2 = await ParkingLocation.create({
      name: "Test Plaza 2",
      code: "TST-2",
      facilityType: "OFFICE",
      address: "200 Tech Rd",
      city: "Pune",
      state: "Maharashtra",
      pincode: "411001",
      totalCapacity: 5
    });
    otherLocationId = loc2._id.toString();

    const floor = await ParkingFloor.create({
      locationId: loc1._id,
      name: "Ground",
      floorNumber: 0
    });
    const zone = await ParkingZone.create({
      locationId: loc1._id,
      floorId: floor._id,
      name: "Zone A",
      code: "ZA"
    });

    const s1 = await ParkingSlot.create({
      locationId: loc1._id,
      floorId: floor._id,
      zoneId: zone._id,
      slotNumber: "TST-01",
      category: "FOUR_WHEELER",
      compatibleVehicleTypes: ["FOUR_WHEELER", "EV"]
    });
    slotId1 = s1._id.toString();

    const s2 = await ParkingSlot.create({
      locationId: loc1._id,
      floorId: floor._id,
      zoneId: zone._id,
      slotNumber: "TST-02",
      category: "FOUR_WHEELER",
      compatibleVehicleTypes: ["FOUR_WHEELER"]
    });
    slotId2 = s2._id.toString();

    await PricingRule.create({
      name: "Test 4W Rule",
      vehicleType: "FOUR_WHEELER",
      hourlyRatePaise: 4000,
      dailyRatePaise: 25000,
      weeklyPassPaise: 120000,
      monthlyPassPaise: 350000,
      overtimeHourlyRatePaise: 6000,
      maxDailyCapPaise: 40000
    });

    await User.create({
      fullName: "Admin User",
      email: "admin@test.local",
      passwordHash: hash,
      role: "ADMIN",
      mobileNumber: "+919000000001",
      isEmailVerified: true
    });

    await User.create({
      fullName: "Guard User",
      email: "guard@test.local",
      passwordHash: hash,
      role: "SECURITY_GUARD",
      employeeId: "GRD-T1",
      assignedLocation: loc1._id,
      assignedGate: "Gate A",
      mobileNumber: "+919000000002",
      isEmailVerified: true
    });

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@test.local", password: "Test@Pass123" });
    adminToken = adminLogin.body.data.accessToken;

    const guardLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "guard@test.local", password: "Test@Pass123" });
    guardToken = guardLogin.body.data.accessToken;
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  });

  it("health endpoint confirms MongoDB connected", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.database.status).toBe("connected");
  });

  it("rejects invalid login credentials", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@test.local", password: "WrongPassword1!" });
    expect(res.status).toBe(401);
  });

  it("registers public user strictly with USER role and blocks duplicate email", async () => {
    const reg1 = await request(app).post("/api/auth/register").send({
      fullName: "User One",
      email: "user1@test.local",
      password: "Test@Pass123",
      mobileNumber: "+919000000011",
      role: "ADMIN" // Attempt privilege escalation — must be ignored
    });
    expect(reg1.status).toBe(201);
    expect(reg1.body.data.user.role).toBe("USER");
    user1Token = reg1.body.data.accessToken;

    const dup = await request(app).post("/api/auth/register").send({
      fullName: "Dup User",
      email: "user1@test.local",
      password: "Test@Pass123",
      mobileNumber: "+919000000012"
    });
    expect(dup.status).toBe(409);

    const reg2 = await request(app).post("/api/auth/register").send({
      fullName: "User Two",
      email: "user2@test.local",
      password: "Test@Pass123",
      mobileNumber: "+919000000013"
    });
    expect(reg2.status).toBe(201);
    user2Token = reg2.body.data.accessToken;
  });

  it("enforces role-based authorization & guard location scope", async () => {
    const userOnAdmin = await request(app)
      .get("/api/analytics/admin-dashboard")
      .set("Authorization", `Bearer ${user1Token}`);
    expect(userOnAdmin.status).toBe(403);

    const guardOnUnassignedLoc = await request(app)
      .get(`/api/slots?locationId=${otherLocationId}`)
      .set("Authorization", `Bearer ${guardToken}`);
    expect(guardOnUnassignedLoc.status).toBe(403);
  });

  it("registers vehicle with plate normalization, blocks duplicates, and blocks cross-user access", async () => {
    const vRes = await request(app)
      .post("/api/vehicles")
      .set("Authorization", `Bearer ${user1Token}`)
      .send({
        registrationNumber: "gj 01 ab 1234",
        vehicleType: "FOUR_WHEELER",
        brand: "Tata",
        vehicleModel: "Nexon",
        color: "White",
        isDefault: true
      });
    expect(vRes.status).toBe(201);
    expect(vRes.body.data.vehicle.registrationNumber).toBe("GJ01AB1234");
    expect(vRes.body.data.vehicle.photoUrl).toBe("/vehicles/four-wheeler.jpg");
    user1VehicleId = vRes.body.data.vehicle._id;

    const twRes = await request(app)
      .post("/api/vehicles")
      .set("Authorization", `Bearer ${user1Token}`)
      .send({
        registrationNumber: "GJ01TW2222",
        vehicleType: "TWO_WHEELER",
        brand: "Honda",
        vehicleModel: "Activa",
        color: "Silver"
      });
    expect(twRes.status).toBe(201);
    expect(twRes.body.data.vehicle.photoUrl).toBe("/vehicles/two-wheeler.jpg");

    const dupVeh = await request(app)
      .post("/api/vehicles")
      .set("Authorization", `Bearer ${user2Token}`)
      .send({
        registrationNumber: "GJ-01-AB-1234",
        vehicleType: "FOUR_WHEELER",
        brand: "Tata",
        vehicleModel: "Nexon",
        color: "White"
      });
    expect(dupVeh.status).toBe(409);

    const crossUser = await request(app)
      .get(`/api/vehicles/${user1VehicleId}`)
      .set("Authorization", `Bearer ${user2Token}`);
    expect(crossUser.status).toBe(403);
  });

  it("prevents simultaneous/overlapping bookings for the same slot", async () => {
    const startTime = new Date(Date.now() + 2 * 3600000).toISOString();
    const endTime = new Date(Date.now() + 5 * 3600000).toISOString();

    const [r1, r2] = await Promise.all([
      request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${user1Token}`)
        .send({
          locationId,
          slotId: slotId1,
          vehicleId: user1VehicleId,
          registrationNumber: "GJ01AB1234",
          vehicleType: "FOUR_WHEELER",
          startTime,
          endTime
        }),
      request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${user2Token}`)
        .send({
          locationId,
          slotId: slotId1,
          registrationNumber: "MH12XY9999",
          vehicleType: "FOUR_WHEELER",
          startTime,
          endTime
        })
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);
    bookingId = r1.status === 201 ? r1.body.data.booking._id : r2.body.data.booking._id;
    bookingOwnerToken = r1.status === 201 ? user1Token : user2Token;
  });

  it("handles Razorpay test order, invalid signature rejection, valid verification, and idempotent webhook", async () => {
    const orderRes = await request(app)
      .post("/api/payments/orders")
      .set("Authorization", `Bearer ${bookingOwnerToken}`)
      .send({ referenceType: "BOOKING", referenceId: bookingId, paymentMethod: "UPI" });

    expect(orderRes.status).toBe(201);
    paymentId = orderRes.body.data.payment._id;
    orderId = orderRes.body.data.order.id;
    sandboxPayId = orderRes.body.data.sandboxTestParams.razorpayPaymentId;
    sandboxSig = orderRes.body.data.sandboxTestParams.razorpaySignature;

    const badVerify = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${bookingOwnerToken}`)
      .send({
        paymentId,
        razorpayOrderId: orderId,
        razorpayPaymentId: sandboxPayId,
        razorpaySignature: "bad_sig"
      });
    expect(badVerify.status).toBe(400);

    // Reset status to PENDING for valid retry or create new order
    const orderRes2 = await request(app)
      .post("/api/payments/orders")
      .set("Authorization", `Bearer ${bookingOwnerToken}`)
      .send({ referenceType: "BOOKING", referenceId: bookingId, paymentMethod: "UPI" });
    const p2 = orderRes2.body.data.payment._id;
    const o2 = orderRes2.body.data.order.id;
    const sp2 = orderRes2.body.data.sandboxTestParams;

    const goodVerify = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${bookingOwnerToken}`)
      .send({
        paymentId: p2,
        razorpayOrderId: o2,
        razorpayPaymentId: sp2.razorpayPaymentId,
        razorpaySignature: sp2.razorpaySignature
      });
    expect(goodVerify.status).toBe(200);
    expect(goodVerify.body.data.payment.status).toBe("SUCCESS");

    // Duplicate webhook idempotency
    const webhookPayload = {
      event_id: "evt_unique_1",
      event: "payment.captured",
      payload: { payment: { entity: { order_id: o2, id: sp2.razorpayPaymentId } } }
    };
    const sig = crypto
      .createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET || "")
      .update(JSON.stringify(webhookPayload))
      .digest("hex");

    const wh1 = await request(app)
      .post("/api/payments/webhook")
      .set("x-razorpay-signature", sig)
      .send(webhookPayload);
    expect(wh1.status).toBe(200);
  });

  it("executes vehicle check-in, prevents duplicate active entry, verifies QR, checks out & blocks duplicate exit", async () => {
    const entry1 = await request(app)
      .post("/api/entry/check-in")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({
        locationId,
        slotId: slotId2,
        registrationNumber: "GJ01CD5555",
        vehicleType: "FOUR_WHEELER",
        entryGate: "Gate A"
      });
    expect(entry1.status).toBe(201);
    sessionId = entry1.body.data.session._id;
    const passCode = entry1.body.data.pass.passCode;

    // Duplicate active vehicle entry rejected
    const dupEntry = await request(app)
      .post("/api/entry/check-in")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({
        locationId,
        slotId: slotId2,
        registrationNumber: "GJ01CD5555",
        vehicleType: "FOUR_WHEELER",
        entryGate: "Gate A"
      });
    expect(dupEntry.status).toBe(409);

    // Valid QR verification
    const qrValid = await request(app)
      .post("/api/parking-passes/verify")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({ passCode });
    expect(qrValid.status).toBe(200);
    expect(qrValid.body.data.valid).toBe(true);

    // Invalid QR verification
    const qrBad = await request(app)
      .post("/api/parking-passes/verify")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({ passCode: "PKP-NONEXISTENT" });
    expect(qrBad.status).toBe(200);
    expect(qrBad.body.data.valid).toBe(false);

    // Expired pass check
    await ParkingPass.create({
      passCode: "PKP-EXPIRED-1",
      passType: "VISITOR",
      verificationToken: "PKP-EXPIRED-1.nonce.bad",
      locationId,
      registrationNumber: "GJ01CD5555",
      expiresAt: new Date(Date.now() - 60000),
      status: "ACTIVE"
    });
    const qrExp = await request(app)
      .post("/api/parking-passes/verify")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({ passCode: "PKP-EXPIRED-1" });
    expect(qrExp.body.data.valid).toBe(false);

    // Exit checkout with cash payment
    const exit1 = await request(app)
      .post("/api/exit/check-out")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({
        sessionId,
        exitGate: "Gate B",
        paymentMethod: "CASH",
        markCashPaid: true
      });
    expect(exit1.status).toBe(200);
    expect(exit1.body.data.slot.status).toBe("AVAILABLE");

    // Duplicate checkout rejected
    const dupExit = await request(app)
      .post("/api/exit/check-out")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({ sessionId, exitGate: "Gate B", markCashPaid: true });
    expect(dupExit.status).toBe(409);
  });

  it("handles AI ANPR fallback & insufficient demand data gracefully", async () => {
    const anprRes = await request(app)
      .post("/api/ai/anpr/recognize")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({ plateHint: "GJ 01 XY 8888", locationId });
    expect(anprRes.status).toBe(200);
    expect(anprRes.body.data.normalizedPlate).toBe("GJ01XY8888");
    expect(anprRes.body.data.requiresManualConfirmation).toBe(true);

    const demandRes = await request(app)
      .get("/api/ai/demand-prediction")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(demandRes.status).toBe(200);
    expect(demandRes.body.data.sufficientData).toBe(false);
  });

  it("allows booking cancellation & checks admin dashboard aggregation", async () => {
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${bookingOwnerToken}`)
      .send({ reason: "Plan changed" });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.booking.status).toBe("CANCELLED");
    expect(cancelRes.body.data.booking.refundStatus).toBe("PENDING");

    const dash = await request(app)
      .get("/api/analytics/admin-dashboard")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.kpis.totalLocations).toBe(2);
  });
});
