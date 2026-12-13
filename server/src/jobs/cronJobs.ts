import cron from "node-cron";
import { Booking } from "../models/Booking.js";
import { ParkingSlot } from "../models/ParkingSlot.js";
import { ParkingPass } from "../models/ParkingPass.js";
import { ParkingSession } from "../models/ParkingSession.js";
import { Subscription } from "../models/Subscription.js";
import { SystemSetting } from "../models/SystemSetting.js";
import { createNotification } from "../services/notificationService.js";
import { emitSlotUpdate } from "../sockets/socketService.js";

export function startCronJobs() {
  // Run every 5 minutes: expire un-checked-in bookings past endTime, flag overstays, send subscription expiry reminders
  cron.schedule("*/5 * * * *", async () => {
    try {
      const now = new Date();

      // 1. Expire bookings past endTime
      const expiredBookings = await Booking.find({
        status: { $in: ["PENDING", "CONFIRMED"] },
        endTime: { $lt: now }
      });

      for (const b of expiredBookings) {
        b.status = "EXPIRED";
        await b.save();

        await ParkingSlot.updateOne(
          { _id: b.slotId, currentBookingId: b._id, status: "RESERVED" },
          { $set: { status: "AVAILABLE" }, $unset: { currentBookingId: "" } }
        );
        emitSlotUpdate(b.locationId.toString(), { action: "RELEASED", slotId: b.slotId });
      }

      // 2. Expire old parking passes
      await ParkingPass.updateMany(
        { status: "ACTIVE", expiresAt: { $lt: now } },
        { $set: { status: "EXPIRED" } }
      );

      // 3. Flag overstayed active sessions
      const setting = await SystemSetting.findOne({ key: "GLOBAL" });
      const thresholdMs = (setting?.overstayAlertThresholdMinutes ?? 30) * 60 * 1000;
      const overstayCutoff = new Date(now.getTime() - thresholdMs);

      const overstayedSessions = await ParkingSession.find({
        status: "ACTIVE",
        expectedExitTime: { $lt: overstayCutoff }
      });

      for (const s of overstayedSessions) {
        s.status = "OVERSTAYED";
        await s.save();
        if (s.userId) {
          await createNotification({
            userId: s.userId,
            title: "Parking Duration Exceeded",
            message: `Your vehicle ${s.registrationNumber} has exceeded its expected exit time. Overtime rates apply.`,
            category: "EXPIRY",
            actionUrl: "/user/active-parking"
          });
        }
      }

      // 4. Subscription expiration sweep & 3-day reminder
      await Subscription.updateMany(
        { status: "ACTIVE", endDate: { $lt: now } },
        { $set: { status: "EXPIRED" } }
      );

      const threeDaysOut = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
      const expiringSoon = await Subscription.find({
        status: "ACTIVE",
        reminderSent: false,
        endDate: { $gte: now, $lte: threeDaysOut }
      });

      for (const sub of expiringSoon) {
        sub.reminderSent = true;
        await sub.save();
        await createNotification({
          userId: sub.userId,
          title: "Parking Subscription Expiring Soon",
          message: `Subscription ${sub.subscriptionCode} (${sub.registrationNumber}) expires on ${sub.endDate.toDateString()}.`,
          category: "SUBSCRIPTION",
          actionUrl: "/user/subscriptions"
        });
      }
    } catch (err) {
      console.error("[CronJobs] Sweep error:", err);
    }
  });
}
