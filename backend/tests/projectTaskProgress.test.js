import assert from "node:assert/strict";
import test from "node:test";
import Project from "../models/Project.js";
import Task from "../models/Task.js";
import Team from "../models/Team.js";
import {
  addTaskProgressToProjects,
  calculateProjectTaskProgress,
  TASK_STATUS_PROGRESS,
} from "../utils/projectTaskProgress.js";
import { getProjectsForEmployee, updateTaskStatus } from "../controllers/employeeController.js";
import { getAllProjects } from "../controllers/adminController.js";

const employeeId = "507f1f77bcf86cd799439011";
const projectId = "507f1f77bcf86cd799439012";
const secondProjectId = "507f1f77bcf86cd799439013";
const emptyProjectId = "507f1f77bcf86cd799439014";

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

test("task statuses map to the requested progress percentages", () => {
  assert.deepEqual(TASK_STATUS_PROGRESS, {
    Pending: 0,
    "R&D": 20,
    Development: 50,
    "Under Testing": 75,
    "In Progress": 90,
    Completed: 100,
  });

  Object.entries(TASK_STATUS_PROGRESS).forEach(([status, completion], index) => {
    assert.deepEqual(calculateProjectTaskProgress([{ _id: `task-${index}`, status }]), {
      completion,
      totalTasks: 1,
      completedTasks: status === "Completed" ? 1 : 0,
    });
  });
});

test("project progress averages unique tasks across employees and handles empty projects", async () => {
  const originalFind = Task.find;
  const tasks = [
    { _id: "task-1", project: projectId, assignedTo: "employee-1", status: "Development" },
    { _id: "task-2", project: projectId, assignedTo: "employee-2", status: "R&D" },
    { _id: "task-3", project: projectId, assignedTo: "employee-3", status: "Completed" },
    { _id: "task-3", project: projectId, assignedTo: "employee-3", status: "Development" },
    { _id: "task-4", project: secondProjectId, assignedTo: "employee-1", status: "Pending" },
    { _id: "task-5", project: secondProjectId, assignedTo: "employee-2", status: "In Progress" },
  ];
  Task.find = (query) => {
    assert.deepEqual(query, { project: { $in: [projectId, secondProjectId, emptyProjectId] } });
    return {
      select(fields) {
        assert.equal(fields, "_id project status");
        return this;
      },
      lean: async () => tasks,
    };
  };

  try {
    const projects = await addTaskProgressToProjects([
      { _id: projectId, completion: 99 },
      { _id: secondProjectId, completion: 88 },
      { _id: emptyProjectId, completion: 77 },
    ]);

    assert.deepEqual(
      projects.map(({ completion, totalTasks, completedTasks }) => ({
        completion,
        totalTasks,
        completedTasks,
      })),
      [
        { completion: 57, totalTasks: 3, completedTasks: 1 },
        { completion: 45, totalTasks: 2, completedTasks: 0 },
        { completion: 0, totalTasks: 0, completedTasks: 0 },
      ]
    );
  } finally {
    Task.find = originalFind;
  }
});

test("project progress is recalculated from current tasks after additions, status changes, reassignment, and deletion", async () => {
  const originalFind = Task.find;
  const projectOne = { _id: projectId, completion: 50 };
  const projectTwo = { _id: secondProjectId, completion: 50 };
  let currentTasks = [];
  Task.find = (query) => {
    assert.deepEqual(query.project.$in.map(String), [projectId, secondProjectId]);
    return {
      select() {
        return this;
      },
      lean: async () => currentTasks,
    };
  };

  try {
    const initial = await addTaskProgressToProjects([projectOne, projectTwo]);
    assert.deepEqual(initial.map((project) => project.completion), [0, 0]);

    currentTasks = [
      { _id: "task-1", project: projectId, status: "Development" },
      { _id: "task-2", project: projectId, status: "Development" },
    ];
    const afterAssignment = await addTaskProgressToProjects([projectOne, projectTwo]);
    assert.deepEqual(afterAssignment.map((project) => project.completion), [50, 0]);

    currentTasks[1].status = "R&D";
    const afterStatusChange = await addTaskProgressToProjects([projectOne, projectTwo]);
    assert.deepEqual(afterStatusChange.map((project) => project.completion), [35, 0]);

    currentTasks[1].status = "Completed";
    const afterCompletion = await addTaskProgressToProjects([projectOne, projectTwo]);
    assert.deepEqual(afterCompletion.map((project) => project.completion), [75, 0]);

    currentTasks[1].project = secondProjectId;
    const afterReassignment = await addTaskProgressToProjects([projectOne, projectTwo]);
    assert.deepEqual(afterReassignment.map((project) => project.completion), [50, 100]);

    currentTasks = currentTasks.filter((task) => task._id !== "task-1");
    const afterDeletion = await addTaskProgressToProjects([projectOne, projectTwo]);
    assert.deepEqual(afterDeletion.map((project) => project.completion), [0, 100]);
  } finally {
    Task.find = originalFind;
  }
});

test("employee project API keeps project-wide progress but counts only employee-assigned tasks", async () => {
  const originalTeamFind = Team.find;
  const originalTaskFind = Task.find;
  const originalProjectFind = Project.find;
  Team.find = (query) => {
    assert.deepEqual(query, { members: employeeId });
    return { select: async () => [{ _id: "team-1" }] };
  };
  Task.find = (query) => {
    if (query.assignedTo) {
      assert.deepEqual(query, { assignedTo: employeeId });
      return {
        select(fields) {
          assert.equal(fields, "_id project status");
          return this;
        },
        lean: async () => [
          { _id: "task-3", project: projectId, status: "Completed" },
        ],
      };
    }
    assert.deepEqual(query, { project: { $in: [projectId] } });
    return {
      select() {
        return this;
      },
      lean: async () => [
        { _id: "task-1", project: projectId, status: "Development" },
        { _id: "task-2", project: projectId, status: "R&D" },
        { _id: "task-3", project: projectId, status: "Completed" },
      ],
    };
  };
  Project.find = (query) => {
    assert.deepEqual(query, {
      $or: [
        { assignedTeams: { $in: ["team-1"] } },
        { _id: { $in: [projectId] } },
      ],
    });
    return {
      populate: async () => [{
        _id: projectId,
        name: "Employee project",
        completion: 11,
        assignedTeams: [],
      }],
    };
  };

  const response = createResponse();
  try {
    await getProjectsForEmployee({ user: { _id: employeeId } }, response);
  } finally {
    Team.find = originalTeamFind;
    Task.find = originalTaskFind;
    Project.find = originalProjectFind;
  }

  assert.equal(response.statusCode, 200);
  assert.equal(response.body[0].completion, 57);
  assert.equal(response.body[0].totalTasks, 1);
  assert.equal(response.body[0].completedTasks, 1);
});

test("admin project API ignores stored completion and returns task-derived progress", async () => {
  const originalProjectFind = Project.find;
  const originalTaskFind = Task.find;
  Project.find = () => ({
    populate: async () => [{
      _id: projectId,
      name: "Admin project",
      status: "Planning",
      completion: 99,
      assignedTeams: [],
    }],
  });
  Task.find = (query) => {
    assert.deepEqual(query, { project: { $in: [projectId] } });
    return {
      select() {
        return this;
      },
      lean: async () => [
        { _id: "task-1", project: projectId, status: "Pending" },
        { _id: "task-2", project: projectId, status: "Completed" },
      ],
    };
  };

  const response = createResponse();
  try {
    await getAllProjects({}, response);
  } finally {
    Project.find = originalProjectFind;
    Task.find = originalTaskFind;
  }

  assert.equal(response.statusCode, 200);
  assert.equal(response.body[0].completion, 50);
  assert.equal(response.body[0].totalTasks, 2);
  assert.equal(response.body[0].completedTasks, 1);
});

test("employee task status updates persist the selected status", async () => {
  const originalFindOne = Task.findOne;
  const originalFindById = Task.findById;
  const task = {
    _id: "task-1",
    assignedTo: employeeId,
    assignedBy: "leader-1",
    description: "Test task",
    async save() {
      this.persistedStatus = this.status;
    },
  };
  Task.findOne = async (query) => {
    assert.deepEqual(query, { _id: "task-1", assignedTo: employeeId });
    return task;
  };
  Task.findById = () => ({
    populate: async () => ({ assignedBy: null }),
  });

  try {
    for (const status of Object.keys(TASK_STATUS_PROGRESS)) {
      const response = createResponse();
      await updateTaskStatus({
        user: { _id: employeeId },
        params: { taskId: "task-1" },
        body: { status },
      }, response);

      assert.equal(response.statusCode, 200);
      assert.equal(task.persistedStatus, status);
      assert.equal(response.body.task.status, status);
    }
  } finally {
    Task.findOne = originalFindOne;
    Task.findById = originalFindById;
  }
});

test("progress calculation returns zero when no tasks exist", () => {
  assert.deepEqual(calculateProjectTaskProgress([]), {
    completion: 0,
    totalTasks: 0,
    completedTasks: 0,
  });
});
