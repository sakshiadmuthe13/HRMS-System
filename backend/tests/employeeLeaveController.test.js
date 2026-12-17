import assert from "node:assert/strict";
import test from "node:test";
import Leave from "../models/Leave.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";
import { applyLeave, getMyLeaves } from "../controllers/employeeController.js";

const createResponse = () => ({
  statusCode: null,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test("employee leave summary returns stored Paid or Unpaid salary payment status", async () => {
  const originalFind = Leave.find;
  const originalFindById = User.findById;
  const actualLeaves = [
    {
      _id: "leave-1",
      status: "Pending",
      fromDate: new Date("2026-12-20T00:00:00.000Z"),
      toDate: new Date("2026-12-21T00:00:00.000Z"),
      totalDays: 2,
    },
    {
      _id: "leave-2",
      status: "Cancelled",
      fromDate: new Date("2026-12-22T00:00:00.000Z"),
      toDate: new Date("2026-12-22T00:00:00.000Z"),
      totalDays: 1,
    },
  ];
  Leave.find = (query) => {
    assert.deepEqual(query, { user: "employee-1" });
    return { sort: async () => actualLeaves };
  };

  try {
    for (const salaryPaymentStatus of ["Paid", "Unpaid"]) {
      User.findById = (id) => {
        assert.equal(id, "employee-1");
        return {
          select: async (fields) => {
            assert.equal(fields, "leaveAllowance salaryPaymentStatus");
            return { leaveAllowance: 12, salaryPaymentStatus };
          },
        };
      };

      const response = createResponse();
      await getMyLeaves({ user: { _id: "employee-1" } }, response);

      assert.equal(response.statusCode, 200);
      assert.equal(response.body.salaryPaymentStatus, salaryPaymentStatus);
      assert.deepEqual(response.body.leaves, actualLeaves);
    }
  } finally {
    Leave.find = originalFind;
    User.findById = originalFindById;
  }
});

test("employee leave application creates notifications for Admin and HR", async () => {
  const originalCreate = Leave.create;
  const originalUserFind = User.find;
  const originalNotificationSave = Notification.prototype.save;
  const notificationRoles = [];

  Leave.create = async (data) => ({ _id: "leave-hr-test", ...data });
  User.find = async () => [];
  Notification.prototype.save = async function save() {
    notificationRoles.push(this.role);
    return this;
  };

  const response = createResponse();
  try {
    await applyLeave({
      user: { _id: "employee-1", name: "Test Employee", email: "employee@example.com" },
      body: {
        leaveType: "Sick",
        reason: "Medical appointment",
        fromDate: "2026-12-20",
        toDate: "2026-12-21",
      },
    }, response);
  } finally {
    Leave.create = originalCreate;
    User.find = originalUserFind;
    Notification.prototype.save = originalNotificationSave;
  }

  assert.equal(response.statusCode, 201);
  assert.deepEqual(notificationRoles, ["admin", "hr"]);
});
