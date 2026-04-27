import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { Navigate, Route, Routes } from "react-router-dom";

import { AuthProvider } from "@/features/auth/AuthProvider";
import { RequireAuth } from "@/features/auth/RequireAuth";
import { LoginPage } from "@/features/auth/LoginPage";
import { ResetPasswordPage } from "@/features/auth/ResetPasswordPage";
import { Layout } from "./Layout";
import { DashboardPage } from "@/pages/Dashboard";
import { CompaniesPage } from "@/pages/Companies";
import { ComplianceItemsPage } from "@/pages/ComplianceItems";
import { ComplianceInstancesPage } from "@/pages/ComplianceInstances";
import { ComplianceInstanceDetailPage } from "@/features/compliance-instances/ComplianceInstanceDetailPage";
import { ComplianceCalendarPage } from "@/pages/ComplianceCalendar";
import { RequireOrgAdmin, RequirePlatformAdmin } from "@/features/auth/RequireRole";
import { OrganizationSettingsPage } from "@/pages/OrganizationSettings";
import { ProfilePage } from "@/pages/Profile";
import { ActivityPage } from "@/pages/Activity";

const queryClient = new QueryClient();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route
            path="/"
            element={
              <RequireAuth>
                <Navigate to="/dashboard" replace />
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
            <Route path="/dashboard" element={<DashboardPage />} />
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
      </AuthProvider>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}

