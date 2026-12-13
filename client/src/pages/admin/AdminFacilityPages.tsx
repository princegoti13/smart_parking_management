import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, MapPin, Layers, Grid3X3 } from "lucide-react";
import { api } from "@/services/api";
import { ParkingLocation, ParkingSlot, SlotStatus } from "@/types";
import { SlotMapGrid } from "@/components/SlotMapGrid";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Label,
  Select,
  Skeleton
} from "@/components/ui/primitives";

export function AdminLocationsPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    code: "",
    facilityType: "COMMERCIAL_BUILDING",
    address: "",
    city: "",
    state: "",
    pincode: "",
    totalCapacity: 50,
    hasEvCharging: true,
    hasAccessibleParking: true
  });

  const { data: locations, isLoading } = useQuery({
    queryKey: ["locations"],
    queryFn: async () =>
      (await api.get("/locations", { params: { includeInactive: "true" } })).data.data
        .locations as ParkingLocation[]
  });

  const createMutation = useMutation({
    mutationFn: (payload: typeof form) => api.post("/locations", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["locations"] });
      setShowForm(false);
    }
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/locations/${id}`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["locations"] })
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/locations/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["locations"] });
      setDeleteTarget(null);
    }
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Parking Locations</h1>
          <p className="text-xs text-slate-500">Manage societies, malls, hospitals, offices & capacity</p>
        </div>
        <Button variant="emerald" onClick={() => setShowForm((s) => !s)}>
          <Plus className="h-4 w-4" /> Add Location
        </Button>
      </div>

      {showForm && (
        <Card className="p-6">
          <h3 className="font-bold mb-4">Create Parking Location</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate(form);
            }}
            className="grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            <div>
              <Label>Location Name</Label>
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <Label>Unique Code</Label>
              <Input required placeholder="LOC-TECH" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
            </div>
            <div>
              <Label>Facility Type</Label>
              <Select value={form.facilityType} onChange={(e) => setForm({ ...form, facilityType: e.target.value })}>
                <option value="RESIDENTIAL_SOCIETY">Residential Society</option>
                <option value="SHOPPING_MALL">Shopping Mall</option>
                <option value="HOSPITAL">Hospital</option>
                <option value="COLLEGE">College</option>
                <option value="OFFICE">Office</option>
                <option value="COMMERCIAL_BUILDING">Commercial Building</option>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Address</Label>
              <Input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div>
              <Label>Capacity</Label>
              <Input type="number" required value={form.totalCapacity} onChange={(e) => setForm({ ...form, totalCapacity: Number(e.target.value) })} />
            </div>
            <div>
              <Label>City</Label>
              <Input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div>
              <Label>State</Label>
              <Input required value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            </div>
            <div>
              <Label>Pincode</Label>
              <Input required value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} />
            </div>
            <div className="md:col-span-3 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button type="submit" variant="emerald" loading={createMutation.isPending}>Save Location</Button>
            </div>
          </form>
        </Card>
      )}

      {isLoading ? (
        <Skeleton className="h-64" />
      ) : !locations?.length ? (
        <EmptyState title="No locations configured" description="Add your first parking facility." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {locations.map((loc) => (
            <Card key={loc._id} className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center">
                  <Badge variant={loc.isActive ? "success" : "muted"}>{loc.isActive ? "ACTIVE" : "DISABLED"}</Badge>
                  <span className="text-xs font-mono text-slate-500">{loc.code}</span>
                </div>
                <h3 className="font-bold text-lg mt-2">{loc.name}</h3>
                <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                  <MapPin className="h-3.5 w-3.5" /> {loc.address}, {loc.city}
                </p>
                <div className="grid grid-cols-3 gap-2 mt-4 text-center text-xs">
                  <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800">
                    <span className="text-slate-500 block">Capacity</span>
                    <span className="font-bold">{loc.totalCapacity}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                    <span className="block">Free</span>
                    <span className="font-bold">{loc.slotSummary?.AVAILABLE ?? 0}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-red-500/10 text-red-700 dark:text-red-300">
                    <span className="block">Occupied</span>
                    <span className="font-bold">{loc.slotSummary?.OCCUPIED ?? 0}</span>
                  </div>
                </div>
              </div>
              <div className="flex gap-2 mt-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => toggleMutation.mutate({ id: loc._id, isActive: !loc.isActive })}
                >
                  {loc.isActive ? "Disable" : "Enable"}
                </Button>
                <Button size="sm" variant="destructive" onClick={() => setDeleteTarget(loc._id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Deactivate Parking Location"
        description="This safely deactivates the location if no slots are currently occupied or reserved."
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

export function AdminFloorsZonesPage() {
  const qc = useQueryClient();
  const [floorForm, setFloorForm] = useState({ locationId: "", name: "", floorNumber: 0 });
  const [zoneForm, setZoneForm] = useState({ locationId: "", floorId: "", name: "", code: "", nearestGate: "Gate A" });

  const { data: locations } = useQuery({
    queryKey: ["locations"],
    queryFn: async () => (await api.get("/locations")).data.data.locations as ParkingLocation[]
  });
  const { data: floors } = useQuery({
    queryKey: ["floors"],
    queryFn: async () => (await api.get("/floors")).data.data.floors as any[]
  });
  const { data: zones } = useQuery({
    queryKey: ["zones"],
    queryFn: async () => (await api.get("/zones")).data.data.zones as any[]
  });

  const addFloor = useMutation({
    mutationFn: () => api.post("/floors", floorForm),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["floors"] })
  });

  const addZone = useMutation({
    mutationFn: () => api.post("/zones", zoneForm),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["zones"] })
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Parking Floors & Zones</h1>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-4">
          <h3 className="font-bold flex items-center gap-2"><Layers className="h-4 w-4 text-emerald-600" /> Add Floor</h3>
          <form onSubmit={(e) => { e.preventDefault(); addFloor.mutate(); }} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select required value={floorForm.locationId} onChange={(e) => setFloorForm({ ...floorForm, locationId: e.target.value })}>
              <option value="">Select Location</option>
              {(locations || []).map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}
            </Select>
            <Input required placeholder="Floor Name (e.g. Basement B2)" value={floorForm.name} onChange={(e) => setFloorForm({ ...floorForm, name: e.target.value })} />
            <Input type="number" required placeholder="Floor #" value={floorForm.floorNumber} onChange={(e) => setFloorForm({ ...floorForm, floorNumber: Number(e.target.value) })} />
            <Button type="submit" variant="emerald" size="sm" className="sm:col-span-3">Create Floor</Button>
          </form>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {(floors || []).map((f) => (
              <div key={f._id} className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-sm">
                <span><b>{f.name}</b> (Level {f.floorNumber})</span>
                <span className="text-xs text-slate-500">{f.locationId?.name}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <h3 className="font-bold flex items-center gap-2"><Grid3X3 className="h-4 w-4 text-emerald-600" /> Add Zone</h3>
          <form onSubmit={(e) => { e.preventDefault(); addZone.mutate(); }} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select required value={zoneForm.locationId} onChange={(e) => setZoneForm({ ...zoneForm, locationId: e.target.value })}>
              <option value="">Select Location</option>
              {(locations || []).map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}
            </Select>
            <Select required value={zoneForm.floorId} onChange={(e) => setZoneForm({ ...zoneForm, floorId: e.target.value })}>
              <option value="">Select Floor</option>
              {(floors || []).filter((f) => !zoneForm.locationId || f.locationId?._id === zoneForm.locationId).map((f) => (
                <option key={f._id} value={f._id}>{f.name}</option>
              ))}
            </Select>
            <Input required placeholder="Zone Name" value={zoneForm.name} onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })} />
            <Input required placeholder="Zone Code (e.g. ZC)" value={zoneForm.code} onChange={(e) => setZoneForm({ ...zoneForm, code: e.target.value })} />
            <Button type="submit" variant="emerald" size="sm" className="sm:col-span-2">Create Zone</Button>
          </form>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {(zones || []).map((z) => (
              <div key={z._id} className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-sm">
                <span><b>{z.code}</b> — {z.name}</span>
                <span className="text-xs text-slate-500">{z.locationId?.name} • {z.floorId?.name}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

export function AdminSlotsPage() {
  const qc = useQueryClient();
  const [locationId, setLocationId] = useState("");
  const [bulkForm, setBulkForm] = useState({
    locationId: "",
    floorId: "",
    zoneId: "",
    prefix: "NEW",
    startNumber: 1,
    count: 5,
    category: "FOUR_WHEELER",
    hasEvCharger: false,
    isAccessible: false
  });

  const { data: locations } = useQuery({
    queryKey: ["locations"],
    queryFn: async () => (await api.get("/locations")).data.data.locations as ParkingLocation[]
  });
  const { data: floors } = useQuery({
    queryKey: ["floors"],
    queryFn: async () => (await api.get("/floors")).data.data.floors as any[]
  });
  const { data: zones } = useQuery({
    queryKey: ["zones"],
    queryFn: async () => (await api.get("/zones")).data.data.zones as any[]
  });
  const { data: slots, isLoading } = useQuery({
    queryKey: ["slots", locationId],
    queryFn: async () =>
      (await api.get("/slots", { params: locationId ? { locationId } : {} })).data.data
        .slots as ParkingSlot[]
  });

  const bulkCreate = useMutation({
    mutationFn: () =>
      api.post("/slots/bulk", {
        ...bulkForm,
        compatibleVehicleTypes:
          bulkForm.category === "TWO_WHEELER"
            ? ["TWO_WHEELER"]
            : bulkForm.category === "ELECTRIC_VEHICLE"
              ? ["EV", "FOUR_WHEELER"]
              : ["FOUR_WHEELER", "EV"]
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["slots"] })
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status, reason }: { id: string; status: SlotStatus; reason?: string }) =>
      api.post(`/slots/${id}/status`, { status, maintenanceReason: reason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["slots"] })
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Parking Slot Management</h1>
        <Select className="sm:w-64" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
          <option value="">All Locations</option>
          {(locations || []).map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}
        </Select>
      </div>

      {/* Bulk Create Slots */}
      <Card className="p-5">
        <h3 className="font-bold text-sm mb-3">Bulk Create Parking Slots</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            bulkCreate.mutate();
          }}
          className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 items-end"
        >
          <div>
            <Label>Location</Label>
            <Select required value={bulkForm.locationId} onChange={(e) => setBulkForm({ ...bulkForm, locationId: e.target.value })}>
              <option value="">Location</option>
              {(locations || []).map((l) => <option key={l._id} value={l._id}>{l.code}</option>)}
            </Select>
          </div>
          <div>
            <Label>Floor</Label>
            <Select required value={bulkForm.floorId} onChange={(e) => setBulkForm({ ...bulkForm, floorId: e.target.value })}>
              <option value="">Floor</option>
              {(floors || []).filter((f) => !bulkForm.locationId || f.locationId?._id === bulkForm.locationId).map((f) => (
                <option key={f._id} value={f._id}>{f.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Zone</Label>
            <Select required value={bulkForm.zoneId} onChange={(e) => setBulkForm({ ...bulkForm, zoneId: e.target.value })}>
              <option value="">Zone</option>
              {(zones || []).filter((z) => !bulkForm.locationId || z.locationId?._id === bulkForm.locationId).map((z) => (
                <option key={z._id} value={z._id}>{z.code}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Prefix</Label>
            <Input required value={bulkForm.prefix} onChange={(e) => setBulkForm({ ...bulkForm, prefix: e.target.value })} />
          </div>
          <div>
            <Label>Count</Label>
            <Input type="number" min={1} max={100} value={bulkForm.count} onChange={(e) => setBulkForm({ ...bulkForm, count: Number(e.target.value) })} />
          </div>
          <div>
            <Label>Category</Label>
            <Select value={bulkForm.category} onChange={(e) => setBulkForm({ ...bulkForm, category: e.target.value })}>
              <option value="FOUR_WHEELER">Four-Wheeler</option>
              <option value="TWO_WHEELER">Two-Wheeler</option>
              <option value="ELECTRIC_VEHICLE">EV Charging</option>
              <option value="VISITOR">Visitor</option>
              <option value="ACCESSIBLE">Accessible</option>
              <option value="RESIDENT">Resident</option>
              <option value="COMMERCIAL">Commercial</option>
            </Select>
          </div>
          <Button type="submit" variant="emerald" loading={bulkCreate.isPending}>
            Bulk Add
          </Button>
        </form>
      </Card>

      {isLoading ? (
        <Skeleton className="h-80" />
      ) : (
        <Card className="p-5">
          <SlotMapGrid
            slots={slots || []}
            canManage
            onStatusChange={(id, status, reason) => statusMut.mutate({ id, status, reason })}
          />
        </Card>
      )}
    </div>
  );
}

export function LiveParkingMapPage({ guardMode = false }: { guardMode?: boolean }) {
  const qc = useQueryClient();
  const [locationId, setLocationId] = useState("");
  const { data: locations } = useQuery({
    queryKey: ["locations"],
    queryFn: async () => (await api.get("/locations")).data.data.locations as ParkingLocation[]
  });
  const { data: slots, isLoading } = useQuery({
    queryKey: ["slots", "live-map", locationId],
    queryFn: async () =>
      (await api.get("/slots", { params: locationId ? { locationId } : {} })).data.data
        .slots as ParkingSlot[]
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status, reason }: { id: string; status: SlotStatus; reason?: string }) =>
      api.post(`/slots/${id}/status`, { status, maintenanceReason: reason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["slots"] })
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Live Interactive Parking Map</h1>
          <p className="text-xs text-slate-500">Click any slot to inspect current vehicle, booking, or change status</p>
        </div>
        {!guardMode && (
          <Select className="sm:w-64" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">All Locations</option>
            {(locations || []).map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}
          </Select>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="h-96" />
      ) : (
        <Card className="p-5">
          <SlotMapGrid
            slots={slots || []}
            canManage
            onStatusChange={(id, status, reason) => statusMut.mutate({ id, status, reason })}
          />
        </Card>
      )}
    </div>
  );
}
