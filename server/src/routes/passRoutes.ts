import { Router, Response, NextFunction } from "express";
import { ParkingPass } from "../models/ParkingPass.js";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { AppError, sendSuccess } from "../utils/response.js";
import { verifyQrPassToken } from "../services/qrPassService.js";

const router = Router();
router.use(authenticate);

router.get("/", async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === "USER") {
      filter.userId = req.user!._id;
    } else if (req.user!.role === "SECURITY_GUARD" && req.user!.assignedLocation) {
      filter.locationId = req.user!.assignedLocation;
    }
    if (req.query.status) filter.status = req.query.status;

    const passes = await ParkingPass.find(filter)
      .populate("locationId", "name code")
      .populate("slotId", "slotNumber")
      .sort({ createdAt: -1 })
      .limit(100);

    return sendSuccess(res, { passes });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/verify",
  authorize("ADMIN", "SECURITY_GUARD"),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { qrData, passCode, markUsed } = req.body as {
        qrData?: string;
        passCode?: string;
        markUsed?: boolean;
      };
      const input = qrData || passCode;
      if (!input) throw new AppError("QR payload or pass code is required", 400, "INPUT_REQUIRED");

      const result = await verifyQrPassToken(input);
      if (!result.valid) {
        return sendSuccess(res, result, 200, `Pass verification failed: ${result.reason}`);
      }

      if (markUsed && result.pass) {
        result.pass.status = "USED";
        result.pass.scannedAt = new Date();
        result.pass.scannedBy = req.user!._id;
        await result.pass.save();
      }

      return sendSuccess(res, result, 200, "Parking pass verified");
    } catch (err) {
      next(err);
    }
  }
);

export default router;
