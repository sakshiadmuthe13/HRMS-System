import assert from "node:assert/strict";
import test from "node:test";
import { createPerformanceReportPdf } from "../src/utils/performanceReportPdf.js";

const task = {
  description: "Review delivery milestones",
  status: "In Progress",
  deadline: "2026-12-30",
  assignedTo: { name: "Team Member" },
  project: { name: "Project Alpha" },
};

const teamReport = {
  teams: [{
    name: "Engineering",
    leader: { name: "Team Lead" },
    members: [{
      _id: "member-1",
      name: "Team Member",
      email: "member@example.test",
      position: "Engineer",
      department: "Technical",
    }],
  }],
  tasks: [task],
  performanceSummary: {
    totalTasks: 1,
    completedTasks: 0,
    pendingTasks: 0,
    inProgressTasks: 1,
    delayedTasks: 0,
    completionRate: "0.0",
  },
  attendanceSummary: { totalCheckIns: 1, presentDays: 1, overtimeDays: 0 },
  leaveSummary: { total: 1, approved: 1, pending: 0, rejected: 0 },
};

const createReportData = (role, position, index) => {
  const user = {
    _id: `user-${index}`,
    employeeId: `QTI-${index}`,
    name: `Report User ${index}`,
    email: `user${index}@example.test`,
    role,
    position,
    department: "Technical",
  };
  return {
    user,
    attendances: [{ status: "Present" }, { status: "Absent" }, { status: "Over-time" }],
    leaves: [{ status: "Approved" }, { status: "Pending" }],
    projects: [{
      name: "Project Alpha",
      status: "In Progress",
      startDate: "2026-01-01",
      endDate: "2026-12-30",
      completion: 55,
    }],
    tasks: [task],
    workLogs: [{
      date: "2026-12-01",
      entries: [{ activity: "Requirements review", status: "Completed", project: { name: "Project Alpha" } }],
    }],
    performanceSummary: { totalAttendance: 1, presentDays: 1 },
    ...(role === "leader" || role === "tech_lead" ? { teamReport } : {}),
  };
};

test("renders role-specific report sections with a consistent PDF header and footer", async () => {
  const cases = [
    {
      user: ["employee", "Developer"],
      title: "Employee Performance Report",
      sections: ["Attendance Summary", "Leave Summary", "Project Assignments"],
      excluded: "Team Overview",
    },
    {
      user: ["leader", "Team Lead"],
      title: "Team Lead Performance Report",
      sections: ["Team Overview", "Team Members", "Team Attendance Summary", "Team Leave Summary"],
    },
    {
      user: ["tech_lead", "Tech Lead"],
      title: "Tech Lead Performance Report",
      sections: ["Technical Team Overview", "Technical Projects", "Team Performance Summary"],
    },
    {
      user: ["employee", "BA"],
      title: "Business Analyst Performance Report",
      sections: ["Business Analysis Task Summary", "Business Analysis & Work Activities"],
    },
  ];

  for (const [index, reportCase] of cases.entries()) {
    const reportData = createReportData(...reportCase.user, index);
    const doc = await createPerformanceReportPdf(reportData);
    const pdf = doc.output();

    assert.ok(pdf.startsWith("%PDF-"));
    assert.ok(pdf.includes(reportCase.title));
    assert.ok(pdf.includes("QIRO TECH Innovation Pvt. Ltd."));
    assert.ok(pdf.includes("Employee Information"));
    assert.ok(pdf.includes(`Page 1 of ${doc.getNumberOfPages()}`));
    reportCase.sections.forEach((section) => assert.ok(pdf.includes(section), `missing ${section}`));
    if (reportCase.excluded) assert.ok(!pdf.includes(reportCase.excluded));
    assert.ok(!pdf.includes("Paid Leave Days"));
  }
});

test("repeats table headers and page numbering for long task reports", async () => {
  const reportData = createReportData("employee", "Developer", 5);
  reportData.tasks = Array.from({ length: 60 }, (_, index) => ({
    ...task,
    description: `Task ${index + 1}: review delivery milestones and report progress`,
  }));
  const doc = await createPerformanceReportPdf(reportData);
  const pdf = doc.output();

  assert.ok(doc.getNumberOfPages() > 1);
  assert.ok(pdf.includes(`Page 1 of ${doc.getNumberOfPages()}`));
  assert.ok(pdf.includes(`Page ${doc.getNumberOfPages()} of ${doc.getNumberOfPages()}`));
  assert.ok(pdf.includes("Task Assignments"));
});
