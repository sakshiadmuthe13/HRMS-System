import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion as Motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Star,
  User,
  UserRound,
} from "lucide-react";
import { useNotifications } from "../../contexts/useNotifications";
import { getDashboardRoute } from "../../utils/roleRouting";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

/* ─── Role display map ────────────────────────────────── */
const ROLE_CONFIG = {
  admin: {
    label: "Admin",
    icon: ShieldCheck,
  },
  manager: {
    label: "Manager",
    icon: BriefcaseBusiness,
  },
  employee: {
    label: "Employee",
    icon: UserRound,
  },
  hr: {
    label: "HR Manager",
    icon: Building2,
  },
  leader: {
    label: "Project Leader",
    icon: Star,
  },
};

const formatRoleLabel = (role) =>
  String(role || "")
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

/* ─── Success Popup Overlay ───────────────────────────── */
const LoginSuccessPopup = ({ name, role }) => {
  const cfg = ROLE_CONFIG[String(role || "").toLowerCase()];
  const RoleIcon = cfg?.icon || UserRound;
  const roleLabel = cfg?.label || formatRoleLabel(role);

  return (
    <Motion.div
      key="success-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-0 z-[999] flex items-center justify-center p-4 sm:p-6"
      style={{ backdropFilter: "blur(4px)", WebkitBackdropFilter: "blur(4px)", backgroundColor: "rgba(15,23,42,0.24)" }}
    >
      <Motion.div
        initial={{ scale: 0.96, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.98, opacity: 0, y: 6 }}
        transition={{ duration: 0.28, ease: "easeOut", delay: 0.04 }}
        className="relative flex max-h-[calc(100vh-2rem)] w-full max-w-[380px] flex-col items-center gap-5 overflow-y-auto rounded-3xl border border-slate-200 bg-white px-7 py-8 shadow-[0_24px_64px_rgba(15,23,42,0.18)] sm:px-9 sm:py-9"
      >
        <div className="absolute inset-x-8 top-0 h-[3px] rounded-b-full bg-[#12637E]" />

        <Motion.div
          initial={{ scale: 0.88, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.32, ease: "easeOut", delay: 0.12 }}
          className="flex h-16 w-16 items-center justify-center rounded-full border border-[#D9EBF0] bg-[#EAF5F7]"
        >
          <CheckCircle2 className="h-9 w-9 text-[#12637E]" strokeWidth={1.9} />
        </Motion.div>

        <div className="relative z-10 space-y-1.5 text-center">
          <Motion.h2
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="text-[22px] font-bold tracking-tight text-slate-900 sm:text-2xl"
          >
            Login Successful!
          </Motion.h2>

          <Motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="text-sm font-medium text-slate-600 sm:text-base"
          >
            Welcome back,{" "}
            <span className="font-semibold text-[#12637E]">{name}</span>
          </Motion.p>
        </div>

        {/* Role badge */}
        <Motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.7, duration: 0.24, ease: "easeOut" }}
          className="flex items-center gap-2 rounded-full border border-[#D9EBF0] bg-[#EAF5F7] px-4 py-2 text-sm font-semibold tracking-wide text-[#12637E]"
        >
          <RoleIcon className="h-4 w-4" strokeWidth={2} />
          {roleLabel}
        </Motion.div>

        {/* Redirect message + progress bar */}
        <Motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.85 }}
          className="relative z-10 flex w-full flex-col items-center gap-3"
        >
          <p className="text-center text-[10px] font-semibold tracking-[0.16em] text-slate-500 sm:text-[11px]">
            Redirecting to your dashboard…
          </p>
          {/* animated progress bar */}
          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
            <Motion.div
              className="h-full rounded-full bg-[#1A9DC2]"
              initial={{ width: "0%" }}
              animate={{ width: "100%" }}
              transition={{ duration: 1.6, ease: "linear", delay: 0.2 }}
            />
          </div>
        </Motion.div>
      </Motion.div>
    </Motion.div>
  );
};

/* ─── Main Login Component ────────────────────────────── */
const Login = () => {
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [successData, setSuccessData] = useState(null); // { name, role }
  const navigate = useNavigate();
  const { registerUser } = useNotifications();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Login failed");
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("role", data.role);
      localStorage.setItem("name", data.name);
      localStorage.setItem("position", data.position || "");
      try {
        [
          "hrms-active-admin-tab",
          "hrms-active-manager-tab",
          "hrms-active-hr-tab",
          "hrms-active-employee-tab",
          "hrms-active-leader-tab",
        ].forEach((key) => window.sessionStorage.removeItem(key));
      } catch {
        // The dashboard still opens normally when session storage is unavailable.
      }
      registerUser();

      // Show success popup first, then navigate
      setSuccessData({ name: data.name, role: data.role });

      const destination = getDashboardRoute(data);

      setTimeout(() => {
        navigate(destination);
      }, 1900);

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* ── Success Popup Overlay ── */}
      <AnimatePresence>
        {successData && (
          <LoginSuccessPopup name={successData.name} role={successData.role} />
        )}
      </AnimatePresence>

      {/* ── Login Page ── */}
      <div className="min-h-screen flex items-center justify-center bg-[#F9FAFB] p-6 font-sans relative overflow-hidden">
        {/* Page Background Bubbles */}
        <div className="absolute top-[-25%] left-[-15%] w-[50vw] h-[50vw] rounded-full bg-[#1A9DC2] opacity-10 z-0 pointer-events-none"></div>
        <div className="absolute bottom-[-40%] right-[-20%] w-[60vw] h-[60vw] rounded-full bg-[#12637E] opacity-5 z-0 pointer-events-none"></div>

        {/* Decorative Full Bubbles */}
        <div className="absolute top-[-200px] right-[10%] md:right-[15%] w-[300px] h-[300px] rounded-full bg-[#1A9DC2] opacity-10 z-0 pointer-events-none"></div>
        <div className="absolute bottom-[-200px] left-[10%] md:left-[15%] w-[300px] h-[300px] rounded-full bg-[#12637E] opacity-10 z-0 pointer-events-none"></div>

        <Motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-[850px] bg-white rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.1)] flex flex-col md:flex-row overflow-hidden relative z-10"
          style={{ minHeight: '500px' }}
        >
          {/* Left Decorative Section */}
          <div className="hidden md:flex md:w-[45%] relative overflow-hidden flex-col justify-center z-0">
            {/* Company Image Background */}
            <img
              src="/company-img.webp"
              alt="Company Facility"
              className="absolute inset-0 w-full h-full object-cover z-0"
            />
            {/* Thematic Overlays for color consistency */}
            <div className="absolute inset-0 bg-[#12637E]/20 mix-blend-multiply z-0"></div>
            <div className="absolute inset-0 bg-gradient-to-t from-[#12637E] to-transparent opacity-80 z-0"></div>

            {/* Toggle buttons overlay */}
            <div className="absolute right-0 top-1/2 -translate-y-1/2 flex flex-col items-end z-20">
              <div className="bg-white rounded-l-full py-2.5 pl-8 pr-10 text-[13px] font-black tracking-wide shadow-lg text-[#12637E] relative z-10 flex items-center">
                LOGIN
              </div>
              <Link to="/forgot-password" className="py-2.5 pr-10 text-[13px] font-black tracking-wide text-white/70 hover:text-white transition mt-1">
                Recover
              </Link>
            </div>
          </div>

          {/* Right Form Section */}
          <div className="w-full md:w-[55%] p-10 lg:p-12 flex flex-col justify-center relative bg-white z-10">
            <div className="flex flex-col items-center mb-10">
              <div className="w-[72px] h-[72px] rounded-full bg-gradient-to-b from-[#1A9DC2] to-[#12637E] flex items-center justify-center mb-4 shadow-[0_10px_20px_rgba(18,99,126,0.3)] border-4 border-gray-200 relative">
                <div className="absolute inset-0 rounded-full border border-gray-200/20"></div>
                <User className="text-white" size={32} strokeWidth={2} />
              </div>
              <h2 className="text-[20px] font-black text-[#12637E] tracking-widest uppercase">
                LOGIN
              </h2>
            </div>

            <form onSubmit={handleSubmit} className="space-y-7 w-full max-w-[300px] mx-auto">
              {error && (
                <Motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-red-50 text-red-500 p-3 rounded-lg text-xs font-bold border border-red-200 text-center"
                >
                  {error}
                </Motion.div>
              )}

              <div className="relative border-b-[1.5px] border-gray-200 focus-within:border-[#12637E] transition-colors py-2 flex items-center group">
                <User className="text-gray-500 group-focus-within:text-[#12637E] mr-4 transition-colors" size={18} />
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="Email"
                  className="w-full bg-transparent outline-none text-gray-900 placeholder-gray-400 text-[13px] font-semibold"
                  required
                />
              </div>

              <div className="relative border-b-[1.5px] border-gray-200 focus-within:border-[#12637E] transition-colors py-2 flex items-center group">
                <Lock className="text-gray-500 group-focus-within:text-[#12637E] mr-4 transition-colors" size={18} />
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Password"
                  className="w-full bg-transparent outline-none text-gray-900 placeholder-gray-400 text-[13px] font-semibold pr-8"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-0 text-gray-400 hover:text-[#12637E] transition-colors focus:outline-none"
                  tabIndex="-1"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              <div className="flex items-center justify-between pt-4">
                <Link to="/forgot-password" className="text-[10px] font-bold text-[#1A9DC2] hover:text-[#12637E] transition">
                  Forgot Password?
                </Link>
                <button
                  type="submit"
                  disabled={loading || !!successData}
                  className="bg-[#1A9DC2] hover:bg-[#12637E] text-white px-8 py-2.5 rounded-full font-bold text-[12px] tracking-wide shadow-[0_5px_15px_rgba(72,138,160,0.4)] transition-all duration-300 disabled:opacity-50 active:scale-95"
                >
                  {loading ? "..." : "LOGIN"}
                </button>
              </div>
            </form>

            <div className="pt-10 text-center text-[13px] font-black text-[#1A9DC2] hover:text-[#12637E] transition">
              <Link to="/">
                <div className="flex items-center gap-2 justify-center">
                  <ArrowLeft size={18} /> Back home
                </div>
              </Link>
            </div>
          </div>
        </Motion.div>
      </div>
    </>
  );
};

export default Login;
