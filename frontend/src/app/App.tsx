import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { Navigate, Route, Routes } from "react-router-dom";

import { AuthProvider } from "@/features/auth/AuthProvider";
import { RequireAuth } from "@/features/auth/RequireAuth";
import { LoginPage } from "@/features/auth/LoginPage";
import { ResetPasswordPage } from "@/features/auth/ResetPasswordPage";
import { FirmProvider, useFirm } from "@/features/firm/FirmProvider";
import { Layout } from "./Layout";
import { CompaniesPage } from "@/pages/Companies";
import { ComplianceItemsPage } from "@/pages/ComplianceItems";
import { ComplianceInstancesPage } from "@/pages/ComplianceInstances";
import { ComplianceInstanceDetailPage } from "@/features/compliance-instances/ComplianceInstanceDetailPage";
import { ComplianceCalendarPage } from "@/pages/ComplianceCalendar";
import { RequireOrgAdmin, RequirePlatformAdmin } from "@/features/auth/RequireRole";
import { OrganizationSettingsPage } from "@/pages/OrganizationSettings";
import { ProfilePage } from "@/pages/Profile";
import { ActivityPage } from "@/pages/Activity";
import { FirmDashboardPage } from "@/pages/FirmDashboard";
import { ClientCardPage } from "@/pages/ClientCard";
import { TemplateLibraryPage } from "@/pages/TemplateLibrary";
import { AdminFirmsPage } from "@/pages/AdminFirms";
import { FirmClientsPage } from "@/pages/FirmClients";
import { FirmStaffPage } from "@/pages/FirmStaff";

const queryClient = new QueryClient();

function FirmAwareHomeRedirect() {
  const { firmId, isPlatformAdmin, isFirmLoading, firmError } = useFirm();
  if (isFirmLoading) return <div className="p-6">Loading…</div>;
  if (firmError === "NO_FIRM_MEMBERSHIP") {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          Your account is not linked to a firm. Contact your administrator.
        </div>
      </div>
    );
  }
  if (firmId) return <Navigate to={`/firm/${encodeURIComponent(firmId)}/dashboard`} replace />;
  if (isPlatformAdmin) return <Navigate to="/admin/firms" replace />;
  return (
    <div className="p-6">
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        Your account is not linked to a firm. Contact your administrator.
      </div>
    </div>
  );
}

function DashboardSmartRedirect() {
  const { firmId, isPlatformAdmin, isFirmLoading, firmError } = useFirm();
  if (isFirmLoading) return <div className="p-6">Loading…</div>;
  if (firmId) return <Navigate to={`/firm/${encodeURIComponent(firmId)}/dashboard`} replace />;
  if (isPlatformAdmin) return <Navigate to="/admin/firms" replace />;
  if (firmError === "NO_FIRM_MEMBERSHIP") {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          Your account is not linked to a firm. Contact your administrator.
        </div>
      </div>
    );
  }
  return (
    <div className="p-6">
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        Your account is not linked to a firm. Contact your administrator.
      </div>
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <FirmProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/"
              element={
                <RequireAuth>
                  <FirmAwareHomeRedirect />
                </RequireAuth>
              }
            />
            <Route
              element={
                <RequireAuth>
                  <Layout />
                </RequireAuth>
              }
            >
              <Route path="/dashboard" element={<DashboardSmartRedirect />} />
              <Route path="/firm/:firmId/dashboard" element={<FirmDashboardPage />} />
              <Route path="/firm/:firmId/clients" element={<FirmClientsPage />} />
              <Route path="/firm/:firmId/client/:companyId" element={<ClientCardPage />} />
              <Route path="/firm/:firmId/templates" element={<TemplateLibraryPage />} />
              <Route path="/firm/:firmId/staff" element={<FirmStaffPage />} />
              <Route
                path="/admin/firms"
                element={
                  <RequirePlatformAdmin>
                    <AdminFirmsPage />
                  </RequirePlatformAdmin>
                }
              />
              <Route
                path="/companies"
                element={
                  <RequirePlatformAdmin>
                    <CompaniesPage />
                  </RequirePlatformAdmin>
                }
              />
              <Route
                path="/organization"
                element={
                  <RequireOrgAdmin>
                    <OrganizationSettingsPage />
                  </RequireOrgAdmin>
                }
              />
              <Route
                path="/activity"
                element={
                  <RequireOrgAdmin>
                    <ActivityPage />
                  </RequireOrgAdmin>
                }
              />
              <Route path="/compliance-items" element={<ComplianceItemsPage />} />
              <Route path="/instances" element={<ComplianceInstancesPage />} />
              <Route path="/instances/:instanceId" element={<ComplianceInstanceDetailPage />} />
              <Route path="/calendar" element={<ComplianceCalendarPage />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </FirmProvider>
      </AuthProvider>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}

