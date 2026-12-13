import { useQuery } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from "recharts";
import {
  Building2,
  Grid3X3,
  CheckCircle2,
  Car,
  Users,
  ShieldCheck,
  IndianRupee,
  AlertTriangle,
  Clock,
  CalendarClock,
  Activity
} from "lucide-react";
import { api } from "@/services/api";
import { Card, ErrorBanner, Skeleton, Badge } from "@/components/ui/primitives";
import { formatINR, formatDateTime } from "@/utils/format";

const CHART_COLORS = ["#10b981", "#0f1e3d", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6"];

export function AdminDashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: async () => (await api.get("/analytics/admin-dashboard")).data.data
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return <ErrorBanner message="Failed to load Admin Dashboard metrics from MongoDB." />;
  }

  const { kpis, charts, recentActivities } = data;

  const statCards = [
    { label: "Parking Locations", value: kpis.totalLocations, icon: Building2, color: "text-navy-700 dark:text-blue-400" },
    { label: "Total Slots", value: kpis.totalSlots, icon: Grid3X3, color: "text-slate-700 dark:text-slate-200" },
    { label: "Available Slots", value: kpis.availableSlots, icon: CheckCircle2, color: "text-emerald-600" },
    { label: "Occupied / Reserved", value: `${kpis.occupiedSlots} / ${kpis.reservedSlots}`, icon: Car, color: "text-red-500" },
    { label: "Disabled / Maint.", value: `${kpis.disabledSlots} / ${kpis.maintenanceSlots}`, icon: AlertTriangle, color: "text-amber-500" },
    { label: "2W / 4W / EV Slots", value: `${kpis.twoWheelerCount} / ${kpis.fourWheelerCount} / ${kpis.evCount}`, icon: Car, color: "text-emerald-600" },
    { label: "Registered Users", value: kpis.totalUsers, icon: Users, color: "text-blue-600" },
    { label: "Security Guards", value: kpis.totalGuards, icon: ShieldCheck, color: "text-navy-600 dark:text-indigo-400" },
    { label: "Vehicles Inside Now", value: kpis.vehiclesCurrentlyParked, icon: Car, color: "text-emerald-600" },
    { label: "Today's Entries / Exits", value: `${kpis.todayEntries} / ${kpis.todayExits}`, icon: Activity, color: "text-blue-600" },
    { label: "Today's Revenue", value: formatINR(kpis.todayRevenuePaise), icon: IndianRupee, color: "text-emerald-600" },
    { label: "Monthly Revenue", value: formatINR(kpis.monthlyRevenuePaise), icon: IndianRupee, color: "text-emerald-600" },
    { label: "Pending Payments", value: kpis.pendingPaymentsCount, icon: Clock, color: "text-amber-600" },
    { label: "Active Complaints", value: kpis.activeComplaintsCount, icon: AlertTriangle, color: "text-red-500" },
    { label: "Upcoming Bookings", value: kpis.upcomingReservationsCount, icon: CalendarClock, color: "text-blue-600" },
    { label: "Occupancy & Avg Stay", value: `${kpis.occupancyPercent}% • ${kpis.averageDurationMinutes}m`, icon: Activity, color: "text-emerald-600" }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Administrative Command Center</h1>
          <p className="text-xs text-slate-500">
            Live database telemetry • Peak hours:{" "}
            {kpis.peakParkingHours?.length ? kpis.peakParkingHours.join(", ") : "Insufficient data"}
          </p>
        </div>
        <Badge variant="success">Occupancy: {kpis.occupancyPercent}%</Badge>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {statCards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label} className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{c.label}</p>
                <p className="text-lg sm:text-xl font-bold mt-1">{c.value}</p>
              </div>
              <div className={`p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 ${c.color}`}>
                <Icon className="h-5 w-5" />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <h3 className="text-sm font-bold mb-4">Daily Vehicle Entry & Exit (Last 7 Days)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.dailyEntryExitChart}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="entries" name="Entries" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="exits" name="Exits" fill="#1e3a6d" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-bold mb-4">Weekly Parking Occupancy (%)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.weeklyOccupancyChart}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="occupancyPercent" name="Occupancy %" stroke="#10b981" fill="#10b981" fillOpacity={0.2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <h3 className="text-sm font-bold mb-4">Monthly Revenue (INR)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.monthlyRevenueChart}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="revenueRupees" name="Revenue (₹)" stroke="#10b981" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-bold mb-4">Vehicle Type Distribution</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={charts.vehicleTypeDistribution} dataKey="count" nameKey="type" cx="50%" cy="50%" outerRadius={85} label>
                  {(charts.vehicleTypeDistribution || []).map((_: unknown, idx: number) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Charts Row 3 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <h3 className="text-sm font-bold mb-4">Parking Usage & Revenue by Location</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.parkingUsageByLocation}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="locationName" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="sessions" name="Sessions" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-bold mb-4">Peak Hour Analysis</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.peakHourAnalysis}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="hour" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="entries" name="Entries" fill="#0f1e3d" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Charts Row 4 + Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5">
          <h3 className="text-sm font-bold mb-4">Payment Method Distribution</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={charts.paymentMethodDistribution} dataKey="count" nameKey="method" cx="50%" cy="50%" outerRadius={75} label>
                  {(charts.paymentMethodDistribution || []).map((_: unknown, idx: number) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-bold mb-4">Booking Trends</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.bookingTrends}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="bookings" stroke="#3b82f6" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-sm font-bold mb-4">Recent System Activity</h3>
          <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
            {(recentActivities || []).map((act: any) => (
              <div key={act.id} className="text-xs border-b border-slate-100 dark:border-slate-800 pb-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{act.title}</span>
                  <Badge variant={act.type === "ENTRY" ? "success" : act.type === "EXIT" ? "info" : "warning"}>
                    {act.type}
                  </Badge>
                </div>
                <p className="text-slate-500 mt-0.5">{act.subtitle}</p>
                <p className="text-[10px] text-slate-400">{formatDateTime(act.timestamp)}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
