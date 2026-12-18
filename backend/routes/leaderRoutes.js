// routes/leaderRoutes.js
import express from "express";
import {
  getLeaderTeams,
  getLeaderProjects,
  updateLeaderProjectStatus,
  leaderCheckIn,
  leaderCheckOut,
  leaderStartBreak,
  leaderEndBreak,
  getLeaderAttendance,
  assignTask,
  updateTaskByAdminLeader,
  deleteTaskByAdminLeader,
  getTasksAssignedByLeader,
  getTeamMembersByProject,
  applyLeaderLeave,
  getMyLeaderLeaves,
  getLeaderTeamLeaves,
  getLeaderDailyWorkLogs,
  updateMyLeaderLeave,
  getLeaderDashboardSummary,
  getLeaderDashboardAnalytics,
  getTeamAttendance,
  getMyLeaderProfile,
  updateMyLeaderProfile,
  searchEmployeesForLeader,
  getTodayCelebrations,
  getHolidaysForLeader,
} from "../controllers/leaderController.js";
import {
  getAssignedInterviews,
  submitInterviewDecision,
} from "../controllers/hiringCandidateController.js";
import { addWorkLogEntry, getWorkLogAvailability, updateWorkLogEntry } from "../controllers/employeeController.js";
import {
  createTeam,
  updateTeam,
  deleteTeam,
  getAllProjects,
  createProject,
  updateProject,
  deleteProject,
  getAllLeadersAdmin,
  getAllEmployeesAdmin,
} from "../controllers/adminController.js";
import { denyAdminMutation, protectLeader, protectLeaderOrAdmin } from "../middleware/authMiddleware.js";
import { handleMultipleUploads, uploadSingleFile, uploadToImageKit, uploadAnyFiles, uploadFilesToImageKit, uploadTaskAttachments, uploadTaskAttachmentsToImageKit } from "../middleware/uploadMiddleware.js";

const router = express.Router();

// Leader’s teams
router.get("/teams", protectLeader, getLeaderTeams);

// Leader’s projects
router.get("/projects", protectLeader, getLeaderProjects);
router.patch("/projects/:id/status", protectLeader, updateLeaderProjectStatus);

// Team management routes (Leader CRUD)
router.get("/all-teams", protectLeader, getLeaderTeams);
router.post("/teams", protectLeader, createTeam);
router.put("/teams/:id", protectLeader, updateTeam);
router.delete("/teams/:id", protectLeader, deleteTeam);

// Project management routes (Leader CRUD)
router.get("/all-projects", protectLeader, getAllProjects);
router.post("/projects", protectLeader, createProject);
router.put("/projects/:id", protectLeader, updateProject);
router.delete("/projects/:id", protectLeader, deleteProject);

// User retrieval routes for dropdowns
router.get("/all-leaders", protectLeader, getAllLeadersAdmin);
router.get("/all-employees", protectLeader, getAllEmployeesAdmin);

// Attendance management
router.post("/attendance/checkin", protectLeader, leaderCheckIn);
router.post("/attendance/checkout", protectLeader, leaderCheckOut);
router.post("/attendance/break/start", protectLeader, leaderStartBreak);
router.post("/attendance/break/end", protectLeader, leaderEndBreak);
router.get("/attendance", protectLeader, getLeaderAttendance);

// Task management
router.post("/assign-task", protectLeaderOrAdmin, denyAdminMutation, uploadTaskAttachments, uploadTaskAttachmentsToImageKit, assignTask);
router.put("/tasks/:taskId", protectLeaderOrAdmin, denyAdminMutation, uploadSingleFile, uploadToImageKit, updateTaskByAdminLeader);
router.delete("/tasks/:taskId", protectLeaderOrAdmin, denyAdminMutation, deleteTaskByAdminLeader);
router.get("/my-assigned-tasks", protectLeader, getTasksAssignedByLeader);
router.get("/team-members", protectLeader, getTeamMembersByProject);

// leaves
router.post("/leave/apply", protectLeader, applyLeaderLeave);
router.get("/leave/my", protectLeader, getMyLeaderLeaves);
router.get("/leave/team", protectLeader, getLeaderTeamLeaves);
router.patch("/leave/:id", protectLeader, updateMyLeaderLeave);

// dashboard
router.get("/dashboard", protectLeader, getLeaderDashboardSummary);
router.get("/dashboard-analytics", protectLeader, getLeaderDashboardAnalytics);
router.get("/team-attendance", protectLeader, getTeamAttendance);

// profile
router.get("/profile", protectLeader, getMyLeaderProfile);
router.put("/profile", protectLeader, handleMultipleUploads, updateMyLeaderProfile);

// contact employees
router.get("/contact", protectLeader, searchEmployeesForLeader);

// celebrations
router.get("/celebrations/today", protectLeader, getTodayCelebrations);

// holidays (shared with employees)
router.get("/holidays", protectLeader, getHolidaysForLeader);

// Assigned hiring interviews
router.get("/hiring/assigned-interviews", protectLeader, getAssignedInterviews);
router.patch("/hiring/candidates/:id/interview-decision", protectLeader, submitInterviewDecision);

// work logs
router.post("/work-logs", protectLeader, uploadAnyFiles, uploadFilesToImageKit, addWorkLogEntry);
router.get("/work-logs/availability", protectLeader, getWorkLogAvailability);
router.get("/work-logs", protectLeader, getLeaderDailyWorkLogs);
router.put("/work-logs/:userId/:entryId", protectLeader, updateWorkLogEntry);

export default router;

