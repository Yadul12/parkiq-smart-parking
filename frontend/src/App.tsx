import React, { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Layout, type NavTab } from "./components/Layout";
import { AuthPage } from "./pages/AuthPage";
import { DiscoverPage } from "./pages/customer/DiscoverPage";
import { MyBookingsPage } from "./pages/customer/MyBookingsPage";
import { OperatorDashboard } from "./pages/operator/OperatorDashboard";
import { OperatorAiPricing } from "./pages/operator/OperatorAiPricing";
import { AdminOverview } from "./pages/admin/AdminOverview";
import { ProductAnalytics } from "./pages/admin/ProductAnalytics";
import { ExperimentsLab } from "./pages/admin/ExperimentsLab";
import type { UserRole } from "./types";

const DEFAULT_TAB: Record<UserRole, NavTab> = {
  customer: "discover",
  operator: "operator_ops",
  admin: "admin_overview",
};

const ParkIQShell: React.FC = () => {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>("discover");

  useEffect(() => {
    if (user) {
      setActiveTab(DEFAULT_TAB[user.role]);
    }
  }, [user?.id, user?.role]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-slate-900 text-emerald-400 font-display font-extrabold flex items-center justify-center text-lg animate-pulse">
          PQ
        </div>
        <p className="text-xs font-semibold text-slate-500">Connecting to ParkIQ Intelligence...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthenticated={(role) => setActiveTab(DEFAULT_TAB[role])} />;
  }

  return (
    <Layout activeTab={activeTab} onChangeTab={setActiveTab}>
      {user.role === "customer" && activeTab === "discover" && (
        <DiscoverPage onGoToBookings={() => setActiveTab("bookings")} />
      )}
      {user.role === "customer" && activeTab === "bookings" && (
        <MyBookingsPage onGoDiscover={() => setActiveTab("discover")} />
      )}

      {user.role === "operator" && activeTab === "operator_ops" && (
        <OperatorDashboard onGoAiPricing={() => setActiveTab("operator_ai")} />
      )}
      {user.role === "operator" && activeTab === "operator_ai" && <OperatorAiPricing />}

      {user.role === "admin" && activeTab === "admin_overview" && (
        <AdminOverview
          onGoAnalytics={() => setActiveTab("admin_analytics")}
          onGoExperiments={() => setActiveTab("admin_experiments")}
        />
      )}
      {user.role === "admin" && activeTab === "admin_analytics" && <ProductAnalytics />}
      {user.role === "admin" && activeTab === "admin_experiments" && <ExperimentsLab />}
    </Layout>
  );
};

export function App() {
  return (
    <AuthProvider>
      <ParkIQShell />
    </AuthProvider>
  );
}

export default App;
