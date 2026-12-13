import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, Plus, Ban, CheckCircle, KeyRound, Eye } from "lucide-react";
import { api } from "@/services/api";
import { Badge, Button, Card, EmptyState, ErrorBanner, Input, Label, Select, Skeleton } from "@/components/ui/primitives";
import { VehicleThumb } from "@/components/VehicleThumb";
import { formatDateTime, formatINR, formatDuration } from "@/utils/format";
import { ParkingLocation, Vehicle } from "@/types";

export function AdminBookingsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [manualErr, setManualErr] = useState("");
  const [manual, setManual] = useState({
    locationId: "",
    slotId: "",
    registrationNumber: "",
    vehicleType: "FOUR_WHEELER",
    startTime: new Date().toISOString().slice(0, 16),
    endTime: new Date(Date.now() + 2 * 3600000).toISOString().slice(0, 16)
  });

  const { data: locations } = useQuery({
    queryKey: ["locations"],
    queryFn: async () => (await api.get("/locations")).data.data.locations as ParkingLocation[]
  });
  const { data: slots } = useQuery({
    queryKey: ["slots", manual.locationId],
    queryFn: async () =>
      (await api.get("/slots", { params: { locationId: manual.locationId, status: "AVAILABLE" } })).data.data.slots as any[],
    enabled: Boolean(manual.locationId)
  });

  const { data, isLoading } = useQuery({
    queryKey: ["bookings", status, search],
    queryFn: async () =>
      (await api.get("/bookings", { params: { status: status || undefined, search: search || undefined } })).data.data
  });

  const createManual = useMutation({
    mutationFn: () => api.post("/bookings", manual),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bookings"] });
      setShowManual(false);
      setManualErr("");
    },
    onError: (e: any) => setManualErr(e.response?.data?.message || "Failed to create manual booking")
  });

  const approveMut = useMutation({
    mutationFn: (id: string) => api.post(`/bookings/${id}/approve`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bookings"] })
  });

  const cancelMut = useMutation({
    mutationFn: (id: string) => api.post(`/bookings/${id}/cancel`, { reason: "Cancelled by Admin" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bookings"] })
  });

  const bookings = data?.bookings || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Booking Management</h1>
        <Button variant="emerald" onClick={() => setShowManual((v) => !v)}>
          <Plus className="h-4 w-4" /> Manual Booking
        </Button>
      </div>

      {showManual && (
        <Card className="p-5 space-y-4">
          <h3 className="font-bold">Create Manual Reservation</h3>
          {manualErr && <ErrorBanner message={manualErr} />}
          <form onSubmit={(e) => { e.preventDefault(); createManual.mutate(); }} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Location</Label>
              <Select required value={manual.locationId} onChange={(e) => setManual({ ...manual, locationId: e.target.value, slotId: "" })}>
                <option value="">Select Location</option>
                {(locations || []).map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>Available Slot</Label>
              <Select required value={manual.slotId} onChange={(e) => setManual({ ...manual, slotId: e.target.value })}>
                <option value="">Select Slot</option>
                {(slots || []).map((s) => <option key={s._id} value={s._id}>{s.slotNumber} ({s.category})</option>)}
              </Select>
            </div>
            <div>
              <Label>Vehicle Plate</Label>
              <Input required placeholder="GJ01AB1234" value={manual.registrationNumber} onChange={(e) => setManual({ ...manual, registrationNumber: e.target.value })} />
            </div>
            <div>
              <Label>Vehicle Type</Label>
              <Select value={manual.vehicleType} onChange={(e) => setManual({ ...manual, vehicleType: e.target.value })}>
                <option value="FOUR_WHEELER">Four-Wheeler</option>
                <option value="TWO_WHEELER">Two-Wheeler</option>
                <option value="EV">EV</option>
                <option value="COMMERCIAL">Commercial</option>
              </Select>
            </div>
            <div>
              <Label>Arrival Time</Label>
              <Input type="datetime-local" required value={manual.startTime} onChange={(e) => setManual({ ...manual, startTime: e.target.value })} />
            </div>
            <div>
              <Label>Departure Time</Label>
              <Input type="datetime-local" required value={manual.endTime} onChange={(e) => setManual({ ...manual, endTime: e.target.value })} />
            </div>
            <div className="md:col-span-3 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowManual(false)}>Cancel</Button>
              <Button type="submit" variant="emerald" loading={createManual.isPending}>Confirm Booking</Button>
            </div>
          </form>
        </Card>
      )}

      <div className="flex flex-wrap gap-3">
        <div className="relative w-64">
          <Search className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
          <Input className="pl-9" placeholder="Search code or plate..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select className="w-48" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="CHECKED_IN">Checked In</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="EXPIRED">Expired</option>
        </Select>
      </div>

      {isLoading ? (
        <Skeleton className="h-64" />
      ) : !bookings.length ? (
        <EmptyState title="No bookings found" description="Reservations will appear here once created." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs uppercase">
              <tr>
                <th className="p-3.5">Code</th>
                <th className="p-3.5">Plate</th>
                <th className="p-3.5">Location & Slot</th>
                <th className="p-3.5">Window</th>
                <th className="p-3.5">Total</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {bookings.map((b: any) => (
                <tr key={b._id}>
                  <td className="p-3.5 font-mono font-semibold">{b.bookingCode}</td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-2.5">
                      <VehicleThumb vehicleType={b.vehicleType} size="xs" />
                      <div>
                        <span className="font-mono font-semibold block">{b.registrationNumber}</span>
                        <span className="text-[11px] text-slate-500">{b.vehicleType}</span>
                      </div>
                    </div>
                  </td>
                  <td className="p-3.5">
                    {b.locationId?.name} • <b>{b.slotId?.slotNumber}</b>
                  </td>
                  <td className="p-3.5 text-xs">
                    {formatDateTime(b.startTime)} → {formatDateTime(b.endTime)}
                  </td>
                  <td className="p-3.5 font-semibold">{formatINR(b.pricingSnapshot?.totalPaise)}</td>
                  <td className="p-3.5">
                    <Badge variant={b.status === "CONFIRMED" || b.status === "COMPLETED" ? "success" : b.status === "CANCELLED" ? "danger" : "warning"}>
                      {b.status}
                    </Badge>
                  </td>
                  <td className="p-3.5 flex gap-2">
                    {b.status === "PENDING" && (
                      <Button size="sm" variant="emerald" onClick={() => approveMut.mutate(b._id)}>Approve</Button>
                    )}
                    {["PENDING", "CONFIRMED"].includes(b.status) && (
                      <Button size="sm" variant="destructive" onClick={() => cancelMut.mutate(b._id)}>Cancel</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminVehiclesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const { data, isLoading } = useQuery({
    queryKey: ["vehicles", search],
    queryFn: async () => (await api.get("/vehicles", { params: search ? { search } : {} })).data.data.vehicles as Vehicle[]
  });

  const statusMut = useMutation({
    mutationFn: ({ id, registrationStatus }: { id: string; registrationStatus: string }) =>
      api.post(`/vehicles/${id}/status`, { registrationStatus }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["vehicles"] })
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Registered Vehicles</h1>
        <Input className="sm:w-72" placeholder="Search registration plate..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {isLoading ? <Skeleton className="h-64" /> : !data?.length ? (
        <EmptyState title="No vehicles found" description="No vehicles match your search." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs uppercase">
              <tr>
                <th className="p-3.5">Plate Number</th>
                <th className="p-3.5">Type</th>
                <th className="p-3.5">Brand / Model</th>
                <th className="p-3.5">Owner</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.map((v) => (
                <tr key={v._id}>
                  <td className="p-3.5">
                    <div className="flex items-center gap-2.5">
                      <VehicleThumb vehicleType={v.vehicleType} photoUrl={v.photoUrl} size="sm" />
                      <span className="font-mono font-bold">{v.registrationNumber}</span>
                    </div>
                  </td>
                  <td className="p-3.5">{v.vehicleType}</td>
                  <td className="p-3.5">{v.brand} {v.vehicleModel} ({v.color})</td>
                  <td className="p-3.5 text-xs">{v.ownerId?.fullName} • {v.ownerId?.flatNumber || v.ownerId?.email}</td>
                  <td className="p-3.5">
                    <Badge variant={v.registrationStatus === "AUTHORIZED" ? "success" : v.registrationStatus === "BLOCKED" ? "danger" : "warning"}>
                      {v.registrationStatus}
                    </Badge>
                  </td>
                  <td className="p-3.5">
                    {v.registrationStatus !== "BLOCKED" ? (
                      <Button size="sm" variant="destructive" onClick={() => statusMut.mutate({ id: v._id, registrationStatus: "BLOCKED" })}>
                        <Ban className="h-3.5 w-3.5" /> Block
                      </Button>
                    ) : (
                      <Button size="sm" variant="emerald" onClick={() => statusMut.mutate({ id: v._id, registrationStatus: "AUTHORIZED" })}>
                        <CheckCircle className="h-3.5 w-3.5" /> Authorize
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminUsersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ fullName: "", email: "", password: "User@ParkSmart2026", mobileNumber: "", flatNumber: "", wingOrBuilding: "" });

  const { data, isLoading } = useQuery({
    queryKey: ["users", search],
    queryFn: async () => (await api.get("/users", { params: { role: "USER", search: search || undefined } })).data.data.users as any[]
  });

  const { data: userDetail } = useQuery({
    queryKey: ["user-detail", selectedUserId],
    queryFn: async () => (await api.get(`/users/${selectedUserId}`)).data.data,
    enabled: Boolean(selectedUserId)
  });

  const createMut = useMutation({
    mutationFn: () => api.post("/users", form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["users"] });
      setShowAdd(false);
    }
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, accountStatus }: { id: string; accountStatus: string }) =>
      api.patch(`/users/${id}`, { accountStatus }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] })
  });

  const resetPwd = useMutation({
    mutationFn: (id: string) => api.post(`/users/${id}/reset-password`)
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">User Management</h1>
        <div className="flex gap-2">
          <Input className="w-60" placeholder="Search users..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <Button variant="emerald" onClick={() => setShowAdd((v) => !v)}><Plus className="h-4 w-4" /> Add User</Button>
        </div>
      </div>

      {showAdd && (
        <Card className="p-5">
          <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Input required placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            <Input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input required placeholder="Mobile" value={form.mobileNumber} onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })} />
            <Input placeholder="Flat Number" value={form.flatNumber} onChange={(e) => setForm({ ...form, flatNumber: e.target.value })} />
            <Input placeholder="Wing / Building" value={form.wingOrBuilding} onChange={(e) => setForm({ ...form, wingOrBuilding: e.target.value })} />
            <Button type="submit" variant="emerald" loading={createMut.isPending}>Create User</Button>
          </form>
        </Card>
      )}

      {userDetail && (
        <Card className="p-5 border-2 border-emerald-500/30 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold">{userDetail.user.fullName} — Account 360°</h3>
            <Button size="sm" variant="outline" onClick={() => setSelectedUserId(null)}>Close</Button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800">Vehicles: <b>{userDetail.vehicles.length}</b></div>
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800">Bookings: <b>{userDetail.bookings.length}</b></div>
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800">Sessions: <b>{userDetail.sessions.length}</b></div>
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800">Payments: <b>{userDetail.payments.length}</b></div>
          </div>
        </Card>
      )}

      {isLoading ? <Skeleton className="h-64" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs uppercase">
              <tr>
                <th className="p-3.5">Name</th>
                <th className="p-3.5">Email / Mobile</th>
                <th className="p-3.5">Flat / Wing</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(data || []).map((u) => (
                <tr key={u._id}>
                  <td className="p-3.5 font-semibold">{u.fullName}</td>
                  <td className="p-3.5 text-xs">{u.email}<br />{u.mobileNumber}</td>
                  <td className="p-3.5 text-xs">{u.flatNumber || "—"} {u.wingOrBuilding}</td>
                  <td className="p-3.5">
                    <Badge variant={u.accountStatus === "ACTIVE" ? "success" : "danger"}>{u.accountStatus}</Badge>
                  </td>
                  <td className="p-3.5 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setSelectedUserId(u._id)}><Eye className="h-3.5 w-3.5" /></Button>
                    <Button size="sm" variant="outline" onClick={() => resetPwd.mutate(u._id)} title="Send reset link"><KeyRound className="h-3.5 w-3.5" /></Button>
                    <Button
                      size="sm"
                      variant={u.accountStatus === "ACTIVE" ? "destructive" : "emerald"}
                      onClick={() => toggleStatus.mutate({ id: u._id, accountStatus: u.accountStatus === "ACTIVE" ? "INACTIVE" : "ACTIVE" })}
                    >
                      {u.accountStatus === "ACTIVE" ? "Deactivate" : "Activate"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminGuardsPage() {
  const qc = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    employeeId: "",
    fullName: "",
    email: "",
    password: "Guard@ParkSmart2026",
    mobileNumber: "",
    assignedLocation: "",
    assignedGate: "Main Gate A",
    shiftStartTime: "08:00",
    shiftEndTime: "20:00"
  });

  const { data: locations } = useQuery({
    queryKey: ["locations"],
    queryFn: async () => (await api.get("/locations")).data.data.locations as ParkingLocation[]
  });
  const { data: guards, isLoading } = useQuery({
    queryKey: ["guards"],
    queryFn: async () => (await api.get("/guards")).data.data.guards as any[]
  });

  const createMut = useMutation({
    mutationFn: () => api.post("/guards", form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["guards"] });
      setShowAdd(false);
    }
  });

  const toggleMut = useMutation({
    mutationFn: ({ id, accountStatus }: { id: string; accountStatus: string }) =>
      api.patch(`/guards/${id}`, { accountStatus }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["guards"] })
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Security Guard Management</h1>
        <Button variant="emerald" onClick={() => setShowAdd((s) => !s)}><Plus className="h-4 w-4" /> Add Guard</Button>
      </div>

      {showAdd && (
        <Card className="p-5">
          <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Input required placeholder="Employee ID (GRD-104)" value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} />
            <Input required placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            <Input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input required placeholder="Mobile" value={form.mobileNumber} onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })} />
            <Select required value={form.assignedLocation} onChange={(e) => setForm({ ...form, assignedLocation: e.target.value })}>
              <option value="">Assigned Location</option>
              {(locations || []).map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}
            </Select>
            <Input required placeholder="Assigned Gate" value={form.assignedGate} onChange={(e) => setForm({ ...form, assignedGate: e.target.value })} />
            <Button type="submit" variant="emerald" className="md:col-span-3" loading={createMut.isPending}>Create Security Guard</Button>
          </form>
        </Card>
      )}

      {isLoading ? <Skeleton className="h-64" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs uppercase">
              <tr>
                <th className="p-3.5">Emp ID</th>
                <th className="p-3.5">Name</th>
                <th className="p-3.5">Location & Gate</th>
                <th className="p-3.5">Shift</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(guards || []).map((g) => (
                <tr key={g._id}>
                  <td className="p-3.5 font-mono font-bold">{g.employeeId}</td>
                  <td className="p-3.5">{g.fullName}<br /><span className="text-xs text-slate-500">{g.email}</span></td>
                  <td className="p-3.5 text-xs">{g.assignedLocation?.name || "—"} • {g.assignedGate}</td>
                  <td className="p-3.5 text-xs">{g.shiftStartTime} - {g.shiftEndTime}</td>
                  <td className="p-3.5"><Badge variant={g.accountStatus === "ACTIVE" ? "success" : "danger"}>{g.accountStatus}</Badge></td>
                  <td className="p-3.5">
                    <Button
                      size="sm"
                      variant={g.accountStatus === "ACTIVE" ? "destructive" : "emerald"}
                      onClick={() => toggleMut.mutate({ id: g._id, accountStatus: g.accountStatus === "ACTIVE" ? "INACTIVE" : "ACTIVE" })}
                    >
                      {g.accountStatus === "ACTIVE" ? "Deactivate" : "Activate"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminGuardShiftsPage() {
  const { data: shifts, isLoading } = useQuery({
    queryKey: ["guard-shifts"],
    queryFn: async () => (await api.get("/guards/shifts")).data.data.shifts as any[]
  });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Guard Shifts & Activity</h1>
      {isLoading ? <Skeleton className="h-64" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs uppercase">
              <tr>
                <th className="p-3.5">Guard</th>
                <th className="p-3.5">Location & Gate</th>
                <th className="p-3.5">Shift Window</th>
                <th className="p-3.5">Entries / Exits</th>
                <th className="p-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(shifts || []).map((s) => (
                <tr key={s._id}>
                  <td className="p-3.5 font-semibold">{s.guardId?.fullName} ({s.guardId?.employeeId})</td>
                  <td className="p-3.5 text-xs">{s.locationId?.name} • {s.gate}</td>
                  <td className="p-3.5 text-xs">{s.startTime} - {s.endTime}</td>
                  <td className="p-3.5">{s.entriesRecorded} / {s.exitsRecorded}</td>
                  <td className="p-3.5"><Badge variant={s.status === "ACTIVE" ? "success" : "info"}>{s.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminVisitorsPage() {
  const { data: visitors, isLoading } = useQuery({
    queryKey: ["visitors"],
    queryFn: async () => (await api.get("/visitors")).data.data.visitors as any[]
  });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Visitor Parking Log</h1>
      {isLoading ? <Skeleton className="h-64" /> : !visitors?.length ? (
        <EmptyState title="No visitor records" description="Visitor and guest passes will appear here." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs uppercase">
              <tr>
                <th className="p-3.5">Visitor</th>
                <th className="p-3.5">Plate</th>
                <th className="p-3.5">Visiting</th>
                <th className="p-3.5">Location</th>
                <th className="p-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {visitors.map((v) => (
                <tr key={v._id}>
                  <td className="p-3.5 font-semibold">{v.visitorName}<br /><span className="text-xs text-slate-500">{v.mobileNumber}</span></td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-2">
                      <VehicleThumb vehicleType={v.vehicleType} size="xs" />
                      <span className="font-mono">{v.registrationNumber}</span>
                    </div>
                  </td>
                  <td className="p-3.5 text-xs">{v.visitingFlatOrOffice} ({v.purpose})</td>
                  <td className="p-3.5 text-xs">{v.locationId?.name}</td>
                  <td className="p-3.5"><Badge variant="info">{v.approvalStatus}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminSessionsPage() {
  const [search, setSearch] = useState("");
  const { data: sessions, isLoading } = useQuery({
    queryKey: ["sessions", search],
    queryFn: async () => (await api.get("/parking-sessions", { params: search ? { search } : {} })).data.data.sessions as any[]
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Vehicle Entry & Exit Logs</h1>
        <Input className="sm:w-72" placeholder="Search ticket or plate..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {isLoading ? <Skeleton className="h-64" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs uppercase">
              <tr>
                <th className="p-3.5">Ticket</th>
                <th className="p-3.5">Plate</th>
                <th className="p-3.5">Location & Slot</th>
                <th className="p-3.5">Entry / Exit</th>
                <th className="p-3.5">Duration</th>
                <th className="p-3.5">Amount</th>
                <th className="p-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(sessions || []).map((s) => (
                <tr key={s._id}>
                  <td className="p-3.5 font-mono font-semibold">{s.ticketNumber}</td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-2">
                      <VehicleThumb vehicleType={s.vehicleType} size="xs" />
                      <span className="font-mono">{s.registrationNumber}</span>
                    </div>
                  </td>
                  <td className="p-3.5 text-xs">{s.locationId?.name} • <b>{s.slotId?.slotNumber}</b></td>
                  <td className="p-3.5 text-xs">{formatDateTime(s.entryTime)}<br />{s.exitTime ? formatDateTime(s.exitTime) : "Inside"}</td>
                  <td className="p-3.5 text-xs">{formatDuration(s.durationMinutes)}</td>
                  <td className="p-3.5 font-semibold">{formatINR(s.totalAmountPaise)}</td>
                  <td className="p-3.5"><Badge variant={s.status === "COMPLETED" ? "success" : s.status === "OVERSTAYED" ? "danger" : "warning"}>{s.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
