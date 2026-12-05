import React, { useState } from "react";
import {
  ArrowRight,
  Building2,
  Car,
  CheckCircle2,
  Compass,
  FlaskConical,
  Lock,
  Mail,
  Shield,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import type { UserRole } from "../types";

const DEMO_CARDS: {
  role: UserRole;
  title: string;
  persona: string;
  email: string;
  desc: string;
  icon: React.ReactNode;
  badgeColor: string;
}[] = [
  {
    role: "customer",
    title: "Customer App",
    persona: "Aarav Mehta · EV Commuter",
    email: "customer@parkiq.demo",
    desc: "Interactive NCR map, AI recommendations, bay picker, simulated checkout & QR gate pass.",
    icon: <Car className="w-4 h-4" />,
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  {
    role: "operator",
    title: "Operator Command",
    persona: "Priya Nair · NCR Parking Ops",
    email: "operator@parkiq.demo",
    desc: "Live simulated bay grid, peak-hour heatmap, 24h demand forecast & 1-click AI dynamic pricing.",
    icon: <Building2 className="w-4 h-4" />,
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
  },
  {
    role: "admin",
    title: "Product Admin",
    persona: "Rohan Kapoor · Product Lead",
    email: "admin@parkiq.demo",
    desc: "Funnel conversion, DAU/WAU, retention cohort heatmap, RevPAS & A/B experimentation lab.",
    icon: <Shield className="w-4 h-4" />,
    badgeColor: "bg-violet-50 text-violet-700 border-violet-200",
  },
];

export const AuthPage: React.FC<{ onAuthenticated: (role: UserRole) => void }> = ({
  onAuthenticated,
}) => {
  const { login, register, quickSwitchDemo } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("customer@parkiq.demo");
  const [password, setPassword] = useState("ParkIQ@2026");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<UserRole>("customer");
  const [vehicleNumber, setVehicleNumber] = useState("DL 3C AB 4921");
  const [vehicleType, setVehicleType] = useState("4W");
  const [loading, setLoading] = useState(false);
  const [quickRole, setQuickRole] = useState<UserRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user =
        mode === "login"
          ? await login(email, password)
          : await register({
              email,
              full_name: fullName,
              password,
              role,
              vehicle_number: vehicleNumber,
              vehicle_type: vehicleType,
            });
      onAuthenticated(user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async (r: UserRole) => {
    setError(null);
    setQuickRole(r);
    try {
      const user = await quickSwitchDemo(r);
      onAuthenticated(user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not connect to ParkIQ backend.");
    } finally {
      setQuickRole(null);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
      {/* Left Brand Showcase */}
      <div className="lg:col-span-6 xl:col-span-7 bg-[#0B1220] text-white relative overflow-hidden p-8 sm:p-12 flex flex-col justify-between">
        <div
          className="absolute inset-0 pointer-events-none opacity-40"
          style={{
            background:
              "radial-gradient(circle at 18% 20%, rgba(16,185,129,0.35), transparent 45%), radial-gradient(circle at 82% 78%, rgba(37,99,235,0.32), transparent 50%)",
          }}
        />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500 text-slate-950 font-display font-extrabold flex items-center justify-center text-base shadow-lg shadow-emerald-500/20">
              PQ
            </div>
            <div>
              <span className="font-display font-extrabold text-xl tracking-tight">ParkIQ</span>
              <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                Smart Mobility Intelligence
              </span>
            </div>
          </div>

          <h1 className="mt-10 text-3xl sm:text-5xl font-display font-extrabold tracking-tight leading-[1.1] max-w-2xl">
            Zero-cruising parking discovery &{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-sky-400">
              AI demand intelligence.
            </span>
          </h1>
          <p className="mt-4 text-slate-300 text-sm sm:text-base max-w-xl leading-relaxed">
            A full-stack mobility platform connecting drivers with guaranteed QR-booked bays while
            empowering parking operators with 24-hour demand forecasting, dynamic pricing
            recommendations, product analytics, and frequentist A/B experimentation.
          </p>

          {/* Visual Preview Card */}
          <div className="mt-8 rounded-3xl overflow-hidden border border-white/10 bg-white/5 backdrop-blur-md shadow-2xl max-w-xl">
            <div className="relative h-48 sm:h-56 overflow-hidden">
              <img
                src="/images/cyberhub-deck.jpg"
                alt="DLF CyberHub Smart Parking Deck"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-transparent to-transparent" />
              <div className="absolute top-3 left-3 flex gap-2">
                <span className="px-2.5 py-1 rounded-full bg-slate-950/80 backdrop-blur-md text-[11px] font-semibold text-emerald-300 border border-emerald-400/30 flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3" /> AI Match 94%
                </span>
                <span className="px-2.5 py-1 rounded-full bg-amber-500/90 text-slate-950 text-[11px] font-bold">
                  Simulated Telemetry
                </span>
              </div>
              <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between">
                <div>
                  <p className="text-xs text-slate-300">DLF Cyber City · Gurugram</p>
                  <p className="text-base font-bold text-white">DLF CyberHub Smart Deck</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-emerald-300 font-semibold">EV + Covered</p>
                  <p className="text-lg font-bold font-mono-num">₹80/hr</p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 divide-x divide-white/10 p-4 text-center">
              <div>
                <p className="text-lg font-bold font-mono-num text-emerald-400">8 Hubs</p>
                <p className="text-[11px] text-slate-400">320 Tracked Bays</p>
              </div>
              <div>
                <p className="text-lg font-bold font-mono-num text-sky-400">+13.7%</p>
                <p className="text-[11px] text-slate-400">Sim RevPAS Lift</p>
              </div>
              <div>
                <p className="text-lg font-bold font-mono-num text-white">3 Roles</p>
                <p className="text-[11px] text-slate-400">RBAC End-to-End</p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Feature Pills */}
        <div className="relative z-10 mt-8 pt-6 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>OpenStreetMap + QR Passes</span>
          </div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Explainable AI Pricing</span>
          </div>
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-violet-400 shrink-0" />
            <span>Pandas Cohorts & A/B Lab</span>
          </div>
        </div>
      </div>

      {/* Right Auth & One-Click Role Explorer */}
      <div className="lg:col-span-6 xl:col-span-5 p-6 sm:p-10 flex flex-col justify-center overflow-y-auto">
        <div className="max-w-md w-full mx-auto space-y-6">
          {/* Quick Role Exploration Cards */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                1-Click Interview Demo Access
              </h2>
              <span className="text-[11px] font-mono-num text-slate-400">Pass: ParkIQ@2026</span>
            </div>
            <div className="space-y-2.5">
              {DEMO_CARDS.map((card) => (
                <button
                  key={card.role}
                  type="button"
                  disabled={quickRole !== null || loading}
                  onClick={() => handleQuickDemo(card.role)}
                  className="w-full text-left bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-2xl p-3.5 transition-all shadow-2xs group cursor-pointer disabled:opacity-60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${card.badgeColor}`}
                      >
                        {card.icon}
                        {card.title}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">{card.persona}</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">
                    {quickRole === card.role ? "Signing in to PostgreSQL session..." : card.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-slate-50 px-3 text-slate-400 font-medium">
                or sign in / register with email
              </span>
            </div>
          </div>

          {/* Standard Email / Password Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  mode === "login" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  mode === "register" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "register" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Kabir Sharma"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>
              </div>

              {mode === "register" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="customer">Customer</option>
                      <option value="operator">Parking Operator</option>
                      <option value="admin">Product Admin</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Vehicle Type
                    </label>
                    <select
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="4W">4-Wheeler</option>
                      <option value="EV">Electric Vehicle</option>
                      <option value="2W">2-Wheeler</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Vehicle Number
                    </label>
                    <input
                      type="text"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      placeholder="DL 3C AB 4921"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono-num uppercase"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                {loading
                  ? "Authenticating..."
                  : mode === "login"
                  ? "Sign In to ParkIQ"
                  : "Create ParkIQ Account"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
