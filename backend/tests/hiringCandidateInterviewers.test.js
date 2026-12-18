import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import HiringCandidate from "../models/HiringCandidate.js";
import User from "../models/User.js";
import adminRoutes from "../routes/adminRoutes.js";
import hrRoutes from "../routes/hrRoutes.js";
import {
  addCandidate,
  getEligibleInterviewers,
  updateCandidate,
} from "../controllers/hiringCandidateController.js";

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

const createUserQuery = (users) => ({
  select() {
    return this;
  },
  sort() {
    return this;
  },
  lean: async () => users,
});

test("eligible interviewer endpoint returns only supported roles to Admin and HR", async () => {
  const originalFind = User.find;
  const users = [
    { _id: "admin-id", name: "Admin", role: "admin" },
    { _id: "hr-id", name: "HR", role: "hr" },
    { _id: "leader-id", name: "Team Lead", role: "leader", position: "Team Lead" },
    { _id: "team-lead-id", name: "Team Lead Role", role: "team_lead" },
    { _id: "tech-lead-id", name: "Tech Lead", role: "tech_lead" },
    { _id: "employee-id", name: "Employee", role: "employee", position: "Tech Lead" },
    { _id: "manager-id", name: "Manager", role: "manager", position: "Team Lead" },
  ];
  User.find = () => createUserQuery(users);

  const response = createResponse();
  try {
    await getEligibleInterviewers({ user: { role: "admin" } }, response);
    const hrResponse = createResponse();
    await getEligibleInterviewers({ user: { role: "hr" } }, hrResponse);
    assert.deepEqual(hrResponse.body.map((user) => user._id), response.body.map((user) => user._id));
  } finally {
    User.find = originalFind;
  }

  assert.equal(response.statusCode, null);
  assert.deepEqual(response.body.map((user) => user._id), [
    "leader-id",
    "team-lead-id",
    "tech-lead-id",
  ]);

  const unauthorizedResponse = createResponse();
  await getEligibleInterviewers({ user: { role: "manager" } }, unauthorizedResponse);
  assert.equal(unauthorizedResponse.statusCode, 403);
});

test("Admin and HR hiring routers expose the eligible-interviewer endpoint", () => {
  for (const router of [adminRoutes, hrRoutes]) {
    const hasInterviewerRoute = router.stack.some((layer) => (
      layer.route?.path === "/hiring/interviewers" && layer.route.methods.get
    ));
    assert.equal(hasInterviewerRoute, true);
  }
});

test("candidate creation validates and persists multiple interviewer references", async () => {
  const originalUserFind = User.find;
  const originalCreate = HiringCandidate.create;
  const interviewerId = new mongoose.Types.ObjectId().toString();
  const secondInterviewerId = new mongoose.Types.ObjectId().toString();
  const interviewers = [
    { _id: interviewerId, name: "Amit Deshmukh", role: "team_lead", position: "Team Lead" },
    { _id: secondInterviewerId, name: "Sneha Joshi", role: "tech_lead", position: "Tech Lead" },
  ];
  let createdData;
  User.find = () => createUserQuery(interviewers);
  HiringCandidate.create = async (data) => {
    createdData = data;
    return data;
  };

  const response = createResponse();
  try {
    await addCandidate(
      {
        user: { role: "hr" },
        body: {
          name: "Candidate",
          phone: "1234567890",
          email: "candidate@example.com",
          source: "LinkedIn",
          role: "Developer",
          interviewers: JSON.stringify([interviewerId, secondInterviewerId]),
        },
      },
      response
    );
  } finally {
    User.find = originalUserFind;
    HiringCandidate.create = originalCreate;
  }

  assert.equal(response.statusCode, 201);
  assert.deepEqual(createdData.interviewers, [interviewerId, secondInterviewerId]);
  assert.deepEqual(response.body.interviewers, [interviewerId, secondInterviewerId]);
});

test("candidate creation rejects duplicate or unsupported interviewer IDs", async () => {
  const originalUserFind = User.find;
  const originalCreate = HiringCandidate.create;
  const interviewerId = new mongoose.Types.ObjectId().toString();
  let userLookups = 0;
  let candidateCreates = 0;
  User.find = () => {
    userLookups += 1;
    return createUserQuery([{ _id: interviewerId, role: "employee", position: "Tech Lead" }]);
  };
  HiringCandidate.create = async () => {
    candidateCreates += 1;
    return {};
  };

  const duplicateResponse = createResponse();
  const unsupportedResponse = createResponse();
  try {
    await addCandidate(
      {
        user: { role: "hr" },
        body: {
          name: "Candidate",
          phone: "1234567890",
          email: "candidate@example.com",
          source: "LinkedIn",
          role: "Developer",
          interviewers: JSON.stringify([interviewerId, interviewerId]),
        },
      },
      duplicateResponse
    );
    await addCandidate(
      {
        user: { role: "admin" },
        body: {
          name: "Candidate",
          phone: "1234567890",
          email: "candidate@example.com",
          source: "LinkedIn",
          role: "Developer",
          interviewers: JSON.stringify([interviewerId]),
        },
      },
      unsupportedResponse
    );
  } finally {
    User.find = originalUserFind;
    HiringCandidate.create = originalCreate;
  }

  assert.equal(duplicateResponse.statusCode, 400);
  assert.match(duplicateResponse.body.message, /more than once/);
  assert.equal(unsupportedResponse.statusCode, 400);
  assert.match(unsupportedResponse.body.message, /Only Team Lead and Tech Lead/);
  assert.equal(userLookups, 1);
  assert.equal(candidateCreates, 0);
});

test("candidate assignment rejects Admin and HR interviewer IDs", async () => {
  const originalUserFind = User.find;
  const originalCreate = HiringCandidate.create;
  const adminId = new mongoose.Types.ObjectId().toString();
  const hrId = new mongoose.Types.ObjectId().toString();
  const usersById = new Map([
    [adminId, { _id: adminId, role: "admin" }],
    [hrId, { _id: hrId, role: "hr" }],
  ]);
  let candidateCreates = 0;
  User.find = (query) => createUserQuery(query._id.$in.map((id) => usersById.get(id)));
  HiringCandidate.create = async () => {
    candidateCreates += 1;
    return {};
  };

  const responses = [];
  try {
    for (const interviewerId of [adminId, hrId]) {
      const response = createResponse();
      await addCandidate(
        {
          user: { role: "hr" },
          body: {
            name: "Candidate",
            phone: "1234567890",
            email: "candidate@example.com",
            source: "LinkedIn",
            role: "Developer",
            interviewers: JSON.stringify([interviewerId]),
          },
        },
        response
      );
      responses.push(response);
    }
  } finally {
    User.find = originalUserFind;
    HiringCandidate.create = originalCreate;
  }

  assert.deepEqual(responses.map((response) => response.statusCode), [400, 400]);
  assert.ok(responses.every((response) => /Only Team Lead and Tech Lead/.test(response.body.message)));
  assert.equal(candidateCreates, 0);
});

test("candidate interviewer updates require Admin or HR and persist validated IDs", async () => {
  const originalUserFind = User.find;
  const originalFindById = HiringCandidate.findById;
  const interviewerId = new mongoose.Types.ObjectId().toString();
  const interviewer = { _id: interviewerId, role: "tech_lead", position: "Tech Lead" };
  let savedInterviewerIds;
  let populateCalled = false;
  const candidate = {
    finalMailSent: "No",
    vacancy: null,
    logs: [],
    async save() {
      savedInterviewerIds = this.interviewers;
    },
    async populate() {
      populateCalled = true;
      return this;
    },
  };
  User.find = () => createUserQuery([interviewer]);
  HiringCandidate.findById = async () => candidate;

  const unauthorizedResponse = createResponse();
  const authorizedResponse = createResponse();
  try {
    await updateCandidate(
      {
        user: { role: "manager" },
        params: { id: "candidate-id" },
        body: { updates: { interviewers: [interviewerId] } },
      },
      unauthorizedResponse
    );
    await updateCandidate(
      {
        user: { role: "hr" },
        params: { id: "candidate-id" },
        body: { updates: { interviewers: [interviewerId] } },
      },
      authorizedResponse
    );
  } finally {
    User.find = originalUserFind;
    HiringCandidate.findById = originalFindById;
  }

  assert.equal(unauthorizedResponse.statusCode, 403);
  assert.equal(authorizedResponse.statusCode, null);
  assert.deepEqual(savedInterviewerIds, [interviewerId]);
  assert.equal(populateCalled, true);
});
