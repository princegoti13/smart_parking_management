import mongoose from "mongoose";
import { env } from "../config/env.js";
import { ParkingSlot, VehicleType } from "../models/ParkingSlot.js";
import { ParkingLocation } from "../models/ParkingLocation.js";
import { ParkingSession } from "../models/ParkingSession.js";
import { Booking } from "../models/Booking.js";
import { Payment } from "../models/Payment.js";
import { ComplaintCategory, PriorityLevel } from "../models/Complaint.js";
import { Vehicle } from "../models/Vehicle.js";
import { AiRecognitionLog } from "../models/AiRecognitionLog.js";
import { normalizePlateNumber, isValidIndianPlate } from "../utils/plate.js";
import { formatINR } from "../utils/currency.js";
import { getLocalHour } from "../utils/timezone.js";
import { calculateBookingFee } from "./pricingService.js";

export async function recognizeNumberPlate(params: {
  imageBuffer?: Buffer;
  filename?: string;
  imageUrl?: string;
  plateHint?: string;
  guardId?: string;
  locationId?: string;
}) {
  const start = Date.now();
  let rawText = "";
  let confidence = 0;
  let engineUsed: "FASTAPI_OPENCV_OCR" | "NODE_FALLBACK" | "MANUAL" = "FASTAPI_OPENCV_OCR";
  let serviceAvailable = true;

  if (params.imageBuffer) {
    try {
      const formData = new FormData();
      const blob = new Blob([new Uint8Array(params.imageBuffer)], { type: "image/jpeg" });
      formData.append("file", blob, params.filename || "plate.jpg");

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch(`${env.AI_SERVICE_URL}/api/anpr/recognize`, {
        method: "POST",
        body: formData,
        signal: controller.signal
      });
      clearTimeout(timeout);

      if (resp.ok) {
        const json = (await resp.json()) as {
          raw_text?: string;
          normalized_plate?: string;
          confidence?: number;
        };
        rawText = json.raw_text || json.normalized_plate || "";
        confidence = Number(json.confidence ?? 0);
      } else {
        serviceAvailable = false;
      }
    } catch {
      serviceAvailable = false;
    }
  }

  if (!serviceAvailable || !rawText) {
    engineUsed = params.plateHint ? "NODE_FALLBACK" : "MANUAL";
    if (params.plateHint) {
      rawText = params.plateHint;
      confidence = 0.65;
    } else if (params.filename) {
      // Extract potential plate pattern from uploaded filename if present
      const match = params.filename.toUpperCase().match(/[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{1,4}/);
      if (match) {
        rawText = match[0];
        confidence = 0.58;
      }
    }
  }

  const normalizedPlate = normalizePlateNumber(rawText);
  const matchedVehicle = normalizedPlate
    ? await Vehicle.findOne({ registrationNumber: normalizedPlate, isActive: true }).populate(
        "ownerId",
        "fullName mobileNumber flatNumber"
      )
    : null;

  const matchedBooking = normalizedPlate
    ? await Booking.findOne({
        registrationNumber: normalizedPlate,
        status: { $in: ["CONFIRMED", "PENDING"] },
        endTime: { $gte: new Date() }
      })
        .populate("slotId", "slotNumber")
        .populate("locationId", "name")
    : null;

  const log = await AiRecognitionLog.create({
    guardId: params.guardId ? new mongoose.Types.ObjectId(params.guardId) : undefined,
    locationId: params.locationId ? new mongoose.Types.ObjectId(params.locationId) : undefined,
    imageUrl: params.imageUrl,
    rawText,
    normalizedPlate,
    confidence,
    matchedVehicleId: matchedVehicle?._id,
    matchedBookingId: matchedBooking?._id,
    wasConfirmedByGuard: false,
    engineUsed,
    processingTimeMs: Date.now() - start
  });

  return {
    logId: log._id,
    serviceAvailable,
    engineUsed,
    rawText,
    normalizedPlate,
    isValidFormat: isValidIndianPlate(normalizedPlate),
    confidence,
    requiresManualConfirmation: true,
    disclaimer:
      "AI ANPR recognition is assistive and not 100% accurate. Always verify the plate visually before check-in.",
    matchedVehicle,
    matchedBooking
  };
}

export async function recommendParkingSlots(params: {
  locationId: string;
  vehicleType: VehicleType;
  startTime?: Date;
  endTime?: Date;
  requiresAccessible?: boolean;
  requiresEv?: boolean;
  limit?: number;
}) {
  const start = params.startTime ?? new Date();
  const end = params.endTime ?? new Date(Date.now() + 2 * 60 * 60 * 1000);

  const overlappingBookings = await Booking.find({
    locationId: params.locationId,
    status: { $in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
    startTime: { $lt: end },
    endTime: { $gt: start }
  }).select("slotId");

  const bookedSlotIds = new Set(overlappingBookings.map((b) => b.slotId.toString()));

  const slots = await ParkingSlot.find({
    locationId: params.locationId,
    isActive: true,
    status: "AVAILABLE",
    compatibleVehicleTypes: params.vehicleType
  })
    .populate("floorId", "name floorNumber")
    .populate("zoneId", "name code nearestGate distanceScore");

  const historicalCounts = await ParkingSession.aggregate([
    { $match: { locationId: new mongoose.Types.ObjectId(params.locationId) } },
    { $group: { _id: "$slotId", uses: { $sum: 1 } } }
  ]);
  const usageMap = new Map(historicalCounts.map((h) => [h._id.toString(), h.uses as number]));

  const scored = slots
    .filter((s) => !bookedSlotIds.has(s._id.toString()))
    .map((slot) => {
      let score = 100;
      const reasons: string[] = [];

      if (params.requiresAccessible) {
        if (slot.isAccessible) {
          score += 40;
          reasons.push("Accessible bay matching your mobility preference");
        } else {
          score -= 50;
        }
      }

      if (params.requiresEv || params.vehicleType === "EV") {
        if (slot.hasEvCharger) {
          score += 35;
          reasons.push("Equipped with EV charging point");
        } else {
          score -= 25;
        }
      }

      const distanceBonus = Math.max(0, 30 - Math.round(slot.distanceFromGateMeters / 3));
      score += distanceBonus;
      if (slot.distanceFromGateMeters <= 30) {
        reasons.push(`Close to entry gate (${slot.distanceFromGateMeters}m)`);
      }

      const floorObj = slot.floorId as any;
      if (floorObj?.floorNumber === 0 || floorObj?.floorNumber === 1) {
        score += 10;
        reasons.push("Quick ground/first level access");
      }

      const uses = usageMap.get(slot._id.toString()) ?? 0;
      if (uses > 0) {
        reasons.push("Historically reliable turnover bay");
      }

      if (reasons.length === 0) {
        reasons.push("Compatible and immediately available");
      }

      return {
        slot,
        score,
        reasons
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, params.limit ?? 5);

  return scored;
}

export async function predictParkingDemand(locationId?: string) {
  const match: Record<string, unknown> = {};
  if (locationId) {
    match.locationId = new mongoose.Types.ObjectId(locationId);
  }

  const totalSessions = await ParkingSession.countDocuments(match);
  if (totalSessions < 10) {
    return {
      sufficientData: false,
      totalRecordsAnalyzed: totalSessions,
      minimumRequiredRecords: 10,
      message:
        "Insufficient historical parking sessions (minimum 10 required) to generate reliable statistical demand forecasts.",
      hourlyForecast: [],
      weekdayForecast: [],
      expectedPeakHours: [],
      projectedDailyRevenuePaise: 0
    };
  }

  const sessions = await ParkingSession.find(match)
    .select("entryTime totalAmountPaise durationMinutes")
    .sort({ entryTime: -1 })
    .limit(2000);

  const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    count: 0,
    revenuePaise: 0
  }));
  const weekdayMap: Record<string, { day: string; count: number; revenuePaise: number }> = {
    Sun: { day: "Sun", count: 0, revenuePaise: 0 },
    Mon: { day: "Mon", count: 0, revenuePaise: 0 },
    Tue: { day: "Tue", count: 0, revenuePaise: 0 },
    Wed: { day: "Wed", count: 0, revenuePaise: 0 },
    Thu: { day: "Thu", count: 0, revenuePaise: 0 },
    Fri: { day: "Fri", count: 0, revenuePaise: 0 },
    Sat: { day: "Sat", count: 0, revenuePaise: 0 }
  };

  let totalRevenue = 0;
  for (const s of sessions) {
    const h = getLocalHour(s.entryTime);
    hourBuckets[h].count += 1;
    hourBuckets[h].revenuePaise += s.totalAmountPaise || 0;

    const dayKey = new Intl.DateTimeFormat("en-US", {
      timeZone: env.APP_TIMEZONE,
      weekday: "short"
    }).format(s.entryTime);
    if (weekdayMap[dayKey]) {
      weekdayMap[dayKey].count += 1;
      weekdayMap[dayKey].revenuePaise += s.totalAmountPaise || 0;
    }
    totalRevenue += s.totalAmountPaise || 0;
  }

  const maxHourCount = Math.max(1, ...hourBuckets.map((b) => b.count));
  const hourlyForecast = hourBuckets.map((b) => ({
    hour: `${String(b.hour).padStart(2, "0")}:00`,
    historicalCount: b.count,
    predictedOccupancyPercent: Math.round((b.count / maxHourCount) * 88 + 8),
    avgRevenuePaise: b.count > 0 ? Math.round(b.revenuePaise / b.count) : 0
  }));

  const expectedPeakHours = [...hourlyForecast]
    .sort((a, b) => b.historicalCount - a.historicalCount)
    .slice(0, 3)
    .map((h) => h.hour);

  const uniqueDays = Math.max(
    1,
    new Set(sessions.map((s) => s.entryTime.toISOString().slice(0, 10))).size
  );

  return {
    sufficientData: true,
    totalRecordsAnalyzed: sessions.length,
    minimumRequiredRecords: 10,
    message: `Forecast generated from ${sessions.length} historical parking sessions.`,
    hourlyForecast,
    weekdayForecast: Object.values(weekdayMap),
    expectedPeakHours,
    projectedDailyRevenuePaise: Math.round(totalRevenue / uniqueDays)
  };
}

export function classifyComplaintText(subject: string, description: string): {
  suggestedCategory: ComplaintCategory;
  suggestedPriority: PriorityLevel;
  suggestedResolution: string;
} {
  const text = `${subject} ${description}`.toLowerCase();

  let suggestedCategory: ComplaintCategory = "OTHER";
  let suggestedPriority: PriorityLevel = "MEDIUM";
  let suggestedResolution = "Assign to facility supervisor for inspection and user follow-up.";

  if (text.includes("damage") || text.includes("scratch") || text.includes("dent") || text.includes("hit")) {
    suggestedCategory = "VEHICLE_DAMAGE";
    suggestedPriority = "CRITICAL";
    suggestedResolution =
      "Review CCTV footage at entry/exit and slot bay immediately; notify security supervisor and document incident.";
  } else if (text.includes("unauthorized") || text.includes("someone else") || text.includes("blocked")) {
    suggestedCategory = "UNAUTHORIZED_PARKING";
    suggestedPriority = "HIGH";
    suggestedResolution =
      "Dispatch security guard to verify plate number in the slot and issue notice or relocate vehicle.";
  } else if (text.includes("wrong slot") || text.includes("misaligned")) {
    suggestedCategory = "WRONG_PARKING_SLOT";
    suggestedPriority = "MEDIUM";
    suggestedResolution = "Verify slot assignment with guard and contact vehicle owner.";
  } else if (text.includes("payment") || text.includes("refund") || text.includes("double") || text.includes("charged")) {
    suggestedCategory = "PARKING_PAYMENT_ISSUE";
    suggestedPriority = "HIGH";
    suggestedResolution =
      "Cross-check Razorpay transaction and invoice ledger; initiate authorized refund if overcharged.";
  } else if (text.includes("ev") || text.includes("charger") || text.includes("charging")) {
    suggestedCategory = "EV_CHARGING_ISSUE";
    suggestedPriority = "HIGH";
    suggestedResolution =
      "Inspect EV charging station breaker/connector and reassign user to another active EV slot.";
  } else if (text.includes("security") || text.includes("guard") || text.includes("theft") || text.includes("gate")) {
    suggestedCategory = "SECURITY_ISSUE";
    suggestedPriority = "CRITICAL";
    suggestedResolution = "Escalate to Chief Security Officer and review guard shift logs.";
  } else if (text.includes("unavailable") || text.includes("full") || text.includes("no slot")) {
    suggestedCategory = "PARKING_SLOT_UNAVAILABLE";
    suggestedPriority = "MEDIUM";
    suggestedResolution = "Check slot reservations and release expired bookings.";
  }

  return { suggestedCategory, suggestedPriority, suggestedResolution };
}

export async function detectSystemAnomalies() {
  const alerts: Array<{
    type: string;
    severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    title: string;
    description: string;
    entityId?: string;
  }> = [];

  // 1. Overstayed / long-running active sessions (> 18 hours)
  const eighteenHoursAgo = new Date(Date.now() - 18 * 60 * 60 * 1000);
  const longSessions = await ParkingSession.find({
    status: { $in: ["ACTIVE", "OVERSTAYED"] },
    entryTime: { $lt: eighteenHoursAgo }
  }).limit(10);

  for (const s of longSessions) {
    alerts.push({
      type: "EXCESSIVE_DURATION",
      severity: "HIGH",
      title: `Long Active Session: ${s.registrationNumber}`,
      description: `Ticket ${s.ticketNumber} has been active since ${s.entryTime.toISOString()}.`,
      entityId: s._id.toString()
    });
  }

  // 2. Repeated failed payments per user (>= 3 in 24h)
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const failedPayments = await Payment.aggregate([
    { $match: { status: "FAILED", createdAt: { $gte: dayAgo } } },
    { $group: { _id: "$userId", count: { $sum: 1 } } },
    { $match: { count: { $gte: 3 } } }
  ]);
  for (const fp of failedPayments) {
    alerts.push({
      type: "REPEATED_FAILED_PAYMENTS",
      severity: "MEDIUM",
      title: "Repeated Payment Failures",
      description: `User ${fp._id || "unknown"} recorded ${fp.count} failed payment attempts in the last 24 hours.`,
      entityId: fp._id ? String(fp._id) : undefined
    });
  }

  // 3. Expired bookings still marked CONFIRMED past endTime
  const staleBookings = await Booking.countDocuments({
    status: "CONFIRMED",
    endTime: { $lt: new Date() }
  });
  if (staleBookings > 0) {
    alerts.push({
      type: "EXPIRED_UNCLOSED_BOOKINGS",
      severity: "LOW",
      title: `${staleBookings} Expired Bookings Pending Sweep`,
      description: "Bookings past departure time awaiting auto-expiration cron or guard check-in."
    });
  }

  return alerts;
}

export async function runMultilingualChatbot(params: {
  userId: string;
  userRole: string;
  question: string;
  language?: "en" | "hi" | "gu";
}) {
  const q = params.question.toLowerCase();
  const lang = params.language ?? detectLanguage(params.question);

  // Gather strictly authorized user-scoped facts
  const [locations, availableSlotsCount, evSlotsCount, activeSession, upcomingBookings, payments] =
    await Promise.all([
      ParkingLocation.find({ isActive: true, isDeleted: false }).select("name city totalCapacity"),
      ParkingSlot.countDocuments({ status: "AVAILABLE", isActive: true }),
      ParkingSlot.countDocuments({ status: "AVAILABLE", hasEvCharger: true, isActive: true }),
      ParkingSession.findOne({ userId: params.userId, status: { $in: ["ACTIVE", "OVERSTAYED"] } })
        .populate("locationId", "name")
        .populate("slotId", "slotNumber"),
      Booking.find({
        userId: params.userId,
        status: { $in: ["PENDING", "CONFIRMED"] },
        endTime: { $gte: new Date() }
      })
        .populate("locationId", "name")
        .populate("slotId", "slotNumber")
        .sort({ startTime: 1 })
        .limit(3),
      Payment.find({ userId: params.userId }).sort({ createdAt: -1 }).limit(5)
    ]);

  // Estimate current session charge if active
  let currentChargeText = "No active parking session found.";
  if (activeSession) {
    const est = await calculateBookingFee({
      locationId: activeSession.locationId._id ?? activeSession.locationId,
      vehicleType: activeSession.vehicleType,
      startTime: activeSession.entryTime,
      endTime: new Date()
    });
    currentChargeText = `Vehicle ${activeSession.registrationNumber} is parked at ${(activeSession.locationId as any)?.name || "Location"}, Slot ${(activeSession.slotId as any)?.slotNumber || "N/A"}. Estimated current fee: ${formatINR(est.totalPaise)}.`;
  }

  const contextSummary = {
    availableSlotsCount,
    evSlotsCount,
    locationsCount: locations.length,
    activeSession: currentChargeText,
    upcomingBookingsCount: upcomingBookings.length,
    upcomingBookings: upcomingBookings.map((b) => ({
      code: b.bookingCode,
      location: (b.locationId as any)?.name,
      slot: (b.slotId as any)?.slotNumber,
      startTime: b.startTime.toISOString()
    })),
    recentPayments: payments.map((p) => ({
      id: p.transactionId,
      amount: formatINR(p.totalAmountPaise),
      status: p.status
    }))
  };

  // Optional Gemini API if key configured
  if (env.GEMINI_API_KEY) {
    try {
      const prompt = `You are ParkSmart AI assistant. Reply concisely in ${
        lang === "hi" ? "Hindi" : lang === "gu" ? "Gujarati" : "English"
      }. Never invent data; use ONLY these authorized JSON facts for this user: ${JSON.stringify(
        contextSummary
      )}. If the user asks to cancel or book, remind them to confirm on the action button in the UI. Question: ${params.question}`;

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }]
          })
        }
      );
      if (resp.ok) {
        const data = (await resp.json()) as any;
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          return {
            language: lang,
            answer: text,
            requiresConfirmation: q.includes("cancel") || q.includes("book"),
            suggestedAction: q.includes("cancel") ? "NAVIGATE_BOOKINGS" : null,
            facts: contextSummary,
            provider: "gemini"
          };
        }
      }
    } catch {
      // Fall back to deterministic multilingual assistant
    }
  }

  // Deterministic multilingual rule-based assistant backed by live MongoDB queries
  let answer = "";
  let suggestedAction: string | null = null;
  let requiresConfirmation = false;

  if (q.includes("ev") || q.includes("electric") || q.includes("ચાર્જ") || q.includes("ईवी")) {
    answer =
      lang === "hi"
        ? `अभी ${evSlotsCount} ईवी (EV) चार्जिंग पार्किंग स्लॉट उपलब्ध हैं। आप 'Book Parking' से तुरंत बुक कर सकते हैं।`
        : lang === "gu"
          ? `હાલમાં ${evSlotsCount} EV ચાર્જિંગ પાર્કિંગ સ્લોટ ઉપલબ્ધ છે. તમે 'Book Parking' માંથી બુક કરી શકો છો.`
          : `There are currently ${evSlotsCount} available EV charging slots across ${locations.length} active locations.`;
    suggestedAction = "NAVIGATE_FIND_PARKING";
  } else if (q.includes("available") || q.includes("slot") || q.includes("खाली") || q.includes("ખાલી")) {
    answer =
      lang === "hi"
        ? `सिस्टम में अभी कुल ${availableSlotsCount} पार्किंग स्लॉट उपलब्ध हैं (${evSlotsCount} EV स्लॉट सहित)।`
        : lang === "gu"
          ? `સિસ્ટમમાં હાલમાં કુલ ${availableSlotsCount} પાર્કિંગ સ્લોટ ઉપલબ્ધ છે (જેમાં ${evSlotsCount} EV સ્લોટ સામેલ છે).`
          : `There are currently ${availableSlotsCount} parking slots available across ${locations.length} locations (${evSlotsCount} with EV chargers).`;
  } else if (q.includes("where") || q.includes("charge") || q.includes("fee") || q.includes("कहाँ") || q.includes("ક્યાં") || q.includes("चार्ज")) {
    answer = activeSession
      ? currentChargeText
      : lang === "hi"
        ? "आपका कोई सक्रिय पार्किंग सेशन नहीं है। मानक शुल्क ₹20/घंटा (दो-पहिया) और ₹40/घंटा (चार-पहिया) से शुरू होता है।"
        : lang === "gu"
          ? "તમારું કોઈ સક્રિય પાર્કિંગ સેશન નથી. સ્ટાન્ડર્ડ ચાર્જ ₹20/કલાક (ટુ-વ્હીલર) અને ₹40/કલાક (ફોર-વ્હીલર) થી શરૂ થાય છે."
          : "You do not have an active parking session right now. Standard rates start at ₹20/hr (Two-Wheeler) and ₹40/hr (Four-Wheeler).";
  } else if (q.includes("booking") || q.includes("reservation") || q.includes("cancel") || q.includes("बुक") || q.includes("બુકિંગ")) {
    if (q.includes("cancel")) {
      requiresConfirmation = true;
      suggestedAction = "CONFIRM_CANCEL_BOOKING";
      answer =
        lang === "hi"
          ? `आपके ${upcomingBookings.length} आगामी बुकिंग हैं। रद्द करने की पुष्टि के लिए 'My Bookings' पेज पर Cancel बटन का उपयोग करें।`
          : lang === "gu"
            ? `તમારી ${upcomingBookings.length} આગામી બુકિંગ છે. રદ કરવાની પુષ્ટિ માટે 'My Bookings' પર Cancel બટન વાપરો.`
            : `You have ${upcomingBookings.length} upcoming booking(s). For your security, cancelling a booking requires your explicit confirmation on the My Bookings page.`;
    } else {
      const list = upcomingBookings
        .map((b) => `${b.bookingCode} (${(b.locationId as any)?.name}, Slot ${(b.slotId as any)?.slotNumber})`)
        .join("; ");
      answer =
        upcomingBookings.length > 0
          ? `Your upcoming bookings (${upcomingBookings.length}): ${list}.`
          : "You have no upcoming bookings.";
    }
  } else if (q.includes("payment") || q.includes("history") || q.includes("पेमेंट") || q.includes("ચુકવણી")) {
    if (payments.length === 0) {
      answer = "No payment history found on your account yet.";
    } else {
      const latest = payments[0];
      answer = `You have ${payments.length} recent payment(s). Latest: ${latest.transactionId} for ${formatINR(latest.totalAmountPaise)} (${latest.status}).`;
    }
  } else {
    answer =
      lang === "hi"
        ? `नमस्ते! अभी ${availableSlotsCount} पार्किंग स्लॉट उपलब्ध हैं। आप स्लॉट उपलब्धता, वर्तमान चार्ज, बुकिंग या पेमेंट इतिहास के बारे में पूछ सकते हैं।`
        : lang === "gu"
          ? `નમસ્તે! હાલમાં ${availableSlotsCount} પાર્કિંગ સ્લોટ ઉપલબ્ધ છે. તમે સ્લોટ, ચાર્જ, બુકિંગ અથવા પેમેન્ટ વિશે પૂછી શકો છો.`
          : `Hello! ${availableSlotsCount} parking slots are currently available (${evSlotsCount} EV). Ask me about available slots, your parked vehicle location, current charges, upcoming bookings, or payment history.`;
  }

  return {
    language: lang,
    answer,
    requiresConfirmation,
    suggestedAction,
    facts: contextSummary,
    provider: "rule_based_verified"
  };
}

function detectLanguage(text: string): "en" | "hi" | "gu" {
  if (/[\u0A80-\u0AFF]/.test(text)) return "gu";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  return "en";
}
