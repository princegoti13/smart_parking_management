import React, { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  MapPin,
  Layers,
  Grid3X3,
  Map,
  CalendarCheck,
  Car,
  Users,
  ShieldCheck,
  Clock,
  UserCheck,
  ArrowLeftRight,
  CreditCard,
  IndianRupee,
  Repeat,
  Tag,
  MessageSquareWarning,
  AlertOctagon,
  BrainCircuit,
  FileBarChart2,
  Mail,
  Bell,
  FileClock,
  Settings,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  LogIn,
  LogOut as ExitIcon,
  Camera,
  QrCode,
  Search,
  Bot,
  History,
  UserCircle,
  Wifi,
  WifiOff,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useSocket } from "@/context/SocketContext";
import { api } from "@/services/api";

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_NAV: NavItem[] = [
  { label: "Dashboard", to: "/admin", icon: LayoutDashboard },
  { label: "Parking Locations", to: "/admin/locations", icon: MapPin },
  { label: "Floors and Zones", to: "/admin/floors-zones", icon: Layers },
  { label: "Parking Slots", to: "/admin/slots", icon: Grid3X3 },
  { label: "Live Parking Map", to: "/admin/live-map", icon: Map },
  { label: "Bookings", to: "/admin/bookings", icon: CalendarCheck },
  { label: "Vehicles", to: "/admin/vehicles", icon: Car },
  { label: "Users", to: "/admin/users", icon: Users },
  { label: "Security Guards", to: "/admin/guards", icon: ShieldCheck },
  { label: "Guard Shifts", to: "/admin/guard-shifts", icon: Clock },
  { label: "Visitors", to: "/admin/visitors", icon: UserCheck },
  { label: "Entry & Exit Logs", to: "/admin/sessions", icon: ArrowLeftRight },
  { label: "Payments", to: "/admin/payments", icon: CreditCard },
  { label: "Pricing Rules", to: "/admin/pricing", icon: IndianRupee },
  { label: "Subscriptions", to: "/admin/subscriptions", icon: Repeat },
  { label: "Coupons", to: "/admin/coupons", icon: Tag },
  { label: "Complaints", to: "/admin/complaints", icon: MessageSquareWarning },
  { label: "Incidents", to: "/admin/incidents", icon: AlertOctagon },
  { label: "AI Analytics", to: "/admin/ai-analytics", icon: BrainCircuit },
  { label: "Reports", to: "/admin/reports", icon: FileBarChart2 },
  { label: "Messages", to: "/admin/messages", icon: Mail },
  { label: "Notifications", to: "/admin/notifications", icon: Bell },
  { label: "Audit Logs", to: "/admin/audit-logs", icon: FileClock },
  { label: "Settings", to: "/admin/settings", icon: Settings }
];

const GUARD_NAV: NavItem[] = [
  { label: "Dashboard", to: "/guard", icon: LayoutDashboard },
  { label: "Vehicle Entry", to: "/guard/entry", icon: LogIn },
  { label: "Vehicle Exit", to: "/guard/exit", icon: ExitIcon },
  { label: "AI Plate Scanner", to: "/guard/anpr", icon: Camera },
  { label: "QR Scanner", to: "/guard/qr-scanner", icon: QrCode },
  { label: "Live Parking Map", to: "/guard/live-map", icon: Map },
  { label: "Active Vehicles", to: "/guard/active-vehicles", icon: Car },
  { label: "Visitor Parking", to: "/guard/visitors", icon: UserCheck },
  { label: "Expected Bookings", to: "/guard/expected-bookings", icon: CalendarCheck },
  { label: "Incident Reports", to: "/guard/incidents", icon: AlertOctagon },
  { label: "Messages", to: "/guard/messages", icon: Mail },
  { label: "Notifications", to: "/guard/notifications", icon: Bell },
  { label: "Profile", to: "/guard/profile", icon: UserCircle }
];

const USER_NAV: NavItem[] = [
  { label: "Dashboard", to: "/user", icon: LayoutDashboard },
  { label: "Find Parking", to: "/user/find-parking", icon: Search },
  { label: "Book Parking", to: "/user/book-parking", icon: CalendarCheck },
  { label: "My Vehicles", to: "/user/vehicles", icon: Car },
  { label: "My Bookings", to: "/user/bookings", icon: Layers },
  { label: "Active Parking", to: "/user/active-parking", icon: Clock },
  { label: "Parking Passes", to: "/user/passes", icon: QrCode },
  { label: "Guest Parking", to: "/user/guest-parking", icon: UserCheck },
  { label: "Parking History", to: "/user/history", icon: History },
  { label: "Payments", to: "/user/payments", icon: CreditCard },
  { label: "Subscriptions", to: "/user/subscriptions", icon: Repeat },
  { label: "Complaints", to: "/user/complaints", icon: MessageSquareWarning },
  { label: "AI Assistant", to: "/user/ai-assistant", icon: Bot },
  { label: "Notifications", to: "/user/notifications", icon: Bell },
  { label: "Profile", to: "/user/profile", icon: UserCircle },
  { label: "Settings", to: "/user/settings", icon: Settings }
];

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { connected } = useSocket();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems =
    user?.role === "ADMIN" ? ADMIN_NAV : user?.role === "SECURITY_GUARD" ? GUARD_NAV : USER_NAV;

  const { data: notifData } = useQuery({
    queryKey: ["notifications", "count"],
    queryFn: async () => (await api.get("/notifications")).data.data,
    enabled: Boolean(user),
    refetchInterval: 30000
  });

  const unreadCount = notifData?.unreadCount ?? 0;

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const notifRoute =
    user?.role === "ADMIN"
      ? "/admin/notifications"
      : user?.role === "SECURITY_GUARD"
        ? "/guard/notifications"
        : "/user/notifications";

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen flex flex-col bg-navy-900 text-slate-100 border-r border-navy-700/60 transition-all duration-200 ${
          collapsed ? "w-20" : "w-64"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-navy-700/70">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            <div className="h-9 w-9 rounded-xl bg-emerald-500 flex items-center justify-center text-white font-bold shrink-0">
              P
            </div>
            {!collapsed && (
              <div className="truncate">
                <span className="font-bold text-base tracking-tight block">ParkSmart AI</span>
                <span className="text-[10px] uppercase tracking-wider text-emerald-400 font-semibold">
                  {user?.role.replace("_", " ")}
                </span>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-lg hover:bg-navy-800 text-slate-300"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-navy-800 text-slate-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/admin" || item.to === "/guard" || item.to === "/user"}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-slate-300 hover:bg-navy-800 hover:text-white"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-navy-700/70">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-red-300 hover:bg-red-950/50 hover:text-red-200 transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/85 dark:bg-slate-900/85 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                Welcome, {user?.fullName}
              </h2>
              <p className="text-xs text-slate-500 hidden sm:block">
                {user?.email}
                {user?.assignedGate ? ` • ${user.assignedGate}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                connected
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "bg-slate-200 dark:bg-slate-800 text-slate-500"
              }`}
              title={connected ? "Real-time Socket.IO connected" : "Reconnecting..."}
            >
              {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {connected ? "Live" : "Syncing"}
            </span>

            <Link
              to={notifRoute}
              className="relative p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5 text-slate-600 dark:text-slate-300" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? (
                <Sun className="h-5 w-5 text-amber-400" />
              ) : (
                <Moon className="h-5 w-5 text-slate-600" />
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
