import { ErrorBoundary } from "react-error-boundary";
import { Route, Routes } from "react-router-dom";

import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Layout } from "@/components/layout/Layout";
import { ROUTE_ACCESS } from "@/lib/role-access";
import { DashboardPage } from "@/pages/DashboardPage";
import { GuestRequestsPage } from "@/pages/GuestRequestsPage";
import { GuestsPage } from "@/pages/GuestsPage";
import { HousekeepingPage } from "@/pages/HousekeepingPage";
import { LoginPage } from "@/pages/LoginPage";
import { MaintenancePage } from "@/pages/MaintenancePage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { OrdersPage } from "@/pages/OrdersPage";
import { RoomsPage } from "@/pages/RoomsPage";
import { SettingsPage } from "@/pages/SettingsPage";

function ErrorFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4 text-center text-sm text-muted-foreground">
      Something went wrong. Please reload the page.
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary FallbackComponent={ErrorFallback}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route
            path="/"
            element={
              <ProtectedRoute roles={ROUTE_ACCESS["/"]}>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/rooms"
            element={
              <ProtectedRoute roles={ROUTE_ACCESS["/rooms"]}>
                <RoomsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/guests"
            element={
              <ProtectedRoute roles={ROUTE_ACCESS["/guests"]}>
                <GuestsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/housekeeping"
            element={
              <ProtectedRoute roles={ROUTE_ACCESS["/housekeeping"]}>
                <HousekeepingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <ProtectedRoute roles={ROUTE_ACCESS["/orders"]}>
                <OrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/maintenance"
            element={
              <ProtectedRoute roles={ROUTE_ACCESS["/maintenance"]}>
                <MaintenancePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/guest-requests"
            element={
              <ProtectedRoute roles={ROUTE_ACCESS["/guest-requests"]}>
                <GuestRequestsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute roles={ROUTE_ACCESS["/settings"]}>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </ErrorBoundary>
  );
}
