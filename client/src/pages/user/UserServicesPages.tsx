import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bot, Download, Send, MessageSquareWarning, Repeat, UserCheck } from "lucide-react";
import { api } from "@/services/api";
import { useAuth } from "@/context/AuthContext";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  Select,
  Skeleton,
  Textarea
} from "@/components/ui/primitives";
import { VehicleThumb } from "@/components/VehicleThumb";
import { formatDateTime, formatDuration, formatINR } from "@/utils/format";
import { ParkingLocation, Vehicle } from "@/types";

export function UserGuestParkingPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    visitorName: "",
    mobileNumber: "",
    registrationNumber: "",
    vehicleType: "FOUR_WHEELER",
    locationId: "",
    visitingFlatOrOffice: user?.flatNumber || "Resident Guest",
    purpose: "Family / Guest Visit",
    expectedExitTime: new Date(Date.now() + 4 * 3600000).toISOString().slice(0, 16)
  });

  const { data: locations } = useQuery({
    queryKey: ["locations"],
    queryFn: async () => (await api.get("/locations")).data.data.locations as ParkingLocation[]
  });
  const { data: visitors, isLoading } = useQuery({
    queryKey: ["visitors", "user"],
    queryFn: async () => (await api.get("/visitors")).data.data.visitors as any[]
  });

  const createMut = useMutation({
    mutationFn: () => api.post("/visitors", form),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["visitors"] })
  });
  const cancelMut = useMutation({
    mutationFn: (id: string) => api.post(`/visitors/${id}/cancel`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["visitors"] })
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2"><UserCheck className="h-6 w-6 text-emerald-600" /> Guest Parking Invites</h1>
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Select required value={form.locationId} onChange={(e) => setForm({ ...form, locationId: e.target.value })}>
            <option value="">Select Location</option>
            {(locations || []).map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}
          </Select>
          <Input required placeholder="Guest Name" value={form.visitorName} onChange={(e) => setForm({ ...form, visitorName: e.target.value })} />
          <Input required placeholder="Guest Mobile" value={form.mobileNumber} onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })} />
          <Input required placeholder="Guest Vehicle Plate" value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value.toUpperCase() })} />
          <Input required placeholder="Flat / Unit" value={form.visitingFlatOrOffice} onChange={(e) => setForm({ ...form, visitingFlatOrOffice: e.target.value })} />
          <Input type="datetime-local" required value={form.expectedExitTime} onChange={(e) => setForm({ ...form, expectedExitTime: e.target.value })} />
          <Button type="submit" variant="emerald" className="md:col-span-3" loading={createMut.isPending}>Generate Guest Parking QR Pass</Button>
        </form>
      </Card>
      {isLoading ? <Skeleton className="h-40" /> : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(visitors || []).map((v) => (
            <Card key={v._id} className="p-4 flex justify-between items-center gap-4">
              <div className="flex items-center gap-3">
                <VehicleThumb vehicleType={v.vehicleType} size="sm" />
                <div className="text-sm space-y-1">
                  <p className="font-bold">{v.visitorName} • <span className="font-mono">{v.registrationNumber}</span></p>
                  <p className="text-xs text-slate-500">{v.locationId?.name} • Expires {formatDateTime(v.expectedExitTime)}</p>
                  <div className="flex gap-2 items-center">
                    <Badge variant={v.approvalStatus === "CANCELLED" ? "danger" : "success"}>{v.approvalStatus}</Badge>
                    {v.approvalStatus !== "CANCELLED" && (
                      <Button size="sm" variant="outline" onClick={() => cancelMut.mutate(v._id)}>Cancel Pass</Button>
                    )}
                  </div>
                </div>
              </div>
              {v.passId?.qrDataUrl && <img src={v.passId.qrDataUrl} alt="Guest QR" className="w-20 h-20 rounded-lg border" />}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function UserHistoryPage() {
  const { data: sessions, isLoading } = useQuery({
    queryKey: ["sessions", "user-history"],
    queryFn: async () => (await api.get("/parking-sessions")).data.data.sessions as any[]
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">My Parking History</h1>
      {isLoading ? <Skeleton className="h-48" /> : !sessions?.length ? (
        <EmptyState title="No parking history" description="Your completed parking sessions appear here." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs uppercase">
              <tr><th className="p-3.5">Ticket</th><th className="p-3.5">Plate</th><th className="p-3.5">Location</th><th className="p-3.5">Duration</th><th className="p-3.5">Amount</th><th className="p-3.5">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {sessions.map((s) => (
                <tr key={s._id}>
                  <td className="p-3.5 font-mono">{s.ticketNumber}</td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-2">
                      <VehicleThumb vehicleType={s.vehicleType} size="xs" />
                      <span className="font-mono">{s.registrationNumber}</span>
                    </div>
                  </td>
                  <td className="p-3.5 text-xs">{s.locationId?.name} • {s.slotId?.slotNumber}</td>
                  <td className="p-3.5 text-xs">{formatDuration(s.durationMinutes)}</td>
                  <td className="p-3.5 font-semibold">{formatINR(s.totalAmountPaise)}</td>
                  <td className="p-3.5"><Badge variant={s.status === "COMPLETED" ? "success" : "info"}>{s.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function UserPaymentsPage() {
  const { data: payments, isLoading } = useQuery({
    queryKey: ["payments", "user"],
    queryFn: async () => (await api.get("/payments")).data.data.payments as any[]
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Payments & Digital Receipts</h1>
      {isLoading ? <Skeleton className="h-48" /> : !payments?.length ? (
        <EmptyState title="No payments yet" description="Your parking and subscription payments appear here." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs uppercase">
              <tr><th className="p-3.5">Transaction</th><th className="p-3.5">Type</th><th className="p-3.5">Method</th><th className="p-3.5">Amount</th><th className="p-3.5">Status</th><th className="p-3.5">Receipt</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {payments.map((p) => (
                <tr key={p._id}>
                  <td className="p-3.5 font-mono">{p.transactionId}</td>
                  <td className="p-3.5">{p.referenceType}</td>
                  <td className="p-3.5">{p.paymentMethod}</td>
                  <td className="p-3.5 font-bold">{formatINR(p.totalAmountPaise)}</td>
                  <td className="p-3.5"><Badge variant={p.status === "SUCCESS" ? "success" : "warning"}>{p.status}</Badge></td>
                  <td className="p-3.5">
                    {p.invoiceId?._id && (
                      <a href={`/api/invoices/${p.invoiceId._id}/pdf`} target="_blank" rel="noreferrer">
                        <Button size="sm" variant="outline"><Download className="h-3.5 w-3.5" /> PDF</Button>
                      </a>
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

export function UserSubscriptionsPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState({ locationId: "", vehicleId: "", planType: "MONTHLY" });
  const { data: locations } = useQuery({
    queryKey: ["locations"],
    queryFn: async () => (await api.get("/locations")).data.data.locations as ParkingLocation[]
  });
  const { data: vehicles } = useQuery({
    queryKey: ["vehicles"],
    queryFn: async () => (await api.get("/vehicles")).data.data.vehicles as Vehicle[]
  });
  const { data: subs } = useQuery({
    queryKey: ["subscriptions", "user"],
    queryFn: async () => (await api.get("/subscriptions")).data.data.subscriptions as any[]
  });

  const createMut = useMutation({
    mutationFn: async () => {
      const res = await api.post("/subscriptions", form);
      const { subscription } = res.data.data;
      const orderRes = await api.post("/payments/orders", {
        referenceType: "SUBSCRIPTION",
        referenceId: subscription._id,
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
      }
      return res;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["subscriptions"] })
  });

  const renewMut = useMutation({
    mutationFn: (id: string) => api.post(`/subscriptions/${id}/renew`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["subscriptions"] })
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Repeat className="h-6 w-6 text-emerald-600" /> Parking Subscriptions & Passes</h1>
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Select required value={form.locationId} onChange={(e) => setForm({ ...form, locationId: e.target.value })}>
            <option value="">Select Location</option>
            {(locations || []).map((l) => <option key={l._id} value={l._id}>{l.name}</option>)}
          </Select>
          <Select required value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}>
            <option value="">Select Vehicle</option>
            {(vehicles || []).map((v) => <option key={v._id} value={v._id}>{v.registrationNumber}</option>)}
          </Select>
          <Select value={form.planType} onChange={(e) => setForm({ ...form, planType: e.target.value })}>
            <option value="DAILY">Daily Pass</option>
            <option value="WEEKLY">Weekly Pass</option>
            <option value="MONTHLY">Monthly Pass</option>
            <option value="RESIDENT_PERMANENT">Resident Permanent</option>
          </Select>
          <Button type="submit" variant="emerald" loading={createMut.isPending}>Subscribe & Pay</Button>
        </form>
      </Card>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(subs || []).map((s) => (
          <Card key={s._id} className="p-5 flex justify-between items-center">
            <div className="flex items-center gap-3">
              <VehicleThumb vehicleType={s.vehicleType} size="sm" />
              <div className="text-sm space-y-1">
                <p className="font-bold font-mono">{s.subscriptionCode} • {s.planType}</p>
                <p className="text-xs text-slate-500">{s.locationId?.name} • {s.registrationNumber}</p>
                <p className="text-xs">Valid till: {formatDateTime(s.endDate)}</p>
                <Badge variant={s.status === "ACTIVE" ? "success" : "warning"}>{s.status}</Badge>
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={() => renewMut.mutate(s._id)}>Renew</Button>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function UserComplaintsPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState({ category: "OTHER", subject: "", description: "" });
  const { data: complaints } = useQuery({
    queryKey: ["complaints", "user"],
    queryFn: async () => (await api.get("/complaints")).data.data.complaints as any[]
  });

  const createMut = useMutation({
    mutationFn: () => api.post("/complaints", form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["complaints"] });
      setForm({ category: "OTHER", subject: "", description: "" });
    }
  });

  const rateMut = useMutation({
    mutationFn: ({ id, rating }: { id: string; rating: number }) =>
      api.post(`/complaints/${id}/feedback`, { rating, feedback: "Submitted via user portal" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["complaints"] })
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2"><MessageSquareWarning className="h-6 w-6 text-emerald-600" /> Complaints & Feedback</h1>
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="UNAUTHORIZED_PARKING">Unauthorized Parking</option>
              <option value="WRONG_PARKING_SLOT">Wrong Parking Slot</option>
              <option value="PARKING_PAYMENT_ISSUE">Payment Issue</option>
              <option value="VEHICLE_DAMAGE">Vehicle Damage</option>
              <option value="EV_CHARGING_ISSUE">EV Charging Issue</option>
              <option value="SECURITY_ISSUE">Security Issue</option>
              <option value="OTHER">Other</option>
            </Select>
            <Input required placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
          </div>
          <Textarea required rows={3} placeholder="Describe the issue..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Button type="submit" variant="emerald" loading={createMut.isPending}>Submit Complaint</Button>
        </form>
      </Card>
      <div className="space-y-3">
        {(complaints || []).map((c) => (
          <Card key={c._id} className="p-4 space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-mono font-bold text-xs">{c.complaintCode}</span>
              <Badge variant={c.status === "RESOLVED" ? "success" : "info"}>{c.status}</Badge>
            </div>
            <h4 className="font-bold text-sm">{c.subject}</h4>
            <p className="text-xs text-slate-500">{c.description}</p>
            {c.status === "RESOLVED" && !c.rating && (
              <div className="flex items-center gap-2 pt-2">
                <span className="text-xs">Rate resolution:</span>
                {[1, 2, 3, 4, 5].map((r) => (
                  <Button key={r} size="sm" variant="outline" onClick={() => rateMut.mutate({ id: c._id, rating: r })}>{r}★</Button>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

export function UserAiAssistantPage() {
  const [language, setLanguage] = useState<"en" | "hi" | "gu">("en");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Array<{ role: "user" | "bot"; text: string }>>([
    {
      role: "bot",
      text: "Hello! Ask me about available parking slots, EV bays, your parked vehicle, active charges, upcoming bookings, or payment history in English, हिंदी, or ગુજરાતી."
    }
  ]);
  const [loading, setLoading] = useState(false);

  const ask = async (q: string) => {
    if (!q.trim()) return;
    setMessages((m) => [...m, { role: "user", text: q }]);
    setQuestion("");
    setLoading(true);
    try {
      const res = await api.post("/ai/chatbot", { question: q, language });
      setMessages((m) => [...m, { role: "bot", text: res.data.data.answer }]);
    } catch {
      setMessages((m) => [...m, { role: "bot", text: "Sorry, could not reach the assistant right now." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold flex items-center gap-2"><Bot className="h-6 w-6 text-emerald-600" /> Multilingual AI Parking Assistant</h1>
        <Select className="w-36" value={language} onChange={(e) => setLanguage(e.target.value as any)}>
          <option value="en">English</option>
          <option value="hi">हिंदी (Hindi)</option>
          <option value="gu">ગુજરાતી (Gujarati)</option>
        </Select>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          "How many parking slots are available?",
          "Find an available EV parking slot.",
          "Where is my vehicle parked?",
          "Show my upcoming bookings."
        ].map((q) => (
          <Button key={q} size="sm" variant="outline" onClick={() => ask(q)}>{q}</Button>
        ))}
      </div>

      <Card className="p-5 space-y-4">
        <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                m.role === "user" ? "bg-emerald-600 text-white" : "bg-slate-100 dark:bg-slate-800"
              }`}>
                {m.text}
              </div>
            </div>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(question); }} className="flex gap-2">
          <Input placeholder="Ask a question..." value={question} onChange={(e) => setQuestion(e.target.value)} />
          <Button type="submit" variant="emerald" loading={loading}><Send className="h-4 w-4" /></Button>
        </form>
      </Card>
    </div>
  );
}

export function ProfileSettingsPage() {
  const { user, refreshUser } = useAuth();
  const [form, setForm] = useState({
    fullName: user?.fullName || "",
    mobileNumber: user?.mobileNumber || "",
    flatNumber: user?.flatNumber || "",
    wingOrBuilding: user?.wingOrBuilding || "",
    accessibilityRequired: Boolean(user?.accessibilityRequired),
    evPreferred: Boolean(user?.evPreferred)
  });
  const [saved, setSaved] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.patch("/auth/profile", form);
    await refreshUser();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Profile & Preferences</h1>
      <Card className="p-6">
        <form onSubmit={handleSave} className="space-y-4">
          {saved && <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-700 text-sm">Profile updated!</div>}
          <div><Label>Full Name</Label><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
          <div><Label>Mobile Number</Label><Input value={form.mobileNumber} onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Flat Number</Label><Input value={form.flatNumber} onChange={(e) => setForm({ ...form, flatNumber: e.target.value })} /></div>
            <div><Label>Wing / Building</Label><Input value={form.wingOrBuilding} onChange={(e) => setForm({ ...form, wingOrBuilding: e.target.value })} /></div>
          </div>
          <div className="flex gap-6 text-sm pt-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.evPreferred} onChange={(e) => setForm({ ...form, evPreferred: e.target.checked })} /> Prefer EV Charger Slots
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.accessibilityRequired} onChange={(e) => setForm({ ...form, accessibilityRequired: e.target.checked })} /> Prefer Accessible Slots
            </label>
          </div>
          <Button type="submit" variant="emerald">Save Profile</Button>
        </form>
      </Card>
    </div>
  );
}
