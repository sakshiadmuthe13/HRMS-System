import React, { useCallback, useEffect, useState } from "react";
import { clearCurrentDashboardFilter } from "../utils/dashboardNavigation";
import { motion as Motion } from "framer-motion";
import {
  Search,
  Users,
  Phone,
  Mail,
  MapPin,
  Briefcase,
  Filter,
  ArrowRight,
  Shield,
  Calendar,
  UserPlus
} from "lucide-react";
import ProfileAvatar from "./ProfileAvatar";
import AdminSelect, { AdminModuleScope } from "./AdminSelect";
import { hrSystemRoleLabel } from "../utils/hrSystemRoleLabel";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const roleBadgeStyle = (role) => {
  switch (role) {
    case "admin":
      return "bg-violet-50 text-violet-600 border-violet-200";
    case "leader":
      return "bg-blue-50 text-blue-600 border-blue-200";
    case "hr":
      return "bg-rose-50 text-rose-600 border-rose-200";
    default:
      return "bg-green-50 text-green-600 border-green-200";
  }
};

const formatDateDMY = (date) => {
  if (!date) return "";
  const d = new Date(date);
  if (isNaN(d)) return "";
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const SharedContactEmployee = ({
  role = "employee",
  title = "Contact Employee",
  hideSubtitle = false,
  professional = false,
  initialFilters = {},
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [departmentFilter, setDepartmentFilter] = useState(initialFilters.department || "");
  const [positionFilter, setPositionFilter] = useState(initialFilters.position || "");
  const [roleFilter, setRoleFilter] = useState(initialFilters.role || "");
  const [statusFilter, setStatusFilter] = useState(initialFilters.status || "");
  const showDirectoryFilters = role === "leader";

  const fetchDirectory = useCallback(async (query = "") => {
    setError("");
    setLoading(true);
    setSearched(true);
    try {
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      const url = `${API_BASE}/${role}/contact${query ? `?query=${encodeURIComponent(query)}` : ""}`;
      const response = await fetch(url, {
        headers: {
          Authorization: token ? `Bearer ${token}` : undefined,
        },
        credentials: "include",
      });
      if (!response.ok) throw new Error("Employee directory is currently inaccessible.");
      const data = await response.json();
      setResults(data || []);
    } catch (err) {
      setError(err.message);
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    fetchDirectory("");
  }, [fetchDirectory]);

  useEffect(() => {
    setDepartmentFilter(initialFilters.department || "");
    setPositionFilter(initialFilters.position || "");
    setRoleFilter(initialFilters.role || "");
    setStatusFilter(initialFilters.status || "");
  }, [initialFilters.department, initialFilters.position, initialFilters.role, initialFilters.status]);

  const handleSubmit = async (event) => {
    if (event) event.preventDefault();
    fetchDirectory(searchTerm.trim());
  };

  const employeeResults = results.filter(
    (employee) => employee.role !== "admin" && employee.role !== "manager"
  );
  const departmentOptions = [...new Set(employeeResults.map((employee) => employee.department).filter(Boolean))].sort();
  const positionOptions = [...new Set(employeeResults.map((employee) => employee.position).filter(Boolean))].sort();
  const roleOptions = [...new Map(employeeResults.filter((employee) => employee.role).map((employee) => [
    employee.role,
    hrSystemRoleLabel(employee),
  ]))].sort((first, second) => first[1].localeCompare(second[1]));
  const directoryResults = employeeResults.filter((employee) =>
    (!departmentFilter || employee.department === departmentFilter) &&
    (!positionFilter || employee.position === positionFilter) &&
    (!roleFilter || employee.role === roleFilter) &&
    (!statusFilter || (statusFilter === "active" ? employee.isActive !== false : employee.isActive === false))
  );
  const hasDirectoryFilters = Boolean(departmentFilter || positionFilter || roleFilter || statusFilter);
  const clearDirectoryFilters = () => {
    setDepartmentFilter("");
    setPositionFilter("");
    setRoleFilter("");
    setStatusFilter("");
    clearCurrentDashboardFilter();
  };

  const roleLabels = {
    admin: "Admin Access — All Roles",
    leader: "Leader Access — Team & Org",
    hr: "HR Access — Organization Wide",
    employee: "Employee Access — Directory"
  };

  return (
    <div className={`animate-fadeIn mx-auto w-full max-w-7xl pb-10 ${professional ? "space-y-6" : "space-y-10"}`}>
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center">
          {!professional && (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Users size={28} />
            </div>
          )}
          <div>
            <h2 className={`${professional ? "text-2xl sm:text-3xl text-black" : "text-3xl text-primary"} font-black tracking-tight`}>
              {title}
            </h2>
            {!hideSubtitle && (
              <p className="text-xs font-bold text-secondary/60 uppercase tracking-widest mt-1">
                Search & Contact Personnel
              </p>
            )}
          </div>
        </div>
        {!professional && (
          <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-primary/10 bg-primary/5 px-3 py-2">
            <Shield size={14} className="text-primary" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
              {roleLabels[role] || "Directory Access"}
            </span>
          </div>
        )}
      </div>

      {/* Search Form */}
      <div className={`${professional ? "rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5" : "rounded-[3rem] border border-gray-200 bg-white p-10 shadow-2xl"}`}>
        {role !== "leader" && (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary/50"
                size={18}
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by Name, Email, Phone, or Department..."
                className={`${professional ? "h-12 rounded-xl bg-gray-50 pl-11 pr-4 text-sm" : "rounded-[2rem] bg-gray-50 p-6 pl-16 text-sm shadow-inner"} w-full border border-gray-200 font-semibold text-primary outline-none transition-all placeholder:text-secondary/40 focus:border-primary focus:ring-4 focus:ring-primary/10`}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className={`${professional ? "h-12 rounded-xl px-6 text-xs" : "min-w-[200px] rounded-[2rem] px-12 py-6 text-[10px] shadow-xl shadow-primary/20"} flex items-center justify-center gap-2 bg-primary font-bold text-white transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60`}
            >
              {loading ? (
                "Searching..."
              ) : (
                <>
                  <ArrowRight size={16} /> Search
                </>
              )}
            </button>
          </form>
        )}
        {error && (
          <p className="mt-3 text-xs font-semibold text-red-600">
            {error}
          </p>
        )}
        {showDirectoryFilters && (
          <div className={role === "leader" ? "" : "mt-4"}>
            <AdminModuleScope>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <label className="block min-w-0">
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-secondary">Department</span>
                  <AdminSelect value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} aria-label="Filter by department" className="w-full">
                    <option value="">All Departments</option>
                    {departmentOptions.map((department) => <option key={department} value={department}>{department}</option>)}
                  </AdminSelect>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-secondary">Position</span>
                  <AdminSelect value={positionFilter} onChange={(event) => setPositionFilter(event.target.value)} aria-label="Filter by position" className="w-full">
                    <option value="">All Positions</option>
                    {positionOptions.map((position) => <option key={position} value={position}>{position}</option>)}
                  </AdminSelect>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-secondary">User Role</span>
                  <AdminSelect value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} aria-label="Filter by user role" className="w-full">
                    <option value="">All User Roles</option>
                    {roleOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </AdminSelect>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-secondary">Employment Status</span>
                  <AdminSelect value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by employment status" className="w-full">
                    <option value="">All Employment Statuses</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </AdminSelect>
                </label>
              </div>
            </AdminModuleScope>
          </div>
        )}
      </div>

      {/* Results Table */}
      <div className={`${professional ? "rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5" : "rounded-[3rem] border border-gray-200 bg-white p-10 shadow-2xl"} overflow-hidden`}>
        <div className="flex flex-col gap-3 border-b border-gray-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="flex items-center gap-2 text-lg font-black text-primary">
            <Briefcase size={18} className="text-primary" />
            Personnel Directory
          </h3>
          <div className="flex w-fit items-center gap-2 rounded-full border border-gray-100 bg-gray-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-secondary">
            <Filter size={12} />
            {searched ? `${directoryResults.length} Employees` : "Search above"}
          </div>
        </div>

        {hasDirectoryFilters && !showDirectoryFilters && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-primary/15 bg-primary/5 px-4 py-2 text-xs font-semibold text-primary">
            <span>Filters applied</span>
            <button type="button" onClick={clearDirectoryFilters} className="font-bold hover:underline">
              Clear filters
            </button>
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className={`w-full text-left ${professional ? "min-w-[900px]" : ""}`}>
            <thead>
              <tr className="bg-gray-50">
                <th className={`${professional ? "px-4 py-3" : "p-6"} text-[10px] font-bold uppercase tracking-wider text-secondary`}>
                  Employee Identity
                </th>
                <th className={`${professional ? "px-4 py-3" : "p-6"} hidden text-[10px] font-bold uppercase tracking-wider text-secondary md:table-cell`}>
                  Contact Information
                </th>
                <th className={`${professional ? "px-4 py-3" : "p-6"} hidden text-[10px] font-bold uppercase tracking-wider text-secondary lg:table-cell`}>
                  Location & Tenure
                </th>
                <th className={`${professional ? "px-4 py-3" : "p-6"} text-center text-[10px] font-bold uppercase tracking-wider text-secondary`}>
                  Status / Role
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                [1, 2, 3].map((i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan="4" className="p-5">
                      <div className="h-12 bg-gray-100 rounded-2xl" />
                    </td>
                  </tr>
                ))
              ) : !searched ? (
                <tr>
                  <td
                    colSpan="4"
                    className="p-20 text-center text-secondary/10 font-black italic text-lg uppercase tracking-widest"
                  >
                    Enter a name, email, or phone to search
                  </td>
                </tr>
              ) : directoryResults.length === 0 ? (
                <tr>
                  <td
                    colSpan="4"
                    className="p-20 text-center text-secondary/10 font-black italic text-lg uppercase tracking-widest"
                  >
                    No employees found
                  </td>
                </tr>
              ) : (
                directoryResults.map((employee, i) => (
                  <Motion.tr
                    key={employee._id}
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className="group transition-colors hover:bg-primary/[0.03]"
                  >
                    <td className={`${professional ? "px-4 py-4" : "p-6"}`}>
                      <div className="flex items-center gap-3">
                        <ProfileAvatar user={employee} className={`${professional ? "h-10 w-10" : "h-12 w-12"} text-sm`} />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-primary">
                            {employee.name || "Anonymous"}
                          </div>
                          <div className="truncate text-xs font-medium text-secondary">
                            {employee.position || "Employee"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className={`${professional ? "px-4 py-4" : "p-6"} hidden md:table-cell`}>
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-medium text-primary/80">
                          <Mail size={13} className="text-secondary/50" />
                          {employee.email || "—"}
                        </div>
                        <div className="flex items-center gap-2 text-xs font-medium text-secondary">
                          <Phone size={13} className="text-secondary/50" />
                          {employee.phone || "—"}
                        </div>
                      </div>
                    </td>
                    <td className={`${professional ? "px-4 py-4" : "p-6"} hidden lg:table-cell`}>
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-medium text-secondary">
                          <MapPin size={13} className="text-secondary/50" />
                          {employee.address || "Office"}
                        </div>
                        <div className="mt-1 flex flex-col gap-1">
                          {employee.dateOfBirth && (
                            <div className="flex items-center gap-1 text-[11px] font-medium text-secondary">
                              <Calendar size={10} /> Born: {formatDateDMY(employee.dateOfBirth)}
                            </div>
                          )}
                          <div className="flex items-center gap-1 text-[11px] font-medium text-primary/70">
                            <UserPlus size={10} /> Joined: {employee.dateOfJoining ? formatDateDMY(employee.dateOfJoining) : "TBD"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className={`${professional ? "px-4 py-4" : "p-6"} text-center`}>
                      {(role === "admin" || role === "hr") && employee.role ? (
                        <span
                          className={`inline-block rounded-full border px-3 py-1 text-[10px] font-bold ${roleBadgeStyle(
                            employee.role
                          )}`}
                        >
                          {role === "hr" ? hrSystemRoleLabel(employee) : employee.role}
                        </span>
                      ) : (
                        <span className="inline-block rounded-full border border-green-200 bg-green-50 px-3 py-1 text-[10px] font-bold text-green-700">
                          Active
                        </span>
                      )}
                    </td>
                  </Motion.tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default SharedContactEmployee;
