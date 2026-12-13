import bcrypt from "bcryptjs";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { ParkingLocation } from "../models/ParkingLocation.js";
import { ParkingFloor } from "../models/ParkingFloor.js";
import { ParkingZone } from "../models/ParkingZone.js";
import { ParkingSlot, SlotCategory, VehicleType } from "../models/ParkingSlot.js";
import { Vehicle } from "../models/Vehicle.js";
import { PricingRule } from "../models/PricingRule.js";
import { Coupon } from "../models/Coupon.js";
import { Booking } from "../models/Booking.js";
import { ParkingSession } from "../models/ParkingSession.js";
import { Payment } from "../models/Payment.js";
import { Subscription } from "../models/Subscription.js";
import { Complaint } from "../models/Complaint.js";
import { Notification } from "../models/Notification.js";
import { GuardShift } from "../models/GuardShift.js";
import { SystemSetting } from "../models/SystemSetting.js";
import { generateParkingPass } from "../services/qrPassService.js";
import { createInvoiceForPayment } from "../services/invoiceService.js";
import { getDefaultVehiclePhotoUrl } from "../utils/vehicleMedia.js";

export async function runSeed() {
  await connectDatabase();

  const existingAdmin = await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
  if (existingAdmin && (await ParkingSlot.countDocuments({ isDemoData: true })) >= 100) {
    console.log("[Seed] Demo data already present. Skipping duplicate seed.");
    return;
  }

  console.log("[Seed] Initializing idempotent demo dataset...");

  const adminPassword = env.ADMIN_PASSWORD || "Admin@ParkSmart2026";
  const guardPassword = process.env.DEMO_GUARD_PASSWORD || "Guard@ParkSmart2026";
  const userPassword = process.env.DEMO_USER_PASSWORD || "User@ParkSmart2026";

  const [adminHash, guardHash, userHash] = await Promise.all([
    bcrypt.hash(adminPassword, 10),
    bcrypt.hash(guardPassword, 10),
    bcrypt.hash(userPassword, 10)
  ]);

  await SystemSetting.findOneAndUpdate(
    { key: "GLOBAL" },
    { $setOnInsert: { key: "GLOBAL", timezone: env.APP_TIMEZONE, currency: "INR" } },
    { upsert: true }
  );

  // 1. Admin Account
  const admin = await User.findOneAndUpdate(
    { email: env.ADMIN_EMAIL.toLowerCase() },
    {
      $setOnInsert: {
        fullName: "System Administrator (Demo)",
        email: env.ADMIN_EMAIL.toLowerCase(),
        passwordHash: adminHash,
        role: "ADMIN",
        mobileNumber: "+919876500001",
        accountStatus: "ACTIVE",
        isEmailVerified: true,
        isDemoData: true
      }
    },
    { upsert: true, new: true }
  );

  // 2. 3 Parking Locations
  const locationDefs = [
    {
      name: "Skyline Residency & Commercial Plaza",
      code: "LOC-SKY",
      facilityType: "RESIDENTIAL_SOCIETY" as const,
      address: "100 Feet Ring Road, Satellite",
      city: "Ahmedabad",
      state: "Gujarat",
      pincode: "380015",
      totalCapacity: 40,
      entryGates: ["Main Gate A", "Resident Gate B"],
      exitGates: ["Exit Gate 1", "Exit Gate 2"],
      hasEvCharging: true,
      hasAccessibleParking: true,
      rules: [
        "Maximum speed limit 10 km/h inside basement.",
        "Resident permanent slots are reserved 24/7.",
        "EV charging bays strictly for active charging vehicles."
      ]
    },
    {
      name: "Metro Central Shopping Mall",
      code: "LOC-MCM",
      facilityType: "SHOPPING_MALL" as const,
      address: "MG Road, Camp",
      city: "Pune",
      state: "Maharashtra",
      pincode: "411001",
      totalCapacity: 35,
      entryGates: ["North Plaza Gate", "South Atrium Gate"],
      exitGates: ["East Exit", "West Exit"],
      hasEvCharging: true,
      hasAccessibleParking: true,
      rules: [
        "15-minute free drop-off grace period.",
        "Overnight parking requires prior approval."
      ]
    },
    {
      name: "Apex Care Hospital & Tech Park",
      code: "LOC-ACH",
      facilityType: "HOSPITAL" as const,
      address: "Outer Ring Road, Bellandur",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560103",
      totalCapacity: 25,
      entryGates: ["Emergency Gate 1", "OPD Gate 2"],
      exitGates: ["Main Exit Gate"],
      hasEvCharging: true,
      hasAccessibleParking: true,
      rules: [
        "Ambulance lanes must remain unobstructed.",
        "Accessible bays near OPD lift lobby."
      ]
    }
  ];

  const locations = [];
  for (const def of locationDefs) {
    const loc = await ParkingLocation.findOneAndUpdate(
      { code: def.code },
      { $setOnInsert: { ...def, isDemoData: true } },
      { upsert: true, new: true }
    );
    locations.push(loc);
  }

  // 3. 3 Security Guards
  const guardDefs = [
    {
      employeeId: "GRD-101",
      fullName: "Rajesh Sharma (Demo Guard)",
      email: "guard1@parksmart.local",
      mobileNumber: "+919876500101",
      assignedLocation: locations[0]._id,
      assignedGate: "Main Gate A",
      shiftStartTime: "08:00",
      shiftEndTime: "20:00"
    },
    {
      employeeId: "GRD-102",
      fullName: "Vikram Patel (Demo Guard)",
      email: "guard2@parksmart.local",
      mobileNumber: "+919876500102",
      assignedLocation: locations[1]._id,
      assignedGate: "North Plaza Gate",
      shiftStartTime: "09:00",
      shiftEndTime: "21:00"
    },
    {
      employeeId: "GRD-103",
      fullName: "Suresh Nair (Demo Guard)",
      email: "guard3@parksmart.local",
      mobileNumber: "+919876500103",
      assignedLocation: locations[2]._id,
      assignedGate: "OPD Gate 2",
      shiftStartTime: "07:00",
      shiftEndTime: "19:00"
    }
  ];

  const guards = [];
  for (const g of guardDefs) {
    const guard = await User.findOneAndUpdate(
      { email: g.email },
      {
        $setOnInsert: {
          ...g,
          passwordHash: guardHash,
          role: "SECURITY_GUARD",
          accountStatus: "ACTIVE",
          isEmailVerified: true,
          isDemoData: true
        }
      },
      { upsert: true, new: true }
    );
    guards.push(guard);

    await GuardShift.findOneAndUpdate(
      { guardId: guard._id, gate: g.assignedGate },
      {
        $setOnInsert: {
          guardId: guard._id,
          locationId: g.assignedLocation,
          gate: g.assignedGate,
          shiftDate: new Date(),
          startTime: g.shiftStartTime,
          endTime: g.shiftEndTime,
          status: "ACTIVE",
          entriesRecorded: 5,
          exitsRecorded: 3,
          tasks: [
            { title: "Verify barrier gate ANPR camera feed", completed: true },
            { title: "Inspect EV charging bays", completed: false }
          ],
          isDemoData: true
        }
      },
      { upsert: true }
    );
  }

  // 4. 20 User Accounts
  const users = [];
  for (let i = 1; i <= 20; i++) {
    const email = `user${i}@parksmart.local`;
    const user = await User.findOneAndUpdate(
      { email },
      {
        $setOnInsert: {
          fullName: `Demo Resident User ${i}`,
          email,
          passwordHash: userHash,
          role: "USER",
          mobileNumber: `+919898000${String(i).padStart(3, "0")}`,
          address: `Flat ${100 + i}, Skyline Residency`,
          flatNumber: `A-${100 + i}`,
          wingOrBuilding: i <= 10 ? "Wing A" : "Wing B",
          accountStatus: "ACTIVE",
          isEmailVerified: true,
          accessibilityRequired: i === 2,
          evPreferred: i % 4 === 0,
          isDemoData: true
        }
      },
      { upsert: true, new: true }
    );
    users.push(user);
  }

  // 5. Floors, Zones, and exactly 100 Parking Slots (40 + 35 + 25 = 100)
  const slotDistribution = [40, 35, 25];
  const allSlots = [];

  for (let locIdx = 0; locIdx < locations.length; locIdx++) {
    const loc = locations[locIdx];
    const targetCount = slotDistribution[locIdx];

    const floorG = await ParkingFloor.findOneAndUpdate(
      { locationId: loc._id, floorNumber: 0 },
      { $setOnInsert: { locationId: loc._id, name: "Ground Floor", floorNumber: 0, isDemoData: true } },
      { upsert: true, new: true }
    );
    const floorB1 = await ParkingFloor.findOneAndUpdate(
      { locationId: loc._id, floorNumber: -1 },
      { $setOnInsert: { locationId: loc._id, name: "Basement B1", floorNumber: -1, isDemoData: true } },
      { upsert: true, new: true }
    );

    const zoneA = await ParkingZone.findOneAndUpdate(
      { locationId: loc._id, code: "ZA" },
      {
        $setOnInsert: {
          locationId: loc._id,
          floorId: floorG._id,
          name: "Zone A (Express & EV)",
          code: "ZA",
          nearestGate: loc.entryGates[0],
          distanceScore: 10,
          isDemoData: true
        }
      },
      { upsert: true, new: true }
    );
    const zoneB = await ParkingZone.findOneAndUpdate(
      { locationId: loc._id, code: "ZB" },
      {
        $setOnInsert: {
          locationId: loc._id,
          floorId: floorB1._id,
          name: "Zone B (General & Resident)",
          code: "ZB",
          nearestGate: loc.entryGates[loc.entryGates.length - 1],
          distanceScore: 25,
          isDemoData: true
        }
      },
      { upsert: true, new: true }
    );

    for (let s = 1; s <= targetCount; s++) {
      const slotNumber = `${loc.code.split("-")[1]}-${String(s).padStart(3, "0")}`;
      let category: SlotCategory = "FOUR_WHEELER";
      let compatible: VehicleType[] = ["FOUR_WHEELER", "EV"];
      let hasEvCharger = false;
      let isAccessible = false;

      if (s <= 8) {
        category = "TWO_WHEELER";
        compatible = ["TWO_WHEELER"];
      } else if (s <= 13) {
        category = "ELECTRIC_VEHICLE";
        compatible = ["EV", "FOUR_WHEELER"];
        hasEvCharger = true;
      } else if (s <= 16) {
        category = "ACCESSIBLE";
        compatible = ["FOUR_WHEELER", "EV"];
        isAccessible = true;
      } else if (s <= 20) {
        category = "VISITOR";
        compatible = ["FOUR_WHEELER", "TWO_WHEELER"];
      } else if (s === targetCount) {
        category = "COMMERCIAL";
        compatible = ["COMMERCIAL", "FOUR_WHEELER"];
      }

      const floorId = s <= Math.ceil(targetCount / 2) ? floorG._id : floorB1._id;
      const zoneId = s <= Math.ceil(targetCount / 2) ? zoneA._id : zoneB._id;

      const slot = await ParkingSlot.findOneAndUpdate(
        { locationId: loc._id, slotNumber },
        {
          $setOnInsert: {
            locationId: loc._id,
            floorId,
            zoneId,
            slotNumber,
            status: s === targetCount - 1 ? "MAINTENANCE" : "AVAILABLE",
            category,
            compatibleVehicleTypes: compatible,
            hasEvCharger,
            isAccessible,
            distanceFromGateMeters: 10 + s * 2,
            assignedResidentId: locIdx === 0 && s === 21 ? users[0]._id : undefined,
            maintenanceReason: s === targetCount - 1 ? "Scheduled sensor calibration" : undefined,
            isDemoData: true
          }
        },
        { upsert: true, new: true }
      );
      allSlots.push(slot);
    }
  }

  // 6. Pricing Rules & Coupons
  const pricingDefs: Array<{
    name: string;
    vehicleType: VehicleType;
    hourlyRatePaise: number;
    dailyRatePaise: number;
    weeklyPassPaise: number;
    monthlyPassPaise: number;
    overtimeHourlyRatePaise: number;
    maxDailyCapPaise: number;
  }> = [
    {
      name: "Standard Two-Wheeler Tariff",
      vehicleType: "TWO_WHEELER",
      hourlyRatePaise: 2000,
      dailyRatePaise: 10000,
      weeklyPassPaise: 45000,
      monthlyPassPaise: 120000,
      overtimeHourlyRatePaise: 3000,
      maxDailyCapPaise: 15000
    },
    {
      name: "Standard Four-Wheeler Tariff",
      vehicleType: "FOUR_WHEELER",
      hourlyRatePaise: 4000,
      dailyRatePaise: 25000,
      weeklyPassPaise: 120000,
      monthlyPassPaise: 350000,
      overtimeHourlyRatePaise: 6000,
      maxDailyCapPaise: 40000
    },
    {
      name: "EV Charging Bay Tariff",
      vehicleType: "EV",
      hourlyRatePaise: 5000,
      dailyRatePaise: 30000,
      weeklyPassPaise: 150000,
      monthlyPassPaise: 400000,
      overtimeHourlyRatePaise: 7500,
      maxDailyCapPaise: 45000
    },
    {
      name: "Commercial Vehicle Tariff",
      vehicleType: "COMMERCIAL",
      hourlyRatePaise: 7000,
      dailyRatePaise: 45000,
      weeklyPassPaise: 220000,
      monthlyPassPaise: 650000,
      overtimeHourlyRatePaise: 10000,
      maxDailyCapPaise: 60000
    }
  ];

  for (const p of pricingDefs) {
    await PricingRule.findOneAndUpdate(
      { name: p.name },
      {
        $setOnInsert: {
          ...p,
          weekendMultiplier: 1.15,
          holidayMultiplier: 1.25,
          gracePeriodMinutes: 15,
          freeDurationMinutes: 0,
          taxPercent: 18,
          isDemoData: true
        }
      },
      { upsert: true }
    );
  }

  await Coupon.findOneAndUpdate(
    { code: "PARK20" },
    {
      $setOnInsert: {
        code: "PARK20",
        description: "20% off Demo Launch Coupon (up to ₹100)",
        discountType: "PERCENT",
        discountValue: 20,
        maxDiscountPaise: 10000,
        minOrderPaise: 4000,
        validFrom: new Date(Date.now() - 24 * 60 * 60 * 1000),
        validUntil: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
        usageLimit: 500,
        isActive: true,
        isDemoData: true
      }
    },
    { upsert: true }
  );

  // 7. 30 Registered Vehicles
  const brands = ["Maruti Suzuki", "Hyundai", "Tata", "Honda", "Mahindra", "Ather"];
  const models = ["Swift", "Creta", "Nexon EV", "Activa", "XUV700", "450X"];
  const colors = ["White", "Silver", "Midnight Blue", "Slate Gray", "Emerald Green"];
  const vehicles = [];

  for (let i = 1; i <= 30; i++) {
    const owner = users[(i - 1) % users.length];
    const plate = `GJ01AB${String(1000 + i)}`;
    const vType: VehicleType =
      i % 5 === 0 ? "EV" : i % 3 === 0 ? "TWO_WHEELER" : "FOUR_WHEELER";

    const v = await Vehicle.findOneAndUpdate(
      { registrationNumber: plate },
      {
        $setOnInsert: {
          ownerId: owner._id,
          registrationNumber: plate,
          vehicleType: vType,
          brand: brands[i % brands.length],
          vehicleModel: models[i % models.length],
          color: colors[i % colors.length],
          photoUrl: getDefaultVehiclePhotoUrl(vType),
          registrationStatus: i === 29 ? "BLOCKED" : "AUTHORIZED",
          blockReason: i === 29 ? "Unpaid overstay fine (Demo)" : undefined,
          isDefault: i <= 20,
          isDemoData: true
        }
      },
      { upsert: true, new: true }
    );
    vehicles.push(v);
  }

  // 8. Historical Parking Sessions (18 completed sessions across past 7 days for analytics & demand charts)
  if ((await ParkingSession.countDocuments({ isDemoData: true })) === 0) {
    for (let i = 0; i < 18; i++) {
      const loc = locations[i % locations.length];
      const locSlots = allSlots.filter(
        (s) => s.locationId.toString() === loc._id.toString() && s.status === "AVAILABLE"
      );
      const slot = locSlots[(i + 2) % locSlots.length];
      const veh = vehicles[i % vehicles.length];
      const daysAgo = i % 7;
      const hourOffset = 8 + (i % 11);
      const entry = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
      entry.setUTCHours(hourOffset, 0, 0, 0);
      const durationMinutes = 60 + (i % 4) * 60;
      const exit = new Date(entry.getTime() + durationMinutes * 60000);
      const subtotal = Math.ceil(durationMinutes / 60) * 4000;
      const tax = Math.round(subtotal * 0.18);
      const total = subtotal + tax;

      const session = await ParkingSession.create({
        ticketNumber: `TKT-DEMO-${1000 + i}`,
        locationId: loc._id,
        slotId: slot._id,
        vehicleId: veh._id,
        userId: veh.ownerId,
        registrationNumber: veh.registrationNumber,
        vehicleType: veh.vehicleType,
        entryTime: entry,
        expectedExitTime: exit,
        exitTime: exit,
        durationMinutes,
        entryGate: loc.entryGates[0],
        exitGate: loc.exitGates[0],
        entryGuardId: guards[i % guards.length]._id,
        exitGuardId: guards[i % guards.length]._id,
        status: "COMPLETED",
        calculatedSubtotalPaise: subtotal,
        taxPaise: tax,
        totalAmountPaise: total,
        paymentStatus: "PAID",
        isDemoData: true
      });

      const payment = await Payment.create({
        transactionId: `TXN-DEMO-${1000 + i}`,
        userId: veh.ownerId,
        locationId: loc._id,
        referenceType: "SESSION",
        sessionId: session._id,
        amountPaise: subtotal,
        taxPaise: tax,
        discountPaise: 0,
        totalAmountPaise: total,
        paymentMethod: i % 3 === 0 ? "CASH" : i % 2 === 0 ? "UPI" : "CREDIT_CARD",
        provider: i % 3 === 0 ? "CASH" : "RAZORPAY",
        status: "SUCCESS",
        paidAt: exit,
        isDemoData: true
      });
      await createInvoiceForPayment(payment, `Demo Parking Session ${session.ticketNumber}`);
    }

    // 3 Active Sessions
    for (let i = 0; i < 3; i++) {
      const loc = locations[i];
      const slot = allSlots.find(
        (s) => s.locationId.toString() === loc._id.toString() && s.status === "AVAILABLE" && s.category === "FOUR_WHEELER"
      );
      if (!slot) continue;
      const veh = vehicles[i];
      const entry = new Date(Date.now() - (i + 1) * 45 * 60000);
      const expectedExit = new Date(Date.now() + 3 * 60 * 60000);

      const activeSess = await ParkingSession.create({
        ticketNumber: `TKT-LIVE-${100 + i}`,
        locationId: loc._id,
        slotId: slot._id,
        vehicleId: veh._id,
        userId: veh.ownerId,
        registrationNumber: veh.registrationNumber,
        vehicleType: veh.vehicleType,
        entryTime: entry,
        expectedExitTime: expectedExit,
        entryGate: loc.entryGates[0],
        entryGuardId: guards[i]._id,
        status: "ACTIVE",
        paymentStatus: "PENDING",
        isDemoData: true
      });

      const pass = await generateParkingPass({
        passType: "SESSION",
        locationId: loc._id,
        slotId: slot._id,
        userId: veh.ownerId,
        sessionId: activeSess._id,
        registrationNumber: veh.registrationNumber,
        validFrom: entry,
        expiresAt: expectedExit,
        isDemoData: true
      });
      activeSess.passId = pass._id;
      await activeSess.save();

      slot.status = "OCCUPIED";
      slot.currentSessionId = activeSess._id;
      await slot.save();
    }
  }

  // 9. Sample Upcoming Bookings
  if ((await Booking.countDocuments({ isDemoData: true })) === 0) {
    for (let i = 0; i < 4; i++) {
      const loc = locations[i % locations.length];
      const slot = allSlots.find(
        (s) => s.locationId.toString() === loc._id.toString() && s.status === "AVAILABLE"
      );
      if (!slot) continue;
      const veh = vehicles[5 + i];
      const start = new Date(Date.now() + (i + 1) * 2 * 60 * 60000);
      const end = new Date(start.getTime() + 3 * 60 * 60000);

      const bk = await Booking.create({
        bookingCode: `BK-DEMO-${100 + i}`,
        userId: veh.ownerId,
        locationId: loc._id,
        slotId: slot._id,
        vehicleId: veh._id,
        registrationNumber: veh.registrationNumber,
        vehicleType: veh.vehicleType,
        startTime: start,
        endTime: end,
        status: "CONFIRMED",
        pricingSnapshot: {
          baseRatePaise: 4000,
          hourlyRatePaise: 4000,
          taxPercent: 18,
          discountPaise: 0,
          estimatedSubtotalPaise: 12000,
          taxPaise: 2160,
          totalPaise: 14160,
          appliedRuleName: "Standard Four-Wheeler Tariff"
        },
        paymentStatus: "UNPAID",
        isDemoData: true
      });
      const pass = await generateParkingPass({
        passType: "BOOKING",
        locationId: loc._id,
        slotId: slot._id,
        userId: veh.ownerId,
        bookingId: bk._id,
        registrationNumber: veh.registrationNumber,
        validFrom: start,
        expiresAt: end,
        isDemoData: true
      });
      bk.qrPassId = pass._id;
      await bk.save();
      if (i === 0) {
        slot.status = "RESERVED";
        slot.currentBookingId = bk._id;
        await slot.save();
      }
    }
  }

  // 10. Sample Subscriptions, Complaints, Notifications
  if ((await Subscription.countDocuments({ isDemoData: true })) === 0) {
    await Subscription.create({
      subscriptionCode: "SUB-DEMO-001",
      userId: users[0]._id,
      locationId: locations[0]._id,
      vehicleId: vehicles[0]._id,
      registrationNumber: vehicles[0].registrationNumber,
      vehicleType: vehicles[0].vehicleType,
      planType: "MONTHLY",
      amountPaise: 350000,
      startDate: new Date(Date.now() - 5 * 24 * 60 * 60000),
      endDate: new Date(Date.now() + 25 * 24 * 60 * 60000),
      status: "ACTIVE",
      isDemoData: true
    });
  }

  if ((await Complaint.countDocuments({ isDemoData: true })) === 0) {
    await Complaint.create({
      complaintCode: "CMP-DEMO-001",
      userId: users[1]._id,
      locationId: locations[0]._id,
      category: "EV_CHARGING_ISSUE",
      priority: "HIGH",
      subject: "EV Bay Charger Port 2 Tripping",
      description: "Charger tripped twice while charging vehicle at Zone A.",
      status: "OPEN",
      aiSuggestedCategory: "EV_CHARGING_ISSUE",
      aiSuggestedPriority: "HIGH",
      aiSuggestedResolution: "Inspect EV charging station breaker/connector.",
      isDemoData: true
    });
  }

  if ((await Notification.countDocuments({ isDemoData: true })) === 0) {
    await Notification.create({
      userId: users[0]._id,
      title: "Welcome to ParkSmart AI (Demo)",
      message: "Your demo resident account and monthly parking subscription are active.",
      category: "ANNOUNCEMENT",
      isDemoData: true
    });
    await Notification.create({
      userId: admin._id,
      title: "Seed Complete",
      message: "Demo locations, 100 parking slots, and sample sessions loaded.",
      category: "ANNOUNCEMENT",
      isDemoData: true
    });
  }

  console.log("[Seed] Demo dataset seeded successfully!");
}

if (process.argv[1]?.includes("seed")) {
  runSeed()
    .then(() => disconnectDatabase())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[Seed] Error:", err);
      process.exit(1);
    });
}
