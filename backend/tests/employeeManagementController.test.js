import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import User from "../models/User.js";
import { denyAdminMutation, denyManagerAdminManagement } from "../middleware/authMiddleware.js";
import { calculateSalaryAttendance } from "../utils/salaryAttendanceCalculator.js";
import { getUserFullView } from "../controllers/adminController.js";
import {
  buildUserData,
  validateReportingAuthorities,
  getManagedUsers,
  createManagedUser,
  updateManagedUser,
  deleteManagedUser,
} from "../controllers/employeeManagementController.js";

const employeeInput = (overrides = {}) => ({
  department: "Technical",
  position: "SDE1",
  name: "Test User",
  email: "TEST.USER@example.com",
  phone: "+91 9876543210",
  role: "employee",
  salaryPaymentStatus: "Unpaid",
  ...overrides,
});

const mockResponse = () => ({
  statusCode: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test("validates department positions and system-role mappings", () => {
  const teamLead = buildUserData(employeeInput({ position: "Team Lead", role: "leader" }));
  assert.equal(teamLead.department, "Technical");
  assert.equal(teamLead.role, "leader");

  const manager = buildUserData(employeeInput({
    department: "Sales",
    position: "Manager",
    role: "manager",
  }));
  assert.equal(manager.department, "Sales");
  assert.equal(manager.position, "Manager");

  const admin = buildUserData(employeeInput({
    department: "HR",
    position: "Admin",
    role: "admin",
  }));
  assert.equal(admin.role, "admin");

  const hr = buildUserData(employeeInput({
    department: "",
    position: "HR",
    role: "hr",
  }));
  assert.equal(hr.role, "hr");
  assert.equal(hr.position, "HR");
  assert.equal(hr.department, undefined);

  assert.throws(
    () => buildUserData(employeeInput({ department: "Sales", position: "SDE1" })),
    /Position does not belong/
  );
  const employeeLeadDesignation = buildUserData(employeeInput({
    position: "Team Lead",
    role: "employee",
  }));
  assert.equal(employeeLeadDesignation.role, "employee");
  assert.equal(employeeLeadDesignation.position, "Team Lead");
});

test("Team Lead and Tech Lead roles remain independent from their position", () => {
  const teamLead = buildUserData(employeeInput({
    role: "team_lead",
    department: "Technical",
    position: "Frontend Developer",
  }));
  const techLead = buildUserData(employeeInput({
    role: "tech_lead",
    department: "Technical",
    position: "Frontend Developer",
  }));

  assert.equal(teamLead.role, "team_lead");
  assert.equal(teamLead.position, "Frontend Developer");
  assert.equal(techLead.role, "tech_lead");
  assert.equal(techLead.position, "Frontend Developer");
});

test("Team Lead and Tech Lead preserve roles across Technical positions", () => {
  for (const role of ["team_lead", "tech_lead"]) {
    for (const position of ["Frontend Developer", "Backend Developer"]) {
      const user = buildUserData(employeeInput({ role, department: "Technical", position }));
      assert.equal(user.role, role);
      assert.equal(user.department, "Technical");
      assert.equal(user.position, position);
    }
  }

  const employee = buildUserData(employeeInput({
    role: "employee",
    department: "Technical",
    position: "Frontend Developer",
  }));
  assert.equal(employee.role, "employee");
  assert.equal(employee.position, "Frontend Developer");
});

test("Team Lead reporting authority rules remain Manager and Admin regardless of designation", async () => {
  const managerId = new mongoose.Types.ObjectId();
  const adminId = new mongoose.Types.ObjectId();
  const teamLeadId = new mongoose.Types.ObjectId();
  const techLeadId = new mongoose.Types.ObjectId();
  const originalFind = User.find;
  User.find = () => ({
    select() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve([
        { _id: managerId, role: "manager", position: "Manager", isActive: true },
        { _id: adminId, role: "admin", position: "Admin", isActive: true },
        { _id: teamLeadId, role: "team_lead", position: "Frontend Developer", isActive: true },
        { _id: techLeadId, role: "tech_lead", position: "Backend Developer", isActive: true },
      ]).then(resolve, reject);
    },
  });

  try {
    const data = buildUserData(employeeInput({
      role: "team_lead",
      department: "Technical",
      position: "Frontend Developer",
      reportingManager: managerId,
      administrativeReporting: adminId,
    }));
    await assert.doesNotReject(() => validateReportingAuthorities(data, undefined, true));

    const employee = buildUserData(employeeInput({
      role: "employee",
      department: "Technical",
      position: "Frontend Developer",
      reportingManager: teamLeadId,
      administrativeReporting: managerId,
      technicalReporting: techLeadId,
    }));
    await assert.doesNotReject(() => validateReportingAuthorities(employee, undefined, true));

    const techLead = buildUserData(employeeInput({
      role: "tech_lead",
      department: "Technical",
      position: "Frontend Developer",
      reportingManager: teamLeadId,
      administrativeReporting: managerId,
      technicalReporting: teamLeadId,
    }));
    await assert.doesNotReject(() => validateReportingAuthorities(techLead, undefined, true));
  } finally {
    User.find = originalFind;
  }
});

test("User schema accepts Manager accounts and salary payment status", async () => {
  const manager = new User({
    name: "Manager User",
    email: "manager@example.com",
    password: "hashed-password",
    department: "Technical",
    position: "Manager",
    role: "manager",
    salaryPaymentStatus: "Unpaid",
  });
  await assert.doesNotReject(() => manager.validate());
});

test("persists Paid salary and omits salary for Unpaid users", () => {
  const unpaid = buildUserData(employeeInput({ salary: "90000" }));
  assert.equal(unpaid.salaryPaymentStatus, "Unpaid");
  assert.equal(Object.hasOwn(unpaid, "salary"), false);

  const paid = buildUserData(employeeInput({
    salaryPaymentStatus: "Paid",
    salary: "90000",
  }));
  assert.equal(paid.salaryPaymentStatus, "Paid");
  assert.equal(paid.salary, 90000);

  assert.throws(
    () => buildUserData(employeeInput({ salaryPaymentStatus: "Paid" })),
    /valid Salary/
  );
});

test("validates DOB format and rejects future dates", () => {
  assert.ok(buildUserData(employeeInput({ dateOfBirth: "01/01/2000" })).dateOfBirth instanceof Date);
  assert.throws(
    () => buildUserData(employeeInput({ dateOfBirth: "31/02/2000" })),
    /Date of Birth is invalid/
  );
  assert.throws(
    () => buildUserData(employeeInput({ dateOfBirth: `01/01/${new Date().getFullYear() + 1}` })),
    /cannot be in the future/
  );
});

test("prevents a user from reporting to themselves", async () => {
  const userId = new mongoose.Types.ObjectId();
  const data = buildUserData(employeeInput({ reportingManager: userId.toString() }));
  await assert.rejects(
    () => validateReportingAuthorities(data, userId),
    /cannot report to themselves/
  );
});

test("keeps administrative reporting for Team Lead, Tech Lead, BA, and HR positions", () => {
  const authorityId = new mongoose.Types.ObjectId();
  const positions = [
    { department: "Technical", position: "Team Lead", role: "leader" },
    { department: "Technical", position: "Tech Lead", role: "leader" },
    { department: "Sales", position: "BA", role: "employee" },
    { department: "HR", position: "HR", role: "hr" },
  ];

  for (const position of positions) {
    const data = buildUserData(employeeInput({
      ...position,
      administrativeReporting: authorityId.toString(),
    }));
    assert.equal(data.administrativeReporting.toString(), authorityId.toString());
  }
});

test("allows non-technical employees to report to eligible technical authorities", async () => {
  const authorityId = new mongoose.Types.ObjectId();
  const authority = {
    _id: authorityId,
    role: "leader",
    department: "Technical",
    isActive: true,
  };
  const originalFind = User.find;
  User.find = () => ({ select: async () => [authority] });

  try {
    const data = buildUserData(employeeInput({
      department: "Sales",
      position: "Sales Executive",
      technicalReporting: authorityId.toString(),
    }));
    assert.equal(data.technicalReporting.toString(), authorityId.toString());
    await validateReportingAuthorities(data);
  } finally {
    User.find = originalFind;
  }
});

test("supports project reporting and prevents self-reporting", async () => {
  const userId = new mongoose.Types.ObjectId();
  const data = buildUserData(employeeInput({ projectReporting: userId.toString() }));
  assert.equal(data.projectReporting.toString(), userId.toString());
  await assert.rejects(
    () => validateReportingAuthorities(data, userId),
    /cannot report to themselves/
  );
});

test("HR management listing excludes Admin accounts", async () => {
  const originalFind = User.find;
  let filter;
  User.find = (query) => {
    filter = query;
    return {
      select() {
        return this;
      },
      sort: async () => [],
    };
  };

  try {
    await getManagedUsers({ user: { role: "hr" } }, mockResponse());
    assert.deepEqual(filter, { role: { $ne: "admin" } });
  } finally {
    User.find = originalFind;
  }
});

test("Manager management listing excludes Admin accounts", async () => {
  const originalFind = User.find;
  let filter;
  User.find = (query) => {
    filter = query;
    return {
      select() {
        return this;
      },
      sort: async () => [],
    };
  };

  try {
    await getManagedUsers({ user: { role: "manager" } }, mockResponse());
    assert.deepEqual(filter, { role: { $ne: "admin" } });
  } finally {
    User.find = originalFind;
  }
});

test("Manager cannot access Admin account management routes", () => {
  const response = {
    statusCode: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let nextCalled = false;

  denyManagerAdminManagement({ user: { role: "manager" } }, response, () => {
    nextCalled = true;
  });

  assert.equal(response.statusCode, 403);
  assert.equal(nextCalled, false);
});

test("HR cannot create, update, or delete Admin accounts", async () => {
  const userId = new mongoose.Types.ObjectId().toString();
  const originalFindById = User.findById;
  const originalFindOneAndDelete = User.findOneAndDelete;

  try {
    const createResponse = mockResponse();
    await createManagedUser({
      user: { role: "hr" },
      body: { role: "admin", password: "password" },
    }, createResponse);
    assert.equal(createResponse.statusCode, 403);

    User.findById = async () => ({
      role: "admin",
      toObject: () => ({ role: "admin" }),
    });
    const updateResponse = mockResponse();
    await updateManagedUser({
      user: { role: "hr" },
      params: { id: userId },
      body: { role: "employee" },
    }, updateResponse);
    assert.equal(updateResponse.statusCode, 403);

    User.findOneAndDelete = async () => null;
    User.findById = () => ({
      select: async () => ({ role: "admin" }),
    });
    const deleteResponse = mockResponse();
    await deleteManagedUser({
      user: { role: "hr", _id: { equals: () => false } },
      params: { id: userId },
    }, deleteResponse);
    assert.equal(deleteResponse.statusCode, 403);
  } finally {
    User.findById = originalFindById;
    User.findOneAndDelete = originalFindOneAndDelete;
  }
});

test("HR cannot view Admin account details", async () => {
  const userId = new mongoose.Types.ObjectId().toString();
  const originalFindById = User.findById;
  const query = {
    select() {
      return this;
    },
    populate() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve({ role: "admin" }).then(resolve, reject);
    },
  };
  User.findById = () => query;

  try {
    const response = mockResponse();
    await getUserFullView({
      user: { role: "hr" },
      params: { id: userId },
    }, response);
    assert.equal(response.statusCode, 403);
  } finally {
    User.findById = originalFindById;
  }
});

test("salary attendance counts only attended days and deducts leave beyond allowance", () => {
  const totals = calculateSalaryAttendance({
    year: 2026,
    monthIndex: 0,
    daysInMonth: 31,
    attendances: [{
      date: new Date(2026, 0, 7),
      status: "Present",
      checkIn: new Date(2026, 0, 7, 9),
      checkOut: new Date(2026, 0, 7, 17),
      total_break_minutes: 0,
    }],
    leaves: [{
      fromDate: new Date(2026, 0, 5),
      toDate: new Date(2026, 0, 6),
      status: "Approved",
    }],
    holidays: [{ date: new Date(2026, 0, 1) }],
    leaveAllowance: 1,
  });

  assert.equal(totals.presentDays, 1);
  assert.equal(totals.leaveDays, 2);
  assert.equal(totals.paidLeaveDays, 1);
  assert.equal(totals.unpaidLeaveDays, 1);
  assert.equal(totals.absentDays, 24);
  assert.equal(totals.unmarkedAbsences, 23);
});

test("salary calculation respects a zero-day leave allowance", () => {
  const totals = calculateSalaryAttendance({
    year: 2026,
    monthIndex: 0,
    daysInMonth: 31,
    attendances: [],
    leaves: [{
      fromDate: new Date(2026, 0, 5),
      toDate: new Date(2026, 0, 5),
      status: "Approved",
    }],
    holidays: [],
    leaveAllowance: 0,
  });

  assert.equal(totals.paidLeaveDays, 0);
  assert.equal(totals.unpaidLeaveDays, 1);
});

test("salary calculation carries paid leave usage across months", () => {
  const totals = calculateSalaryAttendance({
    year: 2026,
    monthIndex: 6,
    daysInMonth: 31,
    attendances: [],
    leaves: [
      {
        fromDate: new Date(2026, 5, 1),
        toDate: new Date(2026, 5, 14),
        status: "Approved",
      },
      {
        fromDate: new Date(2026, 6, 1),
        toDate: new Date(2026, 6, 1),
        status: "Approved",
      },
    ],
    holidays: [],
    leaveAllowance: 12,
  });

  assert.equal(totals.paidLeaveDays, 0);
  assert.equal(totals.unpaidLeaveDays, 1);
});

test("view-only module guard blocks Admin mutations but permits other roles", () => {
  const response = {
    statusCode: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let nextCalled = false;

  denyAdminMutation({ user: { role: "admin" } }, response, () => {
    nextCalled = true;
  });
  assert.equal(response.statusCode, 403);
  assert.equal(nextCalled, false);

  denyAdminMutation({ user: { role: "manager" } }, response, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});
