import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ShieldCheck,
  QrCode,
  Camera,
  CreditCard,
  Bot,
  BarChart3,
  MapPin,
  Zap,
  Accessibility,
  ArrowRight,
  CheckCircle2,
  Building2,
  PhoneCall,
  Mail,
  Clock
} from "lucide-react";
import { api } from "@/services/api";
import { ParkingLocation } from "@/types";
import { Badge, Button, Card, Input, Label, Skeleton, Textarea } from "@/components/ui/primitives";
import { formatINR } from "@/utils/format";

export function HomePage() {
  const { data: locData, isLoading } = useQuery({
    queryKey: ["public-locations"],
    queryFn: async () => (await api.get("/locations")).data.data.locations as ParkingLocation[]
  });

  const totalSlots = (locData || []).reduce((sum, l) => sum + (l.slotSummary?.total ?? l.totalCapacity), 0);
  const availableSlots = (locData || []).reduce((sum, l) => sum + (l.slotSummary?.AVAILABLE ?? 0), 0);

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-900 via-navy-800 to-slate-900 text-white py-20 lg:py-28">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <Badge variant="success" className="mb-4">
              AI-Powered Smart Parking Platform
            </Badge>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              Intelligent Parking Management for Modern Campuses & Cities
            </h1>
            <p className="mt-5 text-lg text-slate-300 leading-relaxed max-w-xl">
              Manage residential societies, malls, hospitals, colleges, and commercial towers with
              real-time slot maps, OpenCV ANPR gate entry, QR passes, Razorpay billing, and
              multilingual AI assistance.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register">
                <Button variant="emerald" size="lg">
                  Reserve a Parking Slot <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/locations">
                <Button variant="outline" size="lg" className="border-slate-500 text-white hover:bg-white/10">
                  Browse Live Availability
                </Button>
              </Link>
            </div>
          </motion.div>

          {/* Live Availability Card backed by MongoDB */}
          <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45 }}>
            <Card className="p-6 bg-white/10 border-white/15 backdrop-blur text-white">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <span className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">
                    Live MongoDB Telemetry
                  </span>
                  <h3 className="text-xl font-bold mt-0.5">Real-Time Facility Overview</h3>
                </div>
                <Building2 className="h-7 w-7 text-emerald-400" />
              </div>

              {isLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-14 bg-white/10" />
                  <Skeleton className="h-14 bg-white/10" />
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-white/10">
                      <span className="text-xs text-slate-300">Locations</span>
                      <p className="text-2xl font-bold">{locData?.length ?? 0}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-white/10">
                      <span className="text-xs text-slate-300">Total Slots</span>
                      <p className="text-2xl font-bold">{totalSlots}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-400/30">
                      <span className="text-xs text-emerald-200">Available Now</span>
                      <p className="text-2xl font-bold text-emerald-300">{availableSlots}</p>
                    </div>
                  </div>

                  <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                    {(locData || []).map((loc) => (
                      <div
                        key={loc._id}
                        className="flex items-center justify-between p-3 rounded-xl bg-navy-900/70 border border-white/10"
                      >
                        <div>
                          <p className="font-semibold text-sm">{loc.name}</p>
                          <p className="text-xs text-slate-400">
                            {loc.city} • {loc.facilityType.replace(/_/g, " ")}
                          </p>
                        </div>
                        <Badge variant="success">
                          {loc.slotSummary?.AVAILABLE ?? 0} Free
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </motion.div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-3xl font-bold text-navy-900 dark:text-white">
            Three Unified Role Modules, Complete Automation
          </h2>
          <p className="text-slate-600 dark:text-slate-400 mt-2">
            Purpose-built workflows for Administrators, Security Guards, and Vehicle Owners/Residents.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            {
              icon: Camera,
              title: "AI Number Plate Recognition",
              desc: "OpenCV & OCR assisted plate scanning with Indian registration normalization and manual guard verification."
            },
            {
              icon: QrCode,
              title: "Cryptographic QR Parking Passes",
              desc: "HMAC-signed QR passes for reservations, walk-in tickets, resident subscriptions, and guest arrivals."
            },
            {
              icon: BarChart3,
              title: "Live Telemetry & Demand Analytics",
              desc: "Socket.IO instant slot sync, occupancy heatmaps, revenue charts, and historical demand forecasting."
            },
            {
              icon: CreditCard,
              title: "Server-Calculated Billing & Razorpay",
              desc: "Tamper-proof backend fee engine in paise, UPI/Card Test Mode, cash collection, and PDF receipts."
            },
            {
              icon: Bot,
              title: "Multilingual AI Assistant",
              desc: "Verified parking chatbot supporting English, Hindi, and Gujarati for live charges, bookings, and EV bays."
            },
            {
              icon: ShieldCheck,
              title: "Security & Incident Governance",
              desc: "Gate-scoped guard dashboards, unauthorized parking reports, anomaly alerts, and complete audit trails."
            }
          ].map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} className="p-6 hover:shadow-md transition-shadow">
                <div className="h-11 w-11 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mb-4">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-navy-900 dark:text-white">{f.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{f.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function ParkingLocationsPage() {
  const [search, setSearch] = useState("");
  const { data: locations, isLoading } = useQuery({
    queryKey: ["public-locations", search],
    queryFn: async () =>
      (await api.get("/locations", { params: search ? { search } : {} })).data.data
        .locations as ParkingLocation[]
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Active Parking Locations</h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time slot availability synced directly from MongoDB.
          </p>
        </div>
        <div className="w-full sm:w-72">
          <Input
            placeholder="Search by city, name, or address..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {(locations || []).map((loc) => (
            <Card key={loc._id} className="p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="info">{loc.facilityType.replace(/_/g, " ")}</Badge>
                  <Badge variant="success">{loc.slotSummary?.AVAILABLE ?? 0} Available</Badge>
                </div>
                <h3 className="text-lg font-bold mt-3">{loc.name}</h3>
                <p className="text-sm text-slate-500 flex items-start gap-1.5 mt-1">
                  <MapPin className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                  <span>
                    {loc.address}, {loc.city}, {loc.state} - {loc.pincode}
                  </span>
                </p>
                <div className="flex flex-wrap gap-2 mt-4 text-xs text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                    <Clock className="h-3.5 w-3.5" />
                    {loc.is24Hours ? "Open 24/7" : `${loc.openingTime} - ${loc.closingTime}`}
                  </span>
                  {loc.hasEvCharging && (
                    <span className="inline-flex items-center gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 rounded-lg">
                      <Zap className="h-3.5 w-3.5" /> EV Charging
                    </span>
                  )}
                  {loc.hasAccessibleParking && (
                    <span className="inline-flex items-center gap-1 bg-blue-500/10 text-blue-700 dark:text-blue-300 px-2.5 py-1 rounded-lg">
                      <Accessibility className="h-3.5 w-3.5" /> Accessible
                    </span>
                  )}
                </div>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Total Slots: {loc.slotSummary?.total ?? loc.totalCapacity}
                </span>
                <Link to="/register">
                  <Button size="sm" variant="emerald">
                    Book Slot
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function PricingPage() {
  const { data: rules, isLoading } = useQuery({
    queryKey: ["public-pricing"],
    queryFn: async () => (await api.get("/pricing")).data.data.rules as any[]
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="text-center max-w-2xl mx-auto">
        <h1 className="text-3xl font-bold">Transparent Parking Tariffs</h1>
        <p className="text-sm text-slate-500 mt-2">
          All charges are calculated authoritatively on the server using active pricing rules.
        </p>
      </div>
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {(rules || []).map((r) => (
            <Card key={r._id} className="p-6 flex flex-col justify-between">
              <div>
                <Badge variant="info">{r.vehicleType.replace("_", " ")}</Badge>
                <h3 className="text-lg font-bold mt-3">{r.name}</h3>
                <p className="text-3xl font-extrabold text-emerald-600 mt-3">
                  {formatINR(r.hourlyRatePaise)}
                  <span className="text-xs font-normal text-slate-500"> / hour</span>
                </p>
                <ul className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <li className="flex justify-between">
                    <span>Daily Rate:</span>
                    <span className="font-semibold">{formatINR(r.dailyRatePaise)}</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Weekly Pass:</span>
                    <span className="font-semibold">{formatINR(r.weeklyPassPaise)}</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Monthly Pass:</span>
                    <span className="font-semibold">{formatINR(r.monthlyPassPaise)}</span>
                  </li>
                  <li className="flex justify-between">
                    <span>Grace Period:</span>
                    <span className="font-semibold">{r.gracePeriodMinutes} mins</span>
                  </li>
                  <li className="flex justify-between">
                    <span>GST / Tax:</span>
                    <span className="font-semibold">{r.taxPercent}%</span>
                  </li>
                </ul>
              </div>
              <Link to="/register" className="mt-6">
                <Button variant="primary" className="w-full" size="sm">
                  Book Now
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-6">
      <h1 className="text-3xl font-bold">About ParkSmart AI</h1>
      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
        ParkSmart AI is a full-stack smart parking management platform designed to unify parking
        slot governance, automated gate check-ins, digital reservations, visitor security, and
        financial reconciliation for Indian residential societies, commercial hubs, hospitals, and
        campuses.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
        {[
          "Atomic double-booking prevention",
          "Integer paise financial precision",
          "Asia/Kolkata timezone standard"
        ].map((item) => (
          <Card key={item} className="p-4 flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <span className="text-sm font-medium">{item}</span>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function FeaturesPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-12 space-y-6">
      <h1 className="text-3xl font-bold">Platform Capabilities</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {[
          ["Admin Command Center", "Multi-location management, bulk slot creation, interactive color-coded map, guard shift oversight, revenue reports (CSV/Excel/PDF), and AI demand prediction."],
          ["Security Guard Gate Console", "AI plate recognition, QR pass scanning, walk-in & visitor pass issuance, cash payment recording, and instant incident alerts."],
          ["Resident & Driver Portal", "Vehicle registry, smart slot recommendations, online Razorpay payments, live session timer & extension, guest passes, and multilingual chatbot."],
          ["Real-Time Socket.IO Engine", "Authenticated role-based Socket.IO rooms refresh availability and notifications instantly across all connected clients."]
        ].map(([title, desc]) => (
          <Card key={title} className="p-6">
            <h3 className="text-lg font-bold">{title}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{desc}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function HowItWorksPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-6">
      <h1 className="text-3xl font-bold">How It Works</h1>
      <div className="space-y-4">
        {[
          ["1. Register & Add Vehicle", "Create your User account and add your Indian registration plate (normalized automatically)."],
          ["2. Find & Reserve Slot", "Browse real-time availability, use AI recommendations for EV or accessible bays, and confirm your booking."],
          ["3. Seamless Gate Check-In", "Show your QR parking pass or let gate security scan your plate via ANPR for instant slot allocation."],
          ["4. Automated Billing & Receipt", "Pay via UPI/Card (Razorpay Test Mode) or authorized cash at exit, and download your PDF invoice."]
        ].map(([step, desc]) => (
          <Card key={step} className="p-5">
            <h3 className="font-bold text-base text-emerald-600">{step}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{desc}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function ContactPage() {
  const [sent, setSent] = useState(false);
  return (
    <div className="max-w-3xl mx-auto px-4 py-12 space-y-6">
      <h1 className="text-3xl font-bold">Contact Support</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-3">
            <Mail className="h-5 w-5 text-emerald-600" />
            <div>
              <p className="text-xs text-slate-500">Email</p>
              <p className="text-sm font-semibold">support@parksmart.local</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <PhoneCall className="h-5 w-5 text-emerald-600" />
            <div>
              <p className="text-xs text-slate-500">24/7 Gate Operations Desk</p>
              <p className="text-sm font-semibold">+91 79 4000 1200</p>
            </div>
          </div>
        </Card>
        <Card className="p-6">
          {sent ? (
            <p className="text-sm text-emerald-600 font-semibold">
              Thank you! Your inquiry has been logged for our operations team.
            </p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSent(true);
              }}
              className="space-y-3"
            >
              <div>
                <Label>Name</Label>
                <Input required placeholder="Your full name" />
              </div>
              <div>
                <Label>Email</Label>
                <Input required type="email" placeholder="you@example.com" />
              </div>
              <div>
                <Label>Message</Label>
                <Textarea required rows={3} placeholder="How can we help?" />
              </div>
              <Button type="submit" variant="emerald" className="w-full">
                Send Inquiry
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}

export function FAQPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-4">
      <h1 className="text-3xl font-bold mb-6">Frequently Asked Questions</h1>
      {[
        ["How are parking charges calculated?", "All charges are computed server-side in integer paise using the active pricing rule (hourly, weekend/holiday multiplier, grace period, overtime, daily cap, and GST)."],
        ["What happens if the AI number plate camera is offline?", "Security guards always have an instant manual plate entry and vehicle search fallback, and AI scans always require visual confirmation."],
        ["Can two users book the same slot at the same time?", "No. The backend enforces overlapping time-window checks and atomic slot locking to prevent double bookings."],
        ["Are Admin or Guard accounts creatable via public signup?", "No. Public signup strictly creates USER accounts. Admin and Security Guard accounts are provisioned securely by Administrators."]
      ].map(([q, a]) => (
        <Card key={q} className="p-5">
          <h3 className="font-bold text-base">{q}</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">{a}</p>
        </Card>
      ))}
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-4">
      <h1 className="text-3xl font-bold">Privacy Policy</h1>
      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
        ParkSmart AI collects only the minimum vehicle, contact, and facility access data necessary
        to manage parking reservations, gate verification, and billing receipts. QR parking passes
        contain opaque verification tokens rather than sensitive personal information. Passwords are
        hashed with bcrypt, and payment card credentials are never stored on our servers.
      </p>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-4">
      <h1 className="text-3xl font-bold">Terms & Conditions</h1>
      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
        Parking reservations are subject to facility rules, vehicle compatibility, and configured
        grace periods. Overstaying beyond reserved departure times incurs overtime charges as
        specified in the location tariff. Unauthorized parking may be flagged by facility security.
      </p>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
      <h1 className="text-6xl font-extrabold text-navy-800 dark:text-emerald-500">404</h1>
      <p className="text-lg font-semibold mt-2">Page Not Found</p>
      <p className="text-sm text-slate-500 mt-1">
        The parking page you requested does not exist.
      </p>
      <Link to="/" className="mt-5">
        <Button variant="emerald">Return Home</Button>
      </Link>
    </div>
  );
}
