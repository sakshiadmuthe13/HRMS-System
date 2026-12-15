import React, { useState, useEffect, useRef } from "react";
import { Sun, Moon, User, LogOut, ChevronDown } from "lucide-react";
import NotificationDropdown from "./NotificationDropdown";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const getNavbarRoleLabel = (user, fallbackRole = "") => {
  const role = String(user?.role || fallbackRole || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  const roleLabels = {
    admin: "Admin",
    manager: "Manager",
    team_lead: "Team Lead",
    tech_lead: "Tech Lead",
    leader: "Leader",
    hr: "HR",
    employee: "Employee",
  };

  return roleLabels[role] || "";
};

const DashboardNavbar = ({
  onNotificationClick,
  onProfileClick,
  compact = false,
  hideBottomBorder = false,
}) => {
  const [profile, setProfile] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("theme") || "light";
    } catch {
      return "light";
    }
  });

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = localStorage.getItem("token") || sessionStorage.getItem("token");
        if (!token) return;
        const res = await fetch(`${API_BASE}/auth/profile`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        if (res.ok) {
          const data = await res.json();
          setProfile(data);
        }
      } catch (err) {
        console.error("Error fetching navbar profile:", err);
      }
    };
    fetchProfile();
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("theme", theme);
    } catch (e) {
      console.error(e);
    }
  }, [theme]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutsideClick = (event) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    try {
      await fetch(`${API_BASE}/auth/logout`, { method: "POST", credentials: "include" });
    } catch (e) {
      console.error("Logout error:", e);
    }
    try { localStorage.removeItem("token"); } catch (e) { console.error("localStorage error:", e); }
    try { sessionStorage.removeItem("token"); } catch (e) { console.error("sessionStorage error:", e); }
    window.location.href = "/login";
  };

  const getInitials = (name) => {
    if (!name) return "?";
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const getProfileImageUrl = (user) => {
    if (!user) return null;
    const path = user?.documents?.passportPhoto?.path || user?.avatar || user?.profilePhoto;
    if (!path) return null;
    if (typeof path === "string") {
      if (path.startsWith("http://") || path.startsWith("https://")) return path;
      const backendUrl = API_BASE.replace(/\/api\/?$/, "");
      return `${backendUrl}${path.startsWith("/") ? "" : "/"}${path}`;
    }
    return null;
  };

  const profileName = profile?.name || localStorage.getItem("name") || "User";
  const currentRole = (() => {
    try {
      return (profile?.role || localStorage.getItem("role") || "").toLowerCase();
    } catch {
      return "";
    }
  })();
  const storedEmail = (() => {
    try {
      return localStorage.getItem("email") || "";
    } catch {
      return "";
    }
  })();
  const profileEmail = profile?.email || storedEmail;
  const roleLabel = getNavbarRoleLabel(profile, currentRole);
  const showMyProfileOption = currentRole !== "admin" && typeof onProfileClick === "function";

  return (
    <header
      className={`sticky top-0 z-30 w-full backdrop-blur-md transition-all duration-300 ${
        hideBottomBorder ? "admin-shell-bg/90 border-b-0" : "bg-surface/80 border-b border-border"
      }`}
    >
      <div
        className={`flex items-center justify-between ${
          compact ? "px-4 sm:px-6 lg:px-7 pt-2 pb-1" : "px-6 py-4 md:px-8"
        }`}
      >
        {/* Right Action Items */}
        <div className="ml-auto flex items-center gap-3 sm:gap-4">
          

          {/* Notifications Dropdown (opens top-right to bottom) */}
          <div className="relative flex items-center justify-center">
            <NotificationDropdown
              showText={false}
              positionClasses={`md:right-10 ${compact ? "md:top-16" : "md:top-20"} md:bottom-auto md:left-auto md:rounded-3xl`}
              onNotificationClick={onNotificationClick}
            />
          </div>

          {/* Theme Toggle Button */}
          <button
            onClick={toggleTheme}
            className={`${compact ? "p-2" : "p-2.5"} rounded-xl bg-elevated hover:bg-border text-primary hover:text-secondary transition-all duration-300 shadow-sm border border-border cursor-pointer`}
            aria-label="Toggle Theme"
          >
            {theme === "light" ? (
              <Moon size={compact ? 16 : 18} className="transition-transform duration-300 hover:rotate-12" />
            ) : (
              <Sun size={compact ? 16 : 18} className="text-amber-400 transition-transform duration-300 hover:rotate-45" />
            )}
          </button>

          {/* Vertical Divider */}
          <div className="h-5 w-px bg-border" />

          {/* User Profile Dropdown */}
          <div className="relative" ref={profileMenuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Open account menu"
              className="flex items-center gap-2.5 cursor-pointer rounded-xl border-0 bg-transparent px-1.5 py-1 text-left hover:bg-elevated/70 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            >
              {/* Avatar */}
              <div className={`${compact ? "w-9 h-9" : "w-10 h-10"} rounded-full overflow-hidden border-2 border-primary bg-elevated flex items-center justify-center flex-shrink-0 shadow-sm`}>
                {getProfileImageUrl(profile) ? (
                  <img
                    src={getProfileImageUrl(profile)}
                    alt={profile?.name || "Profile"}
                    className="w-full h-full object-cover"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                ) : (
                  <span className="text-xs font-black text-primary">
                    {getInitials(profileName)}
                  </span>
                )}
              </div>

              {/* Name, System Role Badge and Email */}
              <div className="hidden sm:flex flex-col text-left min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-extrabold text-text leading-tight truncate">
                    {profileName}
                  </span>
                  {roleLabel && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide admin-teal-badge border border-primary/15 whitespace-nowrap shrink-0">
                      {roleLabel}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-bold text-text-secondary truncate">
                  {profileEmail}
                </span>
              </div>

              <ChevronDown
                size={15}
                className={`hidden sm:block ml-1.5 text-text-secondary shrink-0 transition-transform duration-200 ${
                  menuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Account options"
                className="absolute right-0 mt-2 w-48 rounded-2xl border border-border bg-surface shadow-lg py-1.5 z-50"
              >
                <div className="sm:hidden px-3.5 py-2 border-b border-border">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold text-text truncate">{profileName}</span>
                    {roleLabel && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold admin-teal-badge border border-primary/15 whitespace-nowrap shrink-0">
                        {roleLabel}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-semibold text-text-secondary truncate">{profileEmail}</div>
                </div>
                {showMyProfileOption && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onProfileClick();
                    }}
                    className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-left text-sm font-semibold text-text hover:bg-elevated hover:text-primary transition-colors cursor-pointer"
                  >
                    <User size={15} className="text-primary shrink-0" />
                    <span>My Profile</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-left text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <LogOut size={15} className="shrink-0" />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default DashboardNavbar;
