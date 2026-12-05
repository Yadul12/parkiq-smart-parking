import React, { useState } from "react";
import {
  BarChart3,
  Building2,
  Compass,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Sparkles,
  Ticket,
  TrendingUp,
  UserCheck,
  Shield,
  Car,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import type { UserRole } from "../types";
import { AiConciergeModal } from "./AiConciergeModal";

export type NavTab =
  | "discover"
  | "bookings"
  | "operator_ops"
  | "operator_ai"
  | "admin_overview"
  | "admin_analytics"
  | "admin_experiments";

interface LayoutProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  children: React.ReactNode;
}

const ROLE_TABS: Record<UserRole, { id: NavTab; label: string; icon: React.ReactNode }[]> = {
  customer: [
    { id: "discover", label: "Discover & Map", icon: <Compass className="w-4 h-4" /> },
    { id: "bookings", label: "My Bookings & QR", icon: <Ticket className="w-4 h-4" /> },
  ],
  operator: [
    { id: "operator_ops", label: "Live Ops & Bays", icon: <Building2 className="w-4 h-4" /> },
    { id: "operator_ai", label: "AI Demand & Pricing", icon: <TrendingUp className="w-4 h-4" /> },
  ],
  admin: [
    { id: "admin_overview", label: "Executive Overview", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "admin_analytics", label: "Product Analytics", icon: <BarChart3 className="w-4 h-4" /> },
    { id: "admin_experiments", label: "A/B Experiments", icon: <FlaskConical className="w-4 h-4" /> },
  ],
};

const ROLE_DEFAULT_TAB: Record<UserRole, NavTab> = {
  customer: "discover",
  operator: "operator_ops",
  admin: "admin_overview",
};

export const Layout: React.FC<LayoutProps> = ({ activeTab, onChangeTab, children }) => {
  const { user, logout, quickSwitchDemo } = useAuth();
  const [aiOpen, setAiOpen] = useState(false);
  const [switching, setSwitching] = useState<UserRole | null>(null);

  if (!user) return null;

  const tabs = ROLE_TABS[user.role];

  const handleRoleSwitch = async (targetRole: UserRole) => {
    if (targetRole === user.role || switching) return;
    setSwitching(targetRole);
    try {
      await quickSwitchDemo(targetRole);
      onChangeTab(ROLE_DEFAULT_TAB[targetRole]);
    } finally {
      setSwitching(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Top Navigation Shell */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/90">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand + Primary Role Navigation */}
          <div className="flex items-center gap-4 min-w-0">
            <button
              onClick={() => onChangeTab(ROLE_DEFAULT_TAB[user.role])}
              className="flex items-center gap-2 shrink-0 cursor-pointer group"
            >
              <div className="w-8 h-8 rounded-xl bg-slate-900 flex items-center justify-center shadow-sm group-hover:bg-emerald-600 transition-colors">
                <span className="text-white font-display font-extrabold text-xs tracking-tight">
                  P<span className="text-emerald-400 group-hover:text-white">Q</span>
                </span>
              </div>
              <div className="text-left">
                <div className="flex items-center gap-1.5">
                  <span className="font-display font-extrabold text-base text-slate-900 leading-none">
                    ParkIQ
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
                    {user.role}
                  </span>
                </div>
              </div>
            </button>

            {/* Primary Role Navigation */}
            <nav className="hidden md:flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl border border-slate-200/70 shrink-0">
              {tabs.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => onChangeTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                      active
                        ? "bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right Controls: Quick Demo Role Switcher + AI Strategist + User */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Demo Persona Switcher */}
            <div className="hidden lg:flex items-center gap-0.5 bg-slate-100 p-1 rounded-xl border border-slate-200/80 shrink-0">
              {(
                [
                  { role: "customer", label: "Customer", icon: <Car className="w-3 h-3" /> },
                  { role: "operator", label: "Operator", icon: <Building2 className="w-3 h-3" /> },
                  { role: "admin", label: "Admin", icon: <Shield className="w-3 h-3" /> },
                ] as { role: UserRole; label: string; icon: React.ReactNode }[]
              ).map((r) => (
                <button
                  key={r.role}
                  onClick={() => handleRoleSwitch(r.role)}
                  disabled={switching !== null}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    user.role === r.role
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                  }`}
                >
                  {r.icon}
                  <span>{switching === r.role ? "..." : r.label}</span>
                </button>
              ))}
            </div>

            <button
              onClick={() => setAiOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-slate-900 to-slate-800 hover:from-emerald-600 hover:to-teal-600 text-white text-xs font-semibold whitespace-nowrap shadow-xs transition-all cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Ask AI</span>
            </button>

            <div className="h-6 w-px bg-slate-200 hidden xl:block" />

            <div className="hidden xl:flex items-center gap-2 shrink-0">
              <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center border border-emerald-200">
                {user.full_name
                  .split(" ")
                  .map((p) => p[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="text-left leading-tight max-w-[105px]">
                <p className="text-xs font-bold text-slate-900 truncate">{user.full_name}</p>
                <p className="text-[10px] text-slate-500 capitalize truncate">{user.role}</p>
              </div>
            </div>

            <button
              onClick={logout}
              title="Sign Out"
              className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Nav + Quick Switch Bar */}
        <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto bg-slate-50/80">
          <div className="flex items-center gap-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => onChangeTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  activeTab === t.id
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-600 border border-slate-200"
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {(["customer", "operator", "admin"] as UserRole[]).map((role) => (
              <button
                key={role}
                onClick={() => handleRoleSwitch(role)}
                className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase cursor-pointer ${
                  user.role === role
                    ? "bg-emerald-600 text-white"
                    : "bg-white text-slate-500 border border-slate-200"
                }`}
              >
                {role.slice(0, 4)}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">{children}</main>

      {/* Subtle Footer with Data Integrity Statement */}
      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-2">
            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              <strong>ParkIQ</strong> — Full-Stack Smart Parking & Demand Intelligence Platform
              (PostgreSQL + FastAPI + Pandas + React)
            </span>
          </div>
          <span className="text-amber-700 font-medium">
            Demo Data Notice: Availability, payment checkout & experiment datasets are simulated.
          </span>
        </div>
      </footer>

      {aiOpen && <AiConciergeModal roleContext={user.role} onClose={() => setAiOpen(false)} />}
    </div>
  );
};
