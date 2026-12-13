import { Router, Response, NextFunction } from "express";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import mongoose from "mongoose";
import { ParkingLocation } from "../models/ParkingLocation.js";
import { ParkingSlot } from "../models/ParkingSlot.js";
import { User } from "../models/User.js";
import { Vehicle } from "../models/Vehicle.js";
import { ParkingSession } from "../models/ParkingSession.js";
import { Booking } from "../models/Booking.js";
import { Payment } from "../models/Payment.js";
import { Complaint } from "../models/Complaint.js";
import { Incident } from "../models/Incident.js";
import { GuardShift } from "../models/GuardShift.js";
import { ParkingPass } from "../models/ParkingPass.js";
import { Subscription } from "../models/Subscription.js";
import { Notification } from "../models/Notification.js";
import { Visitor } from "../models/Visitor.js";
import { authenticate, authorize, AuthenticatedRequest } from "../middleware/auth.js";
import { sendSuccess } from "../utils/response.js";
import { getStartOfDayUTC, getLocalHour } from "../utils/timezone.js";
import { env } from "../config/env.js";

export const analyticsRouter = Router();
analyticsRouter.use(authenticate);

// Admin Dashboard KPIs + Charts (100% computed from MongoDB)
analyticsRouter.get(
  "/admin-dashboard",
  authorize("ADMIN"),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const now = new Date();
      const todayStart = getStartOfDayUTC(now);
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

      const [
        totalLocations,
        slotStatusCounts,
        slotCategoryCounts,
        totalUsers,
        totalGuards,
        vehiclesCurrentlyParked,
        todayEntries,
        todayExits,
        todayRevenueAgg,
        monthlyRevenueAgg,
        pendingPaymentsCount,
        activeComplaintsCount,
        upcomingReservationsCount,
        avgDurationAgg,
        recentSessions,
        recentBookings,
        weeklySessions,
        monthlyPayments,
        vehicleDistAgg,
        locationUsageAgg,
        paymentMethodAgg,
        bookingTrendAgg
      ] = await Promise.all([
        ParkingLocation.countDocuments({ isActive: true, isDeleted: false }),
        ParkingSlot.aggregate([
          { $match: { isActive: true } },
          { $group: { _id: "$status", count: { $sum: 1 } } }
        ]),
        ParkingSlot.aggregate([
          { $match: { isActive: true } },
          { $group: { _id: "$category", count: { $sum: 1 } } }
        ]),
        User.countDocuments({ role: "USER", isDeleted: false }),
        User.countDocuments({ role: "SECURITY_GUARD", isDeleted: false }),
        ParkingSession.countDocuments({ status: { $in: ["ACTIVE", "OVERSTAYED"] } }),
        ParkingSession.countDocuments({ entryTime: { $gte: todayStart } }),
        ParkingSession.countDocuments({ exitTime: { $gte: todayStart }, status: "COMPLETED" }),
        Payment.aggregate([
          { $match: { status: "SUCCESS", paidAt: { $gte: todayStart } } },
          { $group: { _id: null, total: { $sum: "$totalAmountPaise" } } }
        ]),
        Payment.aggregate([
          { $match: { status: "SUCCESS", paidAt: { $gte: monthStart } } },
          { $group: { _id: null, total: { $sum: "$totalAmountPaise" } } }
        ]),
        Payment.countDocuments({ status: "PENDING" }),
        Complaint.countDocuments({ status: { $in: ["OPEN", "ASSIGNED", "IN_PROGRESS"] } }),
        Booking.countDocuments({ status: { $in: ["PENDING", "CONFIRMED"] }, startTime: { $gte: now } }),
        ParkingSession.aggregate([
          { $match: { status: "COMPLETED", durationMinutes: { $gt: 0 } } },
          { $group: { _id: null, avgMinutes: { $avg: "$durationMinutes" } } }
        ]),
        ParkingSession.find()
          .populate("locationId", "name")
          .populate("slotId", "slotNumber")
          .sort({ createdAt: -1 })
          .limit(6),
        Booking.find()
          .populate("locationId", "name")
          .populate("slotId", "slotNumber")
          .sort({ createdAt: -1 })
          .limit(6),
        ParkingSession.find({ entryTime: { $gte: sevenDaysAgo } }).select(
          "entryTime exitTime status locationId"
        ),
        Payment.aggregate([
          { $match: { status: "SUCCESS", paidAt: { $ne: null } } },
          {
            $group: {
              _id: {
                year: { $year: "$paidAt" },
                month: { $month: "$paidAt" }
              },
              revenuePaise: { $sum: "$totalAmountPaise" },
              count: { $sum: 1 }
            }
          },
          { $sort: { "_id.year": 1, "_id.month": 1 } },
          { $limit: 12 }
        ]),
        Vehicle.aggregate([
          { $match: { isActive: true } },
          { $group: { _id: "$vehicleType", count: { $sum: 1 } } }
        ]),
        ParkingSession.aggregate([
          {
            $group: {
              _id: "$locationId",
              sessions: { $sum: 1 },
              revenuePaise: { $sum: "$totalAmountPaise" }
            }
          },
          {
            $lookup: {
              from: "parking_locations",
              localField: "_id",
              foreignField: "_id",
              as: "location"
            }
          },
          { $unwind: { path: "$location", preserveNullAndEmptyArrays: true } }
        ]),
        Payment.aggregate([
          { $match: { status: "SUCCESS" } },
          {
            $group: {
              _id: "$paymentMethod",
              count: { $sum: 1 },
              totalPaise: { $sum: "$totalAmountPaise" }
            }
          }
        ]),
        Booking.aggregate([
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
              bookings: { $sum: 1 }
            }
          },
          { $sort: { _id: 1 } },
          { $limit: 14 }
        ])
      ]);

      const statusMap: Record<string, number> = {
        AVAILABLE: 0,
        OCCUPIED: 0,
        RESERVED: 0,
        MAINTENANCE: 0,
        DISABLED: 0
      };
      for (const row of slotStatusCounts) statusMap[row._id] = row.count;
      const totalSlots = Object.values(statusMap).reduce((a, b) => a + b, 0);

      const catMap: Record<string, number> = {};
      for (const row of slotCategoryCounts) catMap[row._id] = row.count;

      const occupancyPercent =
        totalSlots > 0
          ? Math.round(((statusMap.OCCUPIED + statusMap.RESERVED) / totalSlots) * 100)
          : 0;

      // Peak parking hours & daily entry/exit over last 7 days
      const hourCounts = Array.from({ length: 24 }, (_, hour) => ({
        hour: `${String(hour).padStart(2, "0")}:00`,
        entries: 0
      }));
      const dailyMap = new Map<string, { date: string; entries: number; exits: number }>();
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        const key = d.toISOString().slice(0, 10);
        dailyMap.set(key, { date: key, entries: 0, exits: 0 });
      }

      for (const s of weeklySessions) {
        const h = getLocalHour(s.entryTime);
        hourCounts[h].entries += 1;
        const entryKey = s.entryTime.toISOString().slice(0, 10);
        if (dailyMap.has(entryKey)) dailyMap.get(entryKey)!.entries += 1;
        if (s.exitTime) {
          const exitKey = s.exitTime.toISOString().slice(0, 10);
          if (dailyMap.has(exitKey)) dailyMap.get(exitKey)!.exits += 1;
        }
      }

      const sortedHours = [...hourCounts].sort((a, b) => b.entries - a.entries);
      const peakParkingHours = sortedHours
        .filter((h) => h.entries > 0)
        .slice(0, 3)
        .map((h) => h.hour);

      const dailyEntryExitChart = Array.from(dailyMap.values());
      const weeklyOccupancyChart = dailyEntryExitChart.map((d) => ({
        date: d.date,
        occupancyPercent: totalSlots > 0 ? Math.min(100, Math.round((d.entries / totalSlots) * 100)) : 0,
        sessions: d.entries
      }));

      const recentActivities = [
        ...recentSessions.map((s) => ({
          id: s._id,
          type: s.status === "COMPLETED" ? "EXIT" : "ENTRY",
          title: `${s.registrationNumber} ${s.status === "COMPLETED" ? "checked out" : "checked in"} at ${(s.locationId as any)?.name || "Location"}`,
          subtitle: `Ticket ${s.ticketNumber} • Slot ${(s.slotId as any)?.slotNumber || "-"}`,
          timestamp: s.updatedAt
        })),
        ...recentBookings.map((b) => ({
          id: b._id,
          type: "BOOKING",
          title: `Booking ${b.bookingCode} (${b.status})`,
          subtitle: `${b.registrationNumber} • ${(b.locationId as any)?.name || "Location"}`,
          timestamp: b.createdAt
        }))
      ]
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 10);

      return sendSuccess(res, {
        kpis: {
          totalLocations,
          totalSlots,
          availableSlots: statusMap.AVAILABLE,
          occupiedSlots: statusMap.OCCUPIED,
          reservedSlots: statusMap.RESERVED,
          maintenanceSlots: statusMap.MAINTENANCE,
          disabledSlots: statusMap.DISABLED,
          twoWheelerCount: catMap.TWO_WHEELER ?? 0,
          fourWheelerCount: catMap.FOUR_WHEELER ?? 0,
          evCount: catMap.ELECTRIC_VEHICLE ?? 0,
          totalUsers,
          totalGuards,
          vehiclesCurrentlyParked,
          todayEntries,
          todayExits,
          todayRevenuePaise: todayRevenueAgg[0]?.total ?? 0,
          monthlyRevenuePaise: monthlyRevenueAgg[0]?.total ?? 0,
          pendingPaymentsCount,
          activeComplaintsCount,
          upcomingReservationsCount,
          occupancyPercent,
          averageDurationMinutes: Math.round(avgDurationAgg[0]?.avgMinutes ?? 0),
          peakParkingHours
        },
        charts: {
          dailyEntryExitChart,
          weeklyOccupancyChart,
          monthlyRevenueChart: monthlyPayments.map((m) => ({
            month: `${m._id.year}-${String(m._id.month).padStart(2, "0")}`,
            revenueRupees: Math.round(m.revenuePaise / 100),
            transactions: m.count
          })),
          vehicleTypeDistribution: vehicleDistAgg.map((v) => ({
            type: v._id,
            count: v.count
          })),
          parkingUsageByLocation: locationUsageAgg.map((l) => ({
            locationName: l.location?.name || "Unknown",
            sessions: l.sessions,
            revenueRupees: Math.round((l.revenuePaise || 0) / 100)
          })),
          peakHourAnalysis: hourCounts,
          paymentMethodDistribution: paymentMethodAgg.map((p) => ({
            method: p._id,
            count: p.count,
            revenueRupees: Math.round(p.totalPaise / 100)
          })),
          bookingTrends: bookingTrendAgg.map((b) => ({
            date: b._id,
            bookings: b.bookings
          }))
        },
        recentActivities
      });
    } catch (err) {
      next(err);
    }
  }
);

// Guard Dashboard KPIs (scoped to assigned location)
analyticsRouter.get(
  "/guard-dashboard",
  authorize("SECURITY_GUARD", "ADMIN"),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const locationId =
        req.user!.role === "SECURITY_GUARD"
          ? req.user!.assignedLocation
          : req.query.locationId;

      if (!locationId) {
        return sendSuccess(res, { unassigned: true });
      }

      const todayStart = getStartOfDayUTC();
      const [
        location,
        slots,
        activeSessions,
        todayEntries,
        todayExits,
        expectedBookings,
        pendingIncidents,
        currentShift
      ] = await Promise.all([
        ParkingLocation.findById(locationId),
        ParkingSlot.find({ locationId, isActive: true }),
        ParkingSession.find({ locationId, status: { $in: ["ACTIVE", "OVERSTAYED"] } })
          .populate("slotId", "slotNumber")
          .sort({ entryTime: -1 }),
        ParkingSession.countDocuments({ locationId, entryTime: { $gte: todayStart } }),
        ParkingSession.countDocuments({
          locationId,
          exitTime: { $gte: todayStart },
          status: "COMPLETED"
        }),
        Booking.find({
          locationId,
          status: "CONFIRMED",
          endTime: { $gte: new Date() }
        })
          .populate("userId", "fullName mobileNumber")
          .populate("slotId", "slotNumber")
          .sort({ startTime: 1 })
          .limit(15),
        Incident.countDocuments({ locationId, status: { $in: ["OPEN", "UNDER_REVIEW"] } }),
        GuardShift.findOne({ guardId: req.user!._id, status: { $in: ["ACTIVE", "SCHEDULED"] } }).sort({
          shiftDate: -1
        })
      ]);

      let aiServiceOnline = false;
      try {
        const resp = await fetch(`${env.AI_SERVICE_URL}/health`, {
          signal: AbortSignal.timeout(1500)
        });
        aiServiceOnline = resp.ok;
      } catch {
        aiServiceOnline = false;
      }

      const availableSlots = slots.filter((s) => s.status === "AVAILABLE").length;
      const occupiedSlots = slots.filter((s) => s.status === "OCCUPIED").length;
      const reservedSlots = slots.filter((s) => s.status === "RESERVED").length;

      return sendSuccess(res, {
        location,
        assignedGate: req.user!.assignedGate,
        currentShift,
        kpis: {
          totalCapacity: slots.length,
          availableSlots,
          occupiedSlots,
          reservedSlots,
          todayEntries,
          todayExits,
          vehiclesInside: activeSessions.length,
          expectedArrivals: expectedBookings.length,
          pendingIncidents,
          aiCameraStatus: aiServiceOnline ? "ONLINE" : "FALLBACK_READY"
        },
        activeSessions,
        expectedBookings
      });
    } catch (err) {
      next(err);
    }
  }
);

// User Dashboard KPIs
analyticsRouter.get(
  "/user-dashboard",
  authorize("USER", "ADMIN"),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = req.user!._id;
      const now = new Date();

      const [
        vehicles,
        locations,
        availableSlotsCount,
        activeSession,
        upcomingBookings,
        recentHistory,
        pendingPayments,
        expenseAgg,
        activePasses,
        unreadNotifications,
        openComplaints,
        activeSubscriptions
      ] = await Promise.all([
        Vehicle.find({ ownerId: uid, isActive: true }),
        ParkingLocation.find({ isActive: true, isDeleted: false }).select("name city address hasEvCharging"),
        ParkingSlot.countDocuments({ status: "AVAILABLE", isActive: true }),
        ParkingSession.findOne({ userId: uid, status: { $in: ["ACTIVE", "OVERSTAYED"] } })
          .populate("locationId", "name address")
          .populate("slotId", "slotNumber")
          .populate("passId", "passCode qrDataUrl"),
        Booking.find({ userId: uid, status: { $in: ["PENDING", "CONFIRMED"] }, endTime: { $gte: now } })
          .populate("locationId", "name address")
          .populate("slotId", "slotNumber")
          .sort({ startTime: 1 })
          .limit(5),
        ParkingSession.find({ userId: uid, status: "COMPLETED" })
          .populate("locationId", "name")
          .populate("slotId", "slotNumber")
          .sort({ exitTime: -1 })
          .limit(5),
        Payment.find({ userId: uid, status: "PENDING" }),
        Payment.aggregate([
          { $match: { userId: new mongoose.Types.ObjectId(uid.toString()), status: "SUCCESS" } },
          { $group: { _id: null, total: { $sum: "$totalAmountPaise" } } }
        ]),
        ParkingPass.find({ userId: uid, status: "ACTIVE", expiresAt: { $gte: now } })
          .populate("locationId", "name")
          .populate("slotId", "slotNumber"),
        Notification.countDocuments({ userId: uid, isRead: false }),
        Complaint.countDocuments({ userId: uid, status: { $in: ["OPEN", "ASSIGNED", "IN_PROGRESS"] } }),
        Subscription.find({ userId: uid, status: "ACTIVE", endDate: { $gte: now } }).populate(
          "locationId",
          "name"
        )
      ]);

      return sendSuccess(res, {
        kpis: {
          registeredVehiclesCount: vehicles.length,
          availableLocationsCount: locations.length,
          availableSlotsCount,
          upcomingBookingsCount: upcomingBookings.length,
          pendingPaymentsCount: pendingPayments.length,
          totalExpensesPaise: expenseAgg[0]?.total ?? 0,
          activePassesCount: activePasses.length,
          unreadNotifications,
          openComplaints,
          activeSubscriptionsCount: activeSubscriptions.length
        },
        activeSession,
        upcomingBookings,
        recentHistory,
        vehicles,
        activePasses,
        activeSubscriptions
      });
    } catch (err) {
      next(err);
    }
  }
);

// Reports Router (Filtered Reports + CSV/Excel/PDF exports)
export const reportRouter = Router();
reportRouter.use(authenticate, authorize("ADMIN"));

async function fetchReportData(type: string, query: Record<string, any>) {
  const from = query.from ? new Date(String(query.from)) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const to = query.to ? new Date(String(query.to)) : new Date();
  const locationFilter = query.locationId ? { locationId: query.locationId } : {};
  const vehicleFilter = query.vehicleType ? { vehicleType: query.vehicleType } : {};

  if (type === "revenue" || type === "pending-payments") {
    const filter: Record<string, unknown> = {
      createdAt: { $gte: from, $lte: to },
      ...locationFilter
    };
    filter.status = type === "pending-payments" ? "PENDING" : query.status || "SUCCESS";
    const rows = await Payment.find(filter)
      .populate("locationId", "name")
      .populate("userId", "fullName email")
      .sort({ createdAt: -1 })
      .limit(500);
    return rows.map((r) => ({
      TransactionID: r.transactionId,
      Location: (r.locationId as any)?.name || "N/A",
      User: (r.userId as any)?.fullName || "Walk-in",
      Method: r.paymentMethod,
      Status: r.status,
      AmountINR: (r.totalAmountPaise / 100).toFixed(2),
      Date: r.createdAt.toISOString()
    }));
  }

  if (type === "bookings" || type === "cancellations") {
    const filter: Record<string, unknown> = {
      createdAt: { $gte: from, $lte: to },
      ...locationFilter,
      ...vehicleFilter
    };
    if (type === "cancellations") filter.status = "CANCELLED";
    else if (query.status) filter.status = query.status;

    const rows = await Booking.find(filter)
      .populate("locationId", "name")
      .populate("slotId", "slotNumber")
      .populate("userId", "fullName")
      .sort({ createdAt: -1 })
      .limit(500);
    return rows.map((b) => ({
      BookingCode: b.bookingCode,
      Plate: b.registrationNumber,
      VehicleType: b.vehicleType,
      Location: (b.locationId as any)?.name || "N/A",
      Slot: (b.slotId as any)?.slotNumber || "N/A",
      User: (b.userId as any)?.fullName || "N/A",
      Status: b.status,
      TotalINR: (b.pricingSnapshot.totalPaise / 100).toFixed(2),
      StartTime: b.startTime.toISOString()
    }));
  }

  if (type === "complaints") {
    const rows = await Complaint.find({
      createdAt: { $gte: from, $lte: to },
      ...locationFilter
    })
      .populate("locationId", "name")
      .populate("userId", "fullName")
      .sort({ createdAt: -1 })
      .limit(500);
    return rows.map((c) => ({
      Code: c.complaintCode,
      Category: c.category,
      Priority: c.priority,
      Status: c.status,
      Subject: c.subject,
      Location: (c.locationId as any)?.name || "General",
      User: (c.userId as any)?.fullName || "N/A",
      Date: c.createdAt.toISOString()
    }));
  }

  if (type === "visitors") {
    const rows = await Visitor.find({
      createdAt: { $gte: from, $lte: to },
      ...locationFilter
    })
      .populate("locationId", "name")
      .sort({ createdAt: -1 })
      .limit(500);
    return rows.map((v) => ({
      Visitor: v.visitorName,
      Mobile: v.mobileNumber,
      Plate: v.registrationNumber,
      Visiting: v.visitingFlatOrOffice,
      Location: (v.locationId as any)?.name || "N/A",
      Status: v.approvalStatus,
      Date: v.createdAt.toISOString()
    }));
  }

  if (type === "guard-performance") {
    const shifts = await GuardShift.find({
      shiftDate: { $gte: from, $lte: to },
      ...locationFilter
    })
      .populate("guardId", "fullName employeeId")
      .populate("locationId", "name")
      .limit(500);
    return shifts.map((s) => ({
      EmployeeID: (s.guardId as any)?.employeeId || "N/A",
      GuardName: (s.guardId as any)?.fullName || "N/A",
      Location: (s.locationId as any)?.name || "N/A",
      Gate: s.gate,
      Status: s.status,
      Entries: s.entriesRecorded,
      Exits: s.exitsRecorded,
      Incidents: s.incidentsReported,
      ShiftDate: s.shiftDate.toISOString().slice(0, 10)
    }));
  }

  // Default: parking activity / entry-exit
  const rows = await ParkingSession.find({
    entryTime: { $gte: from, $lte: to },
    ...locationFilter,
    ...vehicleFilter
  })
    .populate("locationId", "name")
    .populate("slotId", "slotNumber")
    .sort({ entryTime: -1 })
    .limit(500);

  return rows.map((s) => ({
    Ticket: s.ticketNumber,
    Plate: s.registrationNumber,
    VehicleType: s.vehicleType,
    Location: (s.locationId as any)?.name || "N/A",
    Slot: (s.slotId as any)?.slotNumber || "N/A",
    Status: s.status,
    DurationMin: s.durationMinutes,
    TotalINR: (s.totalAmountPaise / 100).toFixed(2),
    EntryTime: s.entryTime.toISOString()
  }));
}

reportRouter.get("/", async (req, res: Response, next: NextFunction) => {
  try {
    const type = String(req.query.type || "activity");
    const rows = await fetchReportData(type, req.query);
    return sendSuccess(res, { type, count: rows.length, rows });
  } catch (err) {
    next(err);
  }
});

reportRouter.get("/export", async (req, res: Response, next: NextFunction) => {
  try {
    const type = String(req.query.type || "activity");
    const format = String(req.query.format || "csv").toLowerCase();
    const rows = await fetchReportData(type, req.query);

    if (format === "excel" || format === "xlsx") {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Report");
      if (rows.length > 0) {
        const headers = Object.keys(rows[0]);
        sheet.addRow(headers);
        for (const r of rows) {
          sheet.addRow(headers.map((h) => (r as any)[h]));
        }
      }
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader("Content-Disposition", `attachment; filename="parksmart-${type}-report.xlsx"`);
      await workbook.xlsx.write(res);
      return res.end();
    }

    if (format === "pdf") {
      const doc = new PDFDocument({ margin: 36, size: "A4", layout: "landscape" });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="parksmart-${type}-report.pdf"`);
      doc.pipe(res);
      doc.fontSize(16).text(`ParkSmart AI — ${type.toUpperCase()} Report`);
      doc.fontSize(9).text(`Generated: ${new Date().toISOString()} | Total Records: ${rows.length}`);
      doc.moveDown();
      for (const row of rows.slice(0, 60)) {
        doc.fontSize(8).text(Object.entries(row).map(([k, v]) => `${k}: ${v}`).join(" | "));
        doc.moveDown(0.25);
      }
      doc.end();
      return;
    }

    // CSV default
    const headers = rows.length > 0 ? Object.keys(rows[0]) : ["Message"];
    const csvLines = [
      headers.join(","),
      ...(rows.length > 0
        ? rows.map((r) =>
            headers.map((h) => `"${String((r as any)[h] ?? "").replace(/"/g, '""')}"`).join(",")
          )
        : ['"No records found"'])
    ];
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="parksmart-${type}-report.csv"`);
    return res.send(csvLines.join("\n"));
  } catch (err) {
    next(err);
  }
});
