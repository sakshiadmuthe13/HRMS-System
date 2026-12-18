"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import AdminSelect from "../../components/AdminSelect";
import { toast } from "react-toastify";
import { generatePerformanceReportPdf } from "../../utils/performanceReportPdf";
import { 
  Download, 
  User as UserIcon, 
  FileText, 
  Calendar, 
  Clock3,
  Briefcase, 
  LayoutDashboard, 
  Search, 
  AlertCircle 
} from "lucide-react";
import DatePicker from "../../components/DatePicker";
import { motion as Motion } from "framer-motion";
import { matchesReportCategory, reportRoleLabel, reportTypeForUser } from "../../utils/reportUserFilters";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const fetchJson = async (path, opts = {}) => {
  const token = (() => { try { return localStorage.getItem("token") || sessionStorage.getItem("token"); } catch { return null; } })();
  const headers = { ...(opts.headers || {}) };
  if (token && !headers.Authorization && !headers.authorization) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...opts,
    headers,
  });
  if (!res.ok) {
    let text = await res.text();
    try { text = JSON.parse(text); } catch { text = String(text); }
    throw new Error(text?.message || res.statusText || "API error");
  }
  const t = await res.text();
  return t ? JSON.parse(t) : null;
};

const apiGet = (p) => fetchJson(p);

const convertDMYtoYMD = (dmy) => {
  if (!dmy) return "";
  const parts = dmy.split("/");
  if (parts.length !== 3) return "";
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
};

const REPORT_CATEGORIES = [
  {
    id: "employee",
    systemRole: "employee",
    departments: ["Technical"],
    positions: ["Technical", "Sales Executive"],
    label: "Employees",
  },
  {
    id: "team-lead",
    label: "Team Lead",
  },
  {
    id: "tech-lead",
    label: "Tech Lead",
  },
  {
    id: "ba",
    label: "BA",
  },
];

const STANDARD_ROLE_FILTERS = [
  { value: "system:employee", label: "Employee" },
  { value: "position:Team Lead", label: "Team Lead" },
  { value: "position:Tech Lead", label: "Tech Lead" },
  { value: "position:BA", label: "BA" },
  { value: "system:hr", label: "HR" },
];

const EMPLOYEE_REPORT_POSITIONS = [
  "Sales Executive",
  "Full Stack Developer Intern",
  "Frontend Developer Intern",
  "UI-UX Developer Intern",
  "AI-Developer Intern",
  "SDE1",
  "SDE2",
];

const matchesRoleFilter = (user, value) => {
  if (!value) return true;
  if (value === "system:employee") return matchesReportCategory(user, "employee");
  if (value.startsWith("employee-position:")) {
    return user.role === "employee" && user.position === value.slice("employee-position:".length);
  }
  if (value.startsWith("system:")) return user.role === value.slice("system:".length);
  if (value.startsWith("position:")) return user.position === value.slice("position:".length);
  return false;
};

const ReportsPage = () => {
  const [selectedRole, setSelectedRole] = useState("employee");
  const [roleFilter, setRoleFilter] = useState("");
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [aggregateReports, setAggregateReports] = useState([]);
  const [aggregateLoading, setAggregateLoading] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [employeeDropdownOpen, setEmployeeDropdownOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({
    startDate: "",
    endDate: "",
    projectStatus: ""
  });
  const [displayStartDate, setDisplayStartDate] = useState("");
  const [displayEndDate, setDisplayEndDate] = useState("");
  const [leaveStats, setLeaveStats] = useState(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const reportRequestRef = useRef(0);
  const aggregateRequestRef = useRef(0);
  const isRoleSpecificReport = ["team-lead", "tech-lead", "ba", "sales-executive"].includes(reportTypeForUser(selectedUser) || selectedRole);

  const reportUsers = useMemo(() => {
    const category = REPORT_CATEGORIES.find((item) => item.id === selectedRole);
    const baseUsers = (users || []).filter((user) => {
      if (!category) return false;
      return matchesReportCategory(user, category.id);
    });
    if (!roleFilter) return baseUsers;
    return (users || []).filter((user) => matchesRoleFilter(user, roleFilter));
  }, [users, selectedRole, roleFilter]);

  const visibleUsers = useMemo(() => {
    if (!selectedEmployeeId) return reportUsers;
    return reportUsers.filter((user) => user._id === selectedEmployeeId);
  }, [reportUsers, selectedEmployeeId]);

  const roleOptions = useMemo(() => {
    const options = [...STANDARD_ROLE_FILTERS];
    const known = new Set(options.map((option) => option.value));
    (users || []).forEach((user) => {
      const position = user.position?.trim();
      if (position) {
        const value = `position:${position}`;
        if (!known.has(value)) {
          options.push({ value, label: position });
          known.add(value);
        }
      }
      const role = user.role?.trim();
      if (role) {
        const value = `system:${role}`;
        if (!known.has(value)) {
          options.push({ value, label: role.charAt(0).toUpperCase() + role.slice(1) });
          known.add(value);
        }
      }
    });
    return options;
  }, [users]);

  const activeRoleOptions = selectedRole === "employee"
    ? EMPLOYEE_REPORT_POSITIONS.map((position) => ({ value: `employee-position:${position}`, label: position }))
    : roleOptions;

  const employeeOptions = useMemo(() => {
    const query = employeeSearch.trim().toLowerCase();
    if (!query) return reportUsers;
    return reportUsers.filter((user) =>
      `${user.name || ""} ${user.email || ""}`.toLowerCase().includes(query)
    );
  }, [reportUsers, employeeSearch]);

  const combinedMetrics = useMemo(() => {
    const summary = {
      totalEmployees: reportUsers.length,
      totalTasks: 0,
      completedTasks: 0,
      delayedTasks: 0,
      totalAttendance: 0,
      presentDays: 0,
      absentDays: 0,
      leaveDays: 0,
      totalLeaves: 0,
      totalProjects: 0,
      workActivityEntries: 0,
      completedWorkActivities: 0,
    };
    aggregateReports.forEach((report) => {
      const performance = report.performanceSummary || {};
      summary.totalTasks += Number(performance.totalTasks || 0);
      summary.completedTasks += Number(performance.completedTasks || 0);
      summary.delayedTasks += Number(performance.delayedTasks || 0);
      summary.totalAttendance += Number(performance.totalAttendance || 0);
      summary.presentDays += Number(performance.presentDays || 0);
      summary.totalLeaves += (report.leaves || []).length;
      summary.totalProjects += (report.projects || []).length;
      summary.workActivityEntries += Number(performance.workActivityEntries || 0);
      summary.completedWorkActivities += Number(performance.completedWorkActivities || 0);
      (report.attendances || []).forEach((attendance) => {
        const status = (attendance.status || "").toLowerCase();
        if (status === "absent") summary.absentDays += 1;
        if (status === "leave") summary.leaveDays += 1;
      });
    });
    summary.attendanceRate = summary.totalAttendance
      ? ((summary.presentDays / summary.totalAttendance) * 100).toFixed(1)
      : "0.0";
    summary.completionRate = summary.totalTasks
      ? ((summary.completedTasks / summary.totalTasks) * 100).toFixed(1)
      : "0.0";
    return summary;
  }, [aggregateReports, reportUsers.length]);

  const fetchUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const data = await apiGet("/admin/management/users");
      setUsers(data || []);
    } catch {
      toast.error("Failed to load employees for reports");
    } finally {
      setUsersLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const buildReportRequest = useCallback((userToFetch, activeFilters = filters) => {
    const params = new URLSearchParams();
    params.append("userId", userToFetch._id);
    const reportType = reportTypeForUser(userToFetch);
    if (reportType) params.append("reportType", reportType);
    if (activeFilters.startDate) params.append("startDate", activeFilters.startDate);
    if (activeFilters.endDate) params.append("endDate", activeFilters.endDate);
    if (activeFilters.projectStatus) params.append("projectStatus", activeFilters.projectStatus);
    return `/admin/reports/user-data?${params}`;
  }, [filters]);

  const fetchUserData = async (userToFetch = selectedUser) => {
    if (!userToFetch) {
      toast.error("Select an employee first");
      return;
    }
    const requestId = ++reportRequestRef.current;
    setLoading(true);
    try {
      const data = await apiGet(buildReportRequest(userToFetch));
      if (requestId === reportRequestRef.current) setReportData(data);
    } catch {
      if (requestId === reportRequestRef.current) toast.error("Failed to fetch user data");
    } finally {
      if (requestId === reportRequestRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    const requestId = ++aggregateRequestRef.current;
    if (selectedEmployeeId || usersLoading) {
      setAggregateReports([]);
      setAggregateLoading(false);
      return undefined;
    }
    if (!reportUsers.length) {
      setAggregateReports([]);
      setAggregateLoading(false);
      return undefined;
    }

    setAggregateLoading(true);
    let nextIndex = 0;
    const results = new Array(reportUsers.length);
    const worker = async () => {
      while (nextIndex < reportUsers.length) {
        const index = nextIndex++;
        results[index] = await apiGet(buildReportRequest(reportUsers[index]));
      }
    };
    Promise.all(Array.from({ length: Math.min(4, reportUsers.length) }, worker))
      .then(() => {
        if (requestId === aggregateRequestRef.current) setAggregateReports(results);
      })
      .catch(() => {
        if (requestId === aggregateRequestRef.current) {
          setAggregateReports([]);
          toast.error("Failed to load combined report data");
        }
      })
      .finally(() => {
        if (requestId === aggregateRequestRef.current) setAggregateLoading(false);
      });
    return () => {
      if (requestId === aggregateRequestRef.current) aggregateRequestRef.current += 1;
    };
  }, [reportUsers, selectedEmployeeId, usersLoading, filters.startDate, filters.endDate, filters.projectStatus, buildReportRequest]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      setLeaveStats(null);
      if (!reportData?.user?._id) return;
      const now = new Date();
      const ys = new Date(now.getFullYear(), 0, 1);
      const ye = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
      let used = 0;
      for (const l of reportData.leaves || []) {
        const s = (l?.status || "").toString().toLowerCase();
        if (s !== "approved") continue;
        const from = l.fromDate ? new Date(l.fromDate) : null;
        const to = l.toDate ? new Date(l.toDate) : null;
        if (!from || !to || isNaN(from) || isNaN(to)) continue;
        const start = from < ys ? ys : from;
        const end = to > ye ? ye : to;
        if (end < start) continue;
        used += Math.floor((end - start) / 86400000) + 1;
      }
      try {
        const info = await apiGet(`/admin/users/${reportData.user._id}/leave-info`);
        if (active && typeof info?.leaveAllowance === "number") {
          setLeaveStats({
            userId: reportData.user._id,
            paid: Math.min(used, info.leaveAllowance),
            unpaid: Math.max(0, used - info.leaveAllowance),
          });
        }
      } catch {
        if (active) toast.error("Paid and unpaid leave totals are unavailable");
      }
    };
    run();
    return () => { active = false; };
  }, [reportData]);

  const generatePDF = async () => {
    if (!reportData) return;
    setGeneratingPdf(true);
    try {
      await generatePerformanceReportPdf(reportData, {
        leaveStats: leaveStats?.userId === reportData.user._id ? leaveStats : null,
        logoUrl: `${import.meta.env.BASE_URL}qirotech-full-logo.png`,
      });
      toast.success("PDF downloaded successfully!");
    } catch (error) {
      console.error("Failed to generate performance report PDF:", error);
      toast.error(error.message || "Failed to generate PDF");
    } finally {
      setGeneratingPdf(false);
    }
  };

  const clearReportFilters = () => {
    reportRequestRef.current += 1;
    aggregateRequestRef.current += 1;
    setRoleFilter("");
    setSelectedEmployeeId("");
    setEmployeeSearch("");
    setEmployeeDropdownOpen(false);
    setSelectedUser(null);
    setReportData(null);
    setFilters({ startDate: "", endDate: "", projectStatus: "" });
    setDisplayStartDate("");
    setDisplayEndDate("");
    setLoading(false);
  };

  const selectReport = (reportId) => {
    clearReportFilters();
    setSelectedRole(reportId);
  };

  const selectEmployee = (user) => {
    reportRequestRef.current += 1;
    aggregateRequestRef.current += 1;
    setSelectedEmployeeId(user?._id || "");
    setEmployeeSearch(user?.name || "");
    setEmployeeDropdownOpen(false);
    setSelectedUser(user || null);
    setReportData(null);
    if (user) fetchUserData(user);
  };

  return (
    <div className="min-h-screen bg-background text-primary animate-fadeIn">
      <div className="w-full space-y-5">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-text sm:text-3xl">Reports</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Report categories">
          {REPORT_CATEGORIES.map((report) => {
            const active = selectedRole === report.id;
            return (
              <button
                key={report.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectReport(report.id)}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                  active
                    ? "border-primary bg-primary text-white shadow-sm"
                    : "border-gray-200 bg-white text-secondary hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                }`}
              >
                {report.id === "employee" ? "Employee" : report.label}
              </button>
            );
          })}
        </div>

        <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm shadow-primary/5 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-primary">{REPORT_CATEGORIES.find((item) => item.id === selectedRole)?.label} Report</h3>
              <p className="mt-1 text-sm text-secondary">Filter the employee list to view combined or individual report data.</p>
            </div>
            <button
              type="button"
              onClick={clearReportFilters}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-primary transition hover:bg-primary/5"
            >
              Clear filters
            </button>
          </div>
          <div className={`grid grid-cols-1 gap-3 ${selectedRole === "employee" ? "md:grid-cols-2" : "md:grid-cols-1"}`}>
            {selectedRole === "employee" && (
              <div className="space-y-1.5">
                <label htmlFor="reports-role-filter" className="text-xs font-semibold uppercase tracking-wide text-secondary">Select Role</label>
                <AdminSelect
                  id="reports-role-filter"
                  value={roleFilter}
                  onChange={(event) => {
                    reportRequestRef.current += 1;
                    aggregateRequestRef.current += 1;
                    setRoleFilter(event.target.value);
                    setSelectedEmployeeId("");
                    setEmployeeSearch("");
                    setEmployeeDropdownOpen(false);
                    setSelectedUser(null);
                    setReportData(null);
                    setLoading(false);
                  }}
                  className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm font-medium text-primary outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                >
                  <option value="">Select Position</option>
                  {activeRoleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </AdminSelect>
              </div>
            )}
            <div className={`relative space-y-1.5 ${selectedRole !== "employee" ? "max-w-xl" : ""}`}>
              <label htmlFor="reports-employee-filter" className="text-xs font-semibold uppercase tracking-wide text-secondary">Select Employee</label>
              <div className="relative">
                <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary" aria-hidden="true" />
                <input
                  id="reports-employee-filter"
                  type="text"
                  role="combobox"
                  aria-expanded={employeeDropdownOpen}
                  aria-controls="reports-employee-options"
                  aria-autocomplete="list"
                  autoComplete="off"
                  placeholder="All Employees"
                  value={employeeSearch}
                  onFocus={() => setEmployeeDropdownOpen(true)}
                  onBlur={() => setEmployeeDropdownOpen(false)}
                  onChange={(event) => {
                    reportRequestRef.current += 1;
                    setEmployeeSearch(event.target.value);
                    setSelectedEmployeeId("");
                    setSelectedUser(null);
                    setReportData(null);
                    setLoading(false);
                    setEmployeeDropdownOpen(true);
                  }}
                  className="h-11 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-sm text-primary outline-none transition placeholder:text-black focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
                {employeeDropdownOpen && (
                  <div id="reports-employee-options" role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1 shadow-lg">
                    <button
                      type="button"
                      role="option"
                      aria-selected={!selectedEmployeeId}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectEmployee(null)}
                      className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-primary transition hover:bg-primary/5"
                    >
                      All Employees
                    </button>
                    {employeeOptions.map((user) => (
                      <button
                        key={user._id}
                        type="button"
                        role="option"
                        aria-selected={selectedEmployeeId === user._id}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => selectEmployee(user)}
                        className="w-full rounded-lg px-3 py-2 text-left transition hover:bg-primary/5"
                      >
                        <span className="block text-sm font-medium text-primary">{user.name}</span>
                        <span className="block truncate text-xs text-secondary">{user.email}</span>
                      </button>
                    ))}
                    {!employeeOptions.length && <p className="px-3 py-3 text-sm text-secondary">No matching employees found.</p>}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm shadow-primary/5">
          <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3 sm:px-5">
            <h3 className="font-semibold text-primary">Employee Registry</h3>
            <span className="rounded-full bg-primary/5 px-3 py-1 text-xs font-semibold text-primary">{visibleUsers.length} employees</span>
          </div>
          <div className="max-h-[390px] overflow-auto">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-secondary shadow-[0_1px_0_#e2e8f0]">
                <tr>
                  <th className="px-4 py-3">Employee Name</th>
                  <th className="px-4 py-3">Employee ID</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Position</th>
                  <th className="px-4 py-3">User Role</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {usersLoading ? (
                  <tr><td colSpan="7" className="px-4 py-10 text-center text-secondary">Loading employees…</td></tr>
                ) : visibleUsers.map((user) => (
                  <tr
                    key={user._id}
                    onClick={() => selectEmployee(user)}
                    onKeyDown={(event) => { if (event.key === "Enter") selectEmployee(user); }}
                    tabIndex={0}
                    aria-selected={selectedEmployeeId === user._id}
                    className={`cursor-pointer transition hover:bg-primary/[0.035] ${selectedEmployeeId === user._id ? "bg-primary/[0.07]" : "bg-white"}`}
                  >
                    <td className="px-4 py-3 font-semibold text-primary">{user.name}</td>
                    <td className="px-4 py-3 text-secondary">{user.employeeId || user._id}</td>
                    <td className="px-4 py-3 text-secondary">{user.department || "—"}</td>
                    <td className="px-4 py-3 text-primary">{user.position || "—"}</td>
                    <td className="px-4 py-3"><span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{reportRoleLabel(user)}</span></td>
                    <td className="px-4 py-3 text-secondary">{user.email}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${user.isActive === false ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{user.isActive === false ? "Inactive" : "Active"}</span></td>
                  </tr>
                ))}
                {!usersLoading && !visibleUsers.length && (
                  <tr><td colSpan="7" className="px-4 py-10 text-center text-secondary">No employees match the selected filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm shadow-primary/5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] sm:p-5">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-secondary">Reporting Period (Start)</label>
            <DatePicker value={displayStartDate} onChange={(value) => { setDisplayStartDate(value); setFilters((current) => ({ ...current, startDate: convertDMYtoYMD(value) })); }} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-secondary">Reporting Period (End)</label>
            <DatePicker value={displayEndDate} onChange={(value) => { setDisplayEndDate(value); setFilters((current) => ({ ...current, endDate: convertDMYtoYMD(value) })); }} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-secondary">Project Status</label>
            <AdminSelect value={filters.projectStatus} onChange={(event) => setFilters((current) => ({ ...current, projectStatus: event.target.value }))} className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm font-medium text-primary outline-none focus:border-primary focus:ring-2 focus:ring-primary/10">
              <option value="">All Statuses</option>
              <option value="Planning">Planning</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="On Hold">On Hold</option>
            </AdminSelect>
          </div>
          <div className="flex items-end gap-2">
            <button type="button" onClick={() => selectedUser ? fetchUserData(selectedUser) : null} disabled={!selectedUser || loading} title="Refresh individual report" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--color-secondary)] disabled:cursor-not-allowed disabled:opacity-50"><Search size={17} /> Refresh</button>
            {selectedUser && <button type="button" onClick={generatePDF} disabled={!reportData || generatingPdf} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--color-secondary)] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-primary disabled:opacity-50"><Download size={17} /> {generatingPdf ? "Generating…" : "PDF"}</button>}
          </div>
        </section>

        {selectedUser ? reportData ? (
            <Motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="w-full min-w-0 space-y-5">
              {reportData && (
                <div className="grid w-full min-w-0 grid-cols-1 gap-5 lg:grid-cols-2">
                  {/* Performance Snapshot */}
                  <div className="relative order-1 min-w-0 overflow-hidden rounded-2xl bg-primary p-5 text-white shadow-sm sm:p-6">
                    <div className="pointer-events-none absolute right-4 top-4 opacity-[0.08] sm:right-6 sm:top-6">
                      <LayoutDashboard size={100} />
                    </div>
                    <h3 className="relative z-10 mb-5 flex items-center gap-2 text-lg font-bold sm:text-xl">
                      <FileText size={20} />
                      {REPORT_CATEGORIES.find((item) => item.id === selectedRole)?.label || "Performance Intelligence"}
                    </h3>
                    <div className={`relative z-10 grid ${isRoleSpecificReport ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"} gap-3 sm:gap-4`}>
                      {[
                        { label: 'Tasks Assigned', val: reportData.performanceSummary.totalTasks },
                        { label: 'Finalized', val: reportData.performanceSummary.completedTasks },
                        { label: 'Delayed', val: reportData.performanceSummary.delayedTasks },
                        { label: 'Check-ins', val: reportData.performanceSummary.totalAttendance },
                        ...(isRoleSpecificReport ? [
                          { label: 'Work Activities', val: reportData.performanceSummary.workActivityEntries || 0 },
                          { label: 'Activities Completed', val: reportData.performanceSummary.completedWorkActivities || 0 }
                        ] : [])
                      ].map((item, idx) => (
                        <div key={idx} className="min-w-0 rounded-xl border border-white/10 bg-white/10 p-3 sm:p-4">
                          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-white/70">{item.label}</div>
                          <div className="text-2xl font-bold sm:text-3xl">{item.val}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {isRoleSpecificReport && (
                    <div className="order-3 min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
                      <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-primary sm:text-xl">
                        <Clock3 size={20} />
                        Work Activity Log
                      </h3>
                      <div className="max-h-80 overflow-auto rounded-xl border border-gray-200">
                        <table className="w-full min-w-[680px] text-left text-sm">
                          <thead className="sticky top-0 z-10 bg-gray-50 text-xs uppercase tracking-wide text-secondary">
                            <tr>
                              <th className="px-4 py-3">Date / Time Slot</th>
                              <th className="px-4 py-3">Activity</th>
                              <th className="px-4 py-3">Project / Task</th>
                              <th className="px-4 py-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {(reportData.workLogs || []).flatMap((log) =>
                              (log.entries || []).map((entry, index) => ({
                                ...entry,
                                reportDate: log.date,
                                rowKey: entry._id || `${log.date}-${index}`
                              }))
                            ).map((entry) => (
                              <tr key={entry.rowKey} className="align-top text-primary">
                                <td className="whitespace-nowrap px-4 py-3">
                                  <div className="font-semibold">{new Date(`${entry.reportDate}T00:00:00`).toLocaleDateString()}</div>
                                  <div className="mt-1 text-xs text-secondary">{entry.timeSlot}</div>
                                </td>
                                <td className="max-w-md px-4 py-3">{entry.activity}</td>
                                <td className="px-4 py-3 text-secondary">
                                  {entry.project?.name || entry.task?.description || "—"}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{entry.status}</span>
                                </td>
                              </tr>
                            ))}
                            {!(reportData.workLogs || []).some((log) => (log.entries || []).length > 0) && (
                              <tr>
                                <td colSpan="4" className="px-4 py-8 text-center text-secondary">
                                  No work activity entries found for this reporting period.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Profile Context */}
                  <div className="order-2 min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
                    <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-primary sm:text-xl">
                      <UserIcon size={20} />
                      Profile Metadata
                    </h3>
                    <div className="space-y-1">
                      {[
                        { label: 'Full Name', val: reportData.user.name },
                        { label: 'Primary Email', val: reportData.user.email },
                        { label: 'Designation', val: reportData.user.position || 'Standard Personnel' },
                        { label: 'Administrative Role', val: reportRoleLabel(reportData.user) }
                      ].map((info, idx) => (
                        <div key={idx} className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] items-start gap-3 border-b border-gray-100 py-3 last:border-0 sm:gap-5">
                          <span className="break-words text-[11px] font-semibold uppercase tracking-wide text-secondary sm:text-xs">{info.label}</span>
                          <span className="min-w-0 break-words text-right text-sm font-semibold capitalize text-primary">{info.val || "—"}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Attendance Log */}
                  <div className="order-4 min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
                    <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-primary sm:text-xl">
                      <Calendar size={20} />
                      Chronological Logs
                    </h3>
                    <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
                      {(reportData.attendances || []).map((att, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-4 rounded-xl border border-gray-100 bg-slate-50 px-3.5 py-3 sm:px-4">
                          <span className="text-sm font-medium text-primary">{new Date(att.date).toLocaleDateString()}</span>
                          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${att.status.toLowerCase() === 'present' || att.status.toLowerCase() === 'over-time' ? 'bg-emerald-50 text-emerald-700' : att.status.toLowerCase() === 'leave' ? 'bg-amber-50 text-amber-700' : 'bg-slate-200 text-slate-700'}`}>{att.status}</span>
                        </div>
                      ))}
                      {!(reportData.attendances || []).length && <div className="flex min-h-36 items-center justify-center rounded-xl border border-dashed border-gray-200 text-sm text-secondary">No attendance records found.</div>}
                    </div>
                  </div>

                  {/* Leave Audit */}
                  <div className="order-5 min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
                    <h3 className="mb-4 flex items-center gap-2 text-lg font-bold text-primary sm:text-xl">
                      <AlertCircle size={20} />
                      Absence Audit
                    </h3>
                    <div className="max-h-[360px] min-h-36 space-y-2 overflow-y-auto pr-1">
                      {(reportData.leaves || []).map((leave, idx) => (
                        <div key={idx} className="p-4 rounded-2xl bg-gray-50 border border-gray-200 flex justify-between items-start">
                          <div>
                            <div className="font-bold text-primary text-sm">{leave.reason}</div>
                          <div className="mt-1 text-xs font-medium text-secondary">{new Date(leave.fromDate).toLocaleDateString()} — {new Date(leave.toDate).toLocaleDateString()}</div>
                          </div>
                          <span className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase border ${
                            leave.status.toLowerCase() === 'approved' ? 'bg-green-50 text-green-600 border-green-200' : 'bg-amber-50 text-amber-600 border-amber-200'
                          }`}>{leave.status}</span>
                        </div>
                      ))}
                      {!(reportData.leaves || []).length && <div className="flex min-h-36 items-center justify-center rounded-xl border border-dashed border-gray-200 px-4 text-center text-sm text-secondary">No absence records are available for this employee.</div>}
                    </div>
                  </div>

                  {/* Project Allocations */}
                  <div className="order-6 w-full min-w-0 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
                    <h3 className="mb-5 flex items-center gap-2 text-lg font-bold text-primary sm:text-xl">
                      <Briefcase size={20} />
                      Project Allocation Matrix
                    </h3>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {reportData.projects.map((project, idx) => (
                        <div key={idx} className="p-6 rounded-[2rem] bg-gray-50 border border-gray-200 hover:border-primary/30 transition-all">
                          <div className="flex justify-between items-start mb-4">
                            <h4 className="font-black text-primary text-lg">{project.name}</h4>
                            <span className="px-3 py-1 bg-white border border-gray-200 text-primary rounded-full text-[10px] font-black uppercase tracking-widest">{project.status}</span>
                          </div>
                          <p className="text-sm text-secondary font-medium mb-6 opacity-80 line-clamp-2">{project.description}</p>
                          <div className="flex gap-6">
                            <div>
                              <div className="text-[9px] font-black text-secondary uppercase tracking-widest opacity-60">Initiation</div>
                              <div className="text-xs font-bold text-primary">{new Date(project.startDate).toLocaleDateString()}</div>
                            </div>
                            <div>
                              <div className="text-[9px] font-black text-secondary uppercase tracking-widest opacity-60">Deadline</div>
                              <div className="text-xs font-bold text-primary">{new Date(project.endDate).toLocaleDateString()}</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </Motion.div>
        ) : (
          <section className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-secondary shadow-sm">
            {loading ? "Loading individual report…" : "Select Refresh to load this employee report again."}
          </section>
        ) : (
          <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm shadow-primary/5 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-semibold text-primary">Combined Report Data</h3>
                <p className="mt-1 text-sm text-secondary">Metrics aggregated from {reportUsers.length} matching employees.</p>
              </div>
              {aggregateLoading && <span className="text-sm font-medium text-secondary">Loading report data…</span>}
            </div>
            {aggregateLoading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, index) => <div key={index} className="h-24 animate-pulse rounded-xl bg-slate-100" />)}
              </div>
            ) : !reportUsers.length ? (
              <div className="rounded-xl border border-dashed border-gray-200 px-4 py-10 text-center text-sm text-secondary">No report data is available for the selected filters.</div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {[
                  { label: "Employees", value: combinedMetrics.totalEmployees },
                  { label: "Attendance Check-ins", value: combinedMetrics.totalAttendance },
                  { label: "Present Days", value: combinedMetrics.presentDays },
                  { label: "Absent Days", value: combinedMetrics.absentDays },
                  { label: "Leave Days", value: combinedMetrics.leaveDays },
                  { label: "Tasks Assigned", value: combinedMetrics.totalTasks },
                  { label: "Tasks Completed", value: combinedMetrics.completedTasks },
                  { label: "Delayed Tasks", value: combinedMetrics.delayedTasks },
                  { label: "Project Assignments", value: combinedMetrics.totalProjects },
                  { label: "Attendance Rate", value: `${combinedMetrics.attendanceRate}%` },
                  { label: "Task Completion Rate", value: `${combinedMetrics.completionRate}%` },
                  ...(combinedMetrics.workActivityEntries ? [
                    { label: "Work Activities", value: combinedMetrics.workActivityEntries },
                    { label: "Activities Completed", value: combinedMetrics.completedWorkActivities },
                  ] : []),
                ].map((metric) => (
                  <div key={metric.label} className="rounded-xl border border-gray-200 bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-secondary">{metric.label}</p>
                    <p className="mt-2 text-2xl font-bold text-primary">{metric.value}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

export default ReportsPage;
