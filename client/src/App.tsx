import { BrowserRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@/context/ThemeContext";
import { AuthProvider } from "@/context/AuthContext";
import { SocketProvider } from "@/context/SocketContext";
import { PublicLayout } from "@/layouts/PublicLayout";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { ProtectedRoute } from "@/routes/ProtectedRoute";

import {
  HomePage,
  AboutPage,
  FeaturesPage,
  ParkingLocationsPage,
  HowItWorksPage,
  PricingPage,
  ContactPage,
  FAQPage,
  PrivacyPolicyPage,
  TermsPage,
  NotFoundPage
} from "@/pages/public/PublicPages";
import {
  LoginPage,
  RegisterPage,
  ForgotPasswordPage,
  ResetPasswordPage
} from "@/pages/public/AuthPages";

import { AdminDashboardPage } from "@/pages/admin/AdminDashboardPage";
import {
  AdminLocationsPage,
  AdminFloorsZonesPage,
  AdminSlotsPage,
  LiveParkingMapPage
} from "@/pages/admin/AdminFacilityPages";
import {
  AdminBookingsPage,
  AdminVehiclesPage,
  AdminUsersPage,
  AdminGuardsPage,
  AdminGuardShiftsPage,
  AdminVisitorsPage,
  AdminSessionsPage
} from "@/pages/admin/AdminOperationsPages";
import {
  AdminPaymentsPage,
  AdminPricingPage,
  AdminSubscriptionsPage,
  AdminCouponsPage,
  AdminComplaintsPage,
  AdminIncidentsPage,
  AdminAiAnalyticsPage,
  AdminReportsPage,
  StaffMessagesPage,
  NotificationsPage,
  AdminAuditLogsPage,
  AdminSettingsPage
} from "@/pages/admin/AdminFinanceAiPages";

import {
  GuardDashboardPage,
  GuardVehicleEntryPage,
  GuardVehicleExitPage,
  GuardAnprPage,
  GuardQrScannerPage,
  GuardVisitorsPage,
  GuardIncidentsPage,
  GuardActiveVehiclesPage,
  GuardExpectedBookingsPage
} from "@/pages/guard/GuardPages";

import {
  UserDashboardPage,
  UserFindParkingPage,
  UserBookParkingPage,
  UserVehiclesPage,
  UserBookingsPage,
  UserActiveParkingPage,
  UserPassesPage
} from "@/pages/user/UserDashboardPages";
import {
  UserGuestParkingPage,
  UserHistoryPage,
  UserPaymentsPage,
  UserSubscriptionsPage,
  UserComplaintsPage,
  UserAiAssistantPage,
  ProfileSettingsPage
} from "@/pages/user/UserServicesPages";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15000,
      retry: 1
    }
  }
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <SocketProvider>
            <BrowserRouter>
              <Routes>
                {/* Public Website */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/features" element={<FeaturesPage />} />
                  <Route path="/locations" element={<ParkingLocationsPage />} />
                  <Route path="/how-it-works" element={<HowItWorksPage />} />
                  <Route path="/pricing" element={<PricingPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/faq" element={<FAQPage />} />
                  <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />
                </Route>

                {/* Module 1: Admin */}
                <Route element={<ProtectedRoute allowedRoles={["ADMIN"]} />}>
                  <Route path="/admin" element={<DashboardLayout />}>
                    <Route index element={<AdminDashboardPage />} />
                    <Route path="locations" element={<AdminLocationsPage />} />
                    <Route path="floors-zones" element={<AdminFloorsZonesPage />} />
                    <Route path="slots" element={<AdminSlotsPage />} />
                    <Route path="live-map" element={<LiveParkingMapPage />} />
                    <Route path="bookings" element={<AdminBookingsPage />} />
                    <Route path="vehicles" element={<AdminVehiclesPage />} />
                    <Route path="users" element={<AdminUsersPage />} />
                    <Route path="guards" element={<AdminGuardsPage />} />
                    <Route path="guard-shifts" element={<AdminGuardShiftsPage />} />
                    <Route path="visitors" element={<AdminVisitorsPage />} />
                    <Route path="sessions" element={<AdminSessionsPage />} />
                    <Route path="payments" element={<AdminPaymentsPage />} />
                    <Route path="pricing" element={<AdminPricingPage />} />
                    <Route path="subscriptions" element={<AdminSubscriptionsPage />} />
                    <Route path="coupons" element={<AdminCouponsPage />} />
                    <Route path="complaints" element={<AdminComplaintsPage />} />
                    <Route path="incidents" element={<AdminIncidentsPage />} />
                    <Route path="ai-analytics" element={<AdminAiAnalyticsPage />} />
                    <Route path="reports" element={<AdminReportsPage />} />
                    <Route path="messages" element={<StaffMessagesPage />} />
                    <Route path="notifications" element={<NotificationsPage allowBroadcast />} />
                    <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                    <Route path="settings" element={<AdminSettingsPage />} />
                  </Route>
                </Route>

                {/* Module 2: Security Guard */}
                <Route element={<ProtectedRoute allowedRoles={["SECURITY_GUARD"]} />}>
                  <Route path="/guard" element={<DashboardLayout />}>
                    <Route index element={<GuardDashboardPage />} />
                    <Route path="entry" element={<GuardVehicleEntryPage />} />
                    <Route path="exit" element={<GuardVehicleExitPage />} />
                    <Route path="anpr" element={<GuardAnprPage />} />
                    <Route path="qr-scanner" element={<GuardQrScannerPage />} />
                    <Route path="live-map" element={<LiveParkingMapPage guardMode />} />
                    <Route path="active-vehicles" element={<GuardActiveVehiclesPage />} />
                    <Route path="visitors" element={<GuardVisitorsPage />} />
                    <Route path="expected-bookings" element={<GuardExpectedBookingsPage />} />
                    <Route path="incidents" element={<GuardIncidentsPage />} />
                    <Route path="messages" element={<StaffMessagesPage />} />
                    <Route path="notifications" element={<NotificationsPage />} />
                    <Route path="profile" element={<ProfileSettingsPage />} />
                  </Route>
                </Route>

                {/* Module 3: User */}
                <Route element={<ProtectedRoute allowedRoles={["USER"]} />}>
                  <Route path="/user" element={<DashboardLayout />}>
                    <Route index element={<UserDashboardPage />} />
                    <Route path="find-parking" element={<UserFindParkingPage />} />
                    <Route path="book-parking" element={<UserBookParkingPage />} />
                    <Route path="vehicles" element={<UserVehiclesPage />} />
                    <Route path="bookings" element={<UserBookingsPage />} />
                    <Route path="active-parking" element={<UserActiveParkingPage />} />
                    <Route path="passes" element={<UserPassesPage />} />
                    <Route path="guest-parking" element={<UserGuestParkingPage />} />
                    <Route path="history" element={<UserHistoryPage />} />
                    <Route path="payments" element={<UserPaymentsPage />} />
                    <Route path="subscriptions" element={<UserSubscriptionsPage />} />
                    <Route path="complaints" element={<UserComplaintsPage />} />
                    <Route path="ai-assistant" element={<UserAiAssistantPage />} />
                    <Route path="notifications" element={<NotificationsPage />} />
                    <Route path="profile" element={<ProfileSettingsPage />} />
                    <Route path="settings" element={<ProfileSettingsPage />} />
                  </Route>
                </Route>

                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </BrowserRouter>
          </SocketProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
