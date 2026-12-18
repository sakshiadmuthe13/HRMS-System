import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import HiringCandidate from "../models/HiringCandidate.js";
import Notification from "../models/Notification.js";
import leaderRoutes from "../routes/leaderRoutes.js";
import {
  getCandidates,
  getAssignedInterviews,
  submitInterviewDecision,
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

const createCandidateQuery = (candidate) => ({
  select() {
    return this;
  },
  populate() {
    return this;
  },
  sort: async () => candidate,
});

const createUpdateQuery = (candidate) => ({
  populate() {
    return this;
  },
  then(resolve, reject) {
    return Promise.resolve(candidate).then(resolve, reject);
  },
});

test("Admin/HR candidate listing populates names and roles for interview decisions", async () => {
  const originalFind = HiringCandidate.find;
  const populatePaths = [];
  HiringCandidate.find = () => ({
    populate(path, fields) {
      populatePaths.push([path, fields]);
      return this;
    },
    sort: async () => [],
  });

  const response = createResponse();
  try {
    await getCandidates({}, response);
  } finally {
    HiringCandidate.find = originalFind;
  }

  assert.deepEqual(populatePaths, [
    ["interviewers", "name role position"],
    ["interviewDecisions.interviewer", "name role position"],
    ["interviewScheduledBy", "name role position"],
  ]);
  assert.deepEqual(response.body, []);
});

test("Team Lead and Tech Lead see only interviews assigned to their own user ID", async () => {
  const originalFind = HiringCandidate.find;
  const teamLeadId = new mongoose.Types.ObjectId();
  const techLeadId = new mongoose.Types.ObjectId();
  const candidateId = new mongoose.Types.ObjectId();
  const candidate = {
    toObject: () => ({
      _id: candidateId,
      interviewers: [
        { _id: teamLeadId, name: "Team Lead", role: "team_lead" },
        { _id: techLeadId, name: "Tech Lead", role: "tech_lead" },
      ],
      interviewDecisions: [{ interviewer: teamLeadId, decision: "Selected" }],
      interviewScheduledDate: "2026-12-20",
      interviewScheduledTime: "10:00 AM",
      interviewScheduledBy: { name: "HR User" },
      interviewStatus: null,
    }),
  };
  HiringCandidate.find = (query) => {
    assert.ok([String(teamLeadId), String(techLeadId)].includes(String(query.interviewers)));
    assert.deepEqual(query.interviewScheduledDate, { $exists: true, $nin: [null, ""] });
    assert.deepEqual(query.interviewScheduledTime, { $exists: true, $nin: [null, ""] });
    return createCandidateQuery([candidate]);
  };

  const responses = [];
  try {
    for (const user of [
      { _id: teamLeadId, role: "team_lead" },
      { _id: techLeadId, role: "tech_lead" },
    ]) {
      const response = createResponse();
      await getAssignedInterviews({ user }, response);
      responses.push(response);
    }
  } finally {
    HiringCandidate.find = originalFind;
  }

  for (const response of responses) {
    assert.equal(response.statusCode, null);
    assert.equal(response.body.length, 1);
    assert.equal(response.body[0].interviewRound, "Technical");
    assert.equal(response.body[0].interviewStatus, "Scheduled");
  }
  assert.equal(responses[0].body[0].myDecision, "Selected");
  assert.equal(responses[1].body[0].myDecision, null);
});

test("non-interviewers cannot list assigned interviews", async () => {
  const originalFind = HiringCandidate.find;
  HiringCandidate.find = () => assert.fail("Unauthorized users must not query assigned interviews");

  try {
    for (const user of [
      { _id: new mongoose.Types.ObjectId(), role: "hr" },
      { _id: new mongoose.Types.ObjectId(), role: "manager" },
      { _id: new mongoose.Types.ObjectId(), role: "leader", position: "Project Manager" },
    ]) {
      const response = createResponse();
      await getAssignedInterviews({ user }, response);
      assert.equal(response.statusCode, 403);
    }
  } finally {
    HiringCandidate.find = originalFind;
  }
});

test("interview decisions are stored atomically and update the candidate status", async () => {
  const originalFindOneAndUpdate = HiringCandidate.findOneAndUpdate;
  const reviewerId = new mongoose.Types.ObjectId();
  const candidateId = new mongoose.Types.ObjectId();
  const expectedStatuses = {
    Selected: ["Interview Selected", "Completed"],
    Rejected: ["Closed - Not Shortlisted", "Completed"],
    "On Hold": ["Interview On Hold", "Scheduled"],
  };

  try {
    for (const [decision, [status, interviewStatus]] of Object.entries(expectedStatuses)) {
      const notes = "Candidate demonstrated clear reasoning.";
      let updateFilter;
      let updateDocument;
      HiringCandidate.findOneAndUpdate = (filter, update, options) => {
        updateFilter = filter;
        updateDocument = update;
        assert.deepEqual(options, { new: true, runValidators: true });
        return createUpdateQuery({
          toObject: () => ({
            _id: candidateId,
            status,
            interviewStatus,
            interviewers: [{ _id: reviewerId, name: "Reviewer", role: "team_lead" }],
            interviewScheduledBy: { name: "HR User" },
          }),
        });
      };

      const response = createResponse();
      await submitInterviewDecision(
        {
          user: { _id: reviewerId, role: "team_lead", name: "Reviewer" },
          params: { id: String(candidateId) },
          body: { decision, notes },
        },
        response
      );

      assert.equal(response.statusCode, null);
      assert.equal(String(updateFilter._id), String(candidateId));
      assert.equal(String(updateFilter.interviewers), String(reviewerId));
      assert.equal(updateFilter.interviewStatus.$ne, "Cancelled");
      assert.equal(updateDocument.$set.status, status);
      assert.equal(updateDocument.$set.interviewStatus, interviewStatus);
      assert.equal(updateDocument.$push.interviewDecisions.interviewer, reviewerId);
      assert.equal(updateDocument.$push.interviewDecisions.decision, decision);
      assert.equal(updateDocument.$push.interviewDecisions.notes, notes);
      assert.ok(updateDocument.$push.interviewDecisions.timestamp instanceof Date);
      assert.equal(response.body.interview.myDecision, decision);
      assert.equal(response.body.interview.myNotes, notes);
    }
  } finally {
    HiringCandidate.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("interview decision socket updates include the latest populated decisions", async () => {
  const originalFindOneAndUpdate = HiringCandidate.findOneAndUpdate;
  const originalIo = global.io;
  const reviewerId = new mongoose.Types.ObjectId();
  const candidateId = new mongoose.Types.ObjectId();
  const interviewer = { _id: reviewerId, name: "Reviewer", role: "team_lead", position: "Team Lead" };
  const decision = { interviewer, decision: "Selected", timestamp: new Date("2026-12-18T10:00:00Z") };
  const emitted = [];
  const updatedCandidate = {
    _id: candidateId,
    status: "Interview Selected",
    interviewStatus: "Completed",
    interviewers: [interviewer],
    interviewDecisions: [decision],
    toObject: () => ({
      _id: candidateId,
      status: "Interview Selected",
      interviewStatus: "Completed",
      interviewers: [interviewer],
      interviewDecisions: [decision],
    }),
  };
  HiringCandidate.findOneAndUpdate = () => createUpdateQuery(updatedCandidate);
  global.io = {
    to(room) {
      return {
        emit(eventName, payload) {
          emitted.push({ room, eventName, payload });
        },
      };
    },
  };

  const response = createResponse();
  try {
    await submitInterviewDecision(
      {
        user: { _id: reviewerId, role: "team_lead", name: "Reviewer" },
        params: { id: String(candidateId) },
        body: { decision: "Selected" },
      },
      response
    );
  } finally {
    HiringCandidate.findOneAndUpdate = originalFindOneAndUpdate;
    if (originalIo === undefined) delete global.io;
    else global.io = originalIo;
  }

  const adminEvent = emitted.find((event) => event.room === "role:admin");
  assert.equal(adminEvent?.eventName, "hiring-candidate-updated");
  assert.deepEqual(adminEvent?.payload.interviewers, [interviewer]);
  assert.deepEqual(adminEvent?.payload.interviewDecisions, [decision]);
});

test("decision endpoint rejects invalid decisions and users without an assignment", async () => {
  const originalFindOneAndUpdate = HiringCandidate.findOneAndUpdate;
  let updateCalls = 0;
  HiringCandidate.findOneAndUpdate = () => {
    updateCalls += 1;
    return createUpdateQuery(null);
  };

  const invalidResponse = createResponse();
  const unauthorizedResponse = createResponse();
  const unassignedResponse = createResponse();
  try {
    await submitInterviewDecision(
      {
        user: { _id: new mongoose.Types.ObjectId(), role: "tech_lead", name: "Reviewer" },
        params: { id: "candidate-id" },
        body: { decision: "Maybe" },
      },
      invalidResponse
    );
    await submitInterviewDecision(
      {
        user: { _id: new mongoose.Types.ObjectId(), role: "hr", name: "HR" },
        params: { id: "candidate-id" },
        body: { decision: "Selected" },
      },
      unauthorizedResponse
    );
    await submitInterviewDecision(
      {
        user: { _id: new mongoose.Types.ObjectId(), role: "tech_lead", name: "Reviewer" },
        params: { id: "candidate-id" },
        body: { decision: "Selected" },
      },
      unassignedResponse
    );
  } finally {
    HiringCandidate.findOneAndUpdate = originalFindOneAndUpdate;
  }

  assert.equal(invalidResponse.statusCode, 400);
  assert.equal(unauthorizedResponse.statusCode, 403);
  assert.equal(unassignedResponse.statusCode, 404);
  assert.equal(updateCalls, 1);
});

test("Admin/HR scheduling stores the assigning user and resets interview status", async () => {
  const originalFindById = HiringCandidate.findById;
  const schedulerId = new mongoose.Types.ObjectId();
  const candidate = {
    finalMailSent: "No",
    vacancy: null,
    logs: [],
    async save() {
      return this;
    },
    async populate() {
      return this;
    },
  };
  HiringCandidate.findById = async () => candidate;

  const response = createResponse();
  try {
    await updateCandidate(
      {
        user: { _id: schedulerId, role: "hr" },
        params: { id: "candidate-id" },
        body: {
          updates: {
            interviewScheduledDate: "2026-12-20",
            interviewScheduledTime: "10:00 AM",
          },
        },
      },
      response
    );
  } finally {
    HiringCandidate.findById = originalFindById;
  }

  assert.equal(response.statusCode, null);
  assert.equal(String(candidate.interviewScheduledBy), String(schedulerId));
  assert.equal(candidate.interviewStatus, "Scheduled");
});

test("scheduling an interview notifies only assigned Team Lead and Tech Lead interviewers", async () => {
  const originalFindById = HiringCandidate.findById;
  const originalNotificationSave = Notification.prototype.save;
  const originalIo = global.io;
  const schedulerId = new mongoose.Types.ObjectId();
  const teamLeadId = new mongoose.Types.ObjectId();
  const techLeadId = new mongoose.Types.ObjectId();
  const notificationRecords = [];
  const emitted = [];
  const candidate = {
    name: "Candidate",
    role: "Developer",
    interviewers: [
      { _id: teamLeadId, name: "Team Lead", role: "team_lead", position: "Team Lead" },
      { _id: techLeadId, name: "Tech Lead", role: "tech_lead", position: "Tech Lead" },
    ],
    finalMailSent: "No",
    vacancy: null,
    logs: [],
    async save() {
      return this;
    },
    async populate() {
      return this;
    },
  };
  HiringCandidate.findById = async () => candidate;
  Notification.prototype.save = async function saveNotification() {
    notificationRecords.push({
      message: this.message,
      role: this.role,
      recipient: String(this.recipient),
      triggeredBy: String(this.triggeredBy),
    });
    return this;
  };
  global.io = {
    to(room) {
      return {
        emit(eventName, payload) {
          emitted.push({ room, eventName, payload });
        },
      };
    },
  };

  const response = createResponse();
  try {
    await updateCandidate(
      {
        user: { _id: schedulerId, role: "hr" },
        params: { id: "candidate-id" },
        body: {
          updates: {
            interviewScheduledDate: "2026-12-20",
            interviewScheduledTime: "10:00 AM",
          },
        },
      },
      response
    );
  } finally {
    HiringCandidate.findById = originalFindById;
    Notification.prototype.save = originalNotificationSave;
    if (originalIo === undefined) delete global.io;
    else global.io = originalIo;
  }

  assert.equal(response.statusCode, null);
  assert.deepEqual(notificationRecords.map(({ role, recipient, triggeredBy }) => ({
    role,
    recipient,
    triggeredBy,
  })), [
    { role: "team_lead", recipient: String(teamLeadId), triggeredBy: String(schedulerId) },
    { role: "tech_lead", recipient: String(techLeadId), triggeredBy: String(schedulerId) },
  ]);
  assert.ok(notificationRecords.every(({ message }) => (
    message.includes("Candidate (Developer)") &&
    message.includes("2026-12-20") &&
    message.includes("10:00 AM")
  )));
  assert.deepEqual(
    emitted.filter(({ eventName }) => eventName === "new-notification").map(({ room }) => room),
    [`user:${teamLeadId}`, `user:${techLeadId}`]
  );
});

test("leader router protects assigned interview listing and decision routes", () => {
  const routes = leaderRoutes.stack.filter((layer) => layer.route);

  const assignedInterviewsRoute = routes.find(({ route }) => route.path === "/hiring/assigned-interviews");
  const decisionRoute = routes.find(({ route }) => route.path === "/hiring/candidates/:id/interview-decision");
  assert.ok(assignedInterviewsRoute?.route.methods.get);
  assert.ok(decisionRoute?.route.methods.patch);
  assert.equal(assignedInterviewsRoute.route.stack[0].name, "protectLeader");
  assert.equal(decisionRoute.route.stack[0].name, "protectLeader");
});
