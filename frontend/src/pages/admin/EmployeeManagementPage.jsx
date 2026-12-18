import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { clearCurrentDashboardFilter } from "../../utils/dashboardNavigation";
import { Search, UserPlus, Eye, Edit2, Trash2, X, AlertTriangle, ChevronDown, UserRound, ShieldCheck, Wallet, Landmark, BriefcaseBusiness, Network } from "lucide-react";
import DatePicker from "../../components/DatePicker";
import ProfileAvatar from "../../components/ProfileAvatar";
import UserViewModal from "../../components/UserViewModal";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const DEPARTMENT_POSITIONS = {
  Technical: [
    "Frontend Developer",
    "Backend Developer",
    "Full Stack Developer Intern",
    "Frontend Developer Intern",
    "UI-UX Developer Intern",
    "AI-Developer Intern",
    "SDE1",
    "SDE2",
    "UI-UX Developer",
  ],
  Sales: ["BA", "Sales Executive"],
  HR: ["HR"],
};

const SYSTEM_ROLES = [
  { value: "admin", label: "Admin" },
  { value: "manager", label: "Manager" },
  { value: "hr", label: "HR" },
  { value: "leader", label: "Leader" },
  { value: "employee", label: "Employee" },
];

const ADMIN_SYSTEM_ROLES = [
  { value: "manager", label: "Manager" },
  { value: "team_lead", label: "Team Lead" },
  { value: "tech_lead", label: "Tech Lead" },
  { value: "hr", label: "HR" },
  { value: "employee", label: "Employee" },
];

const USER_ROLE_FILTERS = [
  { value: "employee", label: "Employee" },
  { value: "leader", label: "Leader" },
  { value: "hr", label: "HR" },
  { value: "manager", label: "Manager" },
];

const ADMIN_USER_ROLE_FILTERS = [
  { value: "manager", label: "Manager" },
  { value: "team_lead", label: "Team Lead" },
  { value: "tech_lead", label: "Tech Lead" },
  { value: "hr", label: "HR" },
  { value: "employee", label: "Employee" },
];

const ROLE_POSITIONS = { admin: "Admin", manager: "Manager", hr: "HR" };
const POSITIONS_WITHOUT_TECHNICAL_REPORTING = new Set(["Team Lead", "Tech Lead", "BA", "HR"]);
const REPORTING_ROLES = new Set(["admin", "manager", "hr", "leader", "team_lead", "tech_lead"]);

const getAuthorityDesignation = (user) => {
  if (user?.role === "team_lead") return "Team Lead";
  if (user?.role === "tech_lead") return "Tech Lead";
  if (user?.role === "admin") return "Admin";
  if (user?.role === "manager") return "Manager";
  return user?.position || "";
};

const getAdminReportingRules = ({ department, position, role }) => {
  if (role === "team_lead" || ["BA", "HR"].includes(position)) {
    return {
      reportingManager: ["Manager"],
      administrativeReporting: ["Admin"],
      technicalReporting: null,
    };
  }
  if (role === "tech_lead" || position === "Tech Lead") {
    return {
      reportingManager: ["Team Lead"],
      administrativeReporting: ["Manager"],
      technicalReporting: ["Team Lead"],
    };
  }
  if (position === "Sales Executive") {
    return {
      reportingManager: ["BA"],
      administrativeReporting: ["Manager"],
      technicalReporting: ["BA"],
    };
  }
  if (department === "Technical" && position) {
    return {
      reportingManager: ["Team Lead", "BA"],
      administrativeReporting: ["Manager"],
      technicalReporting: ["Tech Lead"],
    };
  }
  return null;
};

const emptyForm = {
  department: "",
  position: "",
  name: "",
  email: "",
  password: "",
  phone: "",
  address: "",
  role: "employee",
  panNumber: "",
  aadhaarNumber: "",
  pfNumber: "",
  uanNumber: "",
  dateOfBirth: "",
  dateOfJoining: "",
  salaryPaymentStatus: "Unpaid",
  salary: "",
  bankAccount: "",
  bankIFSC: "",
  leaveAllowance: "12",
  pfEnabled: false,
  isActive: true,
  reportingManager: "",
  administrativeReporting: "",
  technicalReporting: "",
  projectReporting: "",
};

const inputClass =
  "h-10 w-full rounded-xl border border-border bg-white px-3.5 text-sm font-medium text-text outline-none transition placeholder:text-text-secondary/70 focus:border-primary focus:ring-2 focus:ring-primary/10";
const textareaClass = inputClass.replace("h-10", "min-h-[88px] resize-y py-2.5");
const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-secondary";

const SECTION_ICONS = {
  "Basic Information": UserRound,
  "Personal & Government Information": ShieldCheck,
  "Personal Information": ShieldCheck,
  "Salary Information": Wallet,
  "Banking Information": Landmark,
  "Employment Information": BriefcaseBusiness,
  "Reporting Structure": Network,
};

const Section = ({ title, children }) => {
  const Icon = SECTION_ICONS[title] || UserRound;

  return (
    <section className="rounded-2xl border border-border bg-white p-5 shadow-sm shadow-slate-900/[0.025] sm:p-6">
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon size={18} strokeWidth={2} aria-hidden="true" />
        </span>
        <h4 className="text-base font-bold tracking-tight text-text sm:text-lg">{title}</h4>
      </div>
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
};

const Field = ({ label, children, className = "" }) => (
  <label className={`block min-w-0 ${className}`}>
    <span className={labelClass}>{label}</span>
    {children}
  </label>
);

const FilterDropdown = ({ value, onChange, options, label, required = false, disabled = false, className = "" }) => {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const listId = useId();
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const selectedOption = options[selectedIndex] || options[0];

  useEffect(() => {
    if (!open) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  const selectOption = (option) => {
    if (disabled) return;
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const startingIndex = open ? activeIndex : selectedIndex;
      setActiveIndex((startingIndex + direction + options.length) % options.length);
      setOpen(true);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActiveIndex(event.key === "Home" ? 0 : options.length - 1);
      setOpen(true);
      return;
    }
    if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        setOpen(false);
      }
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) {
        setActiveIndex(selectedIndex);
        setOpen(true);
      } else if (options[activeIndex]) {
        selectOption(options[activeIndex]);
      }
    }
  };

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-option-${activeIndex}` : undefined}
        aria-required={required || undefined}
        disabled={disabled}
        onClick={() => {
          if (!open) setActiveIndex(selectedIndex);
          setOpen((current) => !current);
        }}
        onKeyDown={handleKeyDown}
        className={`flex h-10 w-full items-center justify-between gap-3 rounded-[11px] border border-border bg-white px-3 text-left text-sm font-medium text-text outline-none transition hover:border-primary/40 focus:border-primary focus:ring-2 focus:ring-primary/10 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-text-secondary ${open ? "relative z-50" : ""}`}
      >
        <span className="truncate">{selectedOption?.label}</span>
        <ChevronDown size={16} className={`shrink-0 text-primary transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
      </button>
      {required && (
        <select
          required
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onInvalid={(event) => {
            event.preventDefault();
            triggerRef.current?.focus();
            setActiveIndex(selectedIndex);
            setOpen(true);
          }}
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 h-px w-px opacity-0"
        >
          {options.map((option) => (
            <option key={`${option.value}-${option.label}`} value={option.value}>{option.label}</option>
          ))}
        </select>
      )}
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 top-full z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-border bg-white p-1.5 shadow-lg shadow-slate-900/10"
        >
          {options.map((option, index) => {
            const selected = option.value === value;
            const active = index === activeIndex;
            return (
              <button
                id={`${listId}-option-${index}`}
                key={`${option.value}-${option.label}`}
                type="button"
                role="option"
                aria-selected={selected}
                tabIndex={-1}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectOption(option)}
                className={`flex min-h-9 w-full items-center rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  selected
                    ? "bg-primary/10 font-semibold text-primary"
                    : active
                    ? "bg-primary/5 text-primary"
                    : "text-text hover:bg-primary/5 hover:text-primary"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const fetchJson = async (path, options = {}) => {
  const token = (() => {
    try {
      return localStorage.getItem("token") || sessionStorage.getItem("token");
    } catch {
      return null;
    }
  })();
  const headers = { ...(options.headers || {}) };
  if (token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...options,
    headers,
  });
  if (!response.ok) {
    let responseBody = await response.text();
    try {
      responseBody = JSON.parse(responseBody);
    } catch {
      // Keep the response text when it is not JSON.
    }
    throw new Error(responseBody?.message || response.statusText || "Request failed");
  }
  const responseText = await response.text();
  return responseText ? JSON.parse(responseText) : null;
};

const formatDateDMY = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
};

const roleLabel = (role) => {
  if (["team_lead", "tech_lead"].includes(role)) {
    return role === "team_lead" ? "Team Lead" : "Tech Lead";
  }
  return SYSTEM_ROLES.find((item) => item.value === role)?.label || role || "Employee";
};

const adminRoleFilterMatches = (user, filter) => {
  if (filter === "team_lead") return user.role === "team_lead";
  if (filter === "tech_lead") return user.role === "tech_lead";
  return user.role === filter;
};

const adminRoleOptionValue = (user) => {
  if (["team_lead", "tech_lead"].includes(user.role)) return user.role;
  return user.role;
};

const EmployeeManagementPage = ({
  apiPrefix = "/admin/management/users",
  userDetailsApiPrefix = "/admin/users",
  reportingAuthoritiesApiPrefix = "/admin/management/reporting-authorities",
  formModalWidthClass = "max-w-[55rem]",
  compactFormTopSpacing = false,
  adminRoleMode = false,
  adminPanelMode = false,
  showManagerInDirectory = false,
  initialFilters = {},
}) => {
  const [users, setUsers] = useState([]);
  const [reportingUsers, setReportingUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState(initialFilters.department || "");
  const [positionFilter, setPositionFilter] = useState(initialFilters.position || "");
  const [roleFilter, setRoleFilter] = useState(initialFilters.role || "");
  const [statusFilter, setStatusFilter] = useState(initialFilters.status || "");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [viewingUserId, setViewingUserId] = useState(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchJson(apiPrefix);
      setUsers(Array.isArray(data) ? data : []);
      if (adminPanelMode) {
        try {
          const authorities = await fetchJson(reportingAuthoritiesApiPrefix);
          setReportingUsers(Array.isArray(authorities) ? authorities : []);
        } catch {
          setReportingUsers(Array.isArray(data) ? data : []);
        }
      }
    } catch (loadError) {
      setError(loadError.message || "Failed to fetch users");
    } finally {
      setLoading(false);
    }
  }, [apiPrefix, adminPanelMode, reportingAuthoritiesApiPrefix]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    setDepartmentFilter(initialFilters.department || "");
    setPositionFilter(initialFilters.position || "");
    setRoleFilter(initialFilters.role || "");
    setStatusFilter(initialFilters.status || "");
  }, [initialFilters.department, initialFilters.position, initialFilters.role, initialFilters.status]);

  const directoryUsers = useMemo(
    () => users.filter((user) => user.role !== "admin" && (showManagerInDirectory || user.role !== "manager")),
    [users, showManagerInDirectory]
  );

  const directoryRoleFilters = useMemo(
    () => (adminRoleMode ? ADMIN_USER_ROLE_FILTERS : USER_ROLE_FILTERS).filter(
      (role) => role.value !== "admin" && (showManagerInDirectory || role.value !== "manager")
    ),
    [adminRoleMode, showManagerInDirectory]
  );

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return directoryUsers.filter((user) => {
      const matchesSearch =
        !query ||
        [user.name, user.email, user.employeeId, user.phone]
          .some((value) => String(value || "").toLowerCase().includes(query));
      const matchesDepartment = !departmentFilter || user.department === departmentFilter;
      const matchesPosition = !positionFilter || user.position === positionFilter;
      const matchesRole = !roleFilter || (adminRoleMode
        ? adminRoleFilterMatches(user, roleFilter)
        : user.role === roleFilter);
      const matchesStatus =
        !statusFilter ||
        (statusFilter === "active" ? user.isActive !== false : user.isActive === false);
      return matchesSearch && matchesDepartment && matchesPosition && matchesRole && matchesStatus;
    });
  }, [directoryUsers, search, departmentFilter, positionFilter, roleFilter, statusFilter, adminRoleMode]);

  const reportingManagers = users.filter(
    (user) => user._id !== editing && user.isActive !== false && REPORTING_ROLES.has(user.role)
  );
  const technicalAuthorities = users.filter(
    (user) =>
      user._id !== editing &&
      user.isActive !== false &&
      REPORTING_ROLES.has(user.role) &&
      user.department === "Technical"
  );

  const handleCreate = () => {
    setForm({ ...emptyForm, ...(adminPanelMode ? { role: "" } : {}) });
    setError("");
    setEditing("new");
  };

  const handleEdit = (user) => {
    setForm({
      ...emptyForm,
      ...user,
      password: "",
      dateOfBirth: formatDateDMY(user.dateOfBirth),
      dateOfJoining: formatDateDMY(user.dateOfJoining),
      salary: user.salary ?? "",
      salaryPaymentStatus: user.salaryPaymentStatus || (user.salary != null ? "Paid" : "Unpaid"),
      pfEnabled: Boolean(user.pfEnabled),
      leaveAllowance: user.leaveAllowance ?? 12,
      isActive: user.isActive !== false,
      reportingManager: user.reportingManager?._id || user.reportingManager || "",
      administrativeReporting: user.administrativeReporting?._id || user.administrativeReporting || "",
      technicalReporting: user.technicalReporting?._id || user.technicalReporting || "",
      projectReporting: user.projectReporting?._id || user.projectReporting || "",
    });
    setError("");
    setEditing(user._id);
  };

  const handleDepartmentChange = (department) => {
    setForm((current) => ({
      ...current,
      department,
      position: ROLE_POSITIONS[current.role]
        || (DEPARTMENT_POSITIONS[department]?.includes(current.position) ? current.position : ""),
      ...(adminPanelMode ? { reportingManager: "", administrativeReporting: "", technicalReporting: "" } : {}),
    }));
  };

  const handlePositionChange = (position) => {
    setForm((current) => ({
      ...current,
      position,
      technicalReporting: POSITIONS_WITHOUT_TECHNICAL_REPORTING.has(position)
        ? ""
        : current.technicalReporting,
      ...(adminPanelMode ? { reportingManager: "", administrativeReporting: "", technicalReporting: "" } : {}),
    }));
  };

  const handleRoleChange = (role) => {
    setForm((current) => {
      if (adminRoleMode && ["team_lead", "tech_lead"].includes(role)) {
        return {
          ...current,
          role,
          ...(adminPanelMode ? { reportingManager: "", administrativeReporting: "", technicalReporting: "" } : {}),
        };
      }
      if (role === "manager" || role === "hr") {
        return {
          ...current,
          role,
          department: "",
          position: ROLE_POSITIONS[role],
          ...(adminPanelMode ? { reportingManager: "", administrativeReporting: "", technicalReporting: "" } : {}),
        };
      }
      const position = ROLE_POSITIONS[role] ? ROLE_POSITIONS[role] : current.position;
      return {
        ...current,
        role,
        position,
        ...(adminPanelMode ? { reportingManager: "", administrativeReporting: "", technicalReporting: "" } : {}),
      };
    });
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setError("");
    if (adminPanelMode && !form.role) {
      setError("Select a system role");
      return;
    }
    if (editing === "new" && !form.password.trim()) {
      setError("Password is required for a new user");
      return;
    }
    if (form.salaryPaymentStatus === "Paid" && form.salary === "") {
      setError("Enter Salary when payment status is Paid");
      return;
    }

    const payload = {
      ...form,
      leaveAllowance: Number(form.leaveAllowance),
      salary: form.salaryPaymentStatus === "Paid" ? Number(form.salary) : undefined,
      administrativeReporting: form.administrativeReporting || null,
      technicalReporting: form.technicalReporting || null,
      dateOfBirth: form.dateOfBirth || null,
      dateOfJoining: form.dateOfJoining || null,
    };
    if (!payload.password && editing !== "new") delete payload.password;
    if (payload.salaryPaymentStatus === "Unpaid") delete payload.salary;

    setSaving(true);
    try {
      if (editing === "new") {
        await fetchJson(apiPrefix, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } else {
        await fetchJson(`${apiPrefix}/${editing}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      setEditing(null);
      await loadUsers();
    } catch (saveError) {
      setError(saveError.message || "Failed to save user");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setError("");
    try {
      await fetchJson(`${apiPrefix}/${deleteTarget._id}`, { method: "DELETE" });
      setDeleteTarget(null);
      await loadUsers();
    } catch (deleteError) {
      setError(deleteError.message || "Failed to delete user");
      setDeleteTarget(null);
    }
  };

  const availablePositions = ROLE_POSITIONS[form.role]
    ? [ROLE_POSITIONS[form.role]]
    : form.department
    ? DEPARTMENT_POSITIONS[form.department]
    : [];
  const showTechnicalReporting =
    !POSITIONS_WITHOUT_TECHNICAL_REPORTING.has(form.position);
  const adminReportingRules = getAdminReportingRules(form);
  const adminReportingFieldOrder = form.position === "Sales Executive"
    ? ["reportingManager", "technicalReporting", "administrativeReporting"]
    : ["reportingManager", "administrativeReporting", "technicalReporting"];
  const reportingFieldLabels = {
    reportingManager: "Reporting Manager",
    administrativeReporting: "Administrative Reporting",
    technicalReporting: "Technical Reporting",
  };
  const getReportingOptions = (field) => {
    const allowedPositions = adminPanelMode ? adminReportingRules?.[field] : null;
    const eligibleUsers = (adminPanelMode ? reportingUsers : users).filter((user) => {
      if (user._id === editing || user.isActive === false) return false;
      if (adminPanelMode && allowedPositions) {
        const designation = getAuthorityDesignation(user);
        return allowedPositions.includes(designation) && (designation !== "Admin" || user.role === "admin");
      }
      if (!REPORTING_ROLES.has(user.role)) return false;
      return field !== "technicalReporting" || user.department === "Technical";
    });
    const noEligibleMessage = adminPanelMode && allowedPositions
      ? `No active ${allowedPositions.join(" or ")} available`
      : "No eligible employees available";
    return [
      { value: "", label: eligibleUsers.length ? `Select ${field === "reportingManager" ? "Reporting Manager" : field === "technicalReporting" ? "Technical Authority" : "Administrative Authority"}` : noEligibleMessage },
      ...eligibleUsers.map((user) => ({
        value: user._id,
        label: `${user.name} — ${roleLabel(user.role)}`,
      })),
    ];
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1380px] space-y-5 animate-fadeIn bg-background text-text">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-text sm:text-3xl">Employee Management</h2>
        </div>
        <button
          type="button"
          onClick={handleCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-primary/15 transition hover:bg-secondary active:scale-[0.98]"
        >
          <UserPlus size={18} />
          Add Employee
        </button>
      </div>

      {error && !editing && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 font-semibold text-red-600">
          <AlertTriangle size={18} />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:grid-cols-2 xl:grid-cols-5">
        <label className="relative sm:col-span-2 xl:col-span-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, email, ID, mobile"
            className={`${inputClass} pl-10`}
            aria-label="Search users"
          />
        </label>
        <FilterDropdown
          value={departmentFilter}
          onChange={setDepartmentFilter}
          label="Filter by Department"
          options={[{ value: "", label: "All Departments" }, ...Object.keys(DEPARTMENT_POSITIONS).map((department) => ({ value: department, label: department }))]}
        />
        <FilterDropdown
          value={positionFilter}
          onChange={setPositionFilter}
          label="Filter by Position"
          options={[{ value: "", label: "All Positions" }, ...[...new Set(Object.values(DEPARTMENT_POSITIONS).flat())].map((position) => ({ value: position, label: position }))]}
        />
        <FilterDropdown
          value={roleFilter}
          onChange={setRoleFilter}
          label="Filter by User Role"
          options={[{ value: "", label: "All User Roles" }, ...directoryRoleFilters.map((role) => ({ value: role.value, label: role.label }))]}
        />
        <FilterDropdown
          value={statusFilter}
          onChange={setStatusFilter}
          label="Filter by Employment Status"
          options={[
            { value: "", label: "All Employment Statuses" },
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
          ]}
        />
      </div>

      {(departmentFilter || positionFilter || roleFilter || statusFilter) && (
        <div className="flex items-center justify-between rounded-xl border border-primary/15 bg-primary/5 px-4 py-2 text-xs font-semibold text-primary">
          <span>Dashboard filter applied</span>
          <button
            type="button"
            onClick={() => {
              setDepartmentFilter("");
              setPositionFilter("");
              setRoleFilter("");
              setStatusFilter("");
              clearCurrentDashboardFilter();
            }}
            className="font-bold hover:underline"
          >
            Clear filter
          </button>
        </div>
      )}

      <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
        {loading ? (
          <div className="p-12 text-center text-sm font-medium text-text-secondary">Loading employee records...</div>
        ) : filteredUsers.length ? (
          <div className="h-[calc(100dvh-250px)] min-h-[280px] max-h-[900px] max-w-full overflow-auto overscroll-contain [scrollbar-gutter:stable]">
            <table className="w-full min-w-[900px] border-separate border-spacing-0 text-left text-sm">
              <thead>
                <tr>
                  {["Employee", "Employee ID", "Department / Position", "User Role", "Mobile", "Status", "Actions"].map((heading) => (
                    <th
                      key={heading}
                      className="sticky top-0 z-20 border-b border-border px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-text-secondary"
                      style={{ backgroundColor: "var(--color-bg-app)", zIndex: 20 }}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredUsers.map((user) => (
                  <tr key={user._id} className="transition-colors hover:bg-elevated/50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <ProfileAvatar user={user} className="h-9 w-9 text-xs" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-text">{user.name}</div>
                          <div className="max-w-[220px] truncate text-xs font-medium text-primary/75">{user.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-text-secondary">{user.employeeId || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="text-sm font-semibold text-text">{user.department || "—"}</div>
                      <div className="text-xs font-medium text-text-secondary">{user.position || "—"}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex whitespace-nowrap rounded-full border border-primary/10 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">{roleLabel(user.role)}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-text-secondary">{user.phone || "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${user.isActive === false ? "bg-gray-100 text-gray-600" : "bg-emerald-50 text-emerald-700"}`}>
                        {user.isActive === false ? "Inactive" : "Active"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-start gap-1.5">
                        <button type="button" onClick={() => setViewingUserId(user._id)} title="View Details" aria-label={`View details for ${user.name}`} className="rounded-lg bg-primary/10 p-2 text-primary transition hover:bg-primary hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                          <Eye size={16} />
                        </button>
                        <button type="button" onClick={() => handleEdit(user)} title="Edit Employee" aria-label={`Edit ${user.name}`} className="rounded-lg bg-primary/10 p-2 text-primary transition hover:bg-primary hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                          <Edit2 size={16} />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(user)} title="Delete Employee" aria-label={`Delete ${user.name}`} className="rounded-lg bg-red-50 p-2 text-red-600 transition hover:bg-red-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/50">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-12 text-center text-sm font-medium text-text-secondary">
            {directoryUsers.length ? "No users match the selected search and filters." : "No users found."}
          </div>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-sm sm:p-6">
          <div role="dialog" aria-modal="true" aria-labelledby="employee-form-title" className={`employee-form-modal flex max-h-[92dvh] w-full ${formModalWidthClass} flex-col rounded-3xl border border-white/70 bg-white shadow-2xl shadow-slate-950/20`}>
            <header className={`flex shrink-0 items-start justify-between gap-4 rounded-t-3xl bg-white px-5 sm:px-8 ${compactFormTopSpacing ? "pb-2 pt-4 sm:pb-2 sm:pt-5" : "py-2 sm:py-3"}`}>
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="min-w-0">
                  <h3 id="employee-form-title" className="text-xl font-bold tracking-tight text-text sm:text-2xl">
                    {editing === "new" ? "Add Employee" : "Edit Employee"}
                  </h3>
                </div>
              </div>
              <button type="button" onClick={() => setEditing(null)} aria-label="Close form" className="shrink-0 rounded-xl p-2 text-text-secondary transition hover:bg-slate-100 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
                <X size={20} />
              </button>
            </header>

            <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
              <div className={`min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 sm:px-8 ${compactFormTopSpacing ? "pb-5 pt-3 sm:pb-6 sm:pt-4" : "pb-5 pt-1 sm:pb-6 sm:pt-2"}`}>
                {error && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-600">
                    <AlertTriangle size={18} />
                    {error}
                  </div>
                )}

                <Section title="Basic Information">
                <Field label="System Role *">
                  <FilterDropdown
                    value={adminRoleMode ? adminRoleOptionValue(form) : form.role}
                    onChange={handleRoleChange}
                    label="System Role"
                    required
                    options={adminRoleMode
                      ? [...(adminPanelMode ? [{ value: "", label: "Select Role" }] : []), ...ADMIN_SYSTEM_ROLES, ...(editing !== "new" && form.role === "admin" ? [{ value: "admin", label: "Admin" }] : [])]
                      : SYSTEM_ROLES.filter((role) => role.value !== "admin" || (editing !== "new" && form.role === "admin"))}
                  />
                </Field>
                {form.role !== "manager" && form.role !== "hr" && (
                  <>
                    <Field label="Department *">
                      <FilterDropdown
                        value={form.department}
                        onChange={handleDepartmentChange}
                        label="Department"
                        required
                        options={[
                          { value: "", label: "Select Department" },
                          ...Object.keys(DEPARTMENT_POSITIONS).map((department) => ({ value: department, label: department })),
                        ]}
                      />
                    </Field>
                    <Field label="Position *">
                      <FilterDropdown
                        value={form.position}
                        onChange={handlePositionChange}
                        label="Position"
                        required
                        disabled={!form.department}
                        options={[
                          { value: "", label: "Select Position" },
                          ...availablePositions.map((position) => ({ value: position, label: position })),
                        ]}
                      />
                    </Field>
                  </>
                )}
                <Field label="Full Name *">
                  <input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={inputClass} autoComplete="name" />
                </Field>
                <Field label="Email *">
                  <input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className={inputClass} autoComplete="email" />
                </Field>
                <Field label="Mobile Number *">
                  <input required type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className={inputClass} autoComplete="tel" />
                </Field>
                <Field label={`Password ${editing === "new" ? "*" : "(leave blank to keep current)"}`}>
                  <input required={editing === "new"} type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className={inputClass} autoComplete="new-password" />
                </Field>
                <Field label="Date of Joining">
                  <DatePicker value={form.dateOfJoining || ""} onChange={(dateOfJoining) => setForm({ ...form, dateOfJoining })} />
                </Field>
                <Field label="Address" className="sm:col-span-2 lg:col-span-3">
                  <textarea rows={3} value={form.address || ""} onChange={(event) => setForm({ ...form, address: event.target.value })} className={textareaClass} autoComplete="street-address" />
                </Field>
              </Section>

              <Section title={adminPanelMode ? "Personal Information" : "Personal & Government Information"}>
                <Field label="PAN Number">
                  <input value={form.panNumber || ""} onChange={(event) => setForm({ ...form, panNumber: event.target.value })} className={inputClass} />
                </Field>
                <Field label="Aadhaar Number">
                  <input value={form.aadhaarNumber || ""} onChange={(event) => setForm({ ...form, aadhaarNumber: event.target.value })} className={inputClass} />
                </Field>
                {!adminPanelMode && !form.pfEnabled && (
                  <>
                    <Field label="PF Number">
                      <input value={form.pfNumber || ""} onChange={(event) => setForm({ ...form, pfNumber: event.target.value })} className={inputClass} />
                    </Field>
                    <Field label="UAN Number">
                      <input value={form.uanNumber || ""} onChange={(event) => setForm({ ...form, uanNumber: event.target.value })} className={inputClass} />
                    </Field>
                  </>
                )}
                <Field label="Date of birth">
                  <DatePicker value={form.dateOfBirth || ""} onChange={(dateOfBirth) => setForm({ ...form, dateOfBirth })} maxDate={new Date()} />
                </Field>
              </Section>

              <Section title="Salary Information">
                {adminPanelMode && (
                  <>
                    <label className="col-span-full flex w-full items-center gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm font-medium text-primary">
                      <input type="checkbox" checked={Boolean(form.pfEnabled)} onChange={(event) => setForm((current) => ({ ...current, pfEnabled: event.target.checked }))} className="h-4 w-4 accent-primary" />
                      Enable Provident Fund deduction (12% of basic)
                    </label>
                    {form.pfEnabled && (
                      <>
                        <Field label="PF Number">
                          <input value={form.pfNumber || ""} onChange={(event) => setForm({ ...form, pfNumber: event.target.value })} className={inputClass} />
                        </Field>
                        <Field label="UAN Number">
                          <input value={form.uanNumber || ""} onChange={(event) => setForm({ ...form, uanNumber: event.target.value })} className={inputClass} />
                        </Field>
                      </>
                    )}
                  </>
                )}
                <Field label={`${adminPanelMode ? "Salary Status" : "Salary Payment Status"} *`}>
                  <FilterDropdown
                    value={form.salaryPaymentStatus}
                    onChange={(value) => setForm({ ...form, salaryPaymentStatus: value, salary: value === "Paid" ? form.salary : "" })}
                    label={adminPanelMode ? "Salary Status" : "Salary Payment Status"}
                    required
                    options={[
                      { value: "Paid", label: "Paid" },
                      { value: "Unpaid", label: "Unpaid" },
                    ]}
                  />
                </Field>
                {form.salaryPaymentStatus === "Paid" && (
                  <Field label="Salary *">
                    <input required type="number" min="0" step="0.01" value={form.salary} onChange={(event) => setForm({ ...form, salary: event.target.value })} className={inputClass} />
                  </Field>
                )}
                {adminPanelMode && (
                  <>
                    <Field label="Leave Allowance (Days)">
                      <input required type="number" min="0" step="1" value={form.leaveAllowance} onChange={(event) => setForm({ ...form, leaveAllowance: event.target.value })} className={inputClass} />
                    </Field>
                    <Field label="Employment Status">
                      <FilterDropdown
                        value={form.isActive ? "active" : "inactive"}
                        onChange={(value) => setForm({ ...form, isActive: value === "active" })}
                        label="Employment Status"
                        options={[
                          { value: "active", label: "Active" },
                          { value: "inactive", label: "Inactive" },
                        ]}
                      />
                    </Field>
                  </>
                )}
              </Section>

              <Section title="Banking Information">
                <Field label="Bank Account Number">
                  <input value={form.bankAccount || ""} onChange={(event) => setForm({ ...form, bankAccount: event.target.value })} className={inputClass} inputMode="numeric" />
                </Field>
                <Field label="IFSC Number">
                  <input value={form.bankIFSC || ""} onChange={(event) => setForm({ ...form, bankIFSC: event.target.value.toUpperCase() })} className={inputClass} />
                </Field>
              </Section>

              {!adminPanelMode && <Section title="Employment Information">
                <Field label="Leave Allowance (Days)">
                  <input required type="number" min="0" step="1" value={form.leaveAllowance} onChange={(event) => setForm({ ...form, leaveAllowance: event.target.value })} className={inputClass} />
                </Field>
                <label className="flex items-center gap-3 self-end rounded-xl border border-border bg-background px-4 py-3 text-sm font-medium text-primary">
                  <input type="checkbox" checked={Boolean(form.pfEnabled)} onChange={(event) => setForm({ ...form, pfEnabled: event.target.checked })} className="h-4 w-4 accent-primary" />
                  Enable Provident Fund deduction (12% of basic)
                </label>
                <Field label="Employment Status">
                  <FilterDropdown
                    value={form.isActive ? "active" : "inactive"}
                    onChange={(value) => setForm({ ...form, isActive: value === "active" })}
                    label="Employment Status"
                    options={[
                      { value: "active", label: "Active" },
                      { value: "inactive", label: "Inactive" },
                    ]}
                  />
                </Field>
              </Section>}

              {(!adminPanelMode || adminReportingRules) && <Section title="Reporting Structure">
                {(adminPanelMode ? adminReportingFieldOrder : ["reportingManager", "administrativeReporting", "technicalReporting"])
                  .filter((field) => adminPanelMode
                    ? Boolean(adminReportingRules?.[field])
                    : field !== "technicalReporting" || showTechnicalReporting)
                  .map((field) => {
                    const fieldOptions = adminPanelMode
                      ? getReportingOptions(field)
                      : field === "technicalReporting"
                      ? [
                          { value: "", label: "Select Technical Authority" },
                          ...technicalAuthorities.map((user) => ({ value: user._id, label: `${user.name} — ${roleLabel(user.role)}` })),
                        ]
                      : [
                          { value: "", label: reportingManagers.length ? `Select ${reportingFieldLabels[field]}` : "No eligible employees available" },
                          ...reportingManagers.map((user) => ({ value: user._id, label: `${user.name} — ${roleLabel(user.role)}` })),
                        ];

                    return (
                      <Field key={field} label={reportingFieldLabels[field]}>
                        <FilterDropdown
                          value={form[field] || ""}
                          onChange={(value) => setForm((current) => ({ ...current, [field]: value }))}
                          label={reportingFieldLabels[field]}
                          options={fieldOptions}
                        />
                      </Field>
                    );
                  })}
              </Section>}
              </div>

              <footer className="flex shrink-0 flex-col-reverse gap-3 rounded-b-3xl border-t border-border bg-white/95 px-5 py-4 sm:flex-row sm:justify-end sm:px-8">
                <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-border bg-white px-6 py-2.5 text-sm font-semibold text-text-secondary transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-xl bg-primary px-7 py-2.5 text-sm font-semibold text-white shadow-sm shadow-primary/20 transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
                  {saving ? "Saving..." : editing === "new" ? "Add Employee" : "Save Employee"}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-primary/30 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-surface p-6 shadow-2xl">
            <h3 className="text-xl font-black text-primary">Delete user?</h3>
            <p className="mt-2 text-sm text-secondary">
              This permanently removes <span className="font-bold text-primary">{deleteTarget.name}</span> from the user directory.
            </p>
            {error && <p className="mt-3 text-sm font-semibold text-red-600">{error}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-xl border border-border px-4 py-2.5 font-bold text-secondary">Cancel</button>
              <button type="button" onClick={confirmDelete} className="rounded-xl bg-red-600 px-4 py-2.5 font-bold text-white">Delete</button>
            </div>
          </div>
        </div>
      )}

      <UserViewModal
        isOpen={Boolean(viewingUserId)}
        onClose={() => setViewingUserId(null)}
        userId={viewingUserId}
        apiPrefix={userDetailsApiPrefix}
        adminRolePresentation={adminRoleMode}
      />
    </div>
  );
};

export default EmployeeManagementPage;
