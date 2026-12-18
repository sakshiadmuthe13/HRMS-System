import { jsPDF } from "jspdf";
import { reportTypeForUser } from "./reportUserFilters.js";

const PAGE_WIDTH = 210;
const MARGIN = 15;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const CONTENT_BOTTOM = 278;
const NAVY = [23, 43, 77];
const TEAL = [16, 125, 145];
const MUTED = [91, 103, 120];
const PALE = [244, 247, 250];
const BORDER = [222, 228, 235];

const textValue = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
};

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const roleTypeForReport = (user) => {
  const roleType = reportTypeForUser(user);
  return ["team-lead", "tech-lead", "ba"].includes(roleType) ? roleType : "employee";
};

const reportTitleForRole = (roleType) => ({
  employee: "Employee Performance Report",
  "team-lead": "Team Lead Performance Report",
  "tech-lead": "Tech Lead Performance Report",
  ba: "Business Analyst Performance Report",
}[roleType]);

const filenameForUser = (user) => {
  const fileStem = String(user.name || "employee")
    .trim()
    .replace(/[<>:"/\\|?*]/g, "_")
    .replace(/\s+/g, "_");
  return `${fileStem}_performance_report.pdf`;
};

const loadLogo = async (logoUrl) => {
  if (!logoUrl) return null;
  try {
    const response = await fetch(logoUrl);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Unable to read company logo"));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

const drawHeader = (doc, layout) => {
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, PAGE_WIDTH, 40, "F");
  if (layout.logo) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(MARGIN, 8, 46, 23, 2, 2, "F");
    doc.addImage(layout.logo, "PNG", MARGIN + 2, 10, 42, 19, undefined, "FAST");
  }
  const textStart = layout.logo ? 68 : MARGIN;
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("QIRO TECH Innovation Pvt. Ltd.", textStart, 15);
  doc.setFontSize(12);
  doc.text(layout.title, textStart, 27);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(220, 229, 239);
  doc.text(`Generated ${layout.generatedAt}`, PAGE_WIDTH - MARGIN, 27, { align: "right" });
};

const drawFooter = (doc, pageNumber, pageCount) => {
  doc.setDrawColor(...BORDER);
  doc.line(MARGIN, 284, PAGE_WIDTH - MARGIN, 284);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text("Confidential — For internal use only", MARGIN, 290);
  doc.text(`Page ${pageNumber} of ${pageCount}`, PAGE_WIDTH - MARGIN, 290, { align: "right" });
};

const newPage = (doc, layout) => {
  doc.addPage("a4", "portrait");
  drawHeader(doc, layout);
  layout.y = 49;
};

const ensureSpace = (doc, layout, height) => {
  if (layout.y + height > CONTENT_BOTTOM) newPage(doc, layout);
};

const drawSectionHeading = (doc, layout, title) => {
  ensureSpace(doc, layout, 13);
  doc.setFillColor(...TEAL);
  doc.roundedRect(MARGIN, layout.y - 5.2, 2, 7.5, 0.8, 0.8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...NAVY);
  doc.text(title, MARGIN + 5, layout.y);
  layout.y += 8;
};

const drawCards = (doc, layout, metrics, columns = 2) => {
  const gap = 5;
  const cardWidth = (CONTENT_WIDTH - gap * (columns - 1)) / columns;
  const cardHeight = 16;
  metrics.forEach((metric, index) => {
    const column = index % columns;
    if (column === 0) ensureSpace(doc, layout, cardHeight + 3);
    const x = MARGIN + column * (cardWidth + gap);
    doc.setFillColor(...PALE);
    doc.setDrawColor(...BORDER);
    doc.roundedRect(x, layout.y, cardWidth, cardHeight, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(textValue(metric.label), x + 3, layout.y + 5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...NAVY);
    doc.text(textValue(metric.value), x + 3, layout.y + 12);
    if (column === columns - 1 || index === metrics.length - 1) layout.y += cardHeight + 3;
  });
};

const drawInformationGrid = (doc, layout, fields) => {
  const columns = 2;
  const gap = 5;
  const cellWidth = (CONTENT_WIDTH - gap) / columns;
  const cellHeight = 13;
  fields.forEach((field, index) => {
    const column = index % columns;
    if (column === 0) ensureSpace(doc, layout, cellHeight + 3);
    const x = MARGIN + column * (cellWidth + gap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER);
    doc.roundedRect(x, layout.y, cellWidth, cellHeight, 1.2, 1.2, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(textValue(field.label).toUpperCase(), x + 3, layout.y + 4.5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...NAVY);
    const valueLines = doc.splitTextToSize(textValue(field.value), cellWidth - 6);
    doc.text(valueLines[0] || "—", x + 3, layout.y + 10);
    if (column === columns - 1 || index === fields.length - 1) layout.y += cellHeight + 3;
  });
};

const drawTableHeader = (doc, x, y, columns) => {
  const headerHeight = 9;
  doc.setFillColor(...NAVY);
  doc.roundedRect(x, y, CONTENT_WIDTH, headerHeight, 1.2, 1.2, "F");
  let columnX = x;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(255, 255, 255);
  columns.forEach((column) => {
    doc.text(column.label, columnX + 2, y + 5.8);
    columnX += column.width;
  });
  return headerHeight;
};

const drawTable = (doc, layout, columns, rows, emptyMessage) => {
  if (!rows.length) {
    ensureSpace(doc, layout, 11);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(emptyMessage, MARGIN, layout.y + 2);
    layout.y += 8;
    return;
  }

  let headerHeight = drawTableHeader(doc, MARGIN, layout.y, columns);
  layout.y += headerHeight;
  rows.forEach((row, rowIndex) => {
    const cellLines = columns.map((column) => {
      const lines = doc.splitTextToSize(textValue(row[column.key]), Math.max(8, column.width - 4));
      if (lines.length > 3) {
        lines.length = 3;
        lines[2] = `${String(lines[2]).slice(0, Math.max(1, String(lines[2]).length - 1))}…`;
      }
      return lines;
    });
    const rowHeight = Math.max(9, Math.max(...cellLines.map((lines) => lines.length)) * 3.7 + 4);
    if (layout.y + rowHeight > CONTENT_BOTTOM) {
      newPage(doc, layout);
      headerHeight = drawTableHeader(doc, MARGIN, layout.y, columns);
      layout.y += headerHeight;
    }

    doc.setFillColor(...(rowIndex % 2 === 0 ? PALE : [255, 255, 255]));
    doc.rect(MARGIN, layout.y, CONTENT_WIDTH, rowHeight, "F");
    doc.setDrawColor(...BORDER);
    doc.line(MARGIN, layout.y + rowHeight, MARGIN + CONTENT_WIDTH, layout.y + rowHeight);
    let columnX = MARGIN;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(54, 65, 81);
    cellLines.forEach((lines, index) => {
      doc.text(lines, columnX + 2, layout.y + 4.5, { lineHeightFactor: 1.15 });
      columnX += columns[index].width;
    });
    layout.y += rowHeight;
  });
  layout.y += 4;
};

const getTaskStatus = (task) => textValue(task?.status);
const isCompletedTask = (task) => getTaskStatus(task).toLowerCase() === "completed";
const isPendingTask = (task) => getTaskStatus(task).toLowerCase() === "pending";
const isInProgressTask = (task) =>
  ["in progress", "r&d", "development", "under testing"].includes(getTaskStatus(task).toLowerCase());
const isDelayedTask = (task) => Number(task?.delayCount) > 0;
const summarizeTasks = (tasks = []) => ({
  total: tasks.length,
  completed: tasks.filter(isCompletedTask).length,
  pending: tasks.filter(isPendingTask).length,
  inProgress: tasks.filter(isInProgressTask).length,
  delayed: tasks.filter(isDelayedTask).length,
  completionRate: tasks.length
    ? `${((tasks.filter(isCompletedTask).length / tasks.length) * 100).toFixed(1)}%`
    : "0.0%",
});

const taskRows = (tasks = [], fallbackAssignee) => tasks.map((task) => ({
  task: task.description,
  assignee: task.assignedTo?.name || fallbackAssignee || "—",
  project: task.project?.name || "—",
  status: task.status,
  deadline: formatDate(task.deadline),
}));

const projectRows = (projects = []) => projects.map((project) => ({
  name: project.name,
  status: project.status,
  start: formatDate(project.startDate),
  deadline: formatDate(project.endDate),
  progress: project.completion !== null && project.completion !== undefined &&
    Number.isFinite(Number(project.completion)) ? `${Number(project.completion)}%` : "—",
}));

const leaveStatusCount = (leaves, status) =>
  leaves.filter((leave) => (leave.status || "").toLowerCase() === status).length;
const formatPercent = (value) => {
  const percent = textValue(value);
  return percent === "—" || percent.endsWith("%") ? percent : `${percent}%`;
};

const drawLeaveSummary = (doc, layout, leaves, leaveStats) => {
  const metrics = [
    { label: "Total Leave Applications", value: leaves.length },
    { label: "Approved Leaves", value: leaveStatusCount(leaves, "approved") },
    { label: "Pending Leaves", value: leaveStatusCount(leaves, "pending") },
    { label: "Rejected Leaves", value: leaveStatusCount(leaves, "rejected") },
  ];
  if (leaveStats) {
    metrics.push(
      { label: "Paid Leave Days", value: leaveStats.paid },
      { label: "Unpaid Leave Days", value: leaveStats.unpaid },
    );
  }
  drawCards(doc, layout, metrics);
};

const uniqueTeamMembers = (teams = []) => {
  const membersById = new Map();
  teams.forEach((team) => (team.members || []).forEach((member) => {
    const id = member?._id || member?.email || member?.name;
    if (id && !membersById.has(String(id))) membersById.set(String(id), member);
  }));
  return Array.from(membersById.values());
};

const drawTeamSummary = (doc, layout, teamReport, roleType) => {
  const teams = teamReport?.teams || [];
  drawSectionHeading(doc, layout, roleType === "tech-lead" ? "Technical Team Overview" : "Team Overview");
  drawTable(doc, layout, [
    { key: "team", label: "Team", width: 61 },
    { key: "leader", label: "Team Lead", width: 50 },
    { key: "members", label: "Members", width: 69 },
  ], teams.map((team) => ({
    team: team.name,
    leader: team.leader?.name,
    members: (team.members || []).map((member) => member.name).filter(Boolean).join(", "),
  })), "No team assignments are recorded for this report.");

  const members = uniqueTeamMembers(teams);
  drawSectionHeading(doc, layout, "Team Members");
  drawTable(doc, layout, [
    { key: "name", label: "Name", width: 46 },
    { key: "role", label: "Role", width: 35 },
    { key: "department", label: "Department", width: 42 },
    { key: "email", label: "Email", width: 57 },
  ], members.map((member) => ({
    name: member.name,
    role: member.position || member.role,
    department: member.department,
    email: member.email,
  })), "No team members are recorded for this report.");

  const performance = teamReport?.performanceSummary || summarizeTasks(teamReport?.tasks || []);
  drawSectionHeading(doc, layout, "Team Performance Summary");
  drawCards(doc, layout, [
    { label: "Tasks Assigned", value: performance.totalTasks ?? performance.total },
    { label: "Tasks Completed", value: performance.completedTasks ?? performance.completed },
    { label: "Pending Tasks", value: performance.pendingTasks ?? performance.pending },
    { label: "In Progress Tasks", value: performance.inProgressTasks ?? performance.inProgress },
    { label: "Delayed Tasks", value: performance.delayedTasks ?? performance.delayed },
    { label: "Task Completion", value: formatPercent(performance.completionRate) },
  ]);
};

const drawRoleAttendanceAndLeave = (doc, layout, teamReport) => {
  const attendance = teamReport?.attendanceSummary;
  const leaveSummary = teamReport?.leaveSummary;
  if (attendance) {
    drawSectionHeading(doc, layout, "Team Attendance Summary");
    drawCards(doc, layout, [
      { label: "Team Check-ins", value: attendance.totalCheckIns },
      { label: "Present Days", value: attendance.presentDays },
      { label: "Overtime Days", value: attendance.overtimeDays },
    ]);
  }
  if (leaveSummary) {
    drawSectionHeading(doc, layout, "Team Leave Summary");
    drawCards(doc, layout, [
      { label: "Leave Applications", value: leaveSummary.total },
      { label: "Approved Leaves", value: leaveSummary.approved },
      { label: "Pending Leaves", value: leaveSummary.pending },
      { label: "Rejected Leaves", value: leaveSummary.rejected },
    ]);
  }
};

const drawWorkActivities = (doc, layout, workLogs = []) => {
  const rows = workLogs.flatMap((log) => (log.entries || []).map((entry) => ({
    date: formatDate(log.date),
    activity: entry.activity,
    project: entry.project?.name || "—",
    status: entry.status,
  })));
  drawSectionHeading(doc, layout, "Business Analysis & Work Activities");
  drawTable(doc, layout, [
    { key: "date", label: "Date", width: 27 },
    { key: "activity", label: "Activity / Documentation", width: 82 },
    { key: "project", label: "Project", width: 43 },
    { key: "status", label: "Status", width: 28 },
  ], rows, "No work activity or documentation entries are available.");
};

export const createPerformanceReportPdf = async (reportData, { leaveStats = null, logoUrl } = {}) => {
  if (!reportData?.user) throw new Error("Report data is unavailable");

  const { user } = reportData;
  const roleType = roleTypeForReport(user);
  const title = reportTitleForRole(roleType);
  const logo = await loadLogo(logoUrl);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const layout = {
    y: 49,
    logo,
    title,
    generatedAt: formatDate(new Date()),
  };
  drawHeader(doc, layout);

  drawSectionHeading(doc, layout, "Employee Information");
  const roleLabel = roleType === "employee"
    ? "Employee"
    : roleType === "ba" ? "Business Analyst" : roleType === "team-lead" ? "Team Lead" : "Tech Lead";
  drawInformationGrid(doc, layout, [
    { label: "Employee Name", value: user.name },
    { label: "Employee ID", value: user.employeeId || user._id },
    { label: "Designation", value: user.position },
    { label: "Department", value: user.department },
    { label: "Role", value: roleLabel },
    { label: "Email", value: user.email },
  ]);

  const attendances = reportData.attendances || [];
  const overtimeDays = attendances.filter((attendance) =>
    ["over-time", "overtime"].includes((attendance.status || "").toLowerCase())
  ).length;
  const attendanceMetrics = [
    { label: "Total Attendance Check-ins", value: reportData.performanceSummary?.totalAttendance ?? 0 },
    { label: "Present Days", value: attendances.filter((attendance) => (attendance.status || "").toLowerCase() === "present").length },
    { label: "Absent Days", value: attendances.filter((attendance) => (attendance.status || "").toLowerCase() === "absent").length },
    { label: "Overtime Days", value: overtimeDays },
  ];
  if (roleType === "employee" || roleType === "ba") {
    drawSectionHeading(doc, layout, "Attendance Summary");
    drawCards(doc, layout, attendanceMetrics);
  }

  const leaves = reportData.leaves || [];
  if (roleType === "employee" || roleType === "ba") {
    drawSectionHeading(doc, layout, "Leave Summary");
    drawLeaveSummary(doc, layout, leaves, leaveStats);
  }

  if (roleType === "team-lead" || roleType === "tech-lead") {
    drawTeamSummary(doc, layout, reportData.teamReport, roleType);
    if (roleType === "team-lead") drawRoleAttendanceAndLeave(doc, layout, reportData.teamReport);
  }

  drawSectionHeading(doc, layout, roleType === "tech-lead" ? "Technical Projects" : "Project Assignments");
  drawTable(doc, layout, [
    { key: "name", label: "Project Name", width: 54 },
    { key: "status", label: "Status", width: 32 },
    { key: "start", label: "Start Date", width: 31 },
    { key: "deadline", label: "Deadline", width: 31 },
    { key: "progress", label: "Progress", width: 31 },
  ], projectRows(reportData.projects), "No project assignments are available.");

  const tasks = roleType === "team-lead" || roleType === "tech-lead"
    ? reportData.teamReport?.tasks || []
    : reportData.tasks || [];
  const performance = roleType === "team-lead" || roleType === "tech-lead"
    ? reportData.teamReport?.performanceSummary || summarizeTasks(tasks)
    : summarizeTasks(tasks);
  drawSectionHeading(doc, layout, roleType === "ba" ? "Business Analysis Task Summary" : "Performance Summary");
  drawCards(doc, layout, [
    { label: "Total Tasks Assigned", value: performance.totalTasks ?? performance.total },
    { label: "Completed Tasks", value: performance.completedTasks ?? performance.completed },
    { label: "Pending Tasks", value: performance.pendingTasks ?? performance.pending },
    { label: "In Progress Tasks", value: performance.inProgressTasks ?? performance.inProgress },
    { label: "Delayed Tasks", value: performance.delayedTasks ?? performance.delayed },
    { label: "Task Completion", value: formatPercent(performance.completionRate) },
  ]);

  drawSectionHeading(doc, layout, roleType === "ba" ? "Business Analysis Tasks" : "Task Assignments");
  drawTable(doc, layout, [
    { key: "task", label: "Task", width: 54 },
    { key: "assignee", label: "Assignee", width: 32 },
    { key: "project", label: "Project", width: 34 },
    { key: "status", label: "Status", width: 28 },
    { key: "deadline", label: "Deadline", width: 31 },
  ], taskRows(tasks, user.name), "No task assignments are available.");

  if (roleType === "ba") drawWorkActivities(doc, layout, reportData.workLogs || []);

  const pageCount = doc.getNumberOfPages();
  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    doc.setPage(pageNumber);
    drawFooter(doc, pageNumber, pageCount);
  }

  return doc;
};

export const generatePerformanceReportPdf = async (reportData, options) => {
  const doc = await createPerformanceReportPdf(reportData, options);
  doc.save(filenameForUser(reportData.user));
};
