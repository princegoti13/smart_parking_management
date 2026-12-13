import React, { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import jsQR from "jsqr";
import {
  Camera,
  QrCode,
  LogIn,
  LogOut,
  Car,
  AlertOctagon,
  UserCheck,
  CheckCircle2,
  ShieldAlert
} from "lucide-react";
import { api } from "@/services/api";
import { useAuth } from "@/context/AuthContext";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Label,
  Select,
  Skeleton,
  Textarea
} from "@/components/ui/primitives";
import { VehicleThumb } from "@/components/VehicleThumb";
import { formatDateTime, formatINR, normalizePlate } from "@/utils/format";

export function GuardDashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["guard-dashboard"],
    queryFn: async () => (await api.get("/analytics/guard-dashboard")).data.data
  });

  if (isLoading) return <Skeleton className="h-96" />;
  if (error || !data) return <ErrorBanner message="Unable to load Security Guard dashboard." />;
  if (data.unassigned) {
    return <EmptyState title="No Location Assigned" description="Contact an administrator to assign your gate and parking location." />;
  }

  const { location, assignedGate, currentShift, kpis, activeSessions, expectedBookings } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{location?.name} — Gate Console</h1>
          <p className="text-xs text-slate-500">
            Assigned Gate: <b>{assignedGate || "Main Gate"}</b> • Shift:{" "}
            {currentShift ? `${currentShift.startTime} - ${currentShift.endTime}` : "Active Duty"}
          </p>
        </div>
        <Badge variant={kpis.aiCameraStatus === "ONLINE" ? "success" : "warning"}>
          AI Camera: {kpis.aiCameraStatus}
        </Badge>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          ["Total Capacity", kpis.totalCapacity],
          ["Available Slots", kpis.availableSlots],
          ["Occupied / Reserved", `${kpis.occupiedSlots} / ${kpis.reservedSlots}`],
          ["Today Entries / Exits", `${kpis.todayEntries} / ${kpis.todayExits}`],
          ["Expected Arrivals", kpis.expectedArrivals]
        ].map(([label, val]) => (
          <Card key={String(label)} className="p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="text-2xl font-bold mt-1">{val}</p>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <h3 className="font-bold text-sm mb-3">Vehicles Currently Inside ({activeSessions.length})</h3>
          {!activeSessions.length ? (
            <p className="text-xs text-slate-500">No vehicles currently inside this location.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {activeSessions.map((s: any) => (
                <div key={s._id} className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                  <div className="flex items-center gap-2.5">
                    <VehicleThumb vehicleType={s.vehicleType} size="xs" />
                    <div>
                      <span className="font-mono font-bold">{s.registrationNumber}</span>
                      <span className="block text-slate-500">Ticket: {s.ticketNumber} • Slot {s.slotId?.slotNumber}</span>
                    </div>
                  </div>
                  <span className="text-slate-500">{formatDateTime(s.entryTime)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="font-bold text-sm mb-3">Expected Bookings ({expectedBookings.length})</h3>
          {!expectedBookings.length ? (
            <p className="text-xs text-slate-500">No upcoming reservations right now.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {expectedBookings.map((b: any) => (
                <div key={b._id} className="flex justify-between items-center p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                  <div className="flex items-center gap-2.5">
                    <VehicleThumb vehicleType={b.vehicleType} size="xs" />
                    <div>
                      <span className="font-mono font-bold">{b.registrationNumber}</span> ({b.bookingCode})
                      <span className="block text-slate-500">Slot {b.slotId?.slotNumber} • {b.userId?.fullName}</span>
                    </div>
                  </div>
                  <Badge variant="info">{formatDateTime(b.startTime)}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function GuardVehicleEntryPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const locationId = typeof user?.assignedLocation === "string" ? user.assignedLocation : user?.assignedLocation?._id || "";
  const [form, setForm] = useState({
    registrationNumber: "",
    vehicleType: "FOUR_WHEELER",
    slotId: "",
    entryGate: user?.assignedGate || "Gate A",
    isVisitor: false
  });
  const [result, setResult] = useState<any>(null);
  const [errMsg, setErrMsg] = useState("");

  const { data: slots } = useQuery({
    queryKey: ["slots", "guard-entry", locationId],
    queryFn: async () => (await api.get("/slots", { params: { locationId, status: "AVAILABLE" } })).data.data.slots as any[],
    enabled: Boolean(locationId)
  });

  const entryMut = useMutation({
    mutationFn: () =>
      api.post("/entry/check-in", {
        ...form,
        locationId,
        registrationNumber: normalizePlate(form.registrationNumber)
      }),
    onSuccess: (res) => {
      setResult(res.data.data);
      setErrMsg("");
      qc.invalidateQueries({ queryKey: ["slots"] });
      qc.invalidateQueries({ queryKey: ["guard-dashboard"] });
    },
    onError: (e: any) => setErrMsg(e.response?.data?.message || "Check-in failed")
  });

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <LogIn className="h-6 w-6 text-emerald-600" /> Vehicle Gate Check-In
      </h1>

      {errMsg && <ErrorBanner message={errMsg} />}

      <Card className="p-6">
        <form onSubmit={(e) => { e.preventDefault(); entryMut.mutate(); }} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label>Vehicle Registration Number</Label>
            <Input
              required
              placeholder="GJ01AB1001"
              value={form.registrationNumber}
              onChange={(e) => setForm({ ...form, registrationNumber: e.target.value.toUpperCase() })}
            />
          </div>
          <div>
            <Label>Vehicle Type</Label>
            <div className="flex items-center gap-2.5">
              <VehicleThumb vehicleType={form.vehicleType} size="sm" />
              <Select value={form.vehicleType} onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}>
                <option value="FOUR_WHEELER">Four-Wheeler</option>
                <option value="TWO_WHEELER">Two-Wheeler</option>
                <option value="EV">Electric Vehicle</option>
                <option value="COMMERCIAL">Commercial</option>
              </Select>
            </div>
          </div>
          <div>
            <Label>Assign Available Slot</Label>
            <Select required value={form.slotId} onChange={(e) => setForm({ ...form, slotId: e.target.value })}>
              <option value="">Select Slot</option>
              {(slots || []).map((s) => (
                <option key={s._id} value={s._id}>
                  {s.slotNumber} ({s.category})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Entry Gate</Label>
            <Input required value={form.entryGate} onChange={(e) => setForm({ ...form, entryGate: e.target.value })} />
          </div>
          <label className="sm:col-span-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.isVisitor} onChange={(e) => setForm({ ...form, isVisitor: e.target.checked })} />
            Walk-in Visitor Vehicle
          </label>
          <Button type="submit" variant="emerald" className="sm:col-span-2" loading={entryMut.isPending}>
            Confirm Check-In & Issue QR Ticket
          </Button>
        </form>
      </Card>

      {result && (
        <Card className="p-6 border-2 border-emerald-500/40 flex flex-col sm:flex-row items-center gap-6">
          {result.pass?.qrDataUrl && (
            <img src={result.pass.qrDataUrl} alt="Parking Pass QR" className="w-36 h-36 rounded-xl border" />
          )}
          <div className="space-y-1 text-sm">
            <Badge variant="success">Checked In Successfully</Badge>
            <p className="font-bold text-lg font-mono">{result.session?.ticketNumber}</p>
            <p>Vehicle: <b>{result.session?.registrationNumber}</b> • Slot: <b>{result.slot?.slotNumber}</b></p>
            <p className="text-xs text-slate-500">Pass Code: {result.pass?.passCode}</p>
          </div>
        </Card>
      )}
    </div>
  );
}

export function GuardVehicleExitPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<any>(null);
  const [errMsg, setErrMsg] = useState("");
  const [done, setDone] = useState<any>(null);

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg("");
    setDone(null);
    try {
      const isTicket = query.toUpperCase().startsWith("TKT-");
      const res = await api.get("/exit/preview", {
        params: isTicket ? { ticketNumber: query } : { registrationNumber: query }
      });
      setPreview(res.data.data);
    } catch (err: any) {
      setPreview(null);
      setErrMsg(err.response?.data?.message || "Session not found");
    }
  };

  const checkoutMut = useMutation({
    mutationFn: (markCashPaid: boolean) =>
      api.post("/exit/check-out", {
        sessionId: preview.session._id,
        exitGate: user?.assignedGate || "Exit Gate",
        paymentMethod: "CASH",
        markCashPaid
      }),
    onSuccess: (res) => {
      setDone(res.data.data);
      setPreview(null);
      qc.invalidateQueries({ queryKey: ["slots"] });
      qc.invalidateQueries({ queryKey: ["guard-dashboard"] });
    },
    onError: (e: any) => setErrMsg(e.response?.data?.message || "Checkout failed")
  });

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <LogOut className="h-6 w-6 text-emerald-600" /> Vehicle Gate Check-Out
      </h1>

      <Card className="p-5">
        <form onSubmit={lookup} className="flex gap-3">
          <Input
            required
            placeholder="Enter Registration Plate or Ticket ID (e.g. TKT-...)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button type="submit" variant="primary">Retrieve Session</Button>
        </form>
      </Card>

      {errMsg && <ErrorBanner message={errMsg} />}

      {preview && (
        <Card className="p-6 space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg font-bold font-mono">{preview.session.registrationNumber}</h3>
              <p className="text-xs text-slate-500">
                Ticket: {preview.session.ticketNumber} • Slot: {preview.session.slotId?.slotNumber}
              </p>
            </div>
            <Badge variant="info">{preview.feeBreakdown.durationMinutes} mins</Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl">
            <div>Subtotal: <b>{formatINR(preview.feeBreakdown.subtotalPaise)}</b></div>
            <div>Overtime: <b>{formatINR(preview.feeBreakdown.overtimePaise)}</b></div>
            <div>Tax (GST): <b>{formatINR(preview.feeBreakdown.taxPaise)}</b></div>
            <div className="text-emerald-600 font-bold text-sm">
              Due Now: {formatINR(preview.feeBreakdown.amountDuePaise)}
            </div>
          </div>
          <div className="flex gap-3">
            {preview.feeBreakdown.amountDuePaise > 0 ? (
              <Button variant="emerald" onClick={() => checkoutMut.mutate(true)} loading={checkoutMut.isPending}>
                Collect Cash ({formatINR(preview.feeBreakdown.amountDuePaise)}) & Check Out
              </Button>
            ) : (
              <Button variant="emerald" onClick={() => checkoutMut.mutate(false)} loading={checkoutMut.isPending}>
                Confirm Paid / Covered & Release Slot
              </Button>
            )}
          </div>
        </Card>
      )}

      {done && (
        <Card className="p-5 border-2 border-emerald-500/40 space-y-2">
          <div className="flex items-center gap-2 text-emerald-600 font-bold">
            <CheckCircle2 className="h-5 w-5" /> Vehicle Checked Out & Slot Released
          </div>
          <p className="text-sm">Total Billed: <b>{formatINR(done.session.totalAmountPaise)}</b></p>
          {done.invoice?._id && (
            <a href={`/api/invoices/${done.invoice._id}/pdf`} target="_blank" rel="noreferrer">
              <Button size="sm" variant="outline">Download Exit Receipt (PDF)</Button>
            </a>
          )}
        </Card>
      )}
    </div>
  );
}

export function GuardAnprPage() {
  const { user } = useAuth();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [plateHint, setPlateHint] = useState("");
  const [scanResult, setScanResult] = useState<any>(null);
  const [confirmedPlate, setConfirmedPlate] = useState("");
  const [loading, setLoading] = useState(false);

  const startCamera = async () => {
    setCameraError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraActive(true);
      }
    } catch {
      setCameraError("Camera permission denied or unavailable. Use image upload or manual plate fallback below.");
    }
  };

  useEffect(() => {
    return () => {
      if (videoRef.current?.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const uploadPlateImage = async (file: File | Blob, filename = "capture.jpg") => {
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("image", file, filename);
      if (plateHint) fd.append("plateHint", plateHint);
      const res = await api.post("/ai/anpr/recognize", fd, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setScanResult(res.data.data);
      setConfirmedPlate(res.data.data.normalizedPlate || plateHint);
    } finally {
      setLoading(false);
    }
  };

  const captureFromWebcam = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(videoRef.current, 0, 0);
    canvas.toBlob((blob) => {
      if (blob) uploadPlateImage(blob, "webcam-plate.jpg");
    }, "image/jpeg");
  };

  const confirmPlate = async () => {
    if (!scanResult?.logId) return;
    await api.post(`/ai/anpr/${scanResult.logId}/confirm`, { plateNumber: confirmedPlate });
    alert(`Plate ${confirmedPlate} confirmed and logged for ${user?.assignedGate || "Gate"}.`);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <Camera className="h-6 w-6 text-emerald-600" /> AI Number Plate Recognition (ANPR)
      </h1>
      <p className="text-xs text-slate-500">
        Powered by OpenCV + OCR microservice with manual correction and confirmation before check-in.
      </p>

      {cameraError && <ErrorBanner message={cameraError} />}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-5 space-y-4">
          <h3 className="font-bold text-sm">1. Live Camera Capture</h3>
          <video ref={videoRef} className="w-full h-48 bg-slate-900 rounded-xl object-cover" muted playsInline />
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={startCamera} disabled={cameraActive}>
              Start Webcam
            </Button>
            <Button type="button" variant="emerald" onClick={captureFromWebcam} disabled={!cameraActive || loading}>
              Capture & Scan
            </Button>
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <h3 className="font-bold text-sm">2. Upload Plate Photo / Fallback</h3>
          <div>
            <Label>Optional Manual Plate Hint</Label>
            <Input placeholder="GJ01AB1001" value={plateHint} onChange={(e) => setPlateHint(e.target.value)} />
          </div>
          <div>
            <Label>Upload Plate Image (JPG/PNG)</Label>
            <Input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadPlateImage(f, f.name);
              }}
            />
          </div>
        </Card>
      </div>

      {scanResult && (
        <Card className="p-5 space-y-3 border-2 border-emerald-500/30">
          <div className="flex justify-between items-center">
            <h3 className="font-bold">AI Recognition Output ({scanResult.engineUsed})</h3>
            <Badge variant={scanResult.confidence > 0.7 ? "success" : "warning"}>
              Confidence: {Math.round(scanResult.confidence * 100)}%
            </Badge>
          </div>
          <p className="text-xs text-amber-600 dark:text-amber-400">{scanResult.disclaimer}</p>
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[200px]">
              <Label>Verify / Correct Registration Number</Label>
              <Input value={confirmedPlate} onChange={(e) => setConfirmedPlate(e.target.value.toUpperCase())} />
            </div>
            <Button variant="emerald" onClick={confirmPlate}>Confirm Plate</Button>
          </div>
          {scanResult.matchedVehicle && (
            <p className="text-xs text-emerald-600">
              Matched Registered Vehicle: <b>{scanResult.matchedVehicle.brand} {scanResult.matchedVehicle.vehicleModel}</b> (Owner: {scanResult.matchedVehicle.ownerId?.fullName})
            </p>
          )}
          {scanResult.matchedBooking && (
            <p className="text-xs text-blue-600">
              Active Reservation Found: <b>{scanResult.matchedBooking.bookingCode}</b> (Slot {scanResult.matchedBooking.slotId?.slotNumber})
            </p>
          )}
        </Card>
      )}
    </div>
  );
}

export function GuardQrScannerPage() {
  const [codeInput, setCodeInput] = useState("");
  const [verifyResult, setVerifyResult] = useState<any>(null);
  const [errMsg, setErrMsg] = useState("");

  const verifyPass = async (payload: string) => {
    setErrMsg("");
    try {
      const res = await api.post("/parking-passes/verify", { qrData: payload });
      setVerifyResult(res.data.data);
    } catch (err: any) {
      setErrMsg(err.response?.data?.message || "Verification failed");
    }
  };

  const handleQrImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const qr = jsQR(imageData.data, imageData.width, imageData.height);
        if (qr?.data) {
          verifyPass(qr.data);
        } else {
          setErrMsg("No readable QR code found in uploaded image.");
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <QrCode className="h-6 w-6 text-emerald-600" /> QR Parking Pass Verification
      </h1>
      <Card className="p-5 space-y-4">
        <form onSubmit={(e) => { e.preventDefault(); verifyPass(codeInput); }} className="flex gap-2">
          <Input required placeholder="Enter Pass Code (PKP-...) or paste QR JSON..." value={codeInput} onChange={(e) => setCodeInput(e.target.value)} />
          <Button type="submit" variant="emerald">Verify</Button>
        </form>
        <div>
          <Label>Or Upload QR Code Image</Label>
          <Input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && handleQrImageUpload(e.target.files[0])} />
        </div>
      </Card>

      {errMsg && <ErrorBanner message={errMsg} />}

      {verifyResult && (
        <Card className={`p-5 border-2 ${verifyResult.valid ? "border-emerald-500" : "border-red-500"}`}>
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base">
              {verifyResult.valid ? "VALID PARKING PASS" : `INVALID: ${verifyResult.reason}`}
            </h3>
            <Badge variant={verifyResult.valid ? "success" : "danger"}>{verifyResult.reason}</Badge>
          </div>
          {verifyResult.pass && (
            <div className="mt-3 text-sm space-y-1">
              <p>Pass Code: <b className="font-mono">{verifyResult.pass.passCode}</b></p>
              <p>Plate: <b className="font-mono">{verifyResult.pass.registrationNumber}</b> • Type: {verifyResult.pass.passType}</p>
              <p>Location: {verifyResult.pass.locationId?.name} • Slot: {verifyResult.pass.slotId?.slotNumber || "Any"}</p>
              <p className="text-xs text-slate-500">Expires: {formatDateTime(verifyResult.pass.expiresAt)}</p>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

export function GuardVisitorsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const locationId = typeof user?.assignedLocation === "string" ? user.assignedLocation : user?.assignedLocation?._id || "";
  const [form, setForm] = useState({
    visitorName: "",
    mobileNumber: "",
    registrationNumber: "",
    vehicleType: "FOUR_WHEELER",
    visitingFlatOrOffice: "",
    purpose: "",
    expectedExitTime: new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 16)
  });

  const { data: visitors } = useQuery({
    queryKey: ["visitors", "guard"],
    queryFn: async () => (await api.get("/visitors")).data.data.visitors as any[]
  });

  const createMut = useMutation({
    mutationFn: () => api.post("/visitors", { ...form, locationId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["visitors"] })
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <UserCheck className="h-6 w-6 text-emerald-600" /> Visitor Parking Registration
      </h1>
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Input required placeholder="Visitor Name" value={form.visitorName} onChange={(e) => setForm({ ...form, visitorName: e.target.value })} />
          <Input required placeholder="Mobile Number" value={form.mobileNumber} onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })} />
          <Input required placeholder="Vehicle Plate" value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value.toUpperCase() })} />
          <Input required placeholder="Visiting Flat / Office" value={form.visitingFlatOrOffice} onChange={(e) => setForm({ ...form, visitingFlatOrOffice: e.target.value })} />
          <Input required placeholder="Purpose of Visit" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
          <Input type="datetime-local" required value={form.expectedExitTime} onChange={(e) => setForm({ ...form, expectedExitTime: e.target.value })} />
          <Button type="submit" variant="emerald" className="md:col-span-3" loading={createMut.isPending}>
            Register Visitor & Issue QR Pass
          </Button>
        </form>
      </Card>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(visitors || []).map((v) => (
          <Card key={v._id} className="p-4 flex justify-between items-center gap-4">
            <div className="flex items-center gap-3">
              <VehicleThumb vehicleType={v.vehicleType} size="sm" />
              <div className="text-sm">
                <p className="font-bold">{v.visitorName} ({v.registrationNumber})</p>
                <p className="text-xs text-slate-500">Visiting: {v.visitingFlatOrOffice} • {v.purpose}</p>
                <Badge variant="info" className="mt-1">{v.approvalStatus}</Badge>
              </div>
            </div>
            {v.passId?.qrDataUrl && <img src={v.passId.qrDataUrl} alt="Visitor QR" className="w-20 h-20 rounded-lg border" />}
          </Card>
        ))}
      </div>
    </div>
  );
}

export function GuardIncidentsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const locationId = typeof user?.assignedLocation === "string" ? user.assignedLocation : user?.assignedLocation?._id || "";
  const [form, setForm] = useState({
    incidentType: "UNAUTHORIZED_PARKING",
    severity: "MEDIUM",
    registrationNumber: "",
    description: "",
    notifyVehicleOwner: true
  });

  const { data: incidents } = useQuery({
    queryKey: ["incidents", "guard"],
    queryFn: async () => (await api.get("/incidents")).data.data.incidents as any[]
  });

  const createMut = useMutation({
    mutationFn: () => api.post("/incidents", { ...form, locationId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["incidents"] });
      setForm({ ...form, registrationNumber: "", description: "" });
    }
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <ShieldAlert className="h-6 w-6 text-red-500" /> Unauthorized Parking & Incidents
      </h1>
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Select value={form.incidentType} onChange={(e) => setForm({ ...form, incidentType: e.target.value })}>
            <option value="UNAUTHORIZED_PARKING">Unauthorized Parking</option>
            <option value="WRONG_SLOT">Wrong Parking Slot</option>
            <option value="VEHICLE_DAMAGE">Vehicle Damage</option>
            <option value="SECURITY_ALERT">Security Alert</option>
            <option value="MAINTENANCE_NEEDED">Maintenance Needed</option>
            <option value="EMERGENCY">Emergency</option>
          </Select>
          <Select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </Select>
          <Input placeholder="Plate Number (Optional)" value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value.toUpperCase() })} />
          <Textarea required className="md:col-span-3" placeholder="Incident description & evidence notes..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Button type="submit" variant="destructive" className="md:col-span-3" loading={createMut.isPending}>
            <AlertOctagon className="h-4 w-4" /> Report Incident to Admin
          </Button>
        </form>
      </Card>
      <div className="space-y-3">
        {(incidents || []).map((inc) => (
          <Card key={inc._id} className="p-4 flex justify-between items-center">
            <div>
              <span className="font-mono font-bold text-xs">{inc.incidentCode}</span>
              <p className="text-sm font-medium">{inc.description}</p>
            </div>
            <Badge variant={inc.status === "RESOLVED" ? "success" : "warning"}>{inc.status}</Badge>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function GuardActiveVehiclesPage() {
  const { data: sessions, isLoading } = useQuery({
    queryKey: ["sessions", "active-guard"],
    queryFn: async () => (await api.get("/parking-sessions", { params: { status: "ACTIVE" } })).data.data.sessions as any[]
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Car className="h-6 w-6 text-emerald-600" /> Active Vehicles Inside</h1>
      {isLoading ? <Skeleton className="h-48" /> : !sessions?.length ? (
        <EmptyState title="No active vehicles" description="Vehicles checked in at your gate appear here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sessions.map((s) => (
            <Card key={s._id} className="p-4 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <VehicleThumb vehicleType={s.vehicleType} size="md" />
                <div>
                  <p className="font-mono font-bold text-base">{s.registrationNumber}</p>
                  <p className="text-xs text-slate-500">Ticket: {s.ticketNumber} • Slot: <b>{s.slotId?.slotNumber}</b></p>
                  <p className="text-xs text-slate-400">Entered: {formatDateTime(s.entryTime)}</p>
                </div>
              </div>
              <Badge variant="success">{s.status}</Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function GuardExpectedBookingsPage() {
  const { data: bookings, isLoading } = useQuery({
    queryKey: ["bookings", "guard-expected"],
    queryFn: async () => (await api.get("/bookings", { params: { status: "CONFIRMED" } })).data.data.bookings as any[]
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Expected Reservations</h1>
      {isLoading ? <Skeleton className="h-48" /> : !bookings?.length ? (
        <EmptyState title="No expected arrivals" description="Confirmed reservations for your location appear here." />
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => (
            <Card key={b._id} className="p-4 flex justify-between items-center">
              <div className="flex items-center gap-3">
                <VehicleThumb vehicleType={b.vehicleType} size="sm" />
                <div>
                  <p className="font-mono font-bold">{b.bookingCode} • {b.registrationNumber}</p>
                  <p className="text-xs text-slate-500">Slot {b.slotId?.slotNumber} • {b.userId?.fullName} ({b.userId?.mobileNumber})</p>
                  <p className="text-xs text-slate-400">Window: {formatDateTime(b.startTime)} → {formatDateTime(b.endTime)}</p>
                </div>
              </div>
              <Badge variant="info">{b.status}</Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
