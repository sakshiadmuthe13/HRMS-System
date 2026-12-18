import Task from "../models/Task.js";

export const TASK_STATUS_PROGRESS = Object.freeze({
  Pending: 0,
  "R&D": 20,
  Development: 50,
  "Under Testing": 75,
  "In Progress": 90,
  Completed: 100,
});

export const calculateProjectTaskProgress = (tasks = []) => {
  const uniqueTasks = new Map();
  tasks.forEach((task, index) => {
    if (!task) return;
    const taskId = task._id === undefined ? `missing-id-${index}` : String(task._id);
    if (!uniqueTasks.has(taskId)) uniqueTasks.set(taskId, task);
  });

  const uniqueTaskList = Array.from(uniqueTasks.values());
  const totalProgress = uniqueTaskList.reduce(
    (total, task) => total + (
      Object.prototype.hasOwnProperty.call(TASK_STATUS_PROGRESS, task.status)
        ? TASK_STATUS_PROGRESS[task.status]
        : 0
    ),
    0
  );
  const totalTasks = uniqueTaskList.length;

  return {
    completion: totalTasks ? Math.round(totalProgress / totalTasks) : 0,
    totalTasks,
    completedTasks: uniqueTaskList.filter((task) => task.status === "Completed").length,
  };
};

export const addTaskProgressToProjects = async (projects = []) => {
  if (!Array.isArray(projects) || projects.length === 0) return [];

  const projectIds = Array.from(new Map(
    projects
      .filter((project) => project?._id !== undefined && project?._id !== null)
      .map((project) => [String(project._id), project._id])
  ).values());
  const tasks = projectIds.length
    ? await Task.find({ project: { $in: projectIds } })
      .select("_id project status")
      .lean()
    : [];
  const tasksByProjectId = new Map();

  tasks.forEach((task) => {
    const projectId = String(task.project);
    if (!tasksByProjectId.has(projectId)) tasksByProjectId.set(projectId, []);
    tasksByProjectId.get(projectId).push(task);
  });

  return projects.map((project) => {
    const projectData = typeof project.toObject === "function" ? project.toObject() : project;
    return {
      ...projectData,
      ...calculateProjectTaskProgress(tasksByProjectId.get(String(project._id)) || []),
    };
  });
};
