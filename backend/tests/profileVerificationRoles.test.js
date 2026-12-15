import assert from "node:assert/strict";
import test from "node:test";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import { getEmployeesForVerification } from "../controllers/adminController.js";
import { getNotifications, markAsRead, markAllAsRead } from "../controllers/notificationController.js";
import { notifyProfileDocumentUpload } from "../utils/profileDocumentNotifications.js";
import mongoose from "mongoose";

test("profile verification includes uploaded documents for employee, team lead, tech lead, and HR roles", async () => {
  const originalFind = User.find;
  let capturedQuery;
  const roles = ["employee", "team_lead", "tech_lead", "hr"];
  const records = roles.map((role, index) => ({
    _id: `user-${index}`,
    name: `User ${index}`,
    email: `user${index}@example.com`,
    role,
    documents: {
      panCard: {
        path: `/uploads/${role}-pan.pdf`,
        verified: false,
        uploadedAt: new Date("2026-01-01T00:00:00.000Z"),
        rejectionReason: "",
      },
    },
  }));

  User.find = (query) => {
    capturedQuery = query;
    return {
      select() {
        return this;
      },
      async lean() {
        return records;
      },
    };
  };

  const response = {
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
  };

  try {
    await getEmployeesForVerification({}, response);
  } finally {
    User.find = originalFind;
  }

  assert.deepEqual(capturedQuery, { role: { $in: ["employee", "leader", "team_lead", "tech_lead", "hr"] } });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.map((user) => user.role), roles);
  assert.ok(response.body.every((user) => user.documents.panCard.path && user.hasPendingDocuments));
});

test("profile document uploads notify HR and admin for every uploader role", async () => {
  const originalSave = Notification.prototype.save;
  const savedNotifications = [];
  Notification.prototype.save = async function save() {
    savedNotifications.push(this.toObject());
    return this;
  };

  try {
    const roles = ["employee", "team_lead", "tech_lead", "hr"];
    for (const role of roles) {
      const userId = new mongoose.Types.ObjectId();
      const user = {
        _id: userId,
        name: "Test Uploader",
        role,
        documents: {
          panCard: { uploadedAt: new Date("2026-01-02T00:00:00.000Z") },
        },
      };

      await notifyProfileDocumentUpload(user, { panCard: "/uploads/pan-card.pdf" });

      const pair = savedNotifications.splice(0);
      assert.deepEqual(pair.map((notification) => notification.role).sort(), ["admin", "hr"]);
      assert.ok(pair.every((notification) => notification.triggeredBy.equals(userId)));
      assert.ok(pair.every((notification) => notification.relatedUser.equals(userId)));
      assert.ok(pair.every((notification) => notification.documentTypes.includes("panCard")));
      assert.ok(pair.every((notification) => notification.uploadEventKey));
      assert.ok(pair.every((notification) => notification.message.includes("Test Uploader")));
      const roleLabel = role === "employee" ? "Employee" : role === "hr" ? "HR" : role.replace("_", " ");
      assert.ok(pair.every((notification) => notification.message.toLowerCase().includes(`(${roleLabel.toLowerCase()})`)));
      assert.ok(pair.every((notification) => notification.message.includes("Pan Card")));
      assert.ok(pair.every((notification) => notification.message.includes("2026-01-02")));
    }
  } finally {
    Notification.prototype.save = originalSave;
  }
});

test("reprocessing the same profile upload reuses its role-specific notification keys", async () => {
  const originalSave = Notification.prototype.save;
  const savedNotifications = [];
  Notification.prototype.save = async function save() {
    savedNotifications.push(this.toObject());
    return this;
  };
  const user = {
    _id: new mongoose.Types.ObjectId(),
    name: "Test Uploader",
    role: "hr",
    documents: { panCard: { uploadedAt: new Date("2026-01-02T00:00:00.000Z") } },
  };

  try {
    await notifyProfileDocumentUpload(user, { panCard: "/uploads/pan-card.pdf" });
    const firstKeys = new Map(savedNotifications.splice(0).map((notification) => [notification.role, notification.uploadEventKey]));
    await notifyProfileDocumentUpload(user, { panCard: "/uploads/pan-card.pdf" });
    const secondKeys = new Map(savedNotifications.splice(0).map((notification) => [notification.role, notification.uploadEventKey]));

    assert.deepEqual([...secondKeys], [...firstKeys]);
  } finally {
    Notification.prototype.save = originalSave;
  }
});

test("profile document uploads do not create notifications when no files were uploaded", async () => {
  const originalSave = Notification.prototype.save;
  let saveCount = 0;
  Notification.prototype.save = async function save() {
    saveCount += 1;
    return this;
  };

  try {
    await notifyProfileDocumentUpload({ _id: new mongoose.Types.ObjectId(), name: "Test", role: "employee" }, {});
    assert.equal(saveCount, 0);
  } finally {
    Notification.prototype.save = originalSave;
  }
});

test("notification API suppresses duplicate profile upload messages in the same second", async () => {
  const originalFind = Notification.find;
  const relatedUser = new mongoose.Types.ObjectId();
  const message = "New profile document uploaded and waiting for verification: Priya (HR) uploaded Passport Size Photograph on 2026-12-12. Click to review the profile verification record.";
  const duplicateNotifications = [
    {
      _id: "duplicate-read",
      role: "hr",
      relatedUser,
      documentTypes: ["passportPhoto"],
      message,
      timestamp: new Date("2026-12-12T11:59:43.100Z"),
      readStatus: true,
    },
    {
      _id: "duplicate-unread",
      role: "hr",
      relatedUser,
      documentTypes: ["passportPhoto"],
      message,
      timestamp: new Date("2026-12-12T11:59:43.800Z"),
      readStatus: false,
    },
    {
      _id: "later-upload",
      role: "hr",
      relatedUser,
      documentTypes: ["passportPhoto"],
      message,
      timestamp: new Date("2026-12-12T11:59:45.000Z"),
      readStatus: false,
    },
  ];

  Notification.find = () => ({ sort: async () => duplicateNotifications });
  const response = {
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
  };

  try {
    await getNotifications({ params: { userId: "recipient-id" }, user: { _id: "recipient-id", role: "hr" } }, response);
  } finally {
    Notification.find = originalFind;
  }

  assert.equal(response.body.length, 2);
  assert.equal(response.body[0]._id, "duplicate-unread");
  assert.equal(response.body[1]._id, "later-upload");
});

test("notification API returns role-targeted profile uploads to both HR and admin", async () => {
  const originalFind = Notification.find;
  const roles = ["hr", "admin"];

  try {
    for (const role of roles) {
      let capturedQuery;
      Notification.find = (query) => {
        capturedQuery = query;
        return { sort: async () => [{ role, message: "New profile document uploaded" }] };
      };

      const response = {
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
      };

      await getNotifications({ params: { userId: "recipient-id" }, user: { _id: "recipient-id", role } }, response);

      assert.equal(response.statusCode, 200);
      assert.deepEqual(capturedQuery.$or[1].role.$in, [role]);
      assert.equal(response.body[0].role, role);
    }
  } finally {
    Notification.find = originalFind;
  }
});

test("notification API rejects attempts to read another user's notifications", async () => {
  const originalFind = Notification.find;
  let queryWasRun = false;
  Notification.find = () => {
    queryWasRun = true;
    return { sort: async () => [] };
  };
  const response = {
    statusCode: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };

  try {
    await getNotifications({ params: { userId: "other-user" }, user: { _id: "signed-in-user", role: "employee" } }, response);
  } finally {
    Notification.find = originalFind;
  }

  assert.equal(response.statusCode, 403);
  assert.equal(queryWasRun, false);
});

test("mark-as-read only updates a notification accessible to the signed-in user", async () => {
  const originalFindOneAndUpdate = Notification.findOneAndUpdate;
  let query;
  Notification.findOneAndUpdate = async (filter) => {
    query = filter;
    return null;
  };
  const response = {
    statusCode: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };

  try {
    await markAsRead({ params: { id: "notification-id" }, user: { _id: "signed-in-user", role: "employee" } }, response);
  } finally {
    Notification.findOneAndUpdate = originalFindOneAndUpdate;
  }

  assert.equal(response.statusCode, 404);
  assert.equal(query._id, "notification-id");
  assert.deepEqual(query.$or[0], { recipient: "signed-in-user" });
  assert.deepEqual(query.$or[1], { role: { $in: ["employee"] }, recipient: { $exists: false } });
});

test("mark-all-as-read cannot target another user's notifications", async () => {
  const originalUpdateMany = Notification.updateMany;
  let queryWasRun = false;
  Notification.updateMany = async () => { queryWasRun = true; };
  const response = {
    statusCode: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };

  try {
    await markAllAsRead({ params: { userId: "other-user" }, user: { _id: "signed-in-user", role: "employee" } }, response);
  } finally {
    Notification.updateMany = originalUpdateMany;
  }

  assert.equal(response.statusCode, 403);
  assert.equal(queryWasRun, false);
});
