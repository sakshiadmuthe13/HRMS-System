import React, { useCallback, useEffect, useState } from "react";
import AdminSelect from "../../components/AdminSelect";
import { CalendarCheck, Eye, X, Coffee, UserCheck, UserX, CalendarDays } from "lucide-react";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const fetchJson = async (path, opts = {}) => {
  const token = (() => {
    try {
      return localStorage.getItem("token") || sessionStorage.getItem("token");
    } catch {
      return null;
    }
  })();

  const headers = { ...(opts.headers || {}) };
  if (token && !headers.Authorization && !headers.authorization)
    headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, { credentials: "include", ...opts, headers });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API Error: ${res.status} - ${text}`);
  }

  const contentType = res.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    return res.json();
  } else {
    const text = await res.text();
    console.warn("⚠️ Non-JSON response received:", text.slice(0, 200));
    return null;
  }
};

const apiGet = (p) => fetchJson(p);

const isAdminRow = (row) => {
  if (row?.user?.role) return row.user.role === "admin";
  if (row?.role) return row.role === "admin";
  return false;
};

const extractAttendanceCheck = (row, which) => {
  if (!row) return null;
  if (row[which]) return row[which];
  if (row.attendance && row.attendance[which]) return row.attendance[which];
  if (Array.isArray(row.attendance) && row.attendance.length > 0) {
    return row.attendance[0]?.[which] || null;
  }
  if (row.userAttendance && row.userAttendance[which]) return row.userAttendance[which];
  if (row.attendanceRecords && Array.isArray(row.attendanceRecords) && row.attendanceRecords[0]) {
    return row.attendanceRecords[0][which] || null;
  }
  return null;
};

const isPresentAttendance = (row) => {
  const status = String(row?.status || "");
  const presentStatuses = [
    "Present",
    "Late",
    "Early Checkout",
    "Over-time",
    "Half Day",
    "Half Day (Approved)",
    "Half Day (Unapproved)",
  ];
  return presentStatuses.includes(status) || Boolean(extractAttendanceCheck(row, "checkIn"));
};

const getEmployeeName = (row) =>
  row?.user?.name || (typeof row?.user === "string" ? row.user : "-");

const getEmployeeKey = (row) => {
  const user = row?.user;
  return String((user && typeof user === "object" ? user._id : user) || getEmployeeName(row));
};

const getEmployeeInitials = (name) =>
  String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "—";

const getAttendanceRole = (row, splitLeadershipRoles = false) => {
  const role = String(row?.user?.role || row?.role || "").toLowerCase();
  if (splitLeadershipRoles && ["team_lead", "tech_lead"].includes(role)) {
    return role === "team_lead" ? "team-lead" : "tech-lead";
  }
  return role;
};

const formatRoleLabel = (role) =>
  ({ hr: "HR", "team-lead": "Team Lead", "tech-lead": "Tech Lead" }[role]) ||
  role.charAt(0).toUpperCase() + role.slice(1);

const formatDuration = (mins) => {
  if (!mins) return "0 mins";
  if (mins < 60) return `${mins} mins`;
  const hrs = Math.floor(mins / 60);
  const remainingMins = mins % 60;
  return remainingMins > 0 ? `${hrs}h ${remainingMins}m` : `${hrs}h`;
};

const AttendancePage = ({ hideSubtitle = false, splitLeadershipRoles = false, initialStatus = "" }) => {
  const role = localStorage.getItem("role") || "admin";
  const isHr = role === "hr";

  const getLocalDateDMY = () => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.day}/${values.month}/${values.year}`;
  };

  const convertDMYtoYMD = (dmy) => {
    if (!dmy) return "";
    const parts = dmy.split("/");
    if (parts.length !== 3) return "";
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  };

  const [date] = useState(getLocalDateDMY());
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [breakModal, setBreakModal] = useState({ show: false, name: "", breaks: [], total: 0 });

  const employeeOptions = [...new Map(
    rows.map((row) => [getEmployeeKey(row), getEmployeeName(row)])
  )]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const roleOptions = [...new Set(rows.map((row) => getAttendanceRole(row, splitLeadershipRoles)).filter(Boolean))].sort();
  const filteredRows = rows.filter((row) =>
    (!employeeFilter || getEmployeeKey(row) === employeeFilter) &&
    (!roleFilter || getAttendanceRole(row, splitLeadershipRoles) === roleFilter) &&
    (!statusFilter ||
      (statusFilter === "Present"
        ? isPresentAttendance(row)
        : String(row.status || "").toLowerCase() === statusFilter.toLowerCase()))
  );

  useEffect(() => {
    setStatusFilter(initialStatus || "");
  }, [initialStatus]);

  const summaryCards = [
    {
      label: "Present",
      value: filteredRows.filter(isPresentAttendance).length,
      Icon: UserCheck,
      tone: "green",
    },
    {
      label: "Absent",
      value: filteredRows.filter((row) => String(row.status || "").toLowerCase() === "absent").length,
      Icon: UserX,
      tone: "red",
    },
    {
      label: "On Leave",
      value: filteredRows.filter((row) => ["leave", "on leave"].includes(String(row.status || "").toLowerCase())).length,
      Icon: CalendarDays,
      tone: "amber",
    },
  ];

  // Helper: normalize/check various possible shapes from the API/db for check times
  const extractCheck = (row, which) => {
    if (!row) return null;
    if (row[which]) return row[which];
    if (row.attendance && row.attendance[which]) return row.attendance[which];
    if (Array.isArray(row.attendance) && row.attendance.length > 0) {
      const first = row.attendance[0];
      if (first && first[which]) return first[which];
    }
    if (row.userAttendance && row.userAttendance[which]) return row.userAttendance[which];
    if (row.attendanceRecords && Array.isArray(row.attendanceRecords) && row.attendanceRecords[0] && row.attendanceRecords[0][which])
      return row.attendanceRecords[0][which];
    return null;
  };

  const formatTime = (val) => {
    if (!val) return "-";
    try {
      return new Date(val).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return String(val);
    }
  };

  useEffect(() => {
    const intervalId = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(intervalId);
  }, []);

  const search = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const ymdDate = convertDMYtoYMD(date);
      const endpoint = isHr
        ? `${API_BASE}/hr/manage/attendance?date=${ymdDate}`
        : `${API_BASE}/admin/attendance/by-date?date=${ymdDate}`;
      const res = await apiGet(endpoint);
      setRows((res || []).filter((row) => !isAdminRow(row)));
    } catch (err) {
      console.error("Error fetching attendance:", err);
      setError("Failed to load attendance data. Please check server or date.");
    } finally {
      setLoading(false);
    }
  }, [date, isHr]);

  useEffect(() => {
    search();
  }, [search]);

  return (
    <div className={`min-h-screen bg-background text-primary animate-fadeIn ${isHr ? "max-w-6xl mx-auto space-y-10" : ""}`}>
      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 mb-10">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center text-primary shrink-0">
            <CalendarCheck size={28} />
          </div>
          <div>
            <h2 className="text-4xl font-black text-primary tracking-tight mb-2">
              {isHr ? "Employee Attendance" : "Attendance"}
            </h2>
            {isHr && (
              !hideSubtitle && (
              <p className="text-secondary font-medium opacity-80">
            {splitLeadershipRoles
              ? `Track employee, Team Lead, and Tech Lead presence for ${date}.`
              : `Track employee and leader presence for ${date}.`}
              </p>
              )
            )}
          </div>
        </div>

        {!isHr && (
          <div className="ml-auto w-full shrink-0 sm:w-auto">
            <div className="admin-hero-datetime-card flex w-full flex-col items-center justify-center rounded-xl border px-4 py-2.5 text-center sm:w-auto">
              <div className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-text-secondary">
                <CalendarDays size={13} className="shrink-0 text-primary" aria-hidden="true" />
                <time dateTime={currentTime.toISOString()}>
                  {currentTime.toLocaleDateString("en-GB", {
                    weekday: "long",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    timeZone: "Asia/Kolkata",
                  })}
                </time>
              </div>
              <time
                className="mt-0.5 whitespace-nowrap text-lg font-extrabold leading-tight tracking-tight text-primary tabular-nums sm:text-xl"
                dateTime={currentTime.toISOString()}
              >
                {currentTime.toLocaleTimeString("en-US", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true,
                  timeZone: "Asia/Kolkata",
                })}
              </time>
            </div>
          </div>
        )}
      </div>

      {!isHr && (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:max-w-3xl sm:grid-cols-3">
          <label className="flex flex-col gap-2 text-xs font-bold uppercase tracking-wider text-secondary">
            Employee
            <AdminSelect
              value={employeeFilter}
              onChange={(event) => setEmployeeFilter(event.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-medium normal-case tracking-normal text-primary outline-none focus:border-primary"
            >
              <option value="">All Employees</option>
              {employeeOptions.map((employee) => (
                <option key={employee.value} value={employee.value}>{employee.label}</option>
              ))}
            </AdminSelect>
          </label>
          <label className="flex flex-col gap-2 text-xs font-bold uppercase tracking-wider text-secondary">
            Role
            <AdminSelect
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-medium normal-case tracking-normal text-primary outline-none focus:border-primary"
            >
              <option value="">All Roles</option>
              {roleOptions.map((roleOption) => (
                <option key={roleOption} value={roleOption}>{formatRoleLabel(roleOption)}</option>
              ))}
            </AdminSelect>
          </label>
          <label className="flex flex-col gap-2 text-xs font-bold uppercase tracking-wider text-secondary">
            Status
            <AdminSelect
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-medium normal-case tracking-normal text-primary outline-none focus:border-primary"
            >
              <option value="">All Statuses</option>
              <option value="Present">Present</option>
              <option value="Absent">Absent</option>
              <option value="Leave">On Leave</option>
            </AdminSelect>
          </label>
        </div>
      )}

      <section aria-label="Attendance summary" className="mb-6 grid grid-cols-1 gap-4 sm:max-w-3xl sm:grid-cols-3">
        {summaryCards.map(({ label, value, Icon, tone }) => {
          const toneClasses = {
            slate: "bg-slate-100 text-slate-600",
            green: "bg-emerald-50 text-emerald-700",
            red: "bg-rose-50 text-rose-700",
            amber: "bg-amber-50 text-amber-700",
          };
          const iconColor = toneClasses[tone].split(" ").pop();

          return (
            <article key={label} className="relative flex min-h-[128px] flex-col justify-between gap-2 overflow-hidden rounded-2xl border border-border bg-surface px-4 py-3 shadow-sm transition-shadow duration-200 hover:shadow-md">
              <svg
                className="pointer-events-none absolute bottom-0 right-0 h-12 w-24 select-none"
                viewBox="0 0 120 60"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M18,60 C55,54 78,24 120,8 L120,60 Z" fill="#1A9DC2" fillOpacity="0.15" />
              </svg>
              <div className="relative z-10 flex h-9 w-9 items-center justify-center rounded-xl admin-teal-badge">
                {React.createElement(Icon, { size: 18, className: iconColor, "aria-hidden": true })}
              </div>
              <div className="relative z-10 space-y-1">
                <p className="text-2xl font-extrabold leading-none tracking-tight text-text tabular-nums sm:text-[26px]">{value}</p>
                <p className="truncate text-[13px] font-semibold text-text-secondary">{label}</p>
              </div>
            </article>
          );
        })}
      </section>

      {/* Error message */}
      {error && (
        <div className="bg-red-50 text-red-500 border border-red-200 p-4 rounded-2xl mb-6 font-bold flex items-center gap-2">
          <span>⚠️</span> {error}
        </div>
      )}

      {/* Table Section */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.04]">
        {loading ? (
          <div className="flex min-h-[360px] items-center justify-center p-10 text-center font-semibold text-slate-500 animate-pulse">
            Retrieving attendance logs...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="flex min-h-[360px] items-center justify-center p-10 text-center font-medium text-slate-500">
            {rows.length === 0
              ? "No attendance records found for this date."
              : "No employees match the selected filters."}
          </div>
        ) : (
          <div className="h-[calc(100vh-390px)] min-h-[360px] overflow-auto overscroll-contain">
            <table className="w-full min-w-[980px] table-auto border-separate border-spacing-0 text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-600">
                    {isHr ? "Name" : "Employee"}
                  </th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-600">Role</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-600">Check In</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-600">Check Out</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-600">Break Time</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-600">Working Time</th>
                  <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-600">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((r, i) => (
                  <tr key={r._id || r.user?._id || i} className="group transition-colors duration-150 hover:bg-slate-50/80">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-teal-100 bg-teal-50 text-sm font-bold text-teal-800" aria-hidden="true">
                          {getEmployeeInitials(getEmployeeName(r))}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900">{getEmployeeName(r)}</div>
                          {r.user?.position && <div className="mt-0.5 truncate text-xs text-slate-500">{r.user.position}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex rounded-full border border-teal-100 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800">
                        {splitLeadershipRoles && ["team_lead", "tech_lead"].includes(r.user?.role)
                          ? r.user.role === "team_lead" ? "Team Lead" : "Tech Lead"
                          : r.user?.role || "-"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-sm font-medium text-slate-700">
                      {formatTime(extractCheck(r, "checkIn"))}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-sm font-medium text-slate-700">
                      {formatTime(extractCheck(r, "checkOut"))}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-sm font-medium text-slate-700">
                      <div className="flex items-center gap-2">
                        <span>{formatDuration(r.total_break_minutes)}</span>
                        {r.breaks && r.breaks.length > 0 && (
                          <button
                            onClick={() => setBreakModal({
                              show: true,
                              name: r.user?.name || (typeof r.user === "string" ? r.user : "Employee"),
                              breaks: r.breaks,
                              total: r.total_break_minutes || 0
                            })}
                            className="p-1.5 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-600 transition-all active:scale-95 flex items-center justify-center"
                            title="View break history"
                          >
                            <Eye size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-sm font-medium text-slate-700">
                      {formatDuration(r.total_working_minutes)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      {(() => {
                        const rawStatus = r.status;
                        const ci = extractCheck(r, "checkIn");
                        const co = extractCheck(r, "checkOut");
                        const isOvertime = rawStatus === "Over-time" || (rawStatus === "Holiday" && (ci || co));
                        const label = isOvertime ? "Over-time" : rawStatus;
                        
                        const colorMap = {
                          "Present": "bg-emerald-50 text-emerald-700 border-emerald-200",
                          "Leave": "bg-amber-50 text-amber-700 border-amber-200",
                          "On Leave": "bg-amber-50 text-amber-700 border-amber-200",
                          "Holiday": "bg-cyan-50 text-cyan-700 border-cyan-200",
                          "Absent": "bg-rose-50 text-rose-700 border-rose-200",
                          "Over-time": "bg-teal-50 text-teal-800 border-teal-200"
                        };

                        const cls = colorMap[label] || "bg-slate-50 text-slate-600 border-slate-200";

                        return (
                          <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${cls}`} title={r.holidayDescription || ""}>
                            {label}
                          </span>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Break History Modal ── */}
      {breakModal.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-400 to-orange-500" />
            <div className="flex items-center justify-between px-7 pt-8 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-amber-100 rounded-2xl flex items-center justify-center">
                  <Coffee size={20} className="text-amber-600" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-gray-800 tracking-tight">Break History</h3>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{breakModal.name}</p>
                </div>
              </div>
              <button
                onClick={() => setBreakModal({ show: false, name: "", breaks: [], total: 0 })}
                className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-500 transition-all"
              >
                <X size={16} />
              </button>
            </div>
            <div className="mx-7 mb-4 px-4 py-2.5 bg-amber-50 rounded-2xl border border-amber-100 flex items-center justify-between">
              <span className="text-xs font-bold text-amber-700">Total Break Time</span>
              <span className="text-sm font-black text-amber-600">
                {Math.floor(breakModal.total / 60) > 0 ? `${Math.floor(breakModal.total / 60)}h ` : ""}{breakModal.total % 60}m
              </span>
            </div>
            <div className="px-7 pb-7 space-y-3 max-h-64 overflow-y-auto">
              {breakModal.breaks.map((b, idx) => {
                const startTime = b.start ? new Date(b.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "–";
                const endTime = b.end ? new Date(b.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Ongoing";
                const diffMin = b.start && b.end ? Math.round((new Date(b.end) - new Date(b.start)) / 60000) : null;
                return (
                  <div
                    key={idx}
                    className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100 hover:border-amber-200 hover:bg-amber-50/50 transition-all"
                  >
                    <div className="w-8 h-8 bg-amber-100 rounded-xl flex items-center justify-center shrink-0">
                      <span className="text-[11px] font-black text-amber-700">#{idx + 1}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black text-gray-700">{startTime}</span>
                        <span className="text-gray-300 font-bold">→</span>
                        <span className={`text-xs font-black ${b.end ? "text-gray-700" : "text-amber-500"}`}>{endTime}</span>
                      </div>
                      {diffMin !== null && (
                        <p className="text-[10px] font-bold text-gray-400 mt-0.5">
                          Duration: {diffMin >= 60 ? `${Math.floor(diffMin / 60)}h ${diffMin % 60}m` : `${diffMin} min`}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AttendancePage;
