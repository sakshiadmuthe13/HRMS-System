import HiringCandidate from "../models/HiringCandidate.js";
import User from "../models/User.js";
import Vacancy from "../models/Vacancy.js";
import mongoose from "mongoose";
import { sendMail } from "../utils/sendMail.js";
import { PDFParse } from "pdf-parse";
import { createNotification } from "./notificationController.js";

const normalizeRole = (value) => String(value || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
const canAssignInterviewers = (user) => ["admin", "hr"].includes(normalizeRole(user?.role));
const canSubmitInterviewDecision = (user) => {
  const role = normalizeRole(user?.role);
  const position = normalizeRole(user?.position);
  return ["team_lead", "tech_lead"].includes(role) ||
    (role === "leader" && ["team_lead", "tech_lead"].includes(position)) ||
    (role === "employee" && ["team_lead", "tech_lead"].includes(position));
};

const isEligibleInterviewer = (user) => {
  const role = normalizeRole(user.role);
  const position = normalizeRole(user.position);
  return ["team_lead", "tech_lead"].includes(role) ||
    (role === "leader" && ["team_lead", "tech_lead"].includes(position));
};

const validateInterviewerIds = async (value) => {
  let ids = value;
  if (typeof ids === "string") {
    try {
      ids = JSON.parse(ids);
    } catch {
      return { error: "Interviewer assignments must be a valid list of user IDs." };
    }
  }

  if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string" && mongoose.Types.ObjectId.isValid(id))) {
    return { error: "Interviewer assignments must be a list of valid user IDs." };
  }

  const normalizedIds = ids.map((id) => id.toLowerCase());
  if (new Set(normalizedIds).size !== normalizedIds.length) {
    return { error: "An interviewer cannot be assigned more than once." };
  }

  const users = await User.find({ _id: { $in: normalizedIds } }).select("_id role position").lean();
  const usersById = new Map(users.map((user) => [String(user._id).toLowerCase(), user]));
  if (normalizedIds.some((id) => !usersById.has(id))) {
    return { error: "One or more selected interviewers do not exist." };
  }
  if (normalizedIds.some((id) => !isEligibleInterviewer(usersById.get(id)))) {
    return { error: "Only Team Lead and Tech Lead users can be assigned as interviewers." };
  }

  return { ids: normalizedIds };
};

const populateInterviewData = (candidate) => candidate.populate([
  { path: "interviewers", select: "name role position" },
  { path: "interviewDecisions.interviewer", select: "name role position" },
  { path: "interviewScheduledBy", select: "name role position" },
]);

const setInterviewScheduleMetadata = (updates, userId) => {
  if (updates.interviewScheduledDate && updates.interviewScheduledTime) {
    updates.interviewScheduledBy = userId;
    updates.interviewStatus = "Scheduled";
  }
};

const shouldNotifyAssignedInterviewers = (candidate, updates) => (
  Boolean(updates?.interviewScheduledDate && updates?.interviewScheduledTime) &&
  (
    candidate.interviewScheduledDate !== updates.interviewScheduledDate ||
    candidate.interviewScheduledTime !== updates.interviewScheduledTime ||
    candidate.interviewStatus !== "Scheduled"
  )
);

const notifyAssignedInterviewers = async (candidate, triggeredBy) => {
  const interviewers = new Map();
  (candidate.interviewers || []).forEach((interviewer) => {
    if (!interviewer || typeof interviewer !== "object" || !isEligibleInterviewer(interviewer)) return;
    const recipient = interviewer._id;
    if (recipient) interviewers.set(String(recipient), interviewer);
  });

  await Promise.all(Array.from(interviewers.values(), (interviewer) => createNotification({
    message: `Interview scheduled for ${candidate.name} (${candidate.role}) on ${candidate.interviewScheduledDate} at ${candidate.interviewScheduledTime}.`,
    role: normalizeRole(interviewer.role),
    recipient: interviewer._id,
    triggeredBy,
  })));
};

const validateInterviewStatusUpdate = (updates, user) => {
  if (!Object.prototype.hasOwnProperty.call(updates, "interviewStatus")) return null;
  if (!canAssignInterviewers(user)) {
    return { status: 403, message: "Only Admin and HR users can update interview status." };
  }
  if (!["Scheduled", "Completed", "Cancelled"].includes(updates.interviewStatus)) {
    return { status: 400, message: "Interview status must be Scheduled, Completed, or Cancelled." };
  }
  return null;
};

const emitHiringCandidateUpdate = (candidate) => {
  if (!global.io || !candidate?._id) return;
  const event = {
    candidateId: String(candidate._id),
    status: candidate.status,
    interviewStatus: candidate.interviewStatus,
    interviewScheduledDate: candidate.interviewScheduledDate,
    interviewScheduledTime: candidate.interviewScheduledTime,
    interviewers: candidate.interviewers || [],
    interviewDecisions: candidate.interviewDecisions || [],
  };

  global.io.to("role:admin").emit("hiring-candidate-updated", event);
  global.io.to("role:hr").emit("hiring-candidate-updated", event);
  for (const assignedInterviewer of candidate.interviewers || []) {
    const interviewerId = assignedInterviewer?._id || assignedInterviewer;
    if (interviewerId) {
      global.io.to(`user:${String(interviewerId)}`).emit("hiring-candidate-updated", event);
    }
  }
};

// @desc    Add a new candidate
// @route   POST /api/hr/hiring/candidates
// @access  Private/HR
export const addCandidate = async (req, res) => {
  try {
    const { name, phone, email, source, role, notes, vacancy } = req.body;
    let interviewerIds = [];
    if (Object.prototype.hasOwnProperty.call(req.body, "interviewers")) {
      if (!canAssignInterviewers(req.user)) {
        return res.status(403).json({ message: "Only Admin and HR users can assign interviewers." });
      }
      const validation = await validateInterviewerIds(req.body.interviewers);
      if (validation.error) return res.status(400).json({ message: validation.error });
      interviewerIds = validation.ids;
    }
    let resumeUrl = req.imageUrl || "#";

    const candidate = await HiringCandidate.create({
      name,
      phone,
      email,
      source,
      role,
      vacancy: vacancy || null,
      interviewers: interviewerIds,
      resumeUrl,
      notes: notes || "",
      logs: [{ text: "Candidate Added by HR" }],
    });

    res.status(201).json(candidate);
  } catch (error) {
    console.error("Error adding candidate:", error);
    res.status(500).json({ message: "Server Error", error: error.message });
  }
};

// @desc    Get all candidates
// @route   GET /api/hr/hiring/candidates
// @access  Private/HR
export const getCandidates = async (req, res) => {
  try {
    const candidates = await HiringCandidate.find()
      .populate("interviewers", "name role position")
      .populate("interviewDecisions.interviewer", "name role position")
      .populate("interviewScheduledBy", "name role position")
      .sort({ createdAt: -1 });
    res.json(candidates);
  } catch (error) {
    console.error("Error fetching candidates:", error);
    res.status(500).json({ message: "Server Error", error: error.message });
  }
};

export const getEligibleInterviewers = async (req, res) => {
  try {
    if (!canAssignInterviewers(req.user)) {
      return res.status(403).json({ message: "Only Admin and HR users can assign interviewers." });
    }

    const users = await User.find({
      $or: [
        { role: { $in: ["leader", "team_lead", "tech_lead"] } },
        { position: { $regex: /^(team[\s_-]?lead|tech[\s_-]?lead)$/i } },
      ],
    })
      .select("_id name role position")
      .sort({ name: 1 })
      .lean();

    res.json(users.filter(isEligibleInterviewer));
  } catch (error) {
    console.error("Error fetching eligible interviewers:", error);
    res.status(500).json({ message: "Server Error", error: error.message });
  }
};

export const getAssignedInterviews = async (req, res) => {
  try {
    if (!canSubmitInterviewDecision(req.user)) {
      return res.status(403).json({ message: "Only Team Leads and Tech Leads can view assigned interviews." });
    }

    const candidates = await HiringCandidate.find({
      interviewers: req.user._id,
      interviewScheduledDate: { $exists: true, $nin: [null, ""] },
      interviewScheduledTime: { $exists: true, $nin: [null, ""] },
    })
      .select("name role email phone resumeUrl interviewers interviewScheduledBy interviewScheduledDate interviewScheduledTime interviewStatus interviewDecisions status")
      .populate("interviewers", "name role position")
      .populate("interviewScheduledBy", "name role position")
      .sort({ interviewScheduledDate: 1, interviewScheduledTime: 1 });

    const reviewerId = String(req.user._id);
    res.json(candidates.map((candidate) => {
      const interview = candidate.toObject();
      const ownDecisions = (interview.interviewDecisions || [])
        .filter((entry) => String(entry.interviewer) === reviewerId);
      return {
        ...interview,
        interviewStatus: interview.interviewStatus || "Scheduled",
        interviewRound: "Technical",
        myDecision: ownDecisions.length ? ownDecisions[ownDecisions.length - 1].decision : null,
        myNotes: ownDecisions.length ? ownDecisions[ownDecisions.length - 1].notes || "" : "",
      };
    }));
  } catch (error) {
    console.error("Error fetching assigned interviews:", error);
    res.status(500).json({ message: "Server Error", error: error.message });
  }
};

export const submitInterviewDecision = async (req, res) => {
  try {
    if (!canSubmitInterviewDecision(req.user)) {
      return res.status(403).json({ message: "Only Team Leads and Tech Leads can submit interview decisions." });
    }

    const { decision } = req.body;
    if (!["Selected", "Rejected", "On Hold"].includes(decision)) {
      return res.status(400).json({ message: "Decision must be Selected, Rejected, or On Hold." });
    }
    const notes = req.body.notes ?? "";
    if (typeof notes !== "string") {
      return res.status(400).json({ message: "Interview decision notes must be text." });
    }
    const normalizedNotes = notes.trim();

    const candidateStatus = {
      Selected: "Interview Selected",
      Rejected: "Closed - Not Shortlisted",
      "On Hold": "Interview On Hold",
    }[decision];
    const interviewStatus = decision === "On Hold" ? "Scheduled" : "Completed";
    const updatedCandidate = await HiringCandidate.findOneAndUpdate(
      {
        _id: req.params.id,
        interviewers: req.user._id,
        interviewScheduledDate: { $exists: true, $nin: [null, ""] },
        interviewScheduledTime: { $exists: true, $nin: [null, ""] },
        interviewStatus: { $ne: "Cancelled" },
      },
      {
        $set: { status: candidateStatus, interviewStatus },
        $push: {
          interviewDecisions: {
            interviewer: req.user._id,
            decision,
            notes: normalizedNotes,
            timestamp: new Date(),
          },
          logs: { text: `${req.user.name} submitted interview decision: ${decision}` },
        },
      },
      { new: true, runValidators: true }
    )
      .populate("interviewers", "name role position")
      .populate("interviewDecisions.interviewer", "name role position")
      .populate("interviewScheduledBy", "name role position");

    if (!updatedCandidate) {
      return res.status(404).json({ message: "Assigned interview not found or is no longer available." });
    }

    emitHiringCandidateUpdate(updatedCandidate);
    res.json({
      message: "Interview decision submitted successfully.",
      interview: {
        ...updatedCandidate.toObject(),
        interviewRound: "Technical",
        myDecision: decision,
        myNotes: normalizedNotes,
      },
    });
  } catch (error) {
    console.error("Error submitting interview decision:", error);
    res.status(500).json({ message: "Server Error", error: error.message });
  }
};

// @desc    Update candidate generic fields and logs
// @route   PUT /api/hr/hiring/candidates/:id
// @access  Private/HR
export const updateCandidate = async (req, res) => {
  try {
    const { updates, logMsg } = req.body;

    const candidate = await HiringCandidate.findById(req.params.id);
    if (!candidate) return res.status(404).json({ message: "Candidate not found" });

    const safeUpdates = { ...(updates || {}) };
    if (Object.prototype.hasOwnProperty.call(safeUpdates, "interviewers")) {
      if (!canAssignInterviewers(req.user)) {
        return res.status(403).json({ message: "Only Admin and HR users can assign interviewers." });
      }
      const validation = await validateInterviewerIds(safeUpdates.interviewers);
      if (validation.error) return res.status(400).json({ message: validation.error });
      safeUpdates.interviewers = validation.ids;
    }
    const interviewStatusError = validateInterviewStatusUpdate(safeUpdates, req.user);
    if (interviewStatusError) {
      return res.status(interviewStatusError.status).json({ message: interviewStatusError.message });
    }
    const shouldNotifyInterviewers = shouldNotifyAssignedInterviewers(candidate, safeUpdates);
    setInterviewScheduleMetadata(safeUpdates, req.user?._id);

    // Check if onboarding completed
    const wasNotFinal = candidate.finalMailSent !== "Yes";
    
    // Update fields
    Object.assign(candidate, safeUpdates);

    // If just marked as finalMailSent Yes, increment vacancy hiredEmployeesCount
    if (wasNotFinal && candidate.finalMailSent === "Yes" && candidate.vacancy) {
      const vacancy = await Vacancy.findById(candidate.vacancy);
      if (vacancy) {
        vacancy.hiredEmployeesCount += 1;
        if (vacancy.hiredEmployeesCount >= vacancy.numberOfEmployeesRequired) {
          vacancy.status = "Closed";
        }
        await vacancy.save();
      }
    }

    // Add log
    if (logMsg) {
      candidate.logs.push({ text: logMsg });
    }

    await candidate.save();
    await populateInterviewData(candidate);
    if (shouldNotifyInterviewers) {
      try {
        await notifyAssignedInterviewers(candidate, req.user._id);
      } catch (notificationError) {
        console.error("Interview scheduled, but interviewer notification delivery failed:", notificationError.message);
      }
    }
    emitHiringCandidateUpdate(candidate);
    res.json(candidate);
  } catch (error) {
    console.error("Error updating candidate:", error);
    res.status(500).json({ message: "Server Error", error: error.message });
  }
};

// @desc    Send email to candidate and update status
// @route   POST /api/hr/hiring/candidates/:id/email
// @access  Private/HR
export const sendCandidateEmail = async (req, res) => {
  try {
    const { subject, body, updates, logMsg } = req.body;
    const candidateId = req.params.id;

    const candidate = await HiringCandidate.findById(candidateId);
    if (!candidate) return res.status(404).json({ message: "Candidate not found" });
    if (!subject?.trim() || !body?.trim()) {
      return res.status(400).json({ message: "Email subject and body are required" });
    }

    let parsedUpdates = updates;
    if (updates && Object.keys(updates).length > 0) {
      parsedUpdates = typeof updates === "string" ? JSON.parse(updates) : updates;
      if (Object.prototype.hasOwnProperty.call(parsedUpdates, "interviewers")) {
        if (!canAssignInterviewers(req.user)) {
          return res.status(403).json({ message: "Only Admin and HR users can assign interviewers." });
        }
        const validation = await validateInterviewerIds(parsedUpdates.interviewers);
        if (validation.error) return res.status(400).json({ message: validation.error });
        parsedUpdates = { ...parsedUpdates, interviewers: validation.ids };
      }
      const interviewStatusError = validateInterviewStatusUpdate(parsedUpdates, req.user);
      if (interviewStatusError) {
        return res.status(interviewStatusError.status).json({ message: interviewStatusError.message });
      }
      setInterviewScheduleMetadata(parsedUpdates, req.user?._id);
    }
    const shouldNotifyInterviewers = shouldNotifyAssignedInterviewers(candidate, parsedUpdates);

    // Prepare attachments if files were uploaded
    const attachments = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        attachments.push({
          filename: file.originalname,
          content: file.buffer,
        });
      }
    }

    // Send the email
    await sendMail(candidate.email, subject, "Please view this email in HTML", body, attachments);

    // Update candidate state
    const wasNotFinal = candidate.finalMailSent !== "Yes";

    if (parsedUpdates && Object.keys(parsedUpdates).length > 0) {
      Object.assign(candidate, parsedUpdates);
    }

    if (wasNotFinal && candidate.finalMailSent === "Yes" && candidate.vacancy) {
      const vacancy = await Vacancy.findById(candidate.vacancy);
      if (vacancy) {
        vacancy.hiredEmployeesCount += 1;
        if (vacancy.hiredEmployeesCount >= vacancy.numberOfEmployeesRequired) {
          vacancy.status = "Closed";
        }
        await vacancy.save();
      }
    }

    if (logMsg) {
      candidate.logs.push({ text: logMsg });
    }

    await candidate.save();
    await populateInterviewData(candidate);
    if (shouldNotifyInterviewers) {
      try {
        await notifyAssignedInterviewers(candidate, req.user._id);
      } catch (notificationError) {
        console.error("Interview scheduled, but interviewer notification delivery failed:", notificationError.message);
      }
    }
    emitHiringCandidateUpdate(candidate);

    res.json({ message: "Email sent and candidate updated successfully", candidate });
  } catch (error) {
    console.error("Error sending candidate email:", error);
    const message = error.code === "EMAIL_NOT_CONFIGURED"
      ? error.message
      : "Failed to send email. Please check the mail server configuration and try again.";
    res.status(500).json({ message });
  }
};

// @desc    Parse uploaded Resume PDF to auto-populate candidate form
// @route   POST /api/hr/hiring/parse-resume
// @access  Private/HR
export const parseResume = async (req, res) => {
  try {
    const file = req.file || (req.files && req.files[0]);
    if (!file || !file.buffer) {
      return res.status(400).json({ message: "No resume PDF uploaded or file buffer empty" });
    }

    const parser = new PDFParse({ data: file.buffer });
    let pdfData;
    try {
      pdfData = await parser.getText();
    } finally {
      await parser.destroy();
    }
    const text = pdfData.text || "";
    if (!text.trim()) {
      return res.status(422).json({
        message: "This PDF contains no selectable text. Please upload a text-based PDF or re-export the resume.",
      });
    }

    // 1. Email extraction
    const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/i);
    const email = emailMatch ? emailMatch[0].trim() : "";

    // 2. Phone extraction (Indian 10-digit format)
    const phoneMatch = text.match(/(?:\+91[\-\s]?)?[6-9]\d{9}/) || text.match(/\b\d{10}\b/);
    const phone = phoneMatch ? phoneMatch[0].replace(/\D/g, "").slice(-10) : "";

    // 3. Name extraction (top lines cleanup)
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
    let name = "";
    for (let i = 0; i < Math.min(lines.length, 12); i++) {
      const line = lines[i];
      if (
        !line.toLowerCase().includes("resume") &&
        !line.toLowerCase().includes("curriculum") &&
        !line.toLowerCase().includes("vitae") &&
        !line.toLowerCase().includes("@") &&
        !line.toLowerCase().includes("phone") &&
        !line.toLowerCase().includes("email") &&
        !line.toLowerCase().includes("page") &&
        !line.match(/\d{5}/) &&
        line.length > 2 &&
        line.length < 40
      ) {
        name = line.replace(/[^a-zA-Z\s]/g, "").trim();
        if (name && name.split(" ").length <= 4) break;
      }
    }

    // 4. Skills extraction
    const knownSkills = [
      "React", "React.js", "Node.js", "Node", "JavaScript", "TypeScript", "Express", "MongoDB", "SQL",
      "Python", "Java", "C++", "C#", "HTML", "CSS", "Tailwind", "Bootstrap", "Flutter", "Android",
      "iOS", "UI/UX", "Figma", "Photoshop", "Git", "Docker", "AWS", "HR", "Recruitment", "Accounting",
      "Excel", "Tally", "Communication", "Management"
    ];
    const detectedSkills = knownSkills.filter(skill =>
      new RegExp(`\\b${skill.replace('.', '\\.')}\\b`, "i").test(text)
    );

    // 5. Experience extraction
    let experience = "";
    const expMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:\+\s*)?(?:years?|yrs?)\b/i);
    if (expMatch) {
      experience = `${expMatch[1]} Years`;
    }

    res.json({
      name,
      email,
      phone,
      skills: detectedSkills,
      experience,
      notes: detectedSkills.length > 0 ? `Skills: ${detectedSkills.join(", ")}${experience ? ` | Experience: ${experience}` : ""}` : "",
      textSnippet: text.slice(0, 300)
    });
  } catch (error) {
    console.error("Error parsing resume:", error);
    const errorName = error?.name || "";
    const message = errorName.includes("Password")
      ? "This PDF is password-protected. Please upload an unlocked copy."
      : errorName.includes("InvalidPDF")
        ? "The uploaded file is not a valid readable PDF."
        : "Could not read this PDF. Please re-export it and upload again.";
    res.status(422).json({ message, error: error.message });
  }
};
