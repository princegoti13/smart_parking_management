import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Car,
  MapPin,
  CalendarCheck,
  Clock,
  CreditCard,
  QrCode,
  Sparkles,
  Plus,
  Trash2,
  Star
} from "lucide-react";
import { api } from "@/services/api";
import { SlotMapGrid } from "@/components/SlotMapGrid";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  Label,
  Select,
  Skeleton
} from "@/components/ui/primitives";
import { VehicleThumb } from "@/components/VehicleThumb";
import { formatDateTime, formatDuration, formatINR } from "@/utils/format";
import { ParkingLocation, ParkingSlot, Vehicle } from "@/types";

export function UserDashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["user-dashboard"],
    queryFn: async () => (await api.get("/analytics/user-dashboard")).data.data
  });

  if (isLoading) return <Skeleton className="h-96" />;
  if (error || !data) return <ErrorBanner message="Failed to load your dashboard." />;

  const { kpis, activeSession, upcomingBookings, activePasses, activeSubscriptions } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">My Parking Dashboard</h1>
          <p className="text-xs text-slate-500">Live overview of your vehicles, passes, bookings & expenses</p>
        </div>
        <Link to="/user/book-parking">
          <Button variant="emerald"><Plus className="h-4 w-4" /> Book Parking</Button>
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          ["Registered Vehicles", kpis.registeredVehiclesCount],
          ["Available Slots", kpis.availableSlotsCount],
          ["Upcoming Bookings", kpis.upcomingBookingsCount],
          ["Active Passes", kpis.activePassesCount],
          ["Total Expenses", formatINR(kpis.totalExpensesPaise)]
        ].map(([label, val]) => (
          <Card key={String(label)} className="p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="text-xl font-bold mt-1">{val}</p>
          </Card>
        ))}
      </div>

      {activeSession && (
        <Card className="p-5 border-2 border-emerald-500/40 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3.5">
            <VehicleThumb vehicleType={activeSession.vehicleType} size="md" />
            <div>
              <Badge variant="success">Active Parking Session</Badge>
              <h3 className="font-bold text-lg mt-1 font-mono">{activeSession.registrationNumber}</h3>
              <p className="text-xs text-slate-500">
                {activeSession.locationId?.name} • Slot <b>{activeSession.slotId?.slotNumber}</b> • Entered {formatDateTime(activeSession.entryTime)}
              </p>
            </div>
          </div>
          <Link to="/user/active-parking">
            <Button variant="emerald" size="sm">View Live Timer & QR</Button>
          </Link>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-bold text-sm">Upcoming Reservations</h3>
            <Link to="/user/bookings" className="text-xs text-emerald-600 hover:underline">View all</Link>
          </div>
          {!upcomingBookings?.length ? (
            <p className="text-xs text-slate-500">No upcoming bookings.</p>
          ) : (
            <div className="space-y-2.5">
              {upcomingBookings.map((b: any) => (
                <div key={b._id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex justify-between items-center text-xs">
                  <div>
                    <span className="font-mono font-bold">{b.bookingCode}</span> • {b.locationId?.name}
                    <span className="block text-slate-500">Slot {b.slotId?.slotNumber} • {formatDateTime(b.startTime)}</span>
                  </div>
                  <Badge variant="info">{b.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-bold text-sm">Active Subscriptions & Passes</h3>
            <Link to="/user/passes" className="text-xs text-emerald-600 hover:underline">Manage passes</Link>
          </div>
          <p className="text-xs text-slate-500 mb-3">
            Active Passes: <b>{activePasses?.length ?? 0}</b> • Active Subscriptions: <b>{activeSubscriptions?.length ?? 0}</b> • Open Complaints: <b>{kpis.openComplaints}</b>
          </p>
          {(activeSubscriptions || []).map((sub: any) => (
            <div key={sub._id} className="p-3 rounded-xl bg-emerald-500/10 text-xs flex justify-between items-center">
              <span><b>{sub.planType}</b> ({sub.registrationNumber}) at {sub.locationId?.name}</span>
              <Badge variant="success">Valid till {formatDateTime(sub.endDate)}</Badge>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
}

export function UserFindParkingPage() {
  const [search, setSearch] = useState("");
  const [evOnly, setEvOnly] = useState(false);
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [selectedLocId, setSelectedLocId] = useState<string>("");

  const { data: locations, isLoading } = useQuery({
    queryKey: ["locations", search, evOnly, accessibleOnly],
    queryFn: async () =>
      (
        await api.get("/locations", {
          params: {
            search: search || undefined,
            hasEvCharging: evOnly ? "true" : undefined,
            hasAccessibleParking: accessibleOnly ? "true" : undefined
          }
        })
      ).data.data.locations as ParkingLocation[]
  });

  const { data: slots } = useQuery({
    queryKey: ["slots", "user-find", selectedLocId],
    queryFn: async () => (await api.get("/slots", { params: { locationId: selectedLocId } })).data.data.slots as ParkingSlot[],
    enabled: Boolean(selectedLocId)
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Find Real-Time Parking</h1>
      <Card className="p-4 flex flex-wrap gap-4 items-center">
        <Input className="w-64" placeholder="Search city or location..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={evOnly} onChange={(e) => setEvOnly(e.target.checked)} /> EV Charging
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={accessibleOnly} onChange={(e) => setAccessibleOnly(e.target.checked)} /> Accessible Parking
        </label>
      </Card>

      {isLoading ? <Skeleton className="h-48" /> : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(locations || []).map((loc) => (
            <Card key={loc._id} className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center">
                  <Badge variant="info">{loc.city}</Badge>
                  <Badge variant="success">{loc.slotSummary?.AVAILABLE ?? 0} Free</Badge>
                </div>
                <h3 className="font-bold text-base mt-2">{loc.name}</h3>
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {loc.address}</p>
              </div>
              <div className="flex gap-2 mt-4">
                <Button size="sm" variant="outline" className="flex-1" onClick={() => setSelectedLocId(loc._id)}>
                  View Map
                </Button>
                <Link to={`/user/book-parking?locationId=${loc._id}`} className="flex-1">
                  <Button size="sm" variant="emerald" className="w-full">Book</Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      {selectedLocId && slots && (
        <Card className="p-5">
          <h3 className="font-bold text-sm mb-4">Live Slot Availability Map</h3>
          <SlotMapGrid slots={slots} />
        </Card>
      )}
    </div>
  );
}

export function UserBookParkingPage() {
  const qc = useQueryClient();
  const [locationId, setLocationId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [slotId, setSlotId] = useState("");
  const [startTime, setStartTime] = useState(new Date(Date.now() + 15 * 60000).toISOString().slice(0, 16));
  const [endTime, setEndTime] = useState(new Date(Date.now() + 135 * 60000).toISOString().slice(0, 16));
  const [couponCode, setCouponCode] = useState("");
  const [estimate, setEstimate] = useState<any>(null);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [bookingCreated, setBookingCreated] = useState<any>(null);
  const [errMsg, setErrMsg] = useState("");

  const { data: locations } = useQuery({
    queryKey: ["locations"],
    queryFn: async () => (await api.get("/locations")).data.data.locations as ParkingLocation[]
  });
  const { data: vehicles } = useQuery({
    queryKey: ["vehicles"],
    queryFn: async () => (await api.get("/vehicles")).data.data.vehicles as Vehicle[]
  });
  const selectedVehicle = (vehicles || []).find((v) => v._id === vehicleId);

  const { data: slots } = useQuery({
    queryKey: ["slots", "book", locationId, selectedVehicle?.vehicleType],
    queryFn: async () =>
      (
        await api.get("/slots", {
          params: {
            locationId,
            status: "AVAILABLE",
            vehicleType: selectedVehicle?.vehicleType
          }
        })
      ).data.data.slots as ParkingSlot[],
    enabled: Boolean(locationId && selectedVehicle)
  });

  useEffect(() => {
    if (locationId && selectedVehicle) {
      api
        .post("/ai/recommend-slots", {
          locationId,
          vehicleType: selectedVehicle.vehicleType,
          startTime,
          endTime
        })
        .then((r) => setRecommendations(r.data.data.recommendations || []))
        .catch(() => setRecommendations([]));
    }
  }, [locationId, selectedVehicle?.vehicleType, startTime, endTime]);

  const calculateEstimate = async () => {
    if (!locationId || !selectedVehicle) return;
    setErrMsg("");
    try {
      const res = await api.post("/bookings/estimate", {
        locationId,
        slotId: slotId || undefined,
        vehicleType: selectedVehicle.vehicleType,
        startTime,
        endTime,
        couponCode: couponCode || undefined
      });
      setEstimate(res.data.data.estimate);
    } catch (err: any) {
      setErrMsg(err.response?.data?.message || "Failed to calculate estimate");
    }
  };

  const confirmMutation = useMutation({
    mutationFn: () =>
      api.post("/bookings", {
        locationId,
        slotId,
        vehicleId: selectedVehicle?._id,
        registrationNumber: selectedVehicle?.registrationNumber,
        vehicleType: selectedVehicle?.vehicleType,
        startTime,
        endTime,
        couponCode: couponCode || undefined
      }),
    onSuccess: (res) => {
      setBookingCreated(res.data.data);
      setErrMsg("");
      qc.invalidateQueries({ queryKey: ["bookings"] });
      qc.invalidateQueries({ queryKey: ["slots"] });
    },
    onError: (err: any) => setErrMsg(err.response?.data?.message || "Booking failed")
  });

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <CalendarCheck className="h-6 w-6 text-emerald-600" /> Online Parking Reservation
      </h1>

      {errMsg && <ErrorBanner message={errMsg} />}

      {bookingCreated ? (
        <Card className="p-6 border-2 border-emerald-500 space-y-4">
          <Badge variant="success">Booking Confirmed</Badge>
          <h2 className="text-xl font-bold font-mono">{bookingCreated.booking.bookingCode}</h2>
          <p className="text-sm">
            Plate: <b>{bookingCreated.booking.registrationNumber}</b> • Total:{" "}
            <b>{formatINR(bookingCreated.booking.pricingSnapshot.totalPaise)}</b>
          </p>
          {bookingCreated.pass?.qrDataUrl && (
            <img src={bookingCreated.pass.qrDataUrl} alt="Booking QR Pass" className="w-40 h-40 rounded-xl border" />
          )}
          <div className="flex gap-3">
            <Link to="/user/bookings"><Button variant="emerald">View My Bookings</Button></Link>
            <Button variant="outline" onClick={() => setBookingCreated(null)}>Book Another</Button>
          </div>
        </Card>
      ) : (
        <Card className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>1. Select Parking Location</Label>
              <Select value={locationId} onChange={(e) => { setLocationId(e.target.value); setSlotId(""); }}>
                <option value="">Choose location...</option>
                {(locations || []).map((l) => (
                  <option key={l._id} value={l._id}>{l.name} ({l.slotSummary?.AVAILABLE ?? 0} free)</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>2. Select Your Vehicle</Label>
              <div className="flex items-center gap-2.5">
                {selectedVehicle && (
                  <VehicleThumb
                    vehicleType={selectedVehicle.vehicleType}
                    photoUrl={selectedVehicle.photoUrl}
                    size="sm"
                  />
                )}
                <Select value={vehicleId} onChange={(e) => { setVehicleId(e.target.value); setSlotId(""); }}>
                  <option value="">Choose vehicle...</option>
                  {(vehicles || []).map((v) => (
                    <option key={v._id} value={v._id}>{v.registrationNumber} — {v.brand} {v.vehicleModel} ({v.vehicleType})</option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <Label>3. Arrival Date & Time</Label>
              <Input type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </div>
            <div>
              <Label>4. Departure Date & Time</Label>
              <Input type="datetime-local" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          </div>

          {recommendations.length > 0 && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-2">
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" /> AI Recommended Slots
              </p>
              <div className="flex flex-wrap gap-2">
                {recommendations.map((rec: any) => (
                  <button
                    key={rec.slot._id}
                    type="button"
                    onClick={() => setSlotId(rec.slot._id)}
                    className={`px-3 py-2 rounded-xl text-xs border text-left transition ${
                      slotId === rec.slot._id
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <span className="font-bold block">{rec.slot.slotNumber}</span>
                    <span className="opacity-80">{rec.reasons[0]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>5. Or Pick Any Compatible Available Slot</Label>
              <Select value={slotId} onChange={(e) => setSlotId(e.target.value)}>
                <option value="">Select slot...</option>
                {(slots || []).map((s) => (
                  <option key={s._id} value={s._id}>{s.slotNumber} ({s.category})</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>6. Discount Coupon (Try PARK20)</Label>
              <Input placeholder="Optional coupon code" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} />
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="outline" onClick={calculateEstimate} disabled={!locationId || !selectedVehicle}>
              Calculate Estimated Charges
            </Button>
            <Button
              type="button"
              variant="emerald"
              disabled={!locationId || !selectedVehicle || !slotId}
              loading={confirmMutation.isPending}
              onClick={() => confirmMutation.mutate()}
            >
              Confirm Booking & Generate QR Pass
            </Button>
          </div>

          {estimate && (
            <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-800/70 text-xs grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>Hours: <b>{estimate.billableHours}h</b></div>
              <div>Subtotal: <b>{formatINR(estimate.baseSubtotalPaise)}</b></div>
              <div>Discount: <b>-{formatINR(estimate.discountPaise)}</b></div>
              <div>GST ({estimate.taxPercent}%): <b>{formatINR(estimate.taxPaise)}</b></div>
              <div className="text-emerald-600 font-bold text-sm">Total: {formatINR(estimate.totalPaise)}</div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

export function UserVehiclesPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    registrationNumber: "",
    vehicleType: "FOUR_WHEELER",
    brand: "",
    vehicleModel: "",
    color: "",
    isDefault: false
  });
  const [errMsg, setErrMsg] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: vehicles, isLoading } = useQuery({
    queryKey: ["vehicles"],
    queryFn: async () => (await api.get("/vehicles")).data.data.vehicles as Vehicle[]
  });

  const addMut = useMutation({
    mutationFn: () => api.post("/vehicles", form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vehicles"] });
      setForm({ registrationNumber: "", vehicleType: "FOUR_WHEELER", brand: "", vehicleModel: "", color: "", isDefault: false });
      setErrMsg("");
    },
    onError: (e: any) => setErrMsg(e.response?.data?.message || "Failed to add vehicle")
  });

  const defaultMut = useMutation({
    mutationFn: (id: string) => api.patch(`/vehicles/${id}`, { isDefault: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vehicles"] })
  });

  const delMut = useMutation({
    mutationFn: (id: string) => api.delete(`/vehicles/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vehicles"] });
      setDeleteId(null);
    }
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Car className="h-6 w-6 text-emerald-600" /> My Vehicles</h1>
      {errMsg && <ErrorBanner message={errMsg} />}
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); addMut.mutate(); }} className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
          <div><Label>Plate Number</Label><Input required placeholder="MH12DE1433" value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value.toUpperCase() })} /></div>
          <div>
            <Label>Type (Auto Photo)</Label>
            <div className="flex items-center gap-2">
              <VehicleThumb vehicleType={form.vehicleType} size="sm" />
              <Select value={form.vehicleType} onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}>
                <option value="FOUR_WHEELER">Four-Wheeler</option>
                <option value="TWO_WHEELER">Two-Wheeler</option>
                <option value="EV">EV</option>
                <option value="COMMERCIAL">Commercial</option>
              </Select>
            </div>
          </div>
          <div><Label>Brand</Label><Input required placeholder="Tata" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></div>
          <div><Label>Model</Label><Input required placeholder="Nexon EV" value={form.vehicleModel} onChange={(e) => setForm({ ...form, vehicleModel: e.target.value })} /></div>
          <div><Label>Color</Label><Input required placeholder="White" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} /></div>
          <Button type="submit" variant="emerald" loading={addMut.isPending}>Add Vehicle</Button>
        </form>
      </Card>

      {isLoading ? <Skeleton className="h-48" /> : !vehicles?.length ? (
        <EmptyState title="No vehicles registered" description="Add your vehicle to book parking slots." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {vehicles.map((v) => (
            <Card key={v._id} className="p-5 space-y-2">
              <div className="flex items-center gap-3">
                <VehicleThumb vehicleType={v.vehicleType} photoUrl={v.photoUrl} size="md" />
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-center gap-2">
                    <span className="font-mono font-bold text-lg truncate">{v.registrationNumber}</span>
                    {v.isDefault && <Badge variant="success">Default</Badge>}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 truncate">{v.brand} {v.vehicleModel} • {v.color}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <Badge variant="info">{v.vehicleType}</Badge>
                <Badge variant={v.registrationStatus === "AUTHORIZED" ? "success" : "danger"}>{v.registrationStatus}</Badge>
              </div>
              <div className="flex gap-2 pt-3">
                {!v.isDefault && (
                  <Button size="sm" variant="outline" onClick={() => defaultMut.mutate(v._id)}><Star className="h-3.5 w-3.5" /> Set Default</Button>
                )}
                <Button size="sm" variant="destructive" onClick={() => setDeleteId(v._id)}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Remove Vehicle"
        description="Are you sure you want to remove this vehicle from your account?"
        destructive
        onConfirm={() => deleteId && delMut.mutate(deleteId)}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}

export function UserBookingsPage() {
  const qc = useQueryClient();
  const [payErr, setPayErr] = useState("");
  const { data, isLoading } = useQuery({
    queryKey: ["bookings", "user"],
    queryFn: async () => (await api.get("/bookings")).data.data.bookings as any[]
  });

  const cancelMut = useMutation({
    mutationFn: (id: string) => api.post(`/bookings/${id}/cancel`, { reason: "Cancelled by user" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bookings"] })
  });

  const payBooking = async (bookingId: string) => {
    setPayErr("");
    try {
      const orderRes = await api.post("/payments/orders", {
        referenceType: "BOOKING",
        referenceId: bookingId,
        paymentMethod: "UPI"
      });
      const { payment, order, sandboxTestParams } = orderRes.data.data;
      if (sandboxTestParams) {
        await api.post("/payments/verify", {
          paymentId: payment._id,
          razorpayOrderId: order.id,
          razorpayPaymentId: sandboxTestParams.razorpayPaymentId,
          razorpaySignature: sandboxTestParams.razorpaySignature
        });
        qc.invalidateQueries({ queryKey: ["bookings"] });
        qc.invalidateQueries({ queryKey: ["payments"] });
      } else {
        setPayErr(`Razorpay order ${order.id} created. Complete checkout in Razorpay modal.`);
      }
    } catch (err: any) {
      setPayErr(err.response?.data?.message || "Payment initiation failed");
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">My Parking Bookings</h1>
      {payErr && <ErrorBanner message={payErr} />}
      {isLoading ? <Skeleton className="h-48" /> : !data?.length ? (
        <EmptyState title="No bookings yet" description="Reserve your first parking slot from Book Parking." />
      ) : (
        <div className="space-y-4">
          {data.map((b) => (
            <Card key={b._id} className="p-5 flex flex-col md:flex-row justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <VehicleThumb vehicleType={b.vehicleType} size="md" className="mt-0.5" />
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold">{b.bookingCode}</span>
                    <Badge variant={b.status === "CONFIRMED" ? "success" : b.status === "CANCELLED" ? "danger" : "info"}>{b.status}</Badge>
                    <Badge variant={b.paymentStatus === "PAID" ? "success" : "warning"}>{b.paymentStatus}</Badge>
                  </div>
                  <p className="text-sm font-medium">{b.locationId?.name} • Slot <b>{b.slotId?.slotNumber}</b> • {b.registrationNumber}</p>
                  <p className="text-xs text-slate-500">{formatDateTime(b.startTime)} → {formatDateTime(b.endTime)} • Total: <b>{formatINR(b.pricingSnapshot?.totalPaise)}</b></p>
                  <div className="flex gap-2 pt-2">
                    {b.paymentStatus === "UNPAID" && ["PENDING", "CONFIRMED"].includes(b.status) && (
                      <Button size="sm" variant="emerald" onClick={() => payBooking(b._id)}>
                        <CreditCard className="h-3.5 w-3.5" /> Pay Now (UPI Test Mode)
                      </Button>
                    )}
                    {["PENDING", "CONFIRMED"].includes(b.status) && (
                      <Button size="sm" variant="destructive" onClick={() => cancelMut.mutate(b._id)}>Cancel Booking</Button>
                    )}
                  </div>
                </div>
              </div>
              {b.qrPassId?.qrDataUrl && (
                <img src={b.qrPassId.qrDataUrl} alt="Booking QR" className="w-24 h-24 rounded-xl border self-start" />
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function UserActiveParkingPage() {
  const qc = useQueryClient();
  const [now, setNow] = useState(Date.now());
  const { data: sessions, isLoading } = useQuery({
    queryKey: ["sessions", "user-active"],
    queryFn: async () => (await api.get("/parking-sessions", { params: { status: "ACTIVE" } })).data.data.sessions as any[]
  });

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const extendMut = useMutation({
    mutationFn: (id: string) => api.post(`/parking-sessions/${id}/extend`, { extraHours: 1 }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions"] })
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Clock className="h-6 w-6 text-emerald-600" /> Live Parking Session</h1>
      {isLoading ? <Skeleton className="h-48" /> : !sessions?.length ? (
        <EmptyState title="No active parking session" description="When your vehicle checks in at a gate, live timer & QR pass will display here." />
      ) : (
        sessions.map((s) => {
          const elapsedMin = Math.max(1, Math.floor((now - new Date(s.entryTime).getTime()) / 60000));
          const estPaise = Math.max(1, Math.ceil(elapsedMin / 60)) * (s.pricingSnapshot?.hourlyRatePaise ?? 4000);
          return (
            <Card key={s._id} className="p-6 flex flex-col sm:flex-row justify-between gap-6">
              <div className="flex items-start gap-4">
                <VehicleThumb vehicleType={s.vehicleType} size="lg" />
                <div className="space-y-2">
                  <Badge variant="success">{s.status}</Badge>
                  <h2 className="text-xl font-bold font-mono">{s.registrationNumber}</h2>
                  <p className="text-sm">{s.locationId?.name} • Slot <b>{s.slotId?.slotNumber}</b></p>
                  <p className="text-xs text-slate-500">Ticket: {s.ticketNumber} • Entry: {formatDateTime(s.entryTime)}</p>
                  <p className="text-sm font-semibold text-emerald-600">
                    Live Duration: {formatDuration(elapsedMin)} • Est. Charge: {formatINR(estPaise)}
                  </p>
                  <Button size="sm" variant="outline" onClick={() => extendMut.mutate(s._id)} loading={extendMut.isPending}>
                    Extend Duration (+1 Hour)
                  </Button>
                </div>
              </div>
              {s.passId?.qrDataUrl && (
                <div className="text-center">
                  <img src={s.passId.qrDataUrl} alt="Session QR" className="w-32 h-32 rounded-xl border" />
                  <span className="text-[11px] font-mono text-slate-500">{s.passId.passCode}</span>
                </div>
              )}
            </Card>
          );
        })
      )}
    </div>
  );
}

export function UserPassesPage() {
  const { data: passes, isLoading } = useQuery({
    queryKey: ["passes"],
    queryFn: async () => (await api.get("/parking-passes")).data.data.passes as any[]
  });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2"><QrCode className="h-6 w-6 text-emerald-600" /> Digital QR Parking Passes</h1>
      {isLoading ? <Skeleton className="h-48" /> : !passes?.length ? (
        <EmptyState title="No parking passes" description="Your booking, session, guest, and subscription QR passes appear here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {passes.map((p) => (
            <Card key={p._id} className="p-5 flex items-center gap-4">
              {p.qrDataUrl && <img src={p.qrDataUrl} alt={p.passCode} className="w-24 h-24 rounded-xl border shrink-0" />}
              <div className="text-xs space-y-1">
                <Badge variant={p.status === "ACTIVE" ? "success" : "muted"}>{p.status}</Badge>
                <p className="font-mono font-bold text-sm">{p.passCode}</p>
                <p>{p.registrationNumber} • {p.passType}</p>
                <p className="text-slate-500">{p.locationId?.name}</p>
                <p className="text-slate-400">Expires: {formatDateTime(p.expiresAt)}</p>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
