import assert from "node:assert/strict";
import test from "node:test";
import Project from "../models/Project.js";
import Team from "../models/Team.js";
import { getLeaderProjects, updateLeaderProjectStatus } from "../controllers/leaderController.js";

const projectId = "507f1f77bcf86cd799439011";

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

test("Leader project listing preserves the saved status when completion is 100%", async () => {
  const originalTeamFind = Team.find;
  const originalProjectFind = Project.find;
  const project = {
    _id: projectId,
    status: "Cancelled",
    completion: 100,
  };
  Team.find = () => ({
    select: async () => [{ _id: "team-1", projects: [] }],
  });
  Project.find = (query) => {
    assert.deepEqual(query, {
      $or: [
        { assignedTeams: { $in: ["team-1"] } },
        { _id: { $in: [] } },
      ],
    });
    return {
      populate() {
        return this;
      },
      sort: async () => [project],
    };
  };
  const response = createResponse();

  try {
    await getLeaderProjects({ user: { _id: "leader-1" } }, response);
  } finally {
    Team.find = originalTeamFind;
    Project.find = originalProjectFind;
  }

  assert.equal(response.statusCode, 200);
  assert.equal(response.body[0].status, "Cancelled");
  assert.equal(response.body[0].completion, 100);
});

test("Leader status updates are scoped to projects assigned to the leader's teams", async () => {
  const originalTeamFind = Team.find;
  const originalProjectFindOne = Project.findOne;
  const project = {
    _id: projectId,
    status: "Planning",
    completion: 34,
    async save() {},
  };
  Team.find = (query) => {
    assert.deepEqual(query, { leader: "leader-1" });
    return {
      select(fields) {
        assert.equal(fields, "_id projects");
        return Promise.resolve([{ _id: "team-1", projects: ["legacy-project"] }]);
      },
    };
  };
  Project.findOne = async (query) => {
    assert.deepEqual(query, {
      _id: projectId,
      $or: [
        { assignedTeams: { $in: ["team-1"] } },
        { _id: { $in: ["legacy-project"] } },
      ],
    });
    return project;
  };

  const response = createResponse();
  try {
    await updateLeaderProjectStatus(
      { user: { _id: "leader-1" }, params: { id: projectId }, body: { status: "In Progress" } },
      response
    );
  } finally {
    Team.find = originalTeamFind;
    Project.findOne = originalProjectFindOne;
  }

  assert.equal(response.statusCode, 200);
  assert.equal(project.status, "In Progress");
  assert.equal(project.completion, 50);
  assert.deepEqual(response.body, { _id: projectId, status: "In Progress", completion: 50 });
});

test("Leader status updates apply progress mappings and preserve progress for On Hold and Cancelled", async () => {
  const originalTeamFind = Team.find;
  const originalProjectFindOne = Project.findOne;
  const project = {
    _id: projectId,
    status: "Planning",
    completion: 37,
    async save() {},
  };
  Team.find = () => ({ select: async () => [{ _id: "team-1", projects: [] }] });
  Project.findOne = async () => project;

  try {
    for (const [status, completion] of [
      ["To Do", 0],
      ["In Progress", 50],
      ["On Hold", 50],
      ["Completed", 100],
      ["Cancelled", 100],
    ]) {
      const response = createResponse();
      await updateLeaderProjectStatus(
        { user: { _id: "leader-1" }, params: { id: projectId }, body: { status } },
        response
      );
      assert.equal(response.statusCode, 200);
      assert.equal(response.body.completion, completion);
      assert.equal(project.completion, completion);
    }
  } finally {
    Team.find = originalTeamFind;
    Project.findOne = originalProjectFindOne;
  }
});

test("Leader cannot update a project that is not assigned to their teams", async () => {
  const originalTeamFind = Team.find;
  const originalProjectFindOne = Project.findOne;
  Team.find = () => ({ select: async () => [{ _id: "leader-team", projects: [] }] });
  Project.findOne = async (query) => {
    assert.deepEqual(query.$or, [
      { assignedTeams: { $in: ["leader-team"] } },
      { _id: { $in: [] } },
    ]);
    return null;
  };
  const response = createResponse();

  try {
    await updateLeaderProjectStatus(
      { user: { _id: "leader-1" }, params: { id: projectId }, body: { status: "Completed" } },
      response
    );
  } finally {
    Team.find = originalTeamFind;
    Project.findOne = originalProjectFindOne;
  }

  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.body, { message: "Project not found" });
});

test("Leader status updates reject unsupported statuses before querying team projects", async () => {
  const originalTeamFind = Team.find;
  Team.find = () => assert.fail("Invalid status should be rejected before team lookup");
  const response = createResponse();

  try {
    await updateLeaderProjectStatus(
      { user: { _id: "leader-1" }, params: { id: projectId }, body: { status: "Unknown" } },
      response
    );
  } finally {
    Team.find = originalTeamFind;
  }

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, { message: "Invalid project status" });
});
