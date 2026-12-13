import { useState } from "react";
import { Car, Zap, Accessibility, Wrench, Ban, X } from "lucide-react";
import { ParkingSlot, SlotStatus } from "@/types";
import { Badge, Button, Card } from "./ui/primitives";
import { VehicleThumb } from "./VehicleThumb";
import { formatDateTime } from "@/utils/format";

const STATUS_STYLES: Record<SlotStatus, string> = {
  AVAILABLE: "bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25",
  OCCUPIED: "bg-red-500/15 border-red-500 text-red-700 dark:text-red-300 hover:bg-red-500/25",
  RESERVED: "bg-orange-500/15 border-orange-500 text-orange-700 dark:text-orange-300 hover:bg-orange-500/25",
  MAINTENANCE: "bg-yellow-500/15 border-yellow-500 text-yellow-700 dark:text-yellow-300 hover:bg-yellow-500/25",
  DISABLED: "bg-slate-400/20 border-slate-400 text-slate-600 dark:text-slate-400"
};

export function SlotMapGrid({
  slots,
  onStatusChange,
  onSelectSlot,
  canManage = false
}: {
  slots: ParkingSlot[];
  onStatusChange?: (slotId: string, status: SlotStatus, reason?: string) => void;
  onSelectSlot?: (slot: ParkingSlot) => void;
  canManage?: boolean;
}) {
  const [selected, setSelected] = useState<ParkingSlot | null>(null);

  const handleClick = (slot: ParkingSlot) => {
    setSelected(slot);
    onSelectSlot?.(slot);
  };

  return (
    <div className="space-y-4">
      {/* Legend */}
      <div className="flex flex-wrap gap-3 text-xs font-medium">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-emerald-500" /> Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-red-500" /> Occupied
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-orange-500" /> Reserved
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-yellow-500" /> Maintenance
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-slate-400" /> Disabled
        </span>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
        {slots.map((slot) => {
          const activeVehicleType =
            slot.currentSessionId?.vehicleType || slot.currentBookingId?.vehicleType;
          return (
            <button
              key={slot._id}
              type="button"
              onClick={() => handleClick(slot)}
              className={`relative p-3 rounded-xl border-2 text-left transition-all ${STATUS_STYLES[slot.status]} ${
                selected?._id === slot._id ? "ring-2 ring-navy-700 dark:ring-white scale-[1.02]" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-xs">{slot.slotNumber}</span>
                <div className="flex gap-1">
                  {slot.hasEvCharger && <Zap className="h-3.5 w-3.5" />}
                  {slot.isAccessible && <Accessibility className="h-3.5 w-3.5" />}
                  {slot.status === "MAINTENANCE" && <Wrench className="h-3.5 w-3.5" />}
                  {slot.status === "DISABLED" && <Ban className="h-3.5 w-3.5" />}
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <VehicleThumb
                  vehicleType={activeVehicleType}
                  slotCategory={slot.category}
                  compatibleVehicleTypes={slot.compatibleVehicleTypes}
                  size="xs"
                />
                <div className="min-w-0">
                  <div className="text-[10px] opacity-80 truncate">
                    {slot.category.replace(/_/g, " ")}
                  </div>
                  <div className="text-[10px] font-semibold truncate">
                    {slot.currentSessionId?.registrationNumber ||
                      slot.currentBookingId?.registrationNumber ||
                      slot.status}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Slot Detail Modal / Drawer */}
      {selected && (
        <Card className="p-5 border-2 border-navy-600/30">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <VehicleThumb
                vehicleType={
                  selected.currentSessionId?.vehicleType ||
                  selected.currentBookingId?.vehicleType
                }
                slotCategory={selected.category}
                compatibleVehicleTypes={selected.compatibleVehicleTypes}
                size="md"
              />
              <div>
                <div className="flex items-center gap-2">
                  <Car className="h-5 w-5 text-emerald-600" />
                  <h4 className="text-base font-bold">Slot {selected.slotNumber}</h4>
                  <Badge
                    variant={
                      selected.status === "AVAILABLE"
                        ? "success"
                        : selected.status === "OCCUPIED"
                          ? "danger"
                          : selected.status === "RESERVED"
                            ? "warning"
                            : "muted"
                    }
                  >
                    {selected.status}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Floor: {selected.floorId?.name || "—"} • Zone: {selected.zoneId?.name || "—"} •
                  Category: {selected.category.replace(/_/g, " ")} • Distance:{" "}
                  {selected.distanceFromGateMeters}m
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 text-sm">
            <div>
              <span className="text-xs text-slate-500 block">Compatible Vehicles</span>
              <span className="font-medium">{selected.compatibleVehicleTypes.join(", ")}</span>
            </div>
            {selected.currentSessionId && (
              <div>
                <span className="text-xs text-slate-500 block">Active Vehicle & Entry</span>
                <span className="font-semibold">
                  {selected.currentSessionId.registrationNumber} (
                  {selected.currentSessionId.ticketNumber})
                </span>
                <span className="block text-xs text-slate-500">
                  Entered: {formatDateTime(selected.currentSessionId.entryTime)}
                </span>
              </div>
            )}
            {selected.currentBookingId && (
              <div>
                <span className="text-xs text-slate-500 block">Reserved Booking</span>
                <span className="font-semibold">
                  {selected.currentBookingId.bookingCode} •{" "}
                  {selected.currentBookingId.registrationNumber}
                </span>
                <span className="block text-xs text-slate-500">
                  Window: {formatDateTime(selected.currentBookingId.startTime)}
                </span>
              </div>
            )}
            {selected.assignedResidentId && (
              <div>
                <span className="text-xs text-slate-500 block">Permanent Resident</span>
                <span className="font-semibold">
                  {selected.assignedResidentId.fullName} ({selected.assignedResidentId.flatNumber})
                </span>
              </div>
            )}
          </div>

          {canManage && onStatusChange && (
            <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              {selected.status !== "AVAILABLE" && selected.status !== "OCCUPIED" && (
                <Button
                  size="sm"
                  variant="emerald"
                  onClick={() => {
                    onStatusChange(selected._id, "AVAILABLE");
                    setSelected(null);
                  }}
                >
                  Release to Available
                </Button>
              )}
              {selected.status === "AVAILABLE" && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onStatusChange(selected._id, "RESERVED");
                      setSelected(null);
                    }}
                  >
                    Reserve Manually
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onStatusChange(selected._id, "MAINTENANCE", "Manual maintenance block");
                      setSelected(null);
                    }}
                  >
                    Block for Maintenance
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      onStatusChange(selected._id, "DISABLED");
                      setSelected(null);
                    }}
                  >
                    Disable Slot
                  </Button>
                </>
              )}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
