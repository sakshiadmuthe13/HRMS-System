// controllers/leaderController.js
import {
  startOfDay,
  endOfDay,
  format,
  startOfWeek,
  startOfMonth,
} from "date-fns";
import mongoose from "mongoose";
import Team from "../models/Team.js";
import Project from "../models/Project.js";
import Attendance from "../models/Attendance.js";
import Task from "../models/Task.js";
import Leave from "../models/Leave.js";
import DailyWorkLog from "../models/DailyWorkLog.js";
import Holiday from "../models/Holiday.js";
import User from "../models/User.js";
import { sendMail } from "../config/nodemailer.js";
import { createNotification } from "./notificationController.js";
import { notifyProfileDocumentUpload } from "../utils/profileDocumentNotifications.js";
import { addTaskProgressToProjects } from "../utils/projectTaskProgress.js";

// ---------------- Celebrations ------------------
// Helpers to compute today's IST date parts and query users
const getTodayISTParts = () => {
  const istDate = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
  );
  return {
    day: istDate.getDate(),
    month: istDate.getMonth() + 1,
  };
};

const fetchCelebrationsForField = async (field, day, month) => {
  const query = {
    [field]: { $ne: null },
    isActive: true,
    $expr: {
      $and: [
        { $eq: [{ $dayOfMonth: `$${field}` }, day] },
        { $eq: [{ $month: `$${field}` }, month] },
      ],
    },
  };

  return User.find(query)
    .select("name email role dateOfBirth dateOfJoining")
    .sort({ name: 1 })
    .lean()
    .exec();
};

// GET /api/leader/celebrations/today
export const getTodayCelebrations = async (_req, res) => {
  try {
    const { day, month } = getTodayISTParts();

    const [birthdays, workAnniversaries] = await Promise.all([
      fetchCelebrationsForField("dateOfBirth", day, month),
      fetchCelebrationsForField("dateOfJoining", day, month),
    ]);

    res.status(200).json({
      birthdays: birthdays.map((person) => ({
        id: person._id,
        name: person.name,
        email: person.email,
        role: person.role,
        date: person.dateOfBirth,
      })),
      workAnniversaries: workAnniversaries.map((person) => ({
        id: person._id,
        name: person.name,
        email: person.email,
        role: person.role,
        date: person.dateOfJoining,
      })),
      marriageAnniversaries: [],
    });
  } catch (error) {
    console.error("getTodayCelebrations error:", error);
    res.status(500).json({ message: "Failed to fetch today's celebrations" });
  }
};

// teams
// GET /api/leader/teams
export const getLeaderTeams = async (req, res) => {
  try {
    const leaderId = req.user._id; // leader's ID from auth middleware

    // Find all teams where this user is the leader
    const teams = await Team.find({ leader: leaderId })
      .populate("leader", "name")
      .populate("members", "name email position department");

    res.status(200).json(teams);
  } catch (err) {
    console.error("Error fetching leader's teams:", err);
    res.status(500).json({ message: "Failed to fetch teams" });
  }
};

// projects
// GET /api/leader/projects
export const getLeaderProjects = async (req, res) => {
  try {
    const leaderId = req.user._id;

    // Support both assignment directions: Project.assignedTeams and legacy Team.projects.
    const leaderTeams = await Team.find({ leader: leaderId }).select("_id projects");
    const teamIds = leaderTeams.map((team) => team._id);
    const projectIdsFromTeams = leaderTeams.flatMap((team) => team.projects || []);

    const projects = await Project.find({
      $or: [
        { assignedTeams: { $in: teamIds } },
        { _id: { $in: projectIdsFromTeams } },
      ],
    })
      .populate("assignedTeams", "name")
      .sort({ startDate: -1 });

    res.status(200).json(await addTaskProgressToProjects(projects));
  } catch (err) {
    console.error("Error fetching leader projects:", err);
    res.status(500).json({ message: "Failed to fetch leader projects." });
  }
};

export const updateLeaderProjectStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const allowedStatuses = ["To Do", "In Progress", "On Hold", "Completed", "Cancelled"];
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid project ID" });
    }
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid project status" });
    }

    const leaderTeams = await Team.find({ leader: req.user._id }).select("_id projects");
    const teamIds = leaderTeams.map((team) => team._id);
    const projectIdsFromTeams = leaderTeams.flatMap((team) => team.projects || []);
    const project = await Project.findOne({
      _id: id,
      $or: [
        { assignedTeams: { $in: teamIds } },
        { _id: { $in: projectIdsFromTeams } },
      ],
    });
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    project.status = status;
    await project.save();

    const [projectWithProgress] = await addTaskProgressToProjects([project]);
    return res.status(200).json({
      _id: project._id,
      status: project.status,
      completion: projectWithProgress.completion,
      totalTasks: projectWithProgress.totalTasks,
      completedTasks: projectWithProgress.completedTasks,
    });
  } catch (error) {
    console.error("updateLeaderProjectStatus error:", error);
    return res.status(500).json({ message: "Failed to update project status" });
  }
};

// attendance
// Helper: IST start/end of day
const getIndiaDayRange = (date = new Date()) => {
  const istOffset = 5.5 * 60;
  const local = new Date(date.getTime() + date.getTimezoneOffset() * 60000);
  const ist = new Date(local.getTime() + istOffset * 60000);
  return { start: startOfDay(ist), end: endOfDay(ist) };
};

// Check-in
export const leaderCheckIn = async (req, res) => {
  try {
    const userId = req.user._id;
    const now = new Date();
    const nowIST = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const { start: todayStart, end: todayEnd } = getIndiaDayRange(now);

    let attendance = await Attendance.findOne({
      user: userId,
      date: { $gte: todayStart, $lte: todayEnd },
    });
    if (attendance?.checkIn)
      return res.status(400).json({ message: "Already checked in today" });

    if (!attendance) {
      const day = new Date(now);
      const holidayStart = new Date(day);
      holidayStart.setHours(0, 0, 0, 0);
      const holidayEnd = new Date(day);
      holidayEnd.setHours(23, 59, 59, 999);
      const isCustomHoliday = await Holiday.exists({
        date: { $gte: holidayStart, $lte: holidayEnd },
      });
      const isWeekend = holidayStart.getDay() === 0;
      const isHoliday = !!isCustomHoliday || isWeekend;

      // Create attendance as Present on check-in; convert to Over-time on check-out if required
      attendance = new Attendance({
        user: userId,
        date: todayStart,
        status: "Present",
      });
    }
    attendance.checkIn = now.toISOString();

    // Check for approved half-day leave today
    const approvedHalfDayLeave = await Leave.findOne({
      user: userId,
      status: "Approved",
      halfDay: true,
      fromDate: { $lte: todayEnd },
      toDate: { $gte: todayStart },
    });

    const istHours = nowIST.getHours();
    const istMinutes = nowIST.getMinutes();
    const checkInTotalMinutes = istHours * 60 + istMinutes;

    if (approvedHalfDayLeave) {
      attendance.status = "Half Day (Approved)";
      attendance.attendance_status = "Half Day (Approved)";
      if (approvedHalfDayLeave.halfDayType === "first_half") {
        const threshold = 14 * 60 + 30; // 2:30 PM
        if (checkInTotalMinutes > threshold) {
          attendance.is_late = true;
          attendance.late_minutes = checkInTotalMinutes - threshold;
        } else {
          attendance.is_late = false;
          attendance.late_minutes = 0;
        }
      } else { // second_half
        const threshold = 10 * 60; // 10:00 AM
        if (checkInTotalMinutes > threshold) {
          attendance.is_late = true;
          attendance.late_minutes = checkInTotalMinutes - threshold;
        } else {
          attendance.is_late = false;
          attendance.late_minutes = 0;
        }
      }
    } else {
      // Normal shift
      const threshold = 10 * 60; // 10:00 AM
      if (checkInTotalMinutes <= threshold) {
        attendance.is_late = false;
        attendance.late_minutes = 0;
        attendance.status = "Present";
        attendance.attendance_status = "On Time";
      } else {
        attendance.is_late = true;
        attendance.late_minutes = checkInTotalMinutes - threshold;
        attendance.status = "Late";
        attendance.attendance_status = "Late";
      }
    }

    await attendance.save();
    res.status(200).json(attendance);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to check in" });
  }
};

// Check-out
export const leaderCheckOut = async (req, res) => {
  try {
    const userId = req.user._id;
    const now = new Date();
    const nowIST = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const { start: todayStart, end: todayEnd } = getIndiaDayRange(now);

    const attendance = await Attendance.findOne({
      user: userId,
      date: { $gte: todayStart, $lte: todayEnd },
    });
    if (!attendance?.checkIn)
      return res.status(400).json({ message: "Please check in first" });

    if (!attendance.checkOut) {
      attendance.checkOut = now.toISOString();

      if (attendance.is_on_break) {
        attendance.is_on_break = false;
        const lastBreak = attendance.breaks[attendance.breaks.length - 1];
        if (lastBreak && !lastBreak.end) {
          lastBreak.end = now;
          const diffMs = now.getTime() - new Date(lastBreak.start).getTime();
          const diffMin = Math.round(diffMs / 60000);
          attendance.total_break_minutes = (attendance.total_break_minutes || 0) + diffMin;
        }
      }

      const day = new Date(now);
      const holidayStart = new Date(day);
      holidayStart.setHours(0, 0, 0, 0);
      const holidayEnd = new Date(day);
      holidayEnd.setHours(23, 59, 59, 999);
      const isCustomHoliday = await Holiday.exists({
        date: { $gte: holidayStart, $lte: holidayEnd },
      });
      const isWeekend = holidayStart.getDay() === 0;
      const isHoliday = !!isCustomHoliday || isWeekend;

      if (isHoliday && (attendance.checkIn || attendance.checkOut)) {
        attendance.status = "Over-time";
        attendance.attendance_status = "Over-time";
      } else if (!attendance.status || attendance.status === "Present" || attendance.status === "Absent") {
        attendance.status = "Present";
      }

      // Check for approved half-day leave today
      const approvedHalfDayLeave = await Leave.findOne({
        user: userId,
        status: "Approved",
        halfDay: true,
        fromDate: { $lte: todayEnd },
        toDate: { $gte: todayStart },
      });

      const istHours = nowIST.getHours();
      const istMinutes = nowIST.getMinutes();
      const checkOutTotalMinutes = istHours * 60 + istMinutes;

      if (!isHoliday) {
        if (approvedHalfDayLeave) {
          attendance.status = "Half Day (Approved)";
          attendance.attendance_status = "Half Day (Approved)";
          if (approvedHalfDayLeave.halfDayType === "second_half") {
            // Expected checkout: 2:00 PM (14:00)
            const threshold = 14 * 60;
            if (checkOutTotalMinutes < threshold) {
              attendance.is_early_checkout = true;
              attendance.early_checkout_minutes = threshold - checkOutTotalMinutes;
            } else {
              attendance.is_early_checkout = false;
              attendance.early_checkout_minutes = 0;
            }
          } else { // first_half
            // Expected checkout: 6:30 PM (18:30)
            const threshold = 18 * 60 + 30;
            if (checkOutTotalMinutes < threshold) {
              attendance.is_early_checkout = true;
              attendance.early_checkout_minutes = threshold - checkOutTotalMinutes;
            } else {
              attendance.is_early_checkout = false;
              attendance.early_checkout_minutes = 0;
            }
          }
        } else {
          // No approved half-day leave today
          const endOfDayMinutes = 18 * 60 + 30; // 6:30 PM
          if (checkOutTotalMinutes < endOfDayMinutes) {
            attendance.is_early_checkout = true;
            attendance.early_checkout_minutes = endOfDayMinutes - checkOutTotalMinutes;

            // Check if checkout is between 2:00 PM and 2:30 PM (14:00 and 14:30)
            if (checkOutTotalMinutes >= 14 * 60 && checkOutTotalMinutes <= 14 * 60 + 30) {
              attendance.status = "Half Day (Unapproved)";
              attendance.attendance_status = "Half Day (Unapproved)";
            } else {
              attendance.status = "Early Checkout";
              attendance.attendance_status = "Early Checkout";
            }
          } else {
            attendance.is_early_checkout = false;
            attendance.early_checkout_minutes = 0;
          }
        }
      }

      await attendance.save();
    }

    res.status(200).json(attendance);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to check out" });
  }
};

// Leader Start Break
export const leaderStartBreak = async (req, res) => {
  try {
    const userId = req.user._id;
    const now = new Date();
    const { start: todayStart, end: todayEnd } = getIndiaDayRange(now);

    const attendance = await Attendance.findOne({
      user: userId,
      date: { $gte: todayStart, $lte: todayEnd },
    });

    if (!attendance || !attendance.checkIn) {
      return res.status(400).json({ message: "Please check in first before taking a break" });
    }

    if (attendance.checkOut) {
      return res.status(400).json({ message: "You have already checked out for the day" });
    }

    if (attendance.is_on_break) {
      return res.status(400).json({ message: "You are already on break" });
    }

    attendance.is_on_break = true;
    attendance.breaks.push({ start: now });
    await attendance.save();

    res.status(200).json(attendance);
  } catch (err) {
    console.error("Start break error:", err);
    res.status(500).json({ message: "Failed to start break" });
  }
};

// Leader End Break
export const leaderEndBreak = async (req, res) => {
  try {
    const userId = req.user._id;
    const now = new Date();
    const { start: todayStart, end: todayEnd } = getIndiaDayRange(now);

    const attendance = await Attendance.findOne({
      user: userId,
      date: { $gte: todayStart, $lte: todayEnd },
    });

    if (!attendance || !attendance.is_on_break) {
      return res.status(400).json({ message: "You are not on an active break" });
    }

    attendance.is_on_break = false;
    const lastBreak = attendance.breaks[attendance.breaks.length - 1];
    if (lastBreak && !lastBreak.end) {
      lastBreak.end = now;
      const diffMs = now.getTime() - new Date(lastBreak.start).getTime();
      const diffMin = Math.round(diffMs / 60000);
      attendance.total_break_minutes = (attendance.total_break_minutes || 0) + diffMin;
    }
    await attendance.save();

    res.status(200).json(attendance);
  } catch (err) {
    console.error("End break error:", err);
    res.status(500).json({ message: "Failed to end break" });
  }
};

// Get attendance
export const getLeaderAttendance = async (req, res) => {
  try {
    const userId = req.user._id;
    const { date, start, end } = req.query;

    let records;
    if (date) {
      const day = new Date(date);
      records = await Attendance.find({
        user: userId,
        date: { $gte: startOfDay(day), $lte: endOfDay(day) },
      });
      return res.status(200).json(records[0] || null);
    } else if (start && end) {
      const startDate = new Date(start);
      const endDate = new Date(end);
      records = await Attendance.find({
        user: userId,
        date: { $gte: startOfDay(startDate), $lte: endOfDay(endDate) },
      });
      const formatted = {};
      records.forEach((rec) => {
        formatted[format(rec.date, "yyyy-MM-dd")] = rec;
      });
      return res.status(200).json(formatted);
    }

    res.status(400).json({ message: "Invalid query" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch attendance" });
  }
};

// TASK MANAGEMENT
// ASSIGN TASK (Leader Only)
// Supports optional deadline (ISO date) passed as `deadline` in request body
export const assignTask = async (req, res) => {
  try {
    const leaderId = req.user._id;
    const { description, assignedTo, projectId, deadline } = req.body;

    if (!assignedTo || !description) {
      return res.status(400).json({ message: "Employee and task description are required" });
    }

    // Support single employee ID, array of IDs, or comma-separated string
    let targetEmployees = [];
    if (Array.isArray(assignedTo)) {
      targetEmployees = assignedTo;
    } else if (typeof assignedTo === "string") {
      targetEmployees = assignedTo.includes(",") ? assignedTo.split(",") : [assignedTo];
    }

    const createdTasks = [];

    for (const empId of targetEmployees) {
      const cleanEmpId = typeof empId === "string" ? empId.trim() : empId;
      if (!cleanEmpId) continue;

      // Auto-detect Reporting Manager (Team Leader) for each assigned employee
      let assignedByManager = leaderId;
      const userTeam = await Team.findOne({ members: cleanEmpId }).populate("leader");
      if (userTeam && userTeam.leader) {
        assignedByManager = userTeam.leader._id;
      }

      const attachments = req.taskAttachments || [];
      const taskData = {
        description,
        assignedTo: cleanEmpId,
        assignedBy: assignedByManager,
        project: (projectId && projectId !== "undefined" && projectId !== "null" && projectId !== "") ? projectId : undefined,
        referenceUrl: req.body.referenceUrl || "",
        attachmentUrl: attachments[0]?.url,
        attachmentName: attachments[0]?.name,
        attachments,
      };

      if (deadline) {
        const dl = new Date(deadline);
        if (!isNaN(dl.getTime())) {
          taskData.deadline = dl;
        }
      }

      const task = await Task.create(taskData);
      createdTasks.push(task);

      // Notify each employee via in-app notification
      await createNotification({
        message: `New task assigned: ${description}${deadline ? ` (Deadline: ${new Date(deadline).toLocaleDateString()})` : ''}`,
        role: "employee",
        recipient: cleanEmpId,
        triggeredBy: leaderId,
      });

      // Send Email Notification
      const empUser = await User.findById(cleanEmpId).select("name email");
      if (empUser && empUser.email) {
        const emailSubject = `🎯 New Task Assigned: ${description.slice(0, 40)}...`;
        const emailHtml = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; padding: 20px; border: 1px solid #e0e0e0; border-radius: 12px; background-color: #ffffff;">
            <h2 style="color: #0f172a; margin-top: 0;">New Task Assigned to You</h2>
            <p>Hello <strong>${empUser.name}</strong>,</p>
            <p>You have been assigned a new task on the <strong>Qirotech EMS Portal</strong>.</p>
            <div style="background-color: #f8fafc; padding: 15px; border-left: 4px solid #0284c7; margin: 15px 0; border-radius: 6px;">
              <p style="margin: 0; font-weight: bold; color: #334155;">Task Description:</p>
              <p style="margin: 5px 0 0 0; color: #1e293b; white-space: pre-wrap;">${description}</p>
              ${deadline ? `<p style="margin: 10px 0 0 0; font-size: 13px; color: #dc2626;"><strong>Deadline:</strong> ${new Date(deadline).toLocaleString()}</p>` : ''}
              ${req.body.referenceUrl ? `<p style="margin: 10px 0 0 0; font-size: 13px;"><strong>Reference Link:</strong> <a href="${req.body.referenceUrl}" target="_blank" style="color: #0284c7;">${req.body.referenceUrl}</a></p>` : ''}
            </div>
            <p>Please log in to your dashboard to view and manage your assigned tasks.</p>
            <br/>
            <p style="font-size: 12px; color: #64748b;">Best regards,<br/><strong>Qirotech Innovation Team</strong></p>
          </div>
        `;
        sendMail(empUser.email, emailSubject, description, emailHtml).catch((err) =>
          console.error(`❌ Failed to send email to ${empUser.email}:`, err.message)
        );
      }
    }

    res.status(201).json({ message: `${createdTasks.length} task(s) assigned successfully`, tasks: createdTasks });
  } catch (error) {
    console.error("Error assigning task:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// GET TASKS ASSIGNED BY LEADER
export const getTasksAssignedByLeader = async (req, res) => {
  try {
    const leaderId = req.user._id;
    const tasks = await Task.find({ assignedBy: leaderId })
      .populate("assignedTo", "name email")
      .populate("project", "name");

    res.status(200).json(tasks);
  } catch (error) {
    console.error("Error fetching tasks:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// EDIT TASK BY ADMIN/LEADER
export const updateTaskByAdminLeader = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { description, assignedTo, projectId, deadline, status, referenceUrl } = req.body;

    const task = await Task.findById(taskId);
    if (!task) return res.status(404).json({ message: "Task not found" });

    if (description) task.description = description;
    if (assignedTo) task.assignedTo = assignedTo;
    if (projectId !== undefined) task.project = (projectId && projectId !== "null" && projectId !== "") ? projectId : undefined;
    if (deadline) task.deadline = new Date(deadline);
    if (status) task.status = status;
    if (referenceUrl !== undefined) task.referenceUrl = referenceUrl;

    if (req.imageUrl) {
      task.attachmentUrl = req.imageUrl;
      task.attachmentName = req.file ? req.file.originalname : "attachment.jpg";
      task.attachments = [{ url: task.attachmentUrl, name: task.attachmentName }];
    }

    await task.save();
    res.status(200).json({ message: "Task updated successfully", task });
  } catch (error) {
    console.error("Error updating task:", error);
    res.status(500).json({ message: "Failed to update task" });
  }
};

// DELETE TASK BY ADMIN/LEADER
export const deleteTaskByAdminLeader = async (req, res) => {
  try {
    const { taskId } = req.params;
    const task = await Task.findByIdAndDelete(taskId);
    if (!task) return res.status(404).json({ message: "Task not found" });

    res.status(200).json({ message: "Task deleted successfully" });
  } catch (error) {
    console.error("Error deleting task:", error);
    res.status(500).json({ message: "Failed to delete task" });
  }
};

// GET TEAM MEMBERS FOR A PROJECT
export const getTeamMembersByProject = async (req, res) => {
  try {
    const leaderId = req.user._id;
    const { projectId } = req.query;

    if (!projectId)
      return res.status(400).json({ message: "ProjectId is required" });

    const project = await Project.findById(projectId).populate("assignedTeams");
    if (!project) return res.status(404).json({ message: "Project not found" });

    const teams = await Team.find({
      leader: leaderId,
      $or: [
        { _id: { $in: project.assignedTeams } },
        { projects: project._id },
      ],
    }).populate("members", "name email");

    const memberMap = new Map();
    teams.forEach((team) => {
      team.members.forEach((member) => {
        if (member?._id) memberMap.set(member._id.toString(), member);
      });
    });
    const members = Array.from(memberMap.values());

    // Check approved leaves today
    const { start: todayStart, end: todayEnd } = getIndiaDayRange(new Date());
    const approvedLeaves = await Leave.find({
      user: { $in: members.map((m) => m._id) },
      status: "Approved",
      fromDate: { $lte: todayEnd },
      toDate: { $gte: todayStart },
    });

    const leaveUserIds = new Set(approvedLeaves.map((l) => l.user.toString()));

    const result = members.map((member) => {
      const mObj = typeof member.toObject === "function" ? member.toObject() : member;
      return {
        ...mObj,
        isOnHoliday: leaveUserIds.has(member._id.toString()),
      };
    });

    res.status(200).json(result);
  } catch (error) {
    console.error("Error fetching team members:", error);
    res.status(500).json({ message: "Failed to fetch team members" });
  }
};

// LEAVE MANAGEMENT
// POST /api/leader/leave/apply
export const applyLeaderLeave = async (req, res) => {
  try {
    const { reason, fromDate, toDate, halfDay, halfDayType } = req.body;
    const leaderId = req.user._id;

    if (!reason || !fromDate || !toDate) {
      return res
        .status(400)
        .json({ message: "reason, fromDate and toDate are required" });
    }

    const from = new Date(fromDate);
    const to = new Date(toDate);
    if (isNaN(from) || isNaN(to)) {
      return res.status(400).json({ message: "Invalid date(s) provided" });
    }
    if (to < from) {
      return res
        .status(400)
        .json({ message: "toDate cannot be before fromDate" });
    }

    // calculate inclusive days
    const oneDay = 1000 * 60 * 60 * 24;
    let totalDays = Math.floor((to - from) / oneDay) + 1;
    if (halfDay) {
      totalDays = 0.5;
    }

    const leave = await Leave.create({
      user: leaderId,
      reason,
      fromDate: from,
      toDate: to,
      totalDays,
      halfDay: !!halfDay,
      halfDayType: halfDay ? halfDayType : null,
    });

    // Notify all admins about new leave application
    await createNotification({
      message: `${req.user.name} applied for leave from ${new Date(from).toLocaleDateString()} to ${new Date(to).toLocaleDateString()} (${totalDays} days)`,
      role: "admin",
      triggeredBy: leaderId,
    });

    // Send email notification to all admins
    const admins = await User.find({ role: { $in: ["admin", "manager"] } });
    const htmlContent = `
    <!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>New Leave Application</title>
</head>
<body style="margin:0; padding:0; font-family: Arial, sans-serif; background-color:#f4f6fa; color:#333;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f6fa; padding:20px 0;">
    <tr>
      <td align="center">
        <table width="500" cellpadding="0" cellspacing="0" style="background-color:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 4px 10px rgba(0,0,0,0.1);">

          <!-- Header -->
          <tr>
            <td style="background: linear-gradient(90deg, #0EA6F0, #A756FA); text-align:center; padding:30px 20px; border-top-left-radius:12px; border-top-right-radius:12px;">
              <h1 style="margin:0; color:#fff; font-size:24px;">Qirotech Innovation Pvt. Ltd.</h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:30px 25px; text-align:center;">
              <p style="font-size:16px; color:#555; margin-bottom:20px;">
                A new leave application has been submitted by <strong>${req.user.name}</strong> (${req.user.email}).
              </p>

              <div style="background-color:#f9f9f9; padding:20px; border-radius:8px; margin:20px 0; text-align:left;">
                <h3 style="margin:0 0 15px 0; color:#0EA6F0; font-size:18px;">Leave Details:</h3>
                <p style="margin:5px 0; font-size:14px;"><strong>From:</strong> ${fromDate}</p>
                <p style="margin:5px 0; font-size:14px;"><strong>To:</strong> ${toDate}</p>
                <p style="margin:5px 0; font-size:14px;"><strong>Total Days:</strong> ${totalDays}</p>
                <p style="margin:5px 0; font-size:14px;"><strong>Reason:</strong> ${reason}</p>
              </div>

              <p style="font-size:14px; color:#777; margin-top:20px;">
                Please review the application in the admin panel.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f0f3f8; text-align:center; padding:20px 15px;">
              <p style="margin:0; font-size:12px; color:#999;">
                &copy; 2025 Qirotech Innovation Pvt. Ltd. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;
    admins.forEach(async (admin) => {
      await sendMail(
        admin.email,
        "New Leave Application Submitted",
        "",
        htmlContent
      );
    });

    return res.status(201).json(leave);
  } catch (error) {
    console.error("applyLeaderLeave error:", error);
    return res
      .status(500)
      .json({ message: "Error applying leave", error: error.message });
  }
};

// GET /api/leader/leave/my
export const getMyLeaderLeaves = async (req, res) => {
  try {
    const leaderId = req.user._id;
    const leaves = await Leave.find({ user: leaderId }).sort({ appliedAt: -1 });

    // Get user's leave allowance
    const user = await User.findById(leaderId).select('leaveAllowance');
    const leaveAllowance = user?.leaveAllowance || 12;

    return res.status(200).json({ leaves, leaveAllowance });
  } catch (error) {
    console.error("getMyLeaderLeaves error:", error);
    return res
      .status(500)
      .json({ message: "Error fetching leaves", error: error.message });
  }
};

// GET /api/leader/leave/team
export const getLeaderTeamLeaves = async (req, res) => {
  try {
    const leaderId = req.user._id;
    const teams = await Team.find({ leader: leaderId })
      .select("members")
      .populate("members", "_id role");
    const memberIds = Array.from(
      new Set(
        teams.flatMap((team) =>
          (Array.isArray(team.members) ? team.members : [])
            .filter(
              (member) =>
                member &&
                member.role === "employee" &&
                String(member._id) !== String(leaderId)
            )
            .map((member) => String(member._id))
        )
      )
    );

    if (memberIds.length === 0) {
      return res.status(200).json([]);
    }

    const leaves = await Leave.find({ user: { $in: memberIds } })
      .populate("user", "name employeeId department position")
      .sort({ appliedAt: -1 });

    return res.status(200).json(leaves);
  } catch (error) {
    console.error("getLeaderTeamLeaves error:", error);
    return res.status(500).json({ message: "Failed to fetch team leave requests" });
  }
};

export const getLeaderDailyWorkLogs = async (req, res) => {
  try {
    const { date, userId, projectId } = req.query;
    const teams = await Team.find({ leader: req.user._id })
      .select("members")
      .populate("members", "_id role");
    const memberIds = Array.from(
      new Set(
        teams.flatMap((team) =>
          team.members
            .filter((member) => member && member.role === "employee")
            .map((member) => String(member._id))
        )
      )
    );

    if (userId && userId !== "All") {
      if (!mongoose.Types.ObjectId.isValid(userId)) {
        return res.status(400).json({ message: "Invalid employee ID" });
      }
      if (!memberIds.includes(String(userId))) {
        return res.status(403).json({ message: "Employee is not part of your teams" });
      }
    }

    if (memberIds.length === 0) {
      return res.status(200).json([]);
    }

    const query = {
      user: userId && userId !== "All" ? userId : { $in: memberIds },
    };
    if (date && date !== "all") query.date = date;

    let logs = await DailyWorkLog.find(query)
      .populate("user", "name position department employeeId avatar profilePhoto role")
      .populate("entries.project", "name")
      .populate({ path: "entries.task", select: "description status project" });

    if (projectId && projectId !== "All") {
      logs = logs
        .map((document) => {
          const log = typeof document.toObject === "function"
            ? document.toObject()
            : document;
          return {
            ...log,
            entries: (log.entries || []).filter((entry) => {
              const entryProjectId =
                entry.project?._id?.toString() || entry.project?.toString();
              const taskProjectId =
                entry.task?.project?._id?.toString() || entry.task?.project?.toString();
              return (
                entryProjectId === projectId.toString() ||
                taskProjectId === projectId.toString()
              );
            }),
          };
        })
        .filter((log) => log.entries.length > 0);
    }

    return res.status(200).json(logs || []);
  } catch (error) {
    console.error("getLeaderDailyWorkLogs error:", error);
    return res.status(500).json({ message: "Failed to fetch team work logs" });
  }
};

// PATCH /api/leader/leave/:id
export const updateMyLeaderLeave = async (req, res) => {
  try {
    const leaderId = req.user._id;
    const { id } = req.params;
    const { reason, fromDate, toDate } = req.body;

    if (Object.prototype.hasOwnProperty.call(req.body || {}, "status")) {
      return res.status(403).json({ message: "Leaders cannot modify leave request status" });
    }

    const leave = await Leave.findById(id);
    if (!leave) return res.status(404).json({ message: "Leave not found" });

    if (String(leave.user) !== String(leaderId)) {
      return res
        .status(403)
        .json({ message: "Not allowed to edit this leave" });
    }

    if (leave.status !== "Pending") {
      return res
        .status(400)
        .json({ message: "Only pending leaves can be edited" });
    }

    if (reason) leave.reason = reason;
    if (fromDate) leave.fromDate = new Date(fromDate);
    if (toDate) leave.toDate = new Date(toDate);

    // re-calc totalDays if dates changed or set
    if (leave.fromDate && leave.toDate) {
      const oneDay = 1000 * 60 * 60 * 24;
      const totalDays =
        Math.floor(
          (new Date(leave.toDate) - new Date(leave.fromDate)) / oneDay
        ) + 1;
      leave.totalDays = totalDays > 0 ? totalDays : 0;
    }

    await leave.save();
    return res.status(200).json(leave);
  } catch (error) {
    console.error("updateMyLeaderLeave error:", error);
    return res
      .status(500)
      .json({ message: "Error updating leave", error: error.message });
  }
};

const escapeRegex = (value = "") => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Contact employees search (leader view)
export const searchEmployeesForLeader = async (req, res) => {
  try {
    const { query = "" } = req.query;

    const leaderId = req.user._id;
    const teams = await Team.find({ leader: leaderId })
      .select("members")
      .populate("members", "_id");

    const teamMemberIds = teams.flatMap((team) =>
      team.members.map((member) => member._id)
    );

    const filters = { isActive: true };
    if (teamMemberIds.length > 0) {
      filters._id = { $in: teamMemberIds };
    }

    if (query.trim()) {
      const safeQuery = escapeRegex(query.trim());
      const regex = new RegExp(safeQuery, "i");
      filters.$or = [{ name: regex }, { email: regex }, { phone: regex }, { department: regex }, { position: regex }];
    }

    const employees = await User.find(filters)
      .select("name email phone address position department employeeId location dateOfBirth dateOfJoining role")
      .sort({ name: 1 })
      .limit(100);

    return res.status(200).json(employees);
  } catch (error) {
    console.error("searchEmployeesForLeader error:", error);
    return res
      .status(500)
      .json({ message: "Failed to search employees", error: error.message });
  }
};

// DASHBOARD SUMMARY
// GET /api/leader/dashboard
export const getLeaderDashboardSummary = async (req, res) => {
  try {
    const leaderId = req.user._id;

    // Total Team Members
    const teams = await Team.find({ leader: leaderId }).populate("members");
    const teamMembers = teams.reduce(
      (acc, team) => acc + team.members.length,
      0
    );

    // Tasks Assigned
    const tasksCount = await Task.countDocuments({ assignedBy: leaderId });

    // Projects under Leader
    const leaderTeams = await Team.find({ leader: leaderId }).select("_id projects");
    const teamIds = leaderTeams.map((team) => team._id);
    const projectIdsFromTeams = leaderTeams.flatMap((team) => team.projects || []);
    const projectsCount = await Project.countDocuments({
      $or: [
        { assignedTeams: { $in: teamIds } },
        { _id: { $in: projectIdsFromTeams } },
      ],
    });

    res.status(200).json({
      teamMembers,
      tasksAssigned: tasksCount,
      projectsUnderLeader: projectsCount,
      leaderName: req.user.name,
    });
  } catch (err) {
    console.error("Error fetching leader dashboard summary:", err);
    res.status(500).json({ message: "Failed to fetch dashboard summary" });
  }
};

const normalizeDepartment = (department) => {
  const value = String(department || "").trim().toLowerCase();
  if (value === "technical" || value === "tech") return "Technical";
  if (value === "sales") return "Sales";
  if (value === "hr" || value === "human resources") return "HR";
  return null;
};

const getAnalyticsRange = (period, todayRange) => {
  if (period === "all") return null;

  const { start } = todayRange;
  if (period === "weekly") {
    return {
      start: startOfWeek(start, { weekStartsOn: 1 }),
      end: todayRange.end,
    };
  }
  if (period === "monthly") {
    return { start: startOfMonth(start), end: todayRange.end };
  }
  return todayRange;
};

const getAttendanceCategory = (status) => {
  if (String(status || "").startsWith("Half Day")) return "Half Day";
  if (status === "Leave") return "On Leave";
  if (status === "Absent") return "Absent";
  if (["Present", "Over-time", "Late", "Early Checkout"].includes(status)) {
    return "Present";
  }
  return null;
};

const getDocumentId = (value) => {
  if (value && typeof value === "object" && value._id) {
    return value._id.toString();
  }
  return value?.toString();
};

// GET /api/leader/dashboard-analytics
export const getLeaderDashboardAnalytics = async (req, res) => {
  try {
    const period = req.query.period || "daily";
    const departmentFilter = req.query.department || "all";
    const validPeriods = new Set(["daily", "weekly", "monthly", "all"]);
    const validDepartments = new Set(["all", "Technical", "Sales", "HR"]);

    if (!validPeriods.has(period) || !validDepartments.has(departmentFilter)) {
      return res.status(400).json({ message: "Invalid analytics filter" });
    }

    const teams = await Team.find({ leader: req.user._id })
      .select("_id name members projects")
      .populate("members", "name position department")
      .lean();
    const teamIds = (Array.isArray(teams) ? teams : [])
      .map((team) => getDocumentId(team?._id))
      .filter(Boolean);
    const teamIdSet = new Set(teamIds);
    const memberMap = new Map();
    (Array.isArray(teams) ? teams : []).forEach((team) => {
      (team.members || []).forEach((member) => {
        if (!member || typeof member !== "object") return;
        const memberId = getDocumentId(member._id);
        if (memberId && !memberMap.has(memberId)) memberMap.set(memberId, member);
      });
    });
    const memberIds = Array.from(memberMap.keys());
    const legacyProjectIds = (Array.isArray(teams) ? teams : []).flatMap((team) =>
      (team.projects || []).map((projectId) => getDocumentId(projectId))
    );
    const todayRange = getIndiaDayRange();
    const attendanceRange = getAnalyticsRange(period, todayRange);

    const [projects, attendanceRecords, approvedLeaves, personnel] = await Promise.all([
      Project.find({
        $or: [
          { assignedTeams: { $in: teamIds } },
          { _id: { $in: legacyProjectIds } },
        ],
      })
        .select("name startDate endDate status completion assignedTeams")
        .lean(),
      memberIds.length
        ? Attendance.find({
            user: { $in: memberIds },
            ...(attendanceRange
              ? { date: { $gte: attendanceRange.start, $lte: attendanceRange.end } }
              : {}),
          })
            .select("user date status")
            .lean()
        : [],
      memberIds.length
        ? Leave.find({
            user: { $in: memberIds },
            status: "Approved",
            ...(attendanceRange
              ? {
                  fromDate: { $lte: attendanceRange.end },
                  toDate: { $gte: attendanceRange.start },
                }
              : { fromDate: { $lte: todayRange.end } }),
          })
            .select("user fromDate toDate halfDay")
            .lean()
        : [],
      User.find({ role: { $ne: "admin" }, isActive: { $ne: false } })
        .select("position department")
        .lean(),
    ]);

    const projectsWithTeams = (Array.isArray(projects) ? projects : []).map((project) => {
      const projectId = getDocumentId(project._id);
      const assignedTeamIds = new Set(
        (project.assignedTeams || [])
          .map((teamId) => getDocumentId(teamId))
          .filter((teamId) => teamIdSet.has(teamId))
      );
      (Array.isArray(teams) ? teams : []).forEach((team) => {
        if ((team.projects || []).some((id) => getDocumentId(id) === projectId)) {
          assignedTeamIds.add(getDocumentId(team._id));
        }
      });
      const assignedEmployees = new Map();
      (Array.isArray(teams) ? teams : [])
        .filter((team) => assignedTeamIds.has(getDocumentId(team._id)))
        .forEach((team) => {
          (Array.isArray(team.members) ? team.members : []).forEach((member) => {
            const memberId = getDocumentId(member._id);
            if (memberId && member.name) assignedEmployees.set(memberId, String(member.name));
          });
        });
      const status =
        Number(project.completion) >= 100 || project.status === "Completed"
          ? "Completed"
          : "Ongoing";

      return {
        _id: project._id,
        name: project.name,
        startDate: project.startDate,
        expectedCompletionDate: project.endDate,
        status,
        assignedEmployees: Array.from(assignedEmployees.values()).sort((a, b) =>
          a.localeCompare(b)
        ),
      };
    });

    const completedProjects = projectsWithTeams.filter(
      (project) => project.status === "Completed"
    ).length;
    const positionCounts = new Map();
    (Array.isArray(personnel) ? personnel : [])
      .filter((employee) => {
        const department = normalizeDepartment(employee.department);
        return departmentFilter === "all" || department === departmentFilter;
      })
      .forEach((employee) => {
        const position =
          typeof employee.position === "string" ? employee.position.trim() : "";
        if (!position) return;
        positionCounts.set(position, (positionCounts.get(position) || 0) + 1);
      });
    const positionTotal = Array.from(positionCounts.values()).reduce(
      (total, count) => total + count,
      0
    );
    const positionDistribution = Array.from(positionCounts, ([position, count]) => ({
      position,
      count,
      percentage: positionTotal
        ? Math.round((count / positionTotal) * 1000) / 10
        : 0,
    }));

    const attendanceCounts = new Map([
      ["Present", new Set()],
      ["Absent", new Set()],
      ["On Leave", new Set()],
      ["Half Day", new Set()],
    ]);
    if (period === "daily") {
      const dailyStatusByUser = new Map(
        memberIds.map((memberId) => [memberId, "Absent"])
      );
      attendanceRecords.forEach((attendance) => {
        const memberId = getDocumentId(attendance.user);
        if (attendance.status === "Holiday") {
          dailyStatusByUser.set(memberId, null);
          return;
        }
        const category = getAttendanceCategory(attendance.status);
        if (category) dailyStatusByUser.set(memberId, category);
      });
      approvedLeaves.forEach((leave) => {
        const memberId = getDocumentId(leave.user);
        if (leave.halfDay) dailyStatusByUser.set(memberId, "Half Day");
        else if (dailyStatusByUser.get(memberId) === "Absent") {
          dailyStatusByUser.set(memberId, "On Leave");
        }
      });
      dailyStatusByUser.forEach((category, memberId) => {
        if (category) attendanceCounts.get(category)?.add(memberId);
      });
    } else {
      attendanceRecords.forEach((attendance) => {
        const category = getAttendanceCategory(attendance.status);
        const memberId = getDocumentId(attendance.user);
        if (category && memberId) attendanceCounts.get(category)?.add(memberId);
      });
      approvedLeaves.forEach((leave) => {
        const memberId = getDocumentId(leave.user);
        const category = leave.halfDay ? "Half Day" : "On Leave";
        if (memberId) attendanceCounts.get(category)?.add(memberId);
      });
    }

    res.status(200).json({
      projects: {
        total: projectsWithTeams.length,
        completed: completedProjects,
        ongoing: projectsWithTeams.length - completedProjects,
        details: projectsWithTeams,
      },
      attendance: Array.from(attendanceCounts, ([name, employees]) => ({
        name,
        count: employees.size,
      })),
      positions: positionDistribution,
    });
  } catch (err) {
    console.error("Error fetching leader dashboard analytics:", err);
    res.status(500).json({ message: "Failed to fetch leader dashboard analytics" });
  }
};

// Get holidays for leader (authenticated endpoint)
export const getHolidaysForLeader = async (req, res) => {
  try {
    const { start, end } = req.query;
    const toDateOnly = (value) => {
      const date = new Date(value);
      date.setHours(0, 0, 0, 0);
      return date;
    };

    const startDate = start ? toDateOnly(start) : null;
    const endDate = end ? toDateOnly(end) : null;

    const query = {};
    if (startDate && endDate) query.date = { $gte: startDate, $lte: endDate };
    else if (startDate) query.date = { $gte: startDate };
    else if (endDate) query.date = { $lte: endDate };

    const customHolidays = await Holiday.find(query).sort({ date: 1 }).lean();

    // include weekends as holidays
    const weekendEntries = [];
    const targetStart = startDate || new Date();
    const targetEnd = endDate || new Date(targetStart.getFullYear(), targetStart.getMonth() + 6, 0);
    const cursor = new Date(targetStart);
    cursor.setHours(0, 0, 0, 0);

    while (cursor <= targetEnd) {
      const day = cursor.getDay();
      if (day === 0) {
        weekendEntries.push({ date: new Date(cursor), description: "Weekend Off", type: "WEEKEND" });
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    const all = [...customHolidays, ...weekendEntries];
    all.sort((a, b) => new Date(a.date) - new Date(b.date));

    res.status(200).json(all);
  } catch (err) {
    console.error("Error fetching holidays:", err);
    res.status(500).json({ message: "Failed to fetch holidays" });
  }
};

// TEAM ATTENDANCE
// GET /api/leader/team-attendance
export const getTeamAttendance = async (req, res) => {
  try {
    const leaderId = req.user._id;
    const { date } = req.query;
    const targetDate = date ? new Date(date) : new Date();
    const { start: todayStart, end: todayEnd } = getIndiaDayRange(targetDate);

    // Get all team members
    const teams = await Team.find({ leader: leaderId }).populate(
      "members",
      "name email"
    );
    const memberMap = new Map();
    teams.forEach((team) => {
      team.members.forEach((member) => {
        if (!memberMap.has(member._id.toString())) {
          memberMap.set(member._id.toString(), member);
        }
      });
    });
    const members = Array.from(memberMap.values());

    // Get attendance for today
    const attendances = await Attendance.find({
      user: { $in: members.map((m) => m._id) },
      date: { $gte: todayStart, $lte: todayEnd },
    }).populate("user", "name email");

    // Get approved leaves today
    const approvedLeaves = await Leave.find({
      user: { $in: members.map((m) => m._id) },
      status: "Approved",
      fromDate: { $lte: todayEnd },
      toDate: { $gte: todayStart },
    });
    const leaveUserIds = new Set(approvedLeaves.map((l) => l.user.toString()));

    // Map to members
    const attendanceMap = {};
    attendances.forEach((att) => {
      attendanceMap[att.user._id.toString()] = att;
    });

    const result = members.map((member) => {
      const isLeave = leaveUserIds.has(member._id.toString());
      const att = attendanceMap[member._id.toString()];
      let status = att?.status || "Absent";
      if (isLeave && status === "Absent") {
        status = "Leave";
      }

      let workingHours = 0;
      if (att && att.checkIn) {
        const checkInTime = new Date(att.checkIn);
        const checkOutTime = att.checkOut ? new Date(att.checkOut) : new Date();
        const totalMs = checkOutTime.getTime() - checkInTime.getTime();
        const breakMs = (att.total_break_minutes || 0) * 60 * 1000;
        workingHours = Math.max(0, (totalMs - breakMs) / (1000 * 60 * 60));
      }

      return {
        _id: member._id,
        name: member.name,
        email: member.email,
        attendance: att ? {
          ...(typeof att.toObject === 'function' ? att.toObject() : att),
          total_working_minutes: Math.round(workingHours * 60)
        } : null,
        status: status,
        isOnHoliday: isLeave,
      };
    });

    res.status(200).json(result);
  } catch (err) {
    console.error("Error fetching team attendance:", err);
    res.status(500).json({ message: "Failed to fetch team attendance" });
  }
};

// ---------------- Profile ------------------
// GET /api/leader/profile
export const getMyLeaderProfile = async (req, res) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId)
      .select("-password")
      .populate("reportingManager", "name email")
      .populate("technicalReporting", "name email")
      .populate("administrativeReporting", "name email");
    if (!user) return res.status(404).json({ message: "User not found" });

    res.status(200).json(user);
  } catch (error) {
    console.error("getMyLeaderProfile error:", error);
    res.status(500).json({ message: "Failed to fetch profile" });
  }
};

export const updateMyLeaderProfile = async (req, res) => {
  try {
    const userId = req.user._id;
    const existingUser = await User.findById(userId);
    if (!existingUser) return res.status(404).json({ message: "User not found" });

    const updates = {};
    const allowedFields = ["phone", "address"];

    // Handle text fields
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    // Marital fields
    if (req.body.isMarried !== undefined) {
      const isMarriedBool = String(req.body.isMarried).toLowerCase() === "true";
      updates.isMarried = isMarriedBool;
      if (!isMarriedBool) {
        updates.marriageAnniversary = null;
      }
    }
    if (req.body.marriageAnniversary !== undefined) {
      const raw = req.body.marriageAnniversary;
      if (raw === "" || raw === null) {
        updates.marriageAnniversary = null;
      } else {
        const ann = new Date(raw);
        if (isNaN(ann)) {
          return res.status(400).json({ message: "Invalid marriageAnniversary date" });
        }
        updates.marriageAnniversary = ann;
        if (updates.isMarried === undefined && req.body.isMarried === undefined) {
          updates.isMarried = true;
        }
      }
    }

    // Handle bank details
    if (req.body.bankIFSC) updates["documents.bankIFSC"] = req.body.bankIFSC;
    if (req.body.bankAccountNumber)
      updates["documents.bankAccountNumber"] = req.body.bankAccountNumber;

    // Handle uploaded files - check if document is verified
    if (req.uploadedUrls) {
      const verifiedDocuments = [];

      for (const key of Object.keys(req.uploadedUrls)) {
        if (existingUser.documents && existingUser.documents[key] && existingUser.documents[key].verified) {
          verifiedDocuments.push(key);
        }
      }

      if (verifiedDocuments.length > 0) {
        return res.status(403).json({
          message: `Cannot update verified document(s): ${verifiedDocuments.join(", ")}. Please contact admin to unverify the document(s) before updating.`,
          verifiedDocuments
        });
      }

      Object.keys(req.uploadedUrls).forEach((key) => {
        updates[`documents.${key}.path`] = req.uploadedUrls[key];
        updates[`documents.${key}.verified`] = false; // Reset verification
        updates[`documents.${key}.uploadedAt`] = new Date();
        updates[`documents.${key}.rejectionReason`] = "";
      });
    }

    const user = await User.findByIdAndUpdate(userId, updates, {
      new: true,
    }).select("-password");

    if (!user) return res.status(404).json({ message: "User not found" });

    // Check if profile is verified (all document fields that have paths are verified)
    const docFields = [
      "passportPhoto",
      "tenthMarksheet",
      "twelthDiplomaMarksheet",
      "graduationMarksheet",
      "bankPassbookPhoto",
      "aadharFront",
      "aadharBack",
      "panCard",
      "cv",
    ];
    const allVerified = docFields.every(
      (field) => !user.documents || !user.documents[field] || !user.documents[field].path || user.documents[field].verified
    );
    user.profileVerified = allVerified;
    await user.save();

    // If any document was updated, send email to admins
    if (req.uploadedUrls && Object.keys(req.uploadedUrls).length > 0) {
      await notifyProfileDocumentUpload(user, req.uploadedUrls);
      const admins = await User.find({ role: { $in: ["admin", "manager"] } });
      const updatedDocs = Object.keys(req.uploadedUrls).join(", ");
      const htmlContent = `
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
          <title>Profile Documents Updated</title>
        </head>
        <body style="margin:0; padding:0; font-family: Arial, sans-serif; background-color:#f4f6fa; color:#333;">
          <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f6fa; padding:20px 0;">
            <tr>
              <td align="center">
                <table width="500" cellpadding="0" cellspacing="0" style="background-color:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 4px 10px rgba(0,0,0,0.1);">
                  <tr>
                    <td style="background: linear-gradient(90deg, #0EA6F0, #A756FA); text-align:center; padding:30px 20px; border-top-left-radius:12px; border-top-right-radius:12px;">
                      <h1 style="margin:0; color:#fff; font-size:24px;">Qirotech Innovation Pvt. Ltd.</h1>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:30px 25px; text-align:center;">
                      <p style="font-size:16px; color:#555; margin-bottom:20px;">
                        Profile documents have been updated by <strong>${user.name}</strong> (${user.email}).
                      </p>
                      <div style="background-color:#f9f9f9; padding:20px; border-radius:8px; margin:20px 0; text-align:left;">
                        <h3 style="margin:0 0 15px 0; color:#0EA6F0; font-size:18px;">Updated Documents:</h3>
                        <p style="margin:5px 0; font-size:14px;">${updatedDocs}</p>
                      </div>
                      <p style="font-size:14px; color:#777; margin-top:20px;">
                        Please review and verify the documents in the admin panel.
                      </p>
                    </td>
                  </tr>
                  <tr>
                    <td style="background-color:#f0f3f8; text-align:center; padding:20px 15px;">
                      <p style="margin:0; font-size:12px; color:#999;">
                        &copy; 2025 Qirotech Innovation Pvt. Ltd. All rights reserved.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
        </html>
      `;
      admins.forEach(async (admin) => {
        await sendMail(
          admin.email,
          "Profile Documents Updated",
          "",
          htmlContent
        );
      });
    }

    res.status(200).json({ message: "Profile updated successfully", user });
  } catch (error) {
    console.error("updateMyLeaderProfile error:", error);
    res.status(500).json({ message: "Failed to update profile" });
  }
};
