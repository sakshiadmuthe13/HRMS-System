import React, { useEffect, useMemo, useState } from "react";
import { clearCurrentDashboardFilter } from "../../utils/dashboardNavigation";
import { CheckCircle2, Clock, Search, XCircle } from "lucide-react";
import AdminSelect from "../../components/AdminSelect";
import { LEAVE_TYPES } from "../../utils/leaveTypes";
import { hrSystemRoleLabel } from "../../utils/hrSystemRoleLabel";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";
const STATUSES = ["Pending", "Approved", "Rejected"];
const DEFAULT_DEPARTMENTS = ["Technical", "Sales", "HR"];

const fetchJson = async (path, opts = {}) => {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers || {}),
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || response.statusText || "Request failed");
  }
  return response.json();
};

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-GB");
};

const getDuration = (leave) => {
  if (Number.isFinite(leave.totalDays)) return leave.totalDays;
  if (leave.halfDay) return 0.5;
  const from = new Date(leave.fromDate);
  const to = new Date(leave.toDate);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) return "—";
  return Math.floor((to - from) / (1000 * 60 * 60 * 24)) + 1;
};

const HRManageLeavesPage = ({ initialStatus = "" }) => {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [leaveTypeFilter, setLeaveTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [action, setAction] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadLeaves = async (showLoading = false) => {
    try {
      setLoading(true);
      setError("");
      const result = await fetchJson("/hr/manage/leaves");
      setLeaves(Array.isArray(result) ? result : []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeaves();
  }, []);

  useEffect(() => {
    setStatusFilter(initialStatus || "");
  }, [initialStatus]);

  const employees = useMemo(() => {
    const uniqueEmployees = new Map();
    leaves.forEach(({ user }) => {
      if (user?._id) uniqueEmployees.set(user._id, user.name || "Unknown employee");
    });
    return [...uniqueEmployees.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [leaves]);

  const departments = useMemo(
    () => [...new Set([...DEFAULT_DEPARTMENTS, ...leaves.map(({ user }) => user?.department).filter(Boolean)])].sort(),
    [leaves],
  );

  const filteredLeaves = useMemo(() => {
    const query = search.trim().toLowerCase();
    return leaves.filter((leave) => {
      const employee = leave.user || {};
      const matchesSearch = !query || [
        employee.name,
        hrSystemRoleLabel(employee),
        employee.position,
        employee.department,
        leave.leaveType,
        leave.reason,
        leave.approvalRemarks,
      ].some((value) => String(value || "").toLowerCase().includes(query));

      return matchesSearch
        && (!employeeFilter || employee._id === employeeFilter)
        && (!departmentFilter || employee.department === departmentFilter)
        && (!leaveTypeFilter || (leave.leaveType || "Other") === leaveTypeFilter)
        && (!statusFilter || leave.status === statusFilter);
    });
  }, [leaves, search, employeeFilter, departmentFilter, leaveTypeFilter, statusFilter]);

  const submitAction = async () => {
    if (!action) return;
    try {
      setSaving(true);
      setError("");
      await fetchJson(`/hr/manage/leave/${action.leave._id}/status`, {
        method: "PUT",
        body: JSON.stringify({ status: action.status, remarks: action.remarks }),
      });
      setAction(null);
      await loadLeaves();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const statusStyles = {
    Pending: "bg-amber-50 text-amber-700 border-amber-200",
    Approved: "bg-green-50 text-green-700 border-green-200",
    Rejected: "bg-red-50 text-red-600 border-red-200",
  };

  return (
    <section className="space-y-6">
      <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-sm md:p-7">
        <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="text-2xl font-black tracking-tight text-primary">Employee Leave Management</h3>
            <p className="mt-1 text-sm font-medium text-secondary">Review employee requests and their complete history.</p>
          </div>
          <span className="text-xs font-black uppercase tracking-widest text-secondary">
            {filteredLeaves.length} applications
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <label className="relative sm:col-span-2 xl:col-span-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary/50" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search applications"
              aria-label="Search leave applications"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-9 pr-3 text-sm font-semibold text-primary outline-none focus:border-primary"
            />
          </label>
          <AdminSelect
            value={employeeFilter}
            onChange={(event) => setEmployeeFilter(event.target.value)}
            aria-label="Filter by employee"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-semibold text-primary outline-none focus:border-primary"
          >
            <option value="">All employees</option>
            {employees.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </AdminSelect>
          <AdminSelect
            value={departmentFilter}
            onChange={(event) => setDepartmentFilter(event.target.value)}
            aria-label="Filter by department"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-semibold text-primary outline-none focus:border-primary"
          >
            <option value="">All departments</option>
            {departments.map((department) => <option key={department} value={department}>{department}</option>)}
          </AdminSelect>
          <AdminSelect
            value={leaveTypeFilter}
            onChange={(event) => setLeaveTypeFilter(event.target.value)}
            aria-label="Filter by leave type"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-semibold text-primary outline-none focus:border-primary"
          >
            <option value="">All leave types</option>
            {LEAVE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
          </AdminSelect>
          <AdminSelect
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter by status"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-semibold text-primary outline-none focus:border-primary"
          >
            <option value="">All statuses</option>
            {STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
          </AdminSelect>
        </div>
        {statusFilter && (
          <div className="mt-3 flex justify-end">
            <button type="button" onClick={() => { setStatusFilter(""); clearCurrentDashboardFilter(); }} className="text-xs font-bold text-primary hover:underline">
              Clear filter
            </button>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-5 py-3 text-sm font-semibold text-red-600">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left">
            <thead className="bg-gray-50">
              <tr>
                {["Employee", "Department", "Leave Type", "Dates", "Duration", "Reason", "Status / Remarks", "Decision"].map((heading) => (
                  <th key={heading} className="px-4 py-4 text-[10px] font-black uppercase tracking-widest text-secondary">{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan="8" className="px-4 py-12 text-center text-sm font-semibold text-secondary">Loading leave applications...</td></tr>
              ) : filteredLeaves.length === 0 ? (
                <tr><td colSpan="8" className="px-4 py-12 text-center text-sm font-semibold text-secondary">No matching leave applications found.</td></tr>
              ) : filteredLeaves.map((leave) => (
                <tr key={leave._id} className="align-top hover:bg-gray-50/70">
                  <td className="px-4 py-4">
                    <div className="font-bold text-primary">{leave.user?.name || "Unknown employee"}</div>
                    <div className="mt-1 text-xs text-secondary">{hrSystemRoleLabel(leave.user, "Employee")}</div>
                  </td>
                  <td className="px-4 py-4 text-sm font-semibold text-secondary">{leave.user?.department || "—"}</td>
                  <td className="px-4 py-4 text-sm font-bold text-primary">{leave.leaveType || "Other"}</td>
                  <td className="px-4 py-4 text-xs font-semibold text-secondary">
                    <div>{formatDate(leave.fromDate)}</div>
                    <div className="mt-1">to {formatDate(leave.toDate)}</div>
                  </td>
                  <td className="px-4 py-4 text-sm font-black text-primary">
                    {getDuration(leave)} {leave.halfDay ? "(Half day)" : "days"}
                  </td>
                  <td className="max-w-[220px] px-4 py-4 text-sm text-secondary">{leave.reason || "—"}</td>
                  <td className="max-w-[220px] px-4 py-4">
                    <span className={`inline-flex rounded-lg border px-2.5 py-1 text-[10px] font-black uppercase ${statusStyles[leave.status] || "border-gray-200 bg-gray-50 text-gray-600"}`}>
                      {leave.status}
                    </span>
                    {leave.approvalRemarks && <p className="mt-2 text-xs text-secondary">{leave.approvalRemarks}</p>}
                  </td>
                  <td className="px-4 py-4">
                    {leave.status === "Pending" ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAction({ leave, status: "Approved", remarks: "" })}
                          className="rounded-xl bg-green-50 p-2.5 text-green-700 transition hover:bg-green-600 hover:text-white"
                          aria-label={`Approve leave for ${leave.user?.name || "employee"}`}
                          title="Approve"
                        >
                          <CheckCircle2 size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setAction({ leave, status: "Rejected", remarks: "" })}
                          className="rounded-xl bg-red-50 p-2.5 text-red-600 transition hover:bg-red-600 hover:text-white"
                          aria-label={`Reject leave for ${leave.user?.name || "employee"}`}
                          title="Reject"
                        >
                          <XCircle size={18} />
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-secondary/50">Reviewed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {action && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-primary/30 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="leave-action-title" className="w-full max-w-lg rounded-3xl border border-gray-200 bg-white p-6 shadow-2xl md:p-8">
            <div className="mb-5 flex items-center gap-3">
              <div className={`rounded-xl p-3 ${action.status === "Approved" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
                {action.status === "Approved" ? <CheckCircle2 size={20} /> : <Clock size={20} />}
              </div>
              <div>
                <h3 id="leave-action-title" className="text-xl font-black text-primary">
                  {action.status === "Approved" ? "Approve leave request" : "Reject leave request"}
                </h3>
                <p className="mt-1 text-sm text-secondary">{action.leave.user?.name || "Employee"} · {action.leave.leaveType || "Other"}</p>
              </div>
            </div>
            <label htmlFor="leave-remarks" className="mb-2 block text-xs font-black uppercase tracking-widest text-secondary">
              {action.status === "Approved" ? "Approval remarks" : "Rejection remarks"}
            </label>
            <textarea
              id="leave-remarks"
              value={action.remarks}
              onChange={(event) => setAction((current) => ({ ...current, remarks: event.target.value }))}
              rows={4}
              maxLength={1000}
              placeholder="Add a note for the employee (optional)"
              className="w-full resize-y rounded-2xl border border-gray-200 bg-gray-50 p-4 text-sm text-primary outline-none focus:border-primary"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setAction(null)} disabled={saving} className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-bold text-secondary hover:bg-gray-50 disabled:opacity-50">
                Cancel
              </button>
              <button type="button" onClick={submitAction} disabled={saving} className={`rounded-xl px-5 py-3 text-sm font-black text-white disabled:opacity-50 ${action.status === "Approved" ? "bg-green-600 hover:bg-green-700" : "bg-red-600 hover:bg-red-700"}`}>
                {saving ? "Saving..." : action.status === "Approved" ? "Approve" : "Reject"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default HRManageLeavesPage;
