import React, { useEffect, useState } from "react";
import AdminSidebar from "./AdminSidebar";
import DashboardNavbar from "../../components/DashboardNavbar";
import EmployeeManagementPage from "./EmployeeManagementPage";
import AttendancePage from "./AttendancePage";
import AdminHolidayCalendar from "./AdminHolidayCalendar";
import LeavesPage from "./LeavesPage";
import SalaryPage from "../hr/HRSalaryPage";
import HRGenerateLetterPage from "../hr/HRGenerateLetterPage";
import HRHiringPage from "../hr/HRHiringPage";
import HRProfilePage from "../hr/HRProfilePage";
import ProfileVerificationPage from "./ProfileVerificationPage";
import TeamsPage from "./TeamsPage";
import ProjectsPage from "./ProjectsPage";
import ReportsPage from "./ReportsPage";
import VacancyManagementPage from "../../components/VacancyManagementPage";
import AdminTasksPage from "./AdminTasksPage";
import AdminWorkLogsPage from "./AdminWorkLogsPage";
import DashboardSkeleton from "../../components/DashboardSkeleton";
import { AdminModuleScope } from "../../components/AdminSelect";
import DashboardHeroBanner from "../../components/dashboard/DashboardHeroBanner";
import DashboardKpiGrid from "../../components/dashboard/DashboardKpiGrid";
import SummaryDonutCard from "../../components/dashboard/SummaryDonutCard";
import LeaveRequestsCard from "../../components/dashboard/LeaveRequestsCard";
import PositionDistributionCard from "../../components/dashboard/PositionDistributionCard";
import { getNotificationTab } from "../../utils/notificationNavigation";
import { saveActiveDashboardTab } from "../../utils/activeDashboardTab";
import { readDashboardNavigation, writeDashboardNavigation } from "../../utils/dashboardNavigation";
import {
  Users,
  Crown,
  Briefcase,
  Calendar,
  CalendarCheck,
  CheckCircle,
  UserRound,
  UserCheck,
} from "lucide-react";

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
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...opts,
    headers,
  });
  if (!res.ok) {
    let text = await res.text();
    try {
      text = JSON.parse(text);
    } catch {
      // Ignore JSON parse errors, use text as-is
    }
    throw new Error((text && text.message) || res.statusText || "API error");
  }
  const t = await res.text();
  return t ? JSON.parse(t) : null;
};

const apiGet = (p) => fetchJson(p);

const TABS = [
  "Dashboard",
  "Employee Management",
  "Attendance",
  "Holiday Calendar",
  "Leaves",
  "Salary Management",
  "Teams",
  "Projects",
  "Tasks",
  "Work Activity Logs",
  "Profile Verification",
  "Generate Letter",
  "Hiring & Vacancies",
  "Hiring",
  "Reports",
];

const MANAGER_TABS = [
  "Dashboard",
  "Attendance",
  "Employee Management",
  "Work Activity Logs",
  "Salary",
  "Leave Management",
  "Generate Letter",
  "Hiring",
  "Profile Verification",
  "Profile",
];

const AdminDashboard = ({ managerMode = false }) => {
  const panelTabs = managerMode ? MANAGER_TABS : TABS;
  const storageKey = managerMode ? "hrms-active-manager-tab" : "hrms-active-admin-tab";
  const [initialNavigation] = useState(() => readDashboardNavigation(storageKey, panelTabs));
  const [active, setActive] = useState(initialNavigation.tab);
  const [dashboardFilter, setDashboardFilter] = useState(initialNavigation.filter);
  useEffect(() => {
    saveActiveDashboardTab(storageKey, active);
  }, [active, storageKey]);

  useEffect(() => {
    const handlePopState = () => {
      const navigation = readDashboardNavigation(storageKey, panelTabs);
      setActive(navigation.tab);
      setDashboardFilter(navigation.filter);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [panelTabs, storageKey]);

  const navigateTo = (tab, filter = {}) => {
    setActive(tab);
    setDashboardFilter(filter);
    writeDashboardNavigation(tab, filter);
  };
  const [loggedInRole] = useState(() => {
    try {
      return localStorage.getItem("role") || "admin";
    } catch {
      return "admin";
    }
  });
  const isAdminViewOnly = loggedInRole === "admin";
  const [pageLoading, setPageLoading] = useState(true);
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem("sidebar-collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [summary, setSummary] = useState(null);
  const [totalProjects, setTotalProjects] = useState(0);
  const [todaysPresent, setTodaysPresent] = useState(0);
  const [pendingProfiles, setPendingProfiles] = useState(0);
  const [todayLeaveCount, setTodayLeaveCount] = useState(0);
  const [projects, setProjects] = useState([]);
  const [allLeaves, setAllLeaves] = useState([]);
  const [filterStatus, setFilterStatus] = useState("All");
  const [userName, setUserName] = useState("");
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const t = setTimeout(() => setPageLoading(false), 400);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const intervalId = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    // Get user name from localStorage
    const name = localStorage.getItem("name");
    if (name) {
      setUserName(name);
    }
  }, []);

  const fetchSummary = async () => {
    try {
      const [users, verifications] = await Promise.all([
        apiGet("/admin/management/users"),
        apiGet("/admin/verification/employees"),
      ]);
      const personnel = Array.isArray(users) ? users : [];
      const chartUsers = personnel.filter((user) => user.role !== "admin" && user.isActive !== false && user.position?.trim());
      const positionCounts = new Map();
      chartUsers.forEach((user) => {
        const position = user.position.trim();
        positionCounts.set(position, (positionCounts.get(position) || 0) + 1);
      });
      const positionTotal = [...positionCounts.values()].reduce((sum, count) => sum + count, 0);
      setSummary({
        totalManagers: personnel.filter((user) => user.role === "manager").length,
        totalTeamLeads: personnel.filter((user) => user.role === "team_lead").length,
        totalTechLeads: personnel.filter((user) => user.role === "tech_lead").length,
        totalBA: personnel.filter((user) => user.role === "employee" && user.position === "BA").length,
        totalSalesExecutives: personnel.filter((user) => user.role === "employee" && user.position === "Sales Executive").length,
        positionDistribution: [...positionCounts.entries()]
          .map(([position, count]) => ({
            position,
            count,
            percentage: positionTotal ? Math.round((count / positionTotal) * 1000) / 10 : 0,
          }))
          .sort((a, b) => a.position.localeCompare(b.position)),
      });
      setPendingProfiles((verifications || []).filter((e) => !e.profileVerified).length);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchLeaves = async () => {
    try {
      const res = await apiGet("/admin/leave/all");
      const leaves = Array.isArray(res) ? res : [];
      setAllLeaves(leaves);
      const todayKey = new Intl.DateTimeFormat("en-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: "Asia/Kolkata",
      }).format(new Date());
      const leaveDateKey = (value) => {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-CA", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          timeZone: "Asia/Kolkata",
        }).format(date);
      };
      setTodayLeaveCount(leaves.filter((leave) =>
        leave.status === "Approved" &&
        leave.user?.role !== "admin" &&
        leaveDateKey(leave.fromDate) <= todayKey &&
        leaveDateKey(leave.toDate) >= todayKey
      ).length);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchProjects = async () => {
    try {
      const res = await apiGet("/admin/projects");
      setProjects(res);
      setTotalProjects(res.length);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAttendance = async () => {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    try {
      const res = await apiGet(`/admin/attendance/by-date?date=${today}`);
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
      const count = (res || []).filter((r) => {
        const rawStatus = r.status;
        const ci = extractCheck(r, "checkIn");
        const co = extractCheck(r, "checkOut");
        const isOvertime = rawStatus === "Over-time" || (rawStatus === "Holiday" && (ci || co));
        const presentStatus = ["Present", "Late", "Early Checkout", "Over-time", "Half Day", "Half Day (Approved)", "Half Day (Unapproved)"].includes(rawStatus);
        return presentStatus || isOvertime || Boolean(ci);
      }).length;
      setTodaysPresent(count);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (active === "Dashboard") {
      fetchSummary();
      fetchLeaves();
      fetchProjects();
      fetchAttendance();
    }
  }, [active]);

  if (pageLoading) return <DashboardSkeleton role="admin" />;

  const toggleCollapse = () => {
    const next = !isCollapsed;
    setIsCollapsed(next);
    try {
      localStorage.setItem("sidebar-collapsed", next.toString());
    } catch (e) {
      console.error(e);
    }
  };



  const PROJECT_STATUSES = ["Completed", "In Progress", "Planning", "To Do", "On Hold", "Cancelled"];
  const PROJECT_STATUS_COLORS = {
    Completed: "#0E4D64",
    "In Progress": "#12637E",
    Planning: "#1A9DC2",
    "To Do": "#4CB5D3",
    "On Hold": "#8AD0E3",
    Cancelled: "#94A3B8",
  };

  const projectStatusData = () => {
    const counts = {};
    PROJECT_STATUSES.forEach((status) => {
      counts[status] = 0;
    });
    projects.forEach((p) => {
      const key = p.status || "Planning";
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: PROJECT_STATUS_COLORS[name] || "#64748B",
    }));
  };

  const summaryCards = [
    {
      label: "Total Managers",
      val: summary?.totalManagers ?? "--",
      icon: <Briefcase size={18} />,
      targetTab: "Employee Management",
      filter: { role: "manager" },
    },
    {
      label: "Total Team Leaders",
      val: summary?.totalTeamLeads ?? "--",
      icon: <Crown size={18} />,
      targetTab: "Employee Management",
      filter: { role: "team_lead" },
    },
    {
      label: "Total Tech Leaders",
      val: summary?.totalTechLeads ?? "--",
      icon: <UserCheck size={18} />,
      targetTab: "Employee Management",
      filter: { role: "tech_lead" },
    },
    {
      label: "Total BA",
      val: summary?.totalBA ?? "--",
      icon: <UserRound size={18} />,
      targetTab: "Employee Management",
      filter: { position: "BA" },
    },
    {
      label: "Total Sales Executives",
      val: summary?.totalSalesExecutives ?? "--",
      icon: <Users size={18} />,
      targetTab: "Employee Management",
      filter: { position: "Sales Executive" },
    },
    {
      label: "Total Attendance",
      val: todaysPresent,
      icon: <CalendarCheck size={18} />,
      targetTab: "Attendance",
      filter: { attendanceStatus: "Present" },
    },
    {
      label: "Employees on Leave Today",
      val: todayLeaveCount,
      icon: <Calendar size={18} />,
      targetTab: "Leaves",
      filter: { leaveStatus: "Approved", date: new Date().toISOString().slice(0, 10) },
    },
    {
      label: "Total Projects",
      val: totalProjects,
      icon: <Briefcase size={18} />,
      targetTab: "Projects",
      filter: { projectStatus: "All" },
    },
    {
      label: "Pending Profiles",
      val: pendingProfiles,
      icon: <CheckCircle size={18} />,
      targetTab: "Profile Verification",
      filter: { status: "pending" },
    },
  ];

  const projectData = projectStatusData();
  const totalProjectCount = projectData.reduce((sum, item) => sum + item.value, 0) || totalProjects;
  const positionColors = ["#12637E", "#1A9DC2", "#22A06B", "#F59E0B", "#8B5CF6", "#EF4444", "#0EA5E9", "#64748B"];
  const positionDistribution = summary?.positionDistribution || [];
  const activePositionSlices = positionDistribution.filter((item) => item.count > 0);
  const totalPositionCount = activePositionSlices.reduce((sum, item) => sum + item.count, 0);

  const ROLE_OVERVIEW_LABELS = {
    admin: "Admin",
    hr: "HR",
    leader: "Leader",
    manager: "Manager",
    employee: "Employee",
  };
  const roleLabel = ROLE_OVERVIEW_LABELS[String(loggedInRole || "").toLowerCase()] || "Admin";

  return (
    <div className="flex admin-shell-bg text-text min-h-screen overflow-x-hidden">
      <AdminSidebar tabs={panelTabs} active={active} onChange={(tab) => navigateTo(tab)} isCollapsed={isCollapsed} onToggleCollapse={toggleCollapse} />

      <main className={`flex-1 min-w-0 overflow-y-auto w-full transition-all duration-300 ${isCollapsed ? "md:ml-20" : "md:ml-56"}`}>
        <DashboardNavbar
          compact
          hideBottomBorder
          onNotificationClick={(notification) => {
            const tab = getNotificationTab(notification, loggedInRole);
            if (tab) {
              const verificationFilter = notification?.relatedUser
                ? {
                    verificationUserId: notification.relatedUser,
                    verificationDocumentType: notification.documentTypes?.[0],
                  }
                : {};
              navigateTo(tab, verificationFilter);
            }
          }}
        />
        <div className="px-4 sm:px-6 lg:px-7 pt-2 sm:pt-3 pb-5 w-full">
          {active === "Dashboard" && (
            <section className={`flex flex-col h-full animate-fadeIn transition-all duration-300 ${isCollapsed ? "max-w-none w-full" : "max-w-[1380px] mx-auto"} space-y-4 sm:space-y-5`}>
              <DashboardHeroBanner
                userName={userName}
                roleLabel={roleLabel}
                currentTime={currentTime}
              />

              <DashboardKpiGrid cards={summaryCards} onNavigate={navigateTo} />

              <div className="flex flex-col gap-4">
                <PositionDistributionCard
                  slices={activePositionSlices}
                  totalCount={totalPositionCount}
                  colors={positionColors}
                  showSegmentLabels={false}
                  onItemClick={(item) => navigateTo("Employee Management", { position: item.position })}
                />

                {/* Project Summary & Leave Requests */}
                <div className="order-1 grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
                  <SummaryDonutCard
                    title="Project Summary"
                    icon={<Briefcase size={15} />}
                    actionLabel="View All"
                    onAction={() => navigateTo("Projects")}
                    slices={projectData}
                    totalCount={totalProjectCount}
                    centerLabel="Total Projects"
                    onSliceClick={(item) => navigateTo("Projects", { projectStatus: item.name })}
                  />

                  <LeaveRequestsCard
                    leaves={allLeaves}
                    filterStatus={filterStatus}
                    onFilterStatusChange={setFilterStatus}
                    onViewAll={() => navigateTo("Leaves", { leaveStatus: filterStatus })}
                  />
                </div>
              </div>
            </section>
          )}

          {/* Employee Management is the visual reference; scope the shared module styling to the remaining Admin tabs. */}
          {active === "Employee Management" && <EmployeeManagementPage adminRoleMode adminPanelMode showManagerInDirectory={!managerMode} initialFilters={dashboardFilter} />}
          {active !== "Dashboard" && active !== "Employee Management" && (
            <AdminModuleScope>
              {active === "Attendance" && <AttendancePage hideSubtitle initialStatus={dashboardFilter.attendanceStatus} />}
              {active === "Holiday Calendar" && <AdminHolidayCalendar />}
              {(active === "Leaves" || (managerMode && active === "Leave Management")) && (
                <LeavesPage hideSubtitle initialStatus={dashboardFilter.leaveStatus} initialDate={dashboardFilter.date} />
              )}
              {(active === "Salary" || active === "Salary Management") && <SalaryPage hideSubtitle />}
              {active === "Teams" && <TeamsPage readOnly={isAdminViewOnly} hideSubtitle />}
              {active === "Projects" && <ProjectsPage readOnly={isAdminViewOnly} hideSubtitle initialStatus={dashboardFilter.projectStatus} />}
              {active === "Tasks" && <AdminTasksPage readOnly={isAdminViewOnly} initialStatus={dashboardFilter.taskStatus} />}
              {(active === "Work Activity Logs" || active === "Activity Logs") && <AdminWorkLogsPage readOnly={isAdminViewOnly} hideSubtitle />}
              {active === "Profile Verification" && (
                <ProfileVerificationPage
                  initialStatus={dashboardFilter.status}
                  initialUserId={dashboardFilter.verificationUserId}
                  initialDocumentType={dashboardFilter.verificationDocumentType}
                />
              )}
              {managerMode && active === "Profile" && <HRProfilePage profileApiPrefix="/admin/profile" hideOrganizationHierarchy />}
              {active === "Reports" && <ReportsPage />}
              {active === "Hiring & Vacancies" && <VacancyManagementPage readOnly={isAdminViewOnly} hideSubtitle />}
              {active === "Generate Letter" && <HRGenerateLetterPage hideSubtitle />}
              {active === "Hiring" && <HRHiringPage hideSubtitle />}
            </AdminModuleScope>
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
