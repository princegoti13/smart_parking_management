import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, Printer, Send, BrainCircuit, AlertOctagon, Plus } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { api } from "@/services/api";
import { Badge, Button, Card, EmptyState, Input, Label, Select, Skeleton, Textarea } from "@/components/ui/primitives";
import { formatDateTime, formatINR } from "@/utils/format";

export function AdminPaymentsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState("");
  const { data: payments, isLoading } = useQuery({
    queryKey: ["payments", status],
    queryFn: async () => (await api.get("/payments", { params: status ? { status } : {} })).data.data.payments as any[]
  });

  const refundMut = useMutation({
    mutationFn: (id: string) => api.post(`/payments/${id}/refund`, { reason: "Admin authorized refund" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["payments"] })
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Payments & Revenue Ledger</h1>
        <Select className="sm:w-48" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="SUCCESS">Success</option>
          <option value="PENDING">Pending</option>
          <option value="FAILED">Failed</option>
          <option value="REFUNDED">Refunded</option>
        </Select>
      </div>
      {isLoading ? <Skeleton className="h-64" /> : !payments?.length ? (
        <EmptyState title="No payments recorded" description="Transactions will appear here." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs uppercase">
              <tr>
                <th className="p-3.5">Transaction ID</th>
                <th className="p-3.5">User / Location</th>
                <th className="p-3.5">Method</th>
                <th className="p-3.5">Amount</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {payments.map((p) => (
                <tr key={p._id}>
                  <td className="p-3.5 font-mono font-semibold">{p.transactionId}</td>
                  <td className="p-3.5 text-xs">{p.userId?.fullName || "Walk-in"}<br />{p.locationId?.name}</td>
                  <td className="p-3.5">{p.paymentMethod}</td>
                  <td className="p-3.5 font-bold">{formatINR(p.totalAmountPaise)}</td>
                  <td className="p-3.5">
                    <Badge variant={p.status === "SUCCESS" ? "success" : p.status === "FAILED" ? "danger" : "warning"}>{p.status}</Badge>
                  </td>
                  <td className="p-3.5 flex gap-2">
                    {p.invoiceId?._id && (
                      <a href={`/api/invoices/${p.invoiceId._id}/pdf`} target="_blank" rel="noreferrer">
                        <Button size="sm" variant="outline"><Download className="h-3.5 w-3.5" /> Receipt</Button>
                      </a>
                    )}
                    {p.status === "SUCCESS" && (
                      <Button size="sm" variant="destructive" onClick={() => refundMut.mutate(p._id)}>Refund</Button>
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

export function AdminPricingPage() {
  const qc = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: "",
    vehicleType: "FOUR_WHEELER",
    hourlyRatePaise: 4000,
    dailyRatePaise: 25000,
    weeklyPassPaise: 120000,
    monthlyPassPaise: 350000,
    overtimeHourlyRatePaise: 6000,
    maxDailyCapPaise: 40000,
    gracePeriodMinutes: 15,
    taxPercent: 18
  });

  const { data: rules, isLoading } = useQuery({
    queryKey: ["pricing"],
    queryFn: async () => (await api.get("/pricing", { params: { includeInactive: "true" } })).data.data.rules as any[]
  });

  const createMut = useMutation({
    mutationFn: () => api.post("/pricing", form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pricing"] });
      setShowAdd(false);
    }
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Parking Pricing Rules (Server Engine)</h1>
        <Button variant="emerald" onClick={() => setShowAdd((s) => !s)}><Plus className="h-4 w-4" /> Add Tariff</Button>
      </div>
      {showAdd && (
        <Card className="p-5">
          <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="col-span-2"><Label>Rule Name</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label>Vehicle Type</Label><Select value={form.vehicleType} onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}><option value="TWO_WHEELER">Two-Wheeler</option><option value="FOUR_WHEELER">Four-Wheeler</option><option value="EV">EV</option><option value="COMMERCIAL">Commercial</option></Select></div>
            <div><Label>Hourly (Paise)</Label><Input type="number" value={form.hourlyRatePaise} onChange={(e) => setForm({ ...form, hourlyRatePaise: Number(e.target.value) })} /></div>
            <div><Label>Daily (Paise)</Label><Input type="number" value={form.dailyRatePaise} onChange={(e) => setForm({ ...form, dailyRatePaise: Number(e.target.value) })} /></div>
            <div><Label>Monthly (Paise)</Label><Input type="number" value={form.monthlyPassPaise} onChange={(e) => setForm({ ...form, monthlyPassPaise: Number(e.target.value) })} /></div>
            <div><Label>Overtime/hr (Paise)</Label><Input type="number" value={form.overtimeHourlyRatePaise} onChange={(e) => setForm({ ...form, overtimeHourlyRatePaise: Number(e.target.value) })} /></div>
            <div><Label>Max Cap (Paise)</Label><Input type="number" value={form.maxDailyCapPaise} onChange={(e) => setForm({ ...form, maxDailyCapPaise: Number(e.target.value) })} /></div>
            <Button type="submit" variant="emerald" className="col-span-2 md:col-span-4">Save Pricing Rule</Button>
          </form>
        </Card>
      )}
      {isLoading ? <Skeleton className="h-48" /> : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(rules || []).map((r) => (
            <Card key={r._id} className="p-5">
              <div className="flex justify-between items-center">
                <h3 className="font-bold">{r.name}</h3>
                <Badge variant="info">{r.vehicleType}</Badge>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3 text-xs">
                <div>Hourly: <b>{formatINR(r.hourlyRatePaise)}</b></div>
                <div>Daily: <b>{formatINR(r.dailyRatePaise)}</b></div>
                <div>Monthly: <b>{formatINR(r.monthlyPassPaise)}</b></div>
                <div>Overtime: <b>{formatINR(r.overtimeHourlyRatePaise)}</b></div>
                <div>Grace: <b>{r.gracePeriodMinutes}m</b></div>
                <div>GST: <b>{r.taxPercent}%</b></div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminSubscriptionsPage() {
  const { data: subs, isLoading } = useQuery({
    queryKey: ["subscriptions"],
    queryFn: async () => (await api.get("/subscriptions")).data.data.subscriptions as any[]
  });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Parking Subscriptions</h1>
      {isLoading ? <Skeleton className="h-48" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-xs uppercase">
              <tr><th className="p-3.5">Code</th><th className="p-3.5">User</th><th className="p-3.5">Plate</th><th className="p-3.5">Plan</th><th className="p-3.5">Valid Until</th><th className="p-3.5">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(subs || []).map((s) => (
                <tr key={s._id}>
                  <td className="p-3.5 font-mono">{s.subscriptionCode}</td>
                  <td className="p-3.5">{s.userId?.fullName}</td>
                  <td className="p-3.5 font-mono">{s.registrationNumber}</td>
                  <td className="p-3.5">{s.planType}</td>
                  <td className="p-3.5 text-xs">{formatDateTime(s.endDate)}</td>
                  <td className="p-3.5"><Badge variant={s.status === "ACTIVE" ? "success" : "warning"}>{s.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminCouponsPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    code: "",
    description: "",
    discountType: "PERCENT",
    discountValue: 15,
    validFrom: new Date().toISOString().slice(0, 10),
    validUntil: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  });
  const { data: coupons } = useQuery({
    queryKey: ["coupons"],
    queryFn: async () => (await api.get("/coupons")).data.data.coupons as any[]
  });
  const createMut = useMutation({
    mutationFn: () => api.post("/coupons", form),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["coupons"] })
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Discount Coupons</h1>
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(); }} className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Input required placeholder="Code (SAVE20)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          <Input required placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Select value={form.discountType} onChange={(e) => setForm({ ...form, discountType: e.target.value })}><option value="PERCENT">Percent %</option><option value="FLAT_PAISE">Flat Paise</option></Select>
          <Input type="number" required value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })} />
          <Button type="submit" variant="emerald">Add Coupon</Button>
        </form>
      </Card>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(coupons || []).map((c) => (
          <Card key={c._id} className="p-4">
            <div className="flex justify-between items-center">
              <span className="font-mono font-bold text-emerald-600">{c.code}</span>
              <Badge variant={c.isActive ? "success" : "muted"}>{c.usedCount}/{c.usageLimit}</Badge>
            </div>
            <p className="text-xs text-slate-500 mt-1">{c.description}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function AdminComplaintsPage() {
  const qc = useQueryClient();
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});
  const { data: complaints, isLoading } = useQuery({
    queryKey: ["complaints"],
    queryFn: async () => (await api.get("/complaints")).data.data.complaints as any[]
  });

  const updateMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/complaints/${id}`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["complaints"] })
  });
  const respondMut = useMutation({
    mutationFn: ({ id, message }: { id: string; message: string }) => api.post(`/complaints/${id}/respond`, { message }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["complaints"] })
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Complaints & AI Triage</h1>
      {isLoading ? <Skeleton className="h-64" /> : !complaints?.length ? (
        <EmptyState title="No complaints" description="All user complaints will appear here." />
      ) : (
        <div className="space-y-4">
          {complaints.map((c) => (
            <Card key={c._id} className="p-5 space-y-3">
              <div className="flex flex-wrap justify-between items-start gap-2">
                <div>
                  <span className="text-xs font-mono text-slate-500">{c.complaintCode} • {c.userId?.fullName}</span>
                  <h3 className="font-bold text-base">{c.subject}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{c.description}</p>
                </div>
                <div className="flex gap-2">
                  <Badge variant={c.priority === "CRITICAL" || c.priority === "HIGH" ? "danger" : "warning"}>{c.priority}</Badge>
                  <Badge variant={c.status === "RESOLVED" ? "success" : "info"}>{c.status}</Badge>
                </div>
              </div>
              {c.aiSuggestedResolution && (
                <div className="text-xs p-3 rounded-xl bg-emerald-500/10 text-emerald-800 dark:text-emerald-300">
                  <b>AI Suggestion ({c.aiSuggestedCategory} / {c.aiSuggestedPriority}):</b> {c.aiSuggestedResolution}
                </div>
              )}
              <div className="flex flex-wrap gap-2 items-center">
                <Input
                  className="flex-1 min-w-[200px]"
                  placeholder="Write admin response..."
                  value={replyMap[c._id] || ""}
                  onChange={(e) => setReplyMap({ ...replyMap, [c._id]: e.target.value })}
                />
                <Button size="sm" variant="primary" onClick={() => replyMap[c._id] && respondMut.mutate({ id: c._id, message: replyMap[c._id] })}>
                  Reply
                </Button>
                <Select className="w-40" value={c.status} onChange={(e) => updateMut.mutate({ id: c._id, status: e.target.value })}>
                  <option value="OPEN">Open</option>
                  <option value="ASSIGNED">Assigned</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="CLOSED">Closed</option>
                </Select>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminIncidentsPage() {
  const qc = useQueryClient();
  const { data: incidents, isLoading } = useQuery({
    queryKey: ["incidents"],
    queryFn: async () => (await api.get("/incidents")).data.data.incidents as any[]
  });
  const resolveMut = useMutation({
    mutationFn: (id: string) => api.patch(`/incidents/${id}`, { status: "RESOLVED", adminNotes: "Reviewed and resolved by Admin" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["incidents"] })
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Security Incidents & Unauthorized Parking</h1>
      {isLoading ? <Skeleton className="h-48" /> : !incidents?.length ? (
        <EmptyState title="No incidents reported" description="Security gate incidents appear here." />
      ) : (
        <div className="space-y-3">
          {incidents.map((inc) => (
            <Card key={inc._id} className="p-4 flex flex-wrap justify-between items-center gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <AlertOctagon className="h-4 w-4 text-red-500" />
                  <span className="font-mono font-bold text-sm">{inc.incidentCode}</span>
                  <Badge variant={inc.severity === "CRITICAL" ? "danger" : "warning"}>{inc.severity}</Badge>
                  <Badge variant={inc.status === "RESOLVED" ? "success" : "info"}>{inc.status}</Badge>
                </div>
                <p className="text-sm mt-1">{inc.description}</p>
                <p className="text-xs text-slate-500">{inc.locationId?.name} • Plate: {inc.registrationNumber || "N/A"}</p>
              </div>
              {inc.status !== "RESOLVED" && (
                <Button size="sm" variant="emerald" onClick={() => resolveMut.mutate(inc._id)}>Mark Resolved</Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminAiAnalyticsPage() {
  const { data: demand, isLoading: dLoad } = useQuery({
    queryKey: ["ai-demand"],
    queryFn: async () => (await api.get("/ai/demand-prediction")).data.data
  });
  const { data: anomalies } = useQuery({
    queryKey: ["ai-anomalies"],
    queryFn: async () => (await api.get("/ai/anomalies")).data.data.alerts as any[]
  });
  const { data: report } = useQuery({
    queryKey: ["ai-report-summary"],
    queryFn: async () => (await api.get("/ai/report-summary")).data.data
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <BrainCircuit className="h-6 w-6 text-emerald-600" />
        <h1 className="text-2xl font-bold">AI Demand Prediction, Anomalies & Insights</h1>
      </div>

      {report && (
        <Card className="p-5 border-l-4 border-emerald-500">
          <h3 className="font-bold text-base">AI Executive Summary</h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{report.summary}</p>
          <ul className="mt-3 list-disc list-inside text-xs text-slate-500 space-y-1">
            {(report.recommendations || []).map((r: string) => <li key={r}>{r}</li>)}
          </ul>
        </Card>
      )}

      <Card className="p-5">
        <h3 className="font-bold mb-3">Hourly Occupancy Demand Forecast</h3>
        {dLoad ? <Skeleton className="h-64" /> : !demand?.sufficientData ? (
          <EmptyState title="Insufficient Historical Data" description={demand?.message || "Need more sessions for statistical prediction."} />
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              {demand.message} • Expected Peak Hours: <b>{demand.expectedPeakHours.join(", ")}</b> • Projected Daily Revenue: <b>{formatINR(demand.projectedDailyRevenuePaise)}</b>
            </p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={demand.hourlyForecast}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="hour" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="predictedOccupancyPercent" name="Predicted Occupancy %" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h3 className="font-bold mb-3">AI Security & Anomaly Alerts</h3>
        {!anomalies?.length ? (
          <p className="text-sm text-emerald-600">No active security or payment anomalies detected.</p>
        ) : (
          <div className="space-y-2.5">
            {anomalies.map((a, i) => (
              <div key={i} className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex justify-between items-center">
                <div>
                  <p className="font-semibold text-sm">{a.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{a.description}</p>
                </div>
                <Badge variant={a.severity === "HIGH" ? "danger" : "warning"}>{a.severity}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function AdminReportsPage() {
  const [type, setType] = useState("activity");
  const { data, isLoading } = useQuery({
    queryKey: ["reports", type],
    queryFn: async () => (await api.get("/reports", { params: { type } })).data.data
  });

  const rows = data?.rows || [];
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Reports & Export Center</h1>
        <div className="flex flex-wrap gap-2">
          <Select className="w-52" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="activity">Parking Activity & Sessions</option>
            <option value="revenue">Parking Revenue</option>
            <option value="pending-payments">Pending Payments</option>
            <option value="bookings">Bookings Summary</option>
            <option value="cancellations">Booking Cancellations</option>
            <option value="visitors">Visitor Vehicles</option>
            <option value="guard-performance">Guard Performance</option>
            <option value="complaints">Complaints & Incidents</option>
          </Select>
          <a href={`/api/reports/export?type=${type}&format=csv`} target="_blank" rel="noreferrer">
            <Button size="sm" variant="outline"><Download className="h-4 w-4" /> CSV</Button>
          </a>
          <a href={`/api/reports/export?type=${type}&format=xlsx`} target="_blank" rel="noreferrer">
            <Button size="sm" variant="outline"><Download className="h-4 w-4" /> Excel</Button>
          </a>
          <a href={`/api/reports/export?type=${type}&format=pdf`} target="_blank" rel="noreferrer">
            <Button size="sm" variant="emerald"><Download className="h-4 w-4" /> PDF</Button>
          </a>
          <Button size="sm" variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print
          </Button>
        </div>
      </div>

      {isLoading ? <Skeleton className="h-64" /> : !rows.length ? (
        <EmptyState title="No report records" description="Try selecting a different report category." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 uppercase">
              <tr>{headers.map((h) => <th key={h} className="p-3">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {rows.map((r: any, idx: number) => (
                <tr key={idx}>{headers.map((h) => <td key={h} className="p-3">{String(r[h])}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function StaffMessagesPage() {
  const qc = useQueryClient();
  const [recipientId, setRecipientId] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState("NORMAL");
  const { data } = useQuery({
    queryKey: ["messages"],
    queryFn: async () => (await api.get("/messages")).data.data
  });
  const sendMut = useMutation({
    mutationFn: () => api.post("/messages", { recipientId: recipientId || undefined, body, priority }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["messages"] });
      setBody("");
    }
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Operations Messaging</h1>
      <Card className="p-5">
        <form onSubmit={(e) => { e.preventDefault(); sendMut.mutate(); }} className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Select value={recipientId} onChange={(e) => setRecipientId(e.target.value)}>
            <option value="">Auto / Select Recipient</option>
            {(data?.contacts || []).map((c: any) => (
              <option key={c._id} value={c._id}>{c.fullName} ({c.role})</option>
            ))}
          </Select>
          <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="NORMAL">Normal</option>
            <option value="URGENT">Urgent</option>
            <option value="EMERGENCY">Emergency Alert</option>
          </Select>
          <Input required className="md:col-span-2" placeholder="Type message..." value={body} onChange={(e) => setBody(e.target.value)} />
          <Button type="submit" variant="emerald" className="md:col-span-4"><Send className="h-4 w-4" /> Send Message</Button>
        </form>
      </Card>
      <div className="space-y-3">
        {(data?.messages || []).map((m: any) => (
          <Card key={m._id} className="p-4">
            <div className="flex justify-between text-xs text-slate-500">
              <span><b>{m.senderId?.fullName}</b> → {m.recipientId?.fullName}</span>
              <Badge variant={m.priority === "EMERGENCY" ? "danger" : "info"}>{m.priority}</Badge>
            </div>
            <p className="text-sm mt-1.5">{m.body}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function NotificationsPage({ allowBroadcast = false }: { allowBroadcast?: boolean }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ title: "", message: "", category: "ANNOUNCEMENT", targetType: "ALL_USERS" });
  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => (await api.get("/notifications")).data.data
  });

  const broadcastMut = useMutation({
    mutationFn: () => api.post("/notifications/broadcast", form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      setForm({ ...form, title: "", message: "" });
    }
  });
  const readAllMut = useMutation({
    mutationFn: () => api.post("/notifications/read-all"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] })
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Notifications</h1>
        <Button size="sm" variant="outline" onClick={() => readAllMut.mutate()}>Mark All Read</Button>
      </div>

      {allowBroadcast && (
        <Card className="p-5">
          <h3 className="font-bold text-sm mb-3">Send Broadcast Notification</h3>
          <form onSubmit={(e) => { e.preventDefault(); broadcastMut.mutate(); }} className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Input required placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <Select value={form.targetType} onChange={(e) => setForm({ ...form, targetType: e.target.value })}>
              <option value="ALL_USERS">All Users</option>
              <option value="ALL_GUARDS">All Security Guards</option>
            </Select>
            <Textarea required className="md:col-span-2" placeholder="Announcement message..." value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
            <Button type="submit" variant="emerald" className="md:col-span-2" loading={broadcastMut.isPending}>Broadcast Now</Button>
          </form>
        </Card>
      )}

      <div className="space-y-2.5">
        {(data?.notifications || []).map((n: any) => (
          <Card key={n._id} className={`p-4 ${!n.isRead ? "border-l-4 border-emerald-500" : ""}`}>
            <div className="flex justify-between items-center">
              <h4 className="font-bold text-sm">{n.title}</h4>
              <Badge variant={n.isRead ? "muted" : "success"}>{n.category}</Badge>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{n.message}</p>
            <span className="text-[11px] text-slate-400">{formatDateTime(n.createdAt)}</span>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function AdminAuditLogsPage() {
  const { data: logs, isLoading } = useQuery({
    queryKey: ["audit-logs"],
    queryFn: async () => (await api.get("/audit-logs")).data.data.logs as any[]
  });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">System Audit Logs</h1>
      {isLoading ? <Skeleton className="h-64" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-100 dark:bg-slate-800/70 uppercase">
              <tr><th className="p-3">Time</th><th className="p-3">Actor</th><th className="p-3">Action</th><th className="p-3">Resource</th><th className="p-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(logs || []).map((l) => (
                <tr key={l._id}>
                  <td className="p-3">{formatDateTime(l.createdAt)}</td>
                  <td className="p-3">{l.actorEmail || "System"} ({l.actorRole || "—"})</td>
                  <td className="p-3 font-mono font-semibold">{l.action}</td>
                  <td className="p-3">{l.resourceType}</td>
                  <td className="p-3"><Badge variant={l.status === "SUCCESS" ? "success" : "danger"}>{l.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export function AdminSettingsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["settings"],
    queryFn: async () => (await api.get("/settings")).data.data.settings
  });
  const [form, setForm] = useState<any>(null);
  const current = form || data || {};
  const saveMut = useMutation({
    mutationFn: () => api.patch("/settings", current),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["settings"] })
  });

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-bold">System Settings</h1>
      <Card className="p-6 space-y-4">
        <div>
          <Label>Max Reservation Hours</Label>
          <Input type="number" value={current.maxReservationHours ?? 72} onChange={(e) => setForm({ ...current, maxReservationHours: Number(e.target.value) })} />
        </div>
        <div>
          <Label>Advance Booking Limit (Days)</Label>
          <Input type="number" value={current.advanceBookingDays ?? 30} onChange={(e) => setForm({ ...current, advanceBookingDays: Number(e.target.value) })} />
        </div>
        <div>
          <Label>Overstay Alert Threshold (Minutes)</Label>
          <Input type="number" value={current.overstayAlertThresholdMinutes ?? 30} onChange={(e) => setForm({ ...current, overstayAlertThresholdMinutes: Number(e.target.value) })} />
        </div>
        <Button variant="emerald" onClick={() => saveMut.mutate()} loading={saveMut.isPending}>
          Save Global Settings
        </Button>
      </Card>
    </div>
  );
}
