import express from "express";
import { protect } from "../middleware/authMiddleware.js";
import { restrictTo } from "../middleware/roleMiddleware.js";
import { handleMultipleUploads, uploadSingleFile, uploadToImageKit, uploadArray } from "../middleware/uploadMiddleware.js";
import {
  getDashboard,
  getMyProfile,
  updateMyProfile,
  checkIn,
  checkOut,
  startBreak,
  endBreak,
  getAttendance,
  applyLeave,
  getMyLeaves,
  updateMyLeave,
  getAllAttendance,
  getAllLeaves,
  updateLeaveStatus,
  getAllUsersForEmails,
  sendLetterEmail,
  searchEmployeesForHR
} from "../controllers/hrController.js";
import {
  getAllSalaries,
  calculateSalary,
  creditSalary,
  previewSalarySlip,
  getAllEmployeesAdmin,
  getAllLeadersAdmin,
  getAllHRsAdmin,
  getEmployeesForVerification,
  verifyDocument,
  unverifyDocument,
  getPresenceReport,
  getDailyWorkLogsAdmin,
  getUserFullView,
} from "../controllers/adminController.js";
import { updateWorkLogEntry } from "../controllers/employeeController.js";
import {
  addCandidate,
  getCandidates,
  getEligibleInterviewers,
  updateCandidate,
  sendCandidateEmail,
  parseResume
} from "../controllers/hiringCandidateController.js";
import {
  getManagedUsers,
  getReportingAuthorities,
  createManagedUser,
  updateManagedUser,
  deleteManagedUser,
} from "../controllers/employeeManagementController.js";
import {
  getTodayCelebrations,
  getHolidaysForEmployee
} from "../controllers/employeeController.js";

const router = express.Router();

// All routes require authentication and HR role
router.use(protect);
router.use(restrictTo("hr"));

// Dashboard
router.get("/dashboard", getDashboard);

// Profile
router.get("/profile", getMyProfile);
router.put("/profile", handleMultipleUploads, updateMyProfile);

// Self Attendance
router.post("/attendance/checkin", checkIn);
router.post("/attendance/checkout", checkOut);
router.post("/attendance/break/start", startBreak);
router.post("/attendance/break/end", endBreak);
router.get("/attendance", getAttendance);

// Holidays & Celebrations
router.get("/holidays", getHolidaysForEmployee);
router.get("/celebrations/today", getTodayCelebrations);

// Self Leave
router.post("/leave/apply", applyLeave);
router.get("/leave/my", getMyLeaves);
router.patch("/leave/:id", updateMyLeave);

// Management
router.get("/manage/attendance", getAllAttendance);
router.get("/manage/presence-report", getPresenceReport);
router.get("/manage/leaves", getAllLeaves);
router.put("/manage/leave/:id/status", updateLeaveStatus);
router.get("/work-logs", getDailyWorkLogsAdmin);
router.put("/work-logs/:userId/:entryId", updateWorkLogEntry);

// Profile Verification
router.get("/verification/employees", getEmployeesForVerification);
router.patch("/verification/:userId/document/:documentType", verifyDocument);
router.patch("/verification/:userId/document/:documentType/unverify", unverifyDocument);

// Letters and Emails
router.get("/users", getAllUsersForEmails);
router.post("/send-letter", uploadSingleFile, sendLetterEmail);

// Salary Management
router.get("/salary", getAllSalaries);
router.post("/salary/calculate", calculateSalary);
router.post("/salary/credit", creditSalary);
router.get("/salary/slip/:id", previewSalarySlip);

// Users (for dropdowns)
router.get("/employees", getAllEmployeesAdmin);
router.get("/leaders", getAllLeadersAdmin);
router.get("/hrs", getAllHRsAdmin);
router.get("/management/users", getManagedUsers);
router.get("/management/reporting-authorities", getReportingAuthorities);
router.post("/management/users", createManagedUser);
router.put("/management/users/:id", updateManagedUser);
router.delete("/management/users/:id", deleteManagedUser);
router.get("/users/:id/view", getUserFullView);

// Hiring Pipeline
router.post("/hiring/candidates", uploadSingleFile, uploadToImageKit, addCandidate);
router.get("/hiring/candidates", getCandidates);
router.get("/hiring/interviewers", getEligibleInterviewers);
router.put("/hiring/candidates/:id", updateCandidate);
router.post("/hiring/candidates/:id/email", uploadArray, sendCandidateEmail);
router.post("/hiring/parse-resume", uploadSingleFile, parseResume);

// Contact Employee Search
router.get("/contact", searchEmployeesForHR);

export default router;

