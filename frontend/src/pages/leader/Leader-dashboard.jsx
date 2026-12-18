import React, { useState, useEffect } from "react";
import { Navigate } from "react-router-dom";
import { Users, Briefcase, FileText, ClipboardCheck, Calendar, CalendarClock, Clock, Layout, CheckCircle2 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import AdminSidebar from "../admin/AdminSidebar";
import DashboardNavbar from "../../components/DashboardNavbar";
import DashboardHeroBanner from "../../components/dashboard/DashboardHeroBanner";
import DashboardKpiGrid from "../../components/dashboard/DashboardKpiGrid";
import PositionDistributionCard from "../../components/dashboard/PositionDistributionCard";
import AdminSelect, { AdminModuleScope } from "../../components/AdminSelect";
import LeaderAttendance from "./Attendance";
import LeaderTeamsPage from "../admin/TeamsPage";
import LeaderProjectsPage from "../admin/ProjectsPage";
import LeaderLeavesPage from "./Leave";
import AssignTaskPage from "./Task";
import AdminWorkLogsPage from "../admin/AdminWorkLogsPage";
import Profile from "./Profile";
import ContactEmployeeLeaderPage from "./ContactEmployee";
import VacancyManagementPage from "../../components/VacancyManagementPage";
import DashboardSkeleton from "../../components/DashboardSkeleton";
import { getNotificationTab } from "../../utils/notificationNavigation";
import { saveActiveDashboardTab } from "../../utils/activeDashboardTab";
import { readDashboardNavigation, writeDashboardNavigation } from "../../utils/dashboardNavigation";
import { isLeaderRole } from "../../utils/roleRouting";
import { useNotifications } from "../../contexts/useNotifications";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const apiGet = async (path) => {
  const token = localStorage.getItem("token");
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) throw new Error("API Failure");
  return res.json();
};

const TABS = [
  { id: "Dashboard", label: "Dashboard", icon: Layout },
  { id: "Attendance", label: "Attendance", icon: Calendar },
  { id: "Contact Employee", label: "Employee Management", icon: Users },
  { id: "My Teams", label: "Teams", icon: Users },
  { id: "My Projects", label: "Projects", icon: Briefcase },
  { id: "Assign Task", label: "Assigned Task", icon: ClipboardCheck },
  { id: "Work Activity Logs", label: "Work Activity Logs", icon: Clock },
  { id: "Leaves", label: "Leaves", icon: FileText },
  { id: "Hiring Requirements", label: "Hiring Requirement", icon: Briefcase },
  { id: "Profile", label: "Profile", icon: Users },
];

const LeaderDashboardContent = () => {
  const { hiringCandidateUpdate } = useNotifications();
  const [initialNavigation] = useState(() => readDashboardNavigation("hrms-active-leader-tab", TABS));
  const [active, setActive] = useState(initialNavigation.tab);
  const [dashboardFilter, setDashboardFilter] = useState(initialNavigation.filter);
  useEffect(() => {
    saveActiveDashboardTab("hrms-active-leader-tab", active);
  }, [active]);

  useEffect(() => {
    const handlePopState = () => {
      const navigation = readDashboardNavigation("hrms-active-leader-tab", TABS);
      setActive(navigation.tab);
      setDashboardFilter(navigation.filter);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const navigateTo = (tab, filter = {}) => {
    setActive(tab);
    setDashboardFilter(filter);
    writeDashboardNavigation(tab, filter);
  };
  const [pageLoading, setPageLoading] = useState(true);
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem("sidebar-collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [summary, setSummary] = useState(null);
  const [scheduledInterviewCount, setScheduledInterviewCount] = useState(0);
  const [tasks, setTasks] = useState([]);
  const [teamAttendance, setTeamAttendance] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");
  const [attendancePeriod, setAttendancePeriod] = useState("daily");
  const [departmentFilter] = useState("all");
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const t = setTimeout(() => setPageLoading(false), 400);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchSummary = async () => {
    try { const res = await apiGet("/leader/dashboard"); setSummary(res); } 
    catch (err) { console.error(err); }
  };

  const fetchTasks = async () => {
    try { const res = await apiGet("/leader/my-assigned-tasks"); setTasks(res || []); } 
    catch (err) { console.error(err); }
  };

  const fetchTeamAttendance = async () => {
    try { const res = await apiGet("/leader/team-attendance"); setTeamAttendance(res || []); } 
    catch (err) { console.error(err); }
  };

  useEffect(() => {
    if (active !== "Dashboard") return undefined;
    let isCurrent = true;
    const params = new URLSearchParams({
      period: attendancePeriod,
      department: departmentFilter,
    });

    setAnalyticsLoading(true);
    setAnalyticsError("");
    apiGet(`/leader/dashboard-analytics?${params.toString()}`)
      .then((data) => {
        if (isCurrent) setAnalytics(data);
      })
      .catch((err) => {
        console.error(err);
        if (isCurrent) setAnalyticsError("Unable to load dashboard analytics.");
      })
      .finally(() => {
        if (isCurrent) setAnalyticsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [active, attendancePeriod, departmentFilter]);

  useEffect(() => {
    if (active === "Dashboard") {
      fetchSummary();
      fetchTasks();
      fetchTeamAttendance();
    }
  }, [active]);

  useEffect(() => {
    if (active !== "Dashboard") return undefined;
    let isCurrent = true;

    apiGet("/leader/hiring/assigned-interviews")
      .then((interviews) => {
        if (!isCurrent) return;
        const scheduledIds = new Set(
          (Array.isArray(interviews) ? interviews : [])
            .filter((interview) => interview.interviewStatus === "Scheduled")
            .map((interview) => String(interview._id))
        );
        setScheduledInterviewCount(scheduledIds.size);
      })
      .catch((error) => {
        console.error("Error fetching scheduled interview count:", error);
      });

    return () => {
      isCurrent = false;
    };
  }, [active, hiringCandidateUpdate]);

  if (pageLoading) return <DashboardSkeleton role="leader" />;

  const toggleCollapse = () => {
    const next = !isCollapsed;
    setIsCollapsed(next);
    try {
      localStorage.setItem("sidebar-collapsed", next.toString());
    } catch (e) {
      console.error(e);
    }
  };

  const projectChartData = [
    { name: "Total Projects", count: analytics?.projects?.total || 0, color: "#12637E" },
    { name: "Completed", count: analytics?.projects?.completed || 0, color: "#0E7490" },
    { name: "Ongoing", count: analytics?.projects?.ongoing || 0, color: "#1A9DC2" },
  ];
  const attendanceChartColors = ["#12637E", "#94A3B8", "#1A9DC2", "#64748B"];
  const positionColors = ["#12637E", "#1A9DC2", "#22A06B", "#F59E0B", "#8B5CF6", "#EF4444", "#0EA5E9", "#64748B"];
  const formatAnalyticsDate = (date) => date
    ? new Date(date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "—";

  const summaryCards = [
    { label: "Total Members", val: summary?.teamMembers || 0, icon: <Users size={18} />, targetTab: "My Teams" },
    { label: "Tasks Assigned", val: summary?.tasksAssigned || 0, icon: <ClipboardCheck size={18} />, targetTab: "Assign Task" },
    { label: "Total Projects", val: analytics?.projects?.total ?? "—", icon: <Briefcase size={18} />, targetTab: "My Projects", filter: { projectStatus: "All" } },
    { label: "Completed Projects", val: analytics?.projects?.completed ?? "—", icon: <CheckCircle2 size={18} />, targetTab: "My Projects", filter: { projectStatus: "Completed" } },
    { label: "Working Projects", val: analytics?.projects?.ongoing ?? "—", icon: <Clock size={18} />, targetTab: "My Projects", filter: { projectStatus: "Ongoing" } },
    { label: "Scheduled Interviews", val: scheduledInterviewCount, icon: <CalendarClock size={18} />, targetTab: "Hiring Requirements", filter: { hiringTab: "interviews" } },
  ];
  const positionSlices = (analytics?.positions || []).filter((item) => item.count > 0);
  const totalPositionCount = positionSlices.reduce((sum, item) => sum + (item.count || 0), 0);

  return (
    <div className="flex admin-shell-bg text-text min-h-screen overflow-x-hidden">
      <AdminSidebar tabs={TABS} active={active} onChange={(tab) => navigateTo(tab)} isCollapsed={isCollapsed} onToggleCollapse={toggleCollapse} />

      <main className={`flex-1 min-w-0 overflow-y-auto w-full transition-all duration-300 ${isCollapsed ? "md:ml-20" : "md:ml-56"}`}>
        <DashboardNavbar
          compact
          hideBottomBorder
          onProfileClick={() => navigateTo("Profile")}
          onNotificationClick={(notification) => {
            const tab = getNotificationTab(notification, "leader");
            if (tab) navigateTo(tab);
          }}
        />
        <div className="px-4 sm:px-6 lg:px-7 pt-2 sm:pt-3 pb-5 w-full">
          {active === "Dashboard" && (
            <section className={`flex flex-col h-full animate-fadeIn transition-all duration-300 ${isCollapsed ? "max-w-none w-full" : "max-w-[1380px] mx-auto"} space-y-4 sm:space-y-5`}>
              <DashboardHeroBanner
                userName={summary?.leaderName || localStorage.getItem("name")}
                roleLabel="Leader"
                currentTime={currentTime}
                attendanceRole="leader"
              />

              <DashboardKpiGrid
                cards={summaryCards}
                onNavigate={navigateTo}
                columnsClassName="grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
              />

              {teamAttendance.filter(m => m.status === 'Leave').length > 0 && (
                <button
                  type="button"
                  onClick={() => navigateTo("Leaves", { period: "current" })}
                  className="bg-surface border border-primary/20 rounded-2xl p-4 flex items-center gap-3 shadow-sm text-left hover:border-primary/40"
                >
                  <div className="w-9 h-9 rounded-xl admin-teal-badge flex items-center justify-center shrink-0">
                    <Calendar size={17} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-text">Employees on Holiday / Leave Today</h4>
                    <p className="text-xs font-medium text-text-secondary mt-0.5">
                      {teamAttendance.filter(m => m.status === 'Leave').map(m => m.name).join(", ")}
                    </p>
                  </div>
                </button>
              )}

              <div className="space-y-4 sm:space-y-5">
                {analyticsError && (
                  <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">
                    {analyticsError}
                  </p>
                )}

                <section className="bg-surface p-5 sm:p-6 rounded-2xl shadow-sm border border-border">
                  <div className="flex flex-wrap items-center justify-between gap-4 mb-1">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg admin-teal-badge flex items-center justify-center shrink-0">
                        <Briefcase size={15} />
                      </div>
                      <h3 className="text-[15px] font-extrabold text-text tracking-tight">Project Overview — Completed vs Ongoing</h3>
                    </div>
                    {analyticsLoading && <span className="text-xs font-semibold text-text-secondary">Refreshing analytics…</span>}
                  </div>
                  <div className="grid grid-cols-1 items-start xl:grid-cols-3 gap-4">
                    <div className="xl:col-span-1">
                      <div className="h-[260px]">
                        {analytics ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={projectChartData} margin={{ top: 8, right: 8, left: -20, bottom: 8 }}>
                              <XAxis dataKey="name" axisLine={false} tickLine={false} interval={0} tick={{ fontSize: 10, fontWeight: 700, fill: "#12637E" }} />
                              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#64748B" }} />
                              <Tooltip contentStyle={{ borderRadius: "10px", border: "1px solid var(--color-border)", backgroundColor: "var(--color-bg-card)", color: "var(--color-text-primary)", fontSize: "12px" }} />
                              <Bar dataKey="count" radius={[8, 8, 0, 0]} barSize={34} onClick={(item) => navigateTo("My Projects", { projectStatus: item.name === "Completed" ? "Completed" : item.name === "Ongoing" ? "Ongoing" : "All" })}>
                                {projectChartData.map((item) => <Cell key={item.name} fill={item.color} />)}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="h-full flex items-center justify-center text-sm font-medium text-text-secondary">
                            {analyticsLoading ? "Loading project data…" : "Project data is unavailable."}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="xl:col-span-2 min-w-0">
                      <div className="overflow-hidden rounded-xl border border-border">
                        <div className="max-h-[260px] overflow-x-auto overflow-y-auto no-scrollbar">
                          <table className="w-full min-w-[760px] table-fixed text-left">
                            <colgroup>
                              <col style={{ width: "20%" }} />
                              <col style={{ width: "24%" }} />
                              <col style={{ width: "13%" }} />
                              <col style={{ width: "25%" }} />
                              <col style={{ width: "18%" }} />
                            </colgroup>
                            <thead className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur-sm">
                              <tr>
                                <th className="whitespace-normal break-words px-3.5 py-2.5 text-[11px] font-bold leading-snug text-text-secondary uppercase tracking-wider">Project Name</th>
                                <th className="whitespace-normal break-words px-3.5 py-2.5 text-[11px] font-bold leading-snug text-text-secondary uppercase tracking-wider">Assigned Employees</th>
                                <th className="whitespace-normal break-words px-3.5 py-2.5 text-[11px] font-bold leading-snug text-text-secondary uppercase tracking-wider">Start Date</th>
                                <th className="whitespace-normal break-words px-3.5 py-2.5 text-[11px] font-bold leading-snug text-text-secondary uppercase tracking-wider">Expected Completion Date</th>
                                <th className="whitespace-normal break-words px-3.5 py-2.5 text-center text-[11px] font-bold leading-snug text-text-secondary uppercase tracking-wider">Project Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {!analytics ? (
                                <tr><td colSpan="5" className="px-4 py-10 text-center text-sm font-medium text-text-secondary">Loading project details…</td></tr>
                              ) : analytics.projects.details.length === 0 ? (
                                <tr><td colSpan="5" className="px-4 py-10 text-center text-sm font-medium text-text-secondary">No projects are assigned to your teams.</td></tr>
                              ) : analytics.projects.details.map((project) => {
                                const assignedList = project.assignedEmployees.join(", ") || "—";
                                return (
                                  <tr key={project._id} className="align-middle hover:bg-elevated/50 transition-colors">
                                    <td className="px-3.5 py-3 text-xs font-bold text-text truncate" title={project.name}>
                                      {project.name}
                                    </td>
                                    <td className="px-3.5 py-3 text-xs font-medium text-text-secondary truncate" title={assignedList}>
                                      {assignedList}
                                    </td>
                                    <td className="px-3.5 py-3 text-xs font-medium text-text-secondary whitespace-nowrap tabular-nums">
                                      {formatAnalyticsDate(project.startDate)}
                                    </td>
                                    <td className="px-3.5 py-3 text-xs font-medium text-text-secondary whitespace-nowrap tabular-nums">
                                      {formatAnalyticsDate(project.expectedCompletionDate)}
                                    </td>
                                    <td className="px-3.5 py-3 text-center whitespace-nowrap">
                                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                        project.status === "Completed"
                                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                          : "bg-cyan-50 text-[#12637E] border-cyan-200"
                                      }`}>
                                        {project.status}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                <div className="grid grid-cols-1 gap-4 sm:gap-5 items-stretch xl:grid-cols-2">
                  <section className="min-w-0 bg-surface p-5 sm:p-6 rounded-2xl shadow-sm border border-border flex flex-col">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg admin-teal-badge flex items-center justify-center shrink-0">
                          <Calendar size={15} />
                        </div>
                        <h3 className="text-[15px] font-extrabold text-text tracking-tight">Employee Attendance Analytics</h3>
                      </div>
                      <div className="w-28 shrink-0">
                        <AdminModuleScope>
                          <AdminSelect
                            aria-label="Attendance period"
                            value={attendancePeriod}
                            onChange={(event) => setAttendancePeriod(event.target.value)}
                            className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-text outline-none"
                          >
                            <option value="daily">Daily</option>
                            <option value="weekly">Weekly</option>
                            <option value="monthly">Monthly</option>
                            <option value="all">All</option>
                          </AdminSelect>
                        </AdminModuleScope>
                      </div>
                    </div>
                    <div className="h-[260px]">
                      {analytics ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={analytics.attendance} margin={{ top: 8, right: 8, left: -20, bottom: 8 }}>
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: "#12637E" }} />
                            <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#64748B" }} />
                            <Tooltip contentStyle={{ borderRadius: "10px", border: "1px solid var(--color-border)", backgroundColor: "var(--color-bg-card)", color: "var(--color-text-primary)", fontSize: "12px" }} />
                            <Bar dataKey="count" name="Employees" radius={[8, 8, 0, 0]} barSize={38}>
                              {analytics.attendance.map((item, index) => (
                                <Cell key={item.name} fill={attendanceChartColors[index % attendanceChartColors.length]} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center text-sm font-medium text-text-secondary">
                          {analyticsLoading ? "Loading attendance data…" : "Attendance data is unavailable."}
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
                      {(analytics?.attendance || []).map((item, index) => (
                        <button
                          type="button"
                          key={item.name}
                          onClick={() => navigateTo("Attendance", { attendanceStatus: item.name })}
                          className="flex items-center gap-2 rounded-xl bg-background px-3 py-2.5 text-left hover:bg-primary/5"
                        >
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: attendanceChartColors[index % attendanceChartColors.length] }} />
                          <span className="text-[11px] font-semibold text-text truncate">{item.name}</span>
                          <span className="ml-auto text-xs font-bold tabular-nums text-text-secondary">{item.count}</span>
                        </button>
                      ))}
                    </div>
                  </section>

                  <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg admin-teal-badge">
                          <ClipboardCheck size={15} />
                        </div>
                        <h3 className="text-[15px] font-extrabold tracking-tight text-text">Recent Tasks</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateTo("Assign Task")}
                        className="cursor-pointer text-xs font-bold text-primary hover:underline"
                      >
                        View All →
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[420px] text-left">
                        <thead>
                          <tr className="border-b border-border bg-background/70">
                            <th className="px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-text-secondary">Task</th>
                            <th className="px-3.5 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-text-secondary">Assigned Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {tasks.slice(0, 5).map((task) => (
                            <tr key={task._id} className="transition-colors hover:bg-background/50">
                              <td className="px-3.5 py-3">
                                <div className="text-xs font-bold text-text">{task.assignedTo?.name}</div>
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary">{task.status}</div>
                              </td>
                              <td className="px-3.5 py-3 text-right text-xs font-semibold tabular-nums text-text-secondary">
                                {new Date(task.assignedAt).toLocaleDateString()}
                              </td>
                            </tr>
                          ))}
                          {tasks.length === 0 && (
                            <tr><td colSpan="2" className="p-6 text-center text-sm font-medium text-text-secondary">No recent tasks.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>

                <PositionDistributionCard
                  className="min-w-0 w-full rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6 lg:w-[60%]"
                  slices={positionSlices}
                  totalCount={totalPositionCount}
                  colors={positionColors}
                  showSegmentLabels={false}
                  compact
                  onItemClick={(item) => navigateTo("Contact Employee", { position: item.position })}
                />
              </div>
            </section>
          )}

          {active === "Contact Employee" && <ContactEmployeeLeaderPage initialFilters={dashboardFilter} />}
          {active !== "Dashboard" && active !== "Contact Employee" && (
            <AdminModuleScope>
              {active === "Attendance" && <LeaderAttendance initialStatus={dashboardFilter.attendanceStatus} />}
              {active === "My Teams" && <LeaderTeamsPage isLeader={true} hideSubtitle />}
              {active === "My Projects" && <LeaderProjectsPage isLeader={true} hideSubtitle initialStatus={dashboardFilter.projectStatus} />}
              {active === "Leaves" && <LeaderLeavesPage initialPeriod={dashboardFilter.period} />}
              {active === "Assign Task" && <AssignTaskPage />}
              {active === "Work Activity Logs" && <AdminWorkLogsPage hideSubtitle />}
              {active === "Hiring Requirements" && (
                <VacancyManagementPage hideSubtitle initialHiringTab={dashboardFilter.hiringTab} />
              )}
              {active === "Profile" && <Profile />}
            </AdminModuleScope>
          )}
        </div>
      </main>
    </div>
  );
};

const LeaderDashboard = () => {
  const role = localStorage.getItem("role");
  const position = localStorage.getItem("position");
  if (!isLeaderRole({ role, position })) return <Navigate to="/login" replace />;
  return <LeaderDashboardContent />;
};

export default LeaderDashboard;
