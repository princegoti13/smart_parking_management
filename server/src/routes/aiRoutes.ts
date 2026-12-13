import { Router, Response, NextFunction } from "express";
import fs from "fs";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { imageUpload } from "../middleware/upload.js";
import { AiRecognitionLog } from "../models/AiRecognitionLog.js";
import { ParkingLocation } from "../models/ParkingLocation.js";
import { ParkingSlot } from "../models/ParkingSlot.js";
import { ParkingSession } from "../models/ParkingSession.js";
import { Payment } from "../models/Payment.js";
import { Complaint } from "../models/Complaint.js";
import { AppError, sendSuccess } from "../utils/response.js";
import { normalizePlateNumber } from "../utils/plate.js";
import {
  recognizeNumberPlate,
  recommendParkingSlots,
  predictParkingDemand,
  classifyComplaintText,
  detectSystemAnomalies,
  runMultilingualChatbot
} from "../services/aiService.js";

const router = Router();
router.use(authenticate);

// ANPR Image Upload / Camera Frame Scan
router.post(
  "/anpr/recognize",
  authorize("ADMIN", "SECURITY_GUARD"),
  imageUpload.single("image"),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const buffer = req.file ? fs.readFileSync(req.file.path) : undefined;
      const result = await recognizeNumberPlate({
        imageBuffer: buffer,
        filename: req.file?.originalname,
        imageUrl: req.file ? `/uploads/${req.file.filename}` : undefined,
        plateHint: req.body?.plateHint,
        guardId: req.user!._id.toString(),
        locationId: req.body?.locationId || req.user!.assignedLocation?.toString()
      });

      return sendSuccess(res, result, 200, "ANPR analysis complete");
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/anpr/:logId/confirm",
  authorize("ADMIN", "SECURITY_GUARD"),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const correctedPlate = normalizePlateNumber(String(req.body.plateNumber || ""));
      const log = await AiRecognitionLog.findByIdAndUpdate(
        req.params.logId,
        {
          $set: {
            wasConfirmedByGuard: true,
            correctedPlate
          }
        },
        { new: true }
      );
      if (!log) throw new AppError("Recognition log not found", 404, "NOT_FOUND");
      return sendSuccess(res, { log }, 200, "Plate confirmation recorded");
    } catch (err) {
      next(err);
    }
  }
);

// AI Slot Recommendation
router.post("/recommend-slots", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { locationId, vehicleType, startTime, endTime, requiresAccessible, requiresEv } = req.body;
    if (!locationId || !vehicleType) {
      throw new AppError("locationId and vehicleType are required", 400, "MISSING_PARAMS");
    }

    const recommendations = await recommendParkingSlots({
      locationId,
      vehicleType,
      startTime: startTime ? new Date(startTime) : undefined,
      endTime: endTime ? new Date(endTime) : undefined,
      requiresAccessible: Boolean(requiresAccessible ?? req.user!.accessibilityRequired),
      requiresEv: Boolean(requiresEv ?? req.user!.evPreferred)
    });

    return sendSuccess(res, { recommendations });
  } catch (err) {
    next(err);
  }
});

// AI Demand Prediction (Admin)
router.get("/demand-prediction", authorize("ADMIN"), async (req, res: Response, next: NextFunction) => {
  try {
    const prediction = await predictParkingDemand(
      req.query.locationId ? String(req.query.locationId) : undefined
    );
    return sendSuccess(res, prediction);
  } catch (err) {
    next(err);
  }
});

// Multilingual AI Chatbot (English, Hindi, Gujarati)
router.post("/chatbot", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const question = String(req.body.question || "").trim();
    if (!question) throw new AppError("Question is required", 400, "QUESTION_REQUIRED");
    const response = await runMultilingualChatbot({
      userId: req.user!._id.toString(),
      userRole: req.user!.role,
      question,
      language: req.body.language
    });
    return sendSuccess(res, response);
  } catch (err) {
    next(err);
  }
});

// AI Complaint Classification Preview
router.post("/classify-complaint", async (req, res: Response, next: NextFunction) => {
  try {
    const result = classifyComplaintText(
      String(req.body.subject || ""),
      String(req.body.description || "")
    );
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

// AI Security & Anomaly Alerts
router.get("/anomalies", authorize("ADMIN", "SECURITY_GUARD"), async (_req, res: Response, next: NextFunction) => {
  try {
    const alerts = await detectSystemAnomalies();
    return sendSuccess(res, { alerts });
  } catch (err) {
    next(err);
  }
});

// AI Executive Report Summary Generator (100% DB-backed)
router.get("/report-summary", authorize("ADMIN"), async (_req, res: Response, next: NextFunction) => {
  try {
    const [locations, totalSlots, occupiedSlots, sessionsCount, revenueAgg, openComplaints] =
      await Promise.all([
        ParkingLocation.countDocuments({ isActive: true, isDeleted: false }),
        ParkingSlot.countDocuments({ isActive: true }),
        ParkingSlot.countDocuments({ isActive: true, status: { $in: ["OCCUPIED", "RESERVED"] } }),
        ParkingSession.countDocuments(),
        Payment.aggregate([
          { $match: { status: "SUCCESS" } },
          { $group: { _id: null, totalPaise: { $sum: "$totalAmountPaise" } } }
        ]),
        Complaint.countDocuments({ status: { $in: ["OPEN", "ASSIGNED", "IN_PROGRESS"] } })
      ]);

    const occupancyPct = totalSlots > 0 ? Math.round((occupiedSlots / totalSlots) * 100) : 0;
    const totalRevenueRupees = ((revenueAgg[0]?.totalPaise ?? 0) / 100).toFixed(2);
    const recommendations: string[] = [];

    if (occupancyPct > 80) {
      recommendations.push("High utilization detected (>80%). Consider enabling dynamic weekend/peak pricing or opening overflow visitor bays.");
    } else {
      recommendations.push("Capacity utilization is healthy. Promote monthly/weekly pass coupons to boost off-peak occupancy.");
    }
    if (openComplaints > 0) {
      recommendations.push(`${openComplaints} unresolved complaint(s) need staff assignment to maintain SLA.`);
    }

    return sendSuccess(res, {
      generatedAt: new Date().toISOString(),
      metrics: {
        activeLocations: locations,
        totalSlots,
        occupancyPct,
        totalSessions: sessionsCount,
        totalRevenueINR: totalRevenueRupees,
        openComplaints
      },
      summary: `Across ${locations} active parking location(s) (${totalSlots} slots), live occupancy is ${occupancyPct}% with ${sessionsCount} recorded sessions and ₹${totalRevenueRupees} total collected revenue.`,
      recommendations
    });
  } catch (err) {
    next(err);
  }
});

export default router;
