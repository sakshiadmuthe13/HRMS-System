import React, { useCallback, useState, useEffect } from "react";
import AdminSelect from "../../components/AdminSelect";
import DashboardKpiGrid from "../../components/dashboard/DashboardKpiGrid";
import { format } from "date-fns";
import axios from "axios";
import {
  Search,
  Mail,
  CheckCircle2,
  Clock,
  FileText,
  Activity,
  X,
  Upload,
  UserPlus,
  AlertCircle,
  Briefcase,
  CalendarDays,
  Plus,
  ChevronDown,
  Pencil
} from "lucide-react";
import { motion as Motion, AnimatePresence } from "framer-motion";
import { toast } from "react-toastify";
import { useNotifications } from "../../contexts/useNotifications";
import { summarizeInterviewerDecisions } from "../../utils/interviewDecisions";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const DEFAULT_HIRING_POSITIONS = [
  "AI-Developer Intern",
  "BA",
  "Backend Developer",
  "Digital Marketing Executive",
  "Digital Marketing Intern",
  "Front-End Developer",
  "Front-End Development Intern",
  "Frontend Developer",
  "Frontend Developer Intern",
  "Full-Stack Developer",
  "Full-Stack Development Intern",
  "Full Stack Developer Intern",
  "HR",
  "Sales and Marketing Executive",
  "Sales and Marketing Intern",
  "Sales Executive",
  "SDE1",
  "SDE2",
  "SEO Executive",
  "SEO Executive Intern",
  "Team Lead",
  "Tech Lead",
  "UI-UX Developer",
  "UI-UX Developer Intern",
];

const normalizeInterviewerRole = (value) => String(value || "").trim().toLowerCase().replace(/[\s-]+/g, "_");

const getDecisionBadgeClasses = (decision) => {
  if (decision === "Selected" || decision === "Selected / Next Round") return "bg-green-50 text-green-700";
  if (decision === "Rejected") return "bg-red-50 text-red-700";
  if (decision === "On Hold") return "bg-amber-50 text-amber-700";
  return "bg-gray-100 text-gray-600";
};

const formatHiringDate = (date) => {
  if (!date) return "Not scheduled";
  const parsedDate = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsedDate.getTime()) ? date : format(parsedDate, "dd MMM yyyy");
};

const formatDecisionTimestamp = (timestamp) => {
  if (!timestamp) return "Not submitted";
  const parsedDate = new Date(timestamp);
  return Number.isNaN(parsedDate.getTime())
    ? "Not submitted"
    : format(parsedDate, "dd MMM yyyy, hh:mm a");
};

const getInterviewerRoleLabel = (interviewer) => {
  const roleLabels = {
    admin: "Admin",
    hr: "HR",
    team_lead: "Team Lead",
    tech_lead: "Tech Lead",
  };
  const positionRole = roleLabels[normalizeInterviewerRole(interviewer.position)];
  return positionRole || roleLabels[normalizeInterviewerRole(interviewer.role)] || interviewer.position || interviewer.role;
};

function InterviewerSelector({ interviewers, selectedIds, onChange, dropdown = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedIdSet = new Set(selectedIds);
  const allSelected = interviewers.length > 0 && interviewers.every((interviewer) => selectedIdSet.has(interviewer._id));

  const toggleInterviewer = (id, checked) => {
    onChange(checked
      ? [...new Set([...selectedIds, id])]
      : selectedIds.filter((selectedId) => selectedId !== id));
  };

  const toggleAll = () => {
    const interviewerIds = interviewers.map((interviewer) => interviewer._id);
    onChange(allSelected
      ? selectedIds.filter((id) => !interviewerIds.includes(id))
      : [...new Set([...selectedIds, ...interviewerIds])]);
  };

  const options = (
    <>
      <div className="flex items-center justify-between gap-3">
        {!dropdown && <h4 className="text-xs font-semibold text-gray-600">Assign Interviewers</h4>}
        <button
          type="button"
          onClick={toggleAll}
          disabled={interviewers.length === 0}
          className="text-xs font-semibold text-[#1A9DC2] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          {allSelected ? "Deselect All" : "Select All"}
        </button>
      </div>
      <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-gray-200 bg-white p-2">
        {interviewers.length ? interviewers.map((interviewer) => (
          <label
            key={interviewer._id}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 transition hover:bg-cyan-50"
          >
            <input
              type="checkbox"
              checked={selectedIdSet.has(interviewer._id)}
              onChange={(event) => toggleInterviewer(interviewer._id, event.target.checked)}
              className="h-4 w-4 accent-[#1A9DC2]"
            />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-800">{interviewer.name}</span>
            <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
              {getInterviewerRoleLabel(interviewer)}
            </span>
          </label>
        )) : (
          <p className="px-2 py-3 text-center text-xs text-gray-500">
            No eligible interviewers found.
          </p>
        )}
      </div>
    </>
  );

  return (
    <section aria-label="Assign Interviewers" className={dropdown ? "" : "space-y-2.5"}>
      {dropdown ? (
        <>
          <label htmlFor="add-interviewer-dropdown" className="mb-1.5 block text-xs font-semibold text-gray-600">
            Assign Interviewers
          </label>
          <button
            id="add-interviewer-dropdown"
            type="button"
            aria-expanded={isOpen}
            aria-controls="add-interviewer-options"
            onClick={() => setIsOpen((open) => !open)}
            className="input !mb-0 flex w-full items-center justify-between gap-3 text-left"
          >
            <span className="truncate text-xs text-gray-500">
              {selectedIds.length ? `${selectedIds.length} selected` : "Select interviewers"}
            </span>
            <ChevronDown
              size={16}
              aria-hidden="true"
              className={`shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
            />
          </button>
          <div
            id="add-interviewer-options"
            hidden={!isOpen}
            className="mt-2 space-y-2.5 rounded-xl border border-gray-200 bg-white p-3"
          >
            {options}
          </div>
        </>
      ) : (
        options
      )}
    </section>
  );
}

// --- MAIN COMPONENT ---
export default function HRHiringPage({ hideSubtitle = false }) {
  const { hiringCandidateUpdate } = useNotifications();
  const role = (localStorage.getItem("role") || "hr").toLowerCase();
  const canAssignInterviewers = role === "admin" || role === "hr";
  const canManageInterviewSchedule = role === "admin" || role === "hr";
  const prefix = role === "hr" ? "/hr" : "/admin";

  const [candidates, setCandidates] = useState([]);
  const [eligibleInterviewers, setEligibleInterviewers] = useState([]);
  const [interviewerLoadError, setInterviewerLoadError] = useState("");
  const [vacancies, setVacancies] = useState([]);
  const [hiringPositions, setHiringPositions] = useState(DEFAULT_HIRING_POSITIONS);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedVacancyForHiring, setSelectedVacancyForHiring] = useState(null);
  const [selectedHiringRole, setSelectedHiringRole] = useState("");
  const [selectedInterviewerIds, setSelectedInterviewerIds] = useState([]);
  const [isSubmittingCandidate, setIsSubmittingCandidate] = useState(false);
  const [interviewerEditModal, setInterviewerEditModal] = useState(null);
  const [isSavingInterviewers, setIsSavingInterviewers] = useState(false);

  // Filters for Candidates
  const [searchTerm, setSearchTerm] = useState("");
  const [filterRole, setFilterRole] = useState("");
  const [filterSource, setFilterSource] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  // Filters for Vacancies
  const [vacSearchTerm, setVacSearchTerm] = useState("");
  const [vacFilterDept, setVacFilterDept] = useState("");
  const [vacFilterPriority, setVacFilterPriority] = useState("");

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showLogModal, setShowLogModal] = useState(null); // candidateId
  const [interviewDetailsCandidateId, setInterviewDetailsCandidateId] = useState(null);

  // Email Modal State
  const [emailModal, setEmailModal] = useState(null);
  const [emailSendError, setEmailSendError] = useState("");
  // { type, candidateId, subject, body, extraFields: {} }
  const [isSending, setIsSending] = useState(false);
  const [isParsingResume, setIsParsingResume] = useState(false);
  const [selectedResumeFile, setSelectedResumeFile] = useState(null);

  const handleAutoParseResume = async (file) => {
    if (!file) return;
    setIsParsingResume(true);
    const toastId = toast.loading("🤖 AI Parsing Resume PDF...");
    try {
      const token = localStorage.getItem("token");
      const formData = new FormData();
      formData.append("file", file);

      const res = await axios.post(`${API_BASE}${prefix}/hiring/parse-resume`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });

      const { name, email, phone, notes } = res.data;

      if (name && document.getElementById('add-name')) document.getElementById('add-name').value = name;
      if (email && document.getElementById('add-email')) document.getElementById('add-email').value = email;
      if (phone && document.getElementById('add-phone')) document.getElementById('add-phone').value = phone;
      if (notes && document.getElementById('add-notes')) document.getElementById('add-notes').value = notes;

      toast.update(toastId, {
        render: "Resume parsed. Candidate details auto-filled.",
        type: "success",
        isLoading: false,
        autoClose: 3000,
      });
    } catch (err) {
      console.error("Resume parsing error:", err);
      toast.dismiss(toastId);
    } finally {
      setIsParsingResume(false);
    }
  };

  // Confirmation Modal
  const [confirmModal, setConfirmModal] = useState({
    show: false,
    title: "",
    message: "",
    confirmText: "Confirm",
    confirmColor: "bg-primary hover:bg-primary/90",
    iconType: "info",
    onConfirm: null,
  });

  const triggerConfirm = (title, message, confirmText, confirmColor, iconType, onConfirm) => {
    setConfirmModal({
      show: true,
      title,
      message,
      confirmText,
      confirmColor,
      iconType,
      onConfirm: () => {
        onConfirm();
        setConfirmModal((prev) => ({ ...prev, show: false }));
      }
    });
  };

  const fetchCandidatesAndVacancies = useCallback(async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("token");
      const [candRes, vacRes, usersRes] = await Promise.all([
        axios.get(`${API_BASE}${prefix}/hiring/candidates`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`${API_BASE}/vacancies`, { headers: { Authorization: `Bearer ${token}` } }),
        axios.get(`${API_BASE}${prefix}/management/users`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => ({ data: [] })),
      ]);
      const allVacancies = Array.isArray(vacRes.data) ? vacRes.data : [];
      const allUsers = Array.isArray(usersRes.data) ? usersRes.data : [];
      const allCandidates = Array.isArray(candRes.data) ? candRes.data : [];
      const uniqueDepts = [...new Set([
        ...allVacancies.map((v) => String(v.department || "").trim()),
        ...allUsers.map((u) => String(u.department || "").trim()),
      ].filter(Boolean))].sort((a, b) => a.localeCompare(b));

      setCandidates(allCandidates);
      setHiringPositions([...new Set([
        ...DEFAULT_HIRING_POSITIONS,
        ...allVacancies.map((vacancy) => vacancy.positionTitle),
        ...allUsers.map((user) => user.position),
        ...allCandidates.map((candidate) => candidate.role),
      ].map((position) => String(position || "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b)));
      setVacancies(allVacancies.filter(v => v.status === "Active"));
      setDepartments(uniqueDepts);
      if (canAssignInterviewers) {
        try {
          const interviewerRes = await axios.get(`${API_BASE}${prefix}/hiring/interviewers`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          setEligibleInterviewers(Array.isArray(interviewerRes.data) ? interviewerRes.data : []);
          setInterviewerLoadError("");
        } catch (error) {
          const message = error.response?.data?.message || error.message || "Failed to fetch eligible interviewers.";
          setEligibleInterviewers([]);
          setInterviewerLoadError(message);
          console.error("Error fetching eligible interviewers:", error);
          toast.error(`Unable to load interviewers: ${message}`);
        }
      } else {
        setEligibleInterviewers([]);
        setInterviewerLoadError("");
      }
    } catch (error) {
      console.error("Error fetching data:", error);
      toast.error("Failed to fetch hiring data");
    } finally {
      setLoading(false);
    }
  }, [canAssignInterviewers, prefix]);

  useEffect(() => {
    fetchCandidatesAndVacancies();
  }, [fetchCandidatesAndVacancies]);

  useEffect(() => {
    if (!hiringCandidateUpdate?.candidateId) return;
    setCandidates((previous) => previous.map((candidate) => (
      String(candidate._id || candidate.id) === String(hiringCandidateUpdate.candidateId)
        ? { ...candidate, ...hiringCandidateUpdate }
        : candidate
    )));
  }, [hiringCandidateUpdate]);

  // --- DERIVED DATA ---
  const filteredCandidates = candidates.filter(c => {
    const matchesSearch = c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = filterRole ? c.role === filterRole : true;
    const matchesSource = filterSource ? c.source === filterSource : true;
    const matchesStatus = filterStatus ? c.status === filterStatus : true;
    return matchesSearch && matchesRole && matchesSource && matchesStatus;
  });

  const filteredVacancies = vacancies.filter(v => {
    const matchesSearch = v.positionTitle.toLowerCase().includes(vacSearchTerm.toLowerCase()) || v.jobRole.toLowerCase().includes(vacSearchTerm.toLowerCase());
    const matchesDept = vacFilterDept ? String(v.department || "").trim().toLowerCase() === vacFilterDept.toLowerCase() : true;
    const matchesPriority = vacFilterPriority ? v.priorityLevel === vacFilterPriority : true;
    return matchesSearch && matchesDept && matchesPriority;
  });

  const summary = {
    total: candidates.length,
    interviewScheduled: candidates.filter(c => c.interviewScheduledDate && c.interviewResult === "Pending").length,
    taskSent: candidates.filter(c => c.taskSentDate && c.taskReviewed === "Pending").length,
    taskReviewed: candidates.filter(c => c.taskReviewed === "Reviewed" && c.taskResult === "Pending").length,
    offerSent: candidates.filter(c => c.offerLetterStatus === "Sent").length,
    joined: candidates.filter(c => c.finalMailSent === "Yes" && c.status === "Offer Sent").length, // approximation
  };
  const interviewDetailsCandidate = candidates.find((candidate) => (
    String(candidate._id || candidate.id) === String(interviewDetailsCandidateId)
  )) || null;

  const closeAddCandidateModal = () => {
    setShowAddModal(false);
    setSelectedVacancyForHiring(null);
    setSelectedHiringRole("");
    setSelectedResumeFile(null);
    setSelectedInterviewerIds([]);
  };

  const handleAddCandidate = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") || "").trim();
    const phone = String(formData.get("phone") || "").trim();
    const email = String(formData.get("email") || "").trim();
    const source = String(formData.get("source") || "").trim();
    const role = String(formData.get("role") || "").trim();
    const notes = String(formData.get("notes") || "").trim();

    if (!name || !phone || !email || !role) {
      toast.error("Please fill in the name, phone, email, and applied role.");
      return;
    }

    setIsSubmittingCandidate(true);
    try {
      const payload = new FormData();
      payload.append("name", name);
      payload.append("phone", phone);
      payload.append("email", email);
      payload.append("source", source);
      payload.append("role", role);
      payload.append("notes", notes);
      if (canAssignInterviewers) {
        payload.append("interviewers", JSON.stringify(selectedInterviewerIds));
      }
      const resume = formData.get("resume");
      if (resume instanceof File && resume.size > 0) payload.append("file", resume);
      if (selectedVacancyForHiring?.positionTitle === role) {
        payload.append("vacancy", selectedVacancyForHiring._id);
      }

      const token = localStorage.getItem("token");
      const response = await axios.post(`${API_BASE}${prefix}/hiring/candidates`, payload, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
      });

      setCandidates((previous) => [response.data, ...previous]);
      closeAddCandidateModal();
      toast.success("Candidate added successfully");
    } catch (error) {
      console.error("Error adding candidate:", error);
      toast.error(error.response?.data?.message || error.message || "Failed to add candidate");
    } finally {
      setIsSubmittingCandidate(false);
    }
  };

  const updateCandidate = async (id, updates, logText) => {
    try {
      const token = localStorage.getItem("token");
      const res = await axios.put(`${API_BASE}${prefix}/hiring/candidates/${id}`, {
        updates,
        logMsg: logText
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setCandidates(prev => prev.map(c => String(c._id || c.id) === String(id) ? res.data : c));
      toast.success("Candidate updated");
      return true;
    } catch (error) {
      console.error("Error updating candidate:", error);
      toast.error(error.response?.data?.message || "Failed to update candidate");
      return false;
    }
  };

  const getAssignedInterviewers = (candidate) => (
    (Array.isArray(candidate.interviewers) ? candidate.interviewers : [])
      .map((interviewer) => {
        if (interviewer && typeof interviewer === "object") return interviewer;
        return eligibleInterviewers.find((user) => String(user._id) === String(interviewer));
      })
      .filter(Boolean)
  );

  const interviewDetails = interviewDetailsCandidate
    ? {
        candidate: interviewDetailsCandidate,
        ...summarizeInterviewerDecisions(
          getAssignedInterviewers(interviewDetailsCandidate),
          interviewDetailsCandidate.interviewDecisions || []
        ),
      }
    : null;

  const openInterviewerEditModal = (candidate) => {
    const eligibleInterviewerIds = new Set(eligibleInterviewers.map((interviewer) => String(interviewer._id)));
    const assignedIds = (Array.isArray(candidate.interviewers) ? candidate.interviewers : [])
      .map((interviewer) => String(interviewer?._id || interviewer))
      .filter((id) => eligibleInterviewerIds.has(id))
      .filter(Boolean);
    setInterviewerEditModal({
      candidateId: candidate._id || candidate.id,
      candidateName: candidate.name,
      selectedIds: assignedIds,
    });
  };

  const handleSaveInterviewerAssignments = async () => {
    if (!interviewerEditModal) return;
    setIsSavingInterviewers(true);
    try {
      const saved = await updateCandidate(
        interviewerEditModal.candidateId,
        { interviewers: interviewerEditModal.selectedIds },
        "Assigned interviewers updated"
      );
      if (saved) setInterviewerEditModal(null);
    } finally {
      setIsSavingInterviewers(false);
    }
  };

  // --- ACTIONS ---

  const handleMarkReviewed = (c) => {
    triggerConfirm(
      "Mark Task Reviewed",
      `Are you sure you want to mark the task for ${c.name} as reviewed? This will move them to the next stage in the hiring pipeline.`,
      "Mark Reviewed",
      "bg-primary hover:bg-secondary text-white",
      "info",
      () => {
        updateCandidate(c._id, {
          taskReviewed: "Reviewed",
          status: "Task Reviewed"
        }, "Task marked as Reviewed");
      }
    );
  };

  const handleExtraFieldChange = (field, placeholder, val) => {
    const oldVal = emailModal.extraFields[field] || placeholder;
    const newVal = val || placeholder;
    const newBody = emailModal.body.replace(oldVal, newVal);
    setEmailModal({
      ...emailModal,
      body: newBody,
      extraFields: { ...emailModal.extraFields, [field]: val }
    });
  };

  const openEmailModal = (type, candidate, extraData = {}) => {
    let subject = "";
    let body = "";
    const fields = { ...extraData };

    switch (type) {
      case "SCHEDULE_INTERVIEW":
        subject = `Interview Invitation – ${candidate.role} at QiroTech`;
        body = `Dear ${candidate.name},\n\nWe are pleased to invite you for an interview for the position of ${candidate.role} at QiroTech.\n\nInterview Details:\nDate: [Date]\nTime: [Time]\nMode: Virtual Meet\nGoogle Meet Link: [Link]\n\nPlease confirm your availability by replying to this email.\n\nLooking forward to talk with you.\n\nBest Regards,\nHR Team\nQirotech Innovation Pvt. Ltd.`;
        fields.date = "";
        fields.time = "";
        fields.link = "";
        break;
      case "TASK_SENT":
        subject = `Congratulations! You've been shortlisted – ${candidate.role} at QiroTech`;
        body = `Dear ${candidate.name},\n\nCongratulations! We are pleased to inform you that you have been shortlisted after your interview for the role of ${candidate.role}.\n\nAs the next step, we'd like you to complete the following assignment:\n\nTask: [Task Description]\nDeadline: [Deadline Date]\n\nPlease submit your completed task to this email address by the deadline.\n\nWe look forward to reviewing your work.\n\nBest Regards,\nHR Team\nQirotech Innovation Pvt. Ltd.`;
        fields.taskDesc = "";
        fields.deadline = "";
        fields.taskPdf = null;
        break;
      case "INTERVIEW_REJECT":
        subject = `Update on Your Application – ${candidate.role} at QiroTech`;
        body = `Dear ${candidate.name},\n\nThank you for taking the time to interview with us for the position of ${candidate.role}.\n\nAfter careful consideration, we regret to inform you that we will not be moving forward with your application at this time, as we have filled the position.\n\nWe appreciate your interest in QiroTech and encourage you to apply for future openings.\n\nWe wish you all the best in your career journey.\n\nBest Regards,\nHR Team\nQirotech Innovation Pvt. Ltd.`;
        break;
      case "HR_ROUND_SCHEDULE":
        subject = `HR Round Invitation – ${candidate.role} at QiroTech`;
        body = `Dear ${candidate.name},\n\nWe are happy to inform you that your task submission has been reviewed and you have been shortlisted for the next round.\n\nYou are invited for an HR Round Interview:\n\nDate: [Date]\nTime: [Time]\nMode: Virtual Meet\nGoogle Meet Link: [Link]\n\nPlease confirm your availability by replying to this email.\n\nLooking forward to speaking with you.\n\nBest Regards,\nHR Team\nQirotech Innovation Pvt. Ltd.`;
        fields.date = "";
        fields.time = "";
        fields.link = "";
        break;
      case "TASK_REJECT":
        subject = `Update on Your Application – ${candidate.role} at QiroTech`;
        body = `Dear ${candidate.name},\n\nThank you for submitting your task for the ${candidate.role} position at QiroTech.\n\nAfter reviewing your submission, we regret to inform you that we will not be moving forward with your application at this stage.\n\nWe appreciate the effort you put in and wish you the very best in your future endeavours.\n\nBest Regards,\nHR Team\nQirotech Innovation Pvt. Ltd.`;
        break;
      case "OFFER_LETTER":
        subject = `Offer of Employment – ${candidate.role} at QiroTech`;
        body = `Dear ${candidate.name},\n\nWe are delighted to inform you that after a successful HR round, we would like to extend an offer of employment for the position of ${candidate.role} at QiroTech.\n\nPlease find attached your:\n1. Offer Letter\n2. Joining Letter\n\nYour joining date is confirmed as: [Joining Date] at [Joining Time]\n\nKindly review the attached documents and reply to confirm your acceptance.\n\nWe look forward to welcoming you to the team!\n\nBest Regards,\nHR Team\nQirotech Innovation Pvt. Ltd.`;
        fields.joiningDate = "";
        fields.joiningTime = "";
        fields.offerPdf = null;
        fields.joiningPdf = null;
        break;
      case "HR_REJECT":
        subject = `Update on Your Application – ${candidate.role} at QiroTech`;
        body = `Dear ${candidate.name},\n\nThank you for your time and effort throughout our hiring process for the ${candidate.role} position.\n\nAfter careful consideration, we regret to inform you that we will not be proceeding further with your application.\n\nWe truly appreciate your interest in QiroTech and wish you the very best in your career ahead.\n\nBest Regards,\nHR Team\nQirotech Innovation Pvt. Ltd.`;
        break;
      default:
        break;
    }

    setEmailSendError("");
    setEmailModal({ type, candidateId: candidate._id || candidate.id, subject, body, extraFields: fields });
  };

  const handleSendEmailSubmit = async () => {
    const { type, candidateId, extraFields } = emailModal;
    const c = candidates.find(can => String(can._id || can.id) === String(candidateId));
    if (!c) {
      const message = "Candidate record not found. Refresh the hiring page and try again.";
      setEmailSendError(message);
      toast.error(message);
      return;
    }

    let updates = {};
    let logMsg = "";

    if (type === "SCHEDULE_INTERVIEW") {
      updates = {
        interviewScheduledDate: extraFields.date,
        interviewScheduledTime: extraFields.time,
        status: "Interview Scheduled"
      };
      logMsg = `Interview Scheduled for ${extraFields.date} ${extraFields.time}. Mail sent to ${c.email}`;
    } else if (type === "TASK_SENT") {
      updates = {
        interviewResult: "Shortlisted",
        taskSentDate: new Date().toISOString(),
        status: "Task Sent"
      };
      logMsg = `Interview Result marked: Shortlisted. Task Sent. Mail sent to ${c.email}`;
    } else if (type === "INTERVIEW_REJECT") {
      updates = {
        interviewResult: "Not Shortlisted",
        status: "Closed - Not Shortlisted"
      };
      logMsg = `Interview Result marked: Not Shortlisted. Rejection mail sent.`;
    } else if (type === "HR_ROUND_SCHEDULE") {
      updates = {
        taskResult: "Shortlisted",
        hrRoundScheduledDate: extraFields.date,
        hrRoundScheduledTime: extraFields.time,
        status: "HR Round Scheduled"
      };
      logMsg = `Task Result: Shortlisted. HR Round Scheduled for ${extraFields.date} ${extraFields.time}. Mail sent.`;
    } else if (type === "TASK_REJECT") {
      updates = {
        taskResult: "Not Shortlisted",
        status: "Closed - Not Shortlisted"
      };
      logMsg = `Task Result: Not Shortlisted. Rejection mail sent.`;
    } else if (type === "OFFER_LETTER") {
      updates = {
        hrRoundResult: "Selected",
        offerLetterStatus: "Sent",
        joiningLetterStatus: "Sent",
        finalMailSent: "Yes",
        status: "Offer Sent"
      };
      logMsg = `HR Round Result: Selected. Offer Letter and Joining Letter uploaded. Final mail sent.`;
    } else if (type === "HR_REJECT") {
      updates = {
        hrRoundResult: "Rejected",
        status: "Closed - Rejected"
      };
      logMsg = `HR Round Result: Rejected. Rejection mail sent.`;
    }

    try {
      setIsSending(true);
      setEmailSendError("");
      const token = localStorage.getItem("token");
      let textBody = emailModal.body
        .replace(/\[Date\]/g, extraFields.date || "[Date]")
        .replace(/\[Time\]/g, extraFields.time || "[Time]")
        .replace(/\[Task Description\]/g, extraFields.taskDesc || "[Task Description]")
        .replace(/\[Deadline Date\]/g, extraFields.deadline || "[Deadline Date]")
        .replace(/\[Joining Date\]/g, extraFields.joiningDate || "[Joining Date]")
        .replace(/\[Joining Time\]/g, extraFields.joiningTime || "[Joining Time]");

      const htmlContent = textBody.replace(/\n/g, "<br/>");

      const finalBody = `
<div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 10px; overflow: hidden; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05);">
  <div style="background: linear-gradient(135deg, #12637E 0%, #1A9DC2 100%); padding: 24px; text-align: center;">
    <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: bold; letter-spacing: 0.5px;">Qirotech Innovation Pvt. Ltd.</h1>
  </div>
  <div style="padding: 32px; background-color: #ffffff; color: #374151; font-size: 15px; line-height: 1.6;">
    ${htmlContent}
  </div>
  <div style="background-color: #f9fafb; padding: 20px; text-align: center; border-top: 1px solid #334155;">
    <p style="margin: 0; color: #6b7280; font-size: 12px; line-height: 1.5;">
      <strong>Qirotech Innovation Pvt. Ltd.</strong><br/>
      This is an official communication regarding your application.<br/>
      &copy; ${new Date().getFullYear()} All rights reserved.
    </p>
  </div>
</div>
`;

      const formData = new FormData();
      formData.append("subject", emailModal.subject);
      formData.append("body", finalBody);
      formData.append("updates", JSON.stringify(updates));
      formData.append("logMsg", logMsg);

      if (emailModal.extraFields.taskPdf) formData.append("files", emailModal.extraFields.taskPdf);
      if (emailModal.extraFields.offerPdf) formData.append("files", emailModal.extraFields.offerPdf);
      if (emailModal.extraFields.joiningPdf) formData.append("files", emailModal.extraFields.joiningPdf);

      const res = await axios.post(`${API_BASE}${prefix}/hiring/candidates/${candidateId}/email`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        },
        timeout: 30000,
      });

      setCandidates(prev => prev.map(can => String(can._id || can.id) === String(candidateId) ? res.data.candidate : can));
      toast.success("Email sent successfully!");
      setEmailSendError("");
      setEmailModal(null);
    } catch (error) {
      console.error("Error sending email:", error);
      const message = error.response?.data?.message || error.message || "Failed to send email";
      setEmailSendError(message);
      toast.error(message);
    } finally {
      setIsSending(false);
    }
  };

  // --- RENDER HELPERS ---
  const getStatusColor = (status) => {
    if (status.includes("Closed")) return "bg-gray-50 text-gray-500 border-gray-200";
    if (status === "Offer Sent" || status === "Joined") return "bg-green-50 text-green-600 border-green-200";
    if (status === "Interview Selected") return "bg-green-50 text-green-700 border-green-200";
    if (status === "Interview On Hold") return "bg-amber-50 text-amber-700 border-amber-200";
    if (status === "Added") return "bg-cyan-50 text-[#1A9DC2] border-cyan-200";
    return "bg-amber-50 text-amber-600 border-amber-200";
  };

  return (
    <div className="max-w-[1600px] mx-auto pb-10 space-y-6">

      {/* Header & Summary */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 animate-slideUp">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-cyan-50 rounded-2xl flex items-center justify-center text-[#1A9DC2] shrink-0">
            <UserPlus size={28} />
          </div>
          <div>
            <h2 className="text-5xl font-black text-primary tracking-tighter mb-2">Hiring Pipeline</h2>
            {!hideSubtitle && <p className="text-lg font-semibold text-secondary/70">Manage candidates and track recruitment stages</p>}
          </div>
        </div>
        <button
          onClick={() => {
            setSelectedVacancyForHiring(null);
            setSelectedHiringRole("");
            setShowAddModal(true);
          }}
          className="btn bg-primary text-white hover:bg-secondary flex items-center gap-2 h-12 px-6 rounded-xl font-bold shadow-md hover:shadow-lg transition-all"
        >
          <Plus size={20} /> Add Candidate
        </button>
      </div>

      {/* Active Vacancies Section */}
      <div className="mb-8 animate-slideUp">
        <h3 className="text-2xl font-black text-primary tracking-tight mb-4 flex items-center gap-2">
          <Briefcase size={24} /> Active Hiring Requirements
        </h3>

        {/* Vacancy Filters */}
        <div className="mb-6 grid w-full max-w-4xl grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.5fr)_minmax(160px,1fr)_minmax(150px,1fr)]">
          <input
            type="text"
            placeholder="Search role..."
            className="input !mb-0 h-12 w-full bg-white/80 border-gray-100"
            value={vacSearchTerm}
            onChange={(e) => setVacSearchTerm(e.target.value)}
          />
          <AdminSelect className="input !mb-0 h-12 w-full bg-white/80 border-gray-100" value={vacFilterDept} onChange={e => setVacFilterDept(e.target.value)}>
            <option value="">All Departments</option>
            {departments.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </AdminSelect>
          <AdminSelect className="input !mb-0 h-12 w-full bg-white/80 border-gray-100" value={vacFilterPriority} onChange={e => setVacFilterPriority(e.target.value)}>
            <option value="">All Priorities</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Urgent">Urgent</option>
          </AdminSelect>
        </div>
        
        {loading ? (
          <div className="text-gray-500 font-bold p-6 bg-white rounded-2xl">Loading requirements...</div>
        ) : vacancies.length === 0 ? (
          <div className="bg-surface p-8 text-center rounded-2xl border border-border shadow-sm">
            <div className="w-12 h-12 mx-auto mb-3 rounded-2xl admin-teal-badge flex items-center justify-center">
              <AlertCircle size={24} />
            </div>
            <div className="text-lg font-black text-primary">Currently no hiring requirements available.</div>
            <p className="text-text-secondary text-sm font-medium mt-1">Check back later or contact administration.</p>
          </div>
        ) : filteredVacancies.length === 0 ? (
          <div className="card-premium p-8 text-center border border-gray-100 bg-white">
            <div className="text-gray-500 font-bold">No active vacancies match your filters.</div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredVacancies.map(v => (
              <div key={v._id} className="card-premium p-6 flex flex-col justify-between bg-white border border-primary/10 shadow-sm hover:shadow-md transition">
                <div>
                  <div className="flex justify-between items-start mb-2">
                    <h4 className="text-lg font-black text-primary leading-tight">{v.positionTitle}</h4>
                    <span className="px-2 py-1 text-[10px] font-black uppercase tracking-widest bg-cyan-50 text-[#1A9DC2] rounded-full">
                      {v.priorityLevel}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-secondary mb-4">{v.department} • {v.jobRole}</div>
                  
                  <div className="space-y-2 mb-4">
                    <div className="flex justify-between text-xs border-b border-gray-50 pb-2">
                      <span className="text-gray-500 font-medium">Openings</span>
                      <span className="font-bold text-primary">{v.numberOfEmployeesRequired - v.hiredEmployeesCount} Remaining (Total: {v.numberOfEmployeesRequired})</span>
                    </div>
                    <div className="flex justify-between text-xs border-b border-gray-50 pb-2">
                      <span className="text-gray-500 font-medium">Experience</span>
                      <span className="font-bold text-primary">{v.experienceRequired}</span>
                    </div>
                    <div className="text-xs mt-2">
                      <span className="text-gray-500 font-medium block mb-1">Required Skills:</span>
                      <div className="flex flex-wrap gap-1">
                        {v.requiredSkills.split(',').map((s, i) => (
                          <span key={i} className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-[10px] font-medium">{s.trim()}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                
                <button
                  onClick={() => {
                    setSelectedVacancyForHiring(v);
                    setSelectedHiringRole(v.positionTitle);
                    setShowAddModal(true);
                  }}
                  className="w-full py-2.5 bg-primary/10 hover:bg-primary/20 text-primary text-sm font-bold rounded-xl transition flex items-center justify-center gap-2 mt-2"
                >
                  <UserPlus size={16} /> Hire for this Role
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <DashboardKpiGrid
        columnsClassName="grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6"
        showActions={false}
        cards={[
          { label: "Total", val: summary.total, icon: <UserPlus size={18} /> },
          { label: "Interviewed", val: summary.interviewScheduled, icon: <CalendarDays size={18} /> },
          { label: "Task Sent", val: summary.taskSent, icon: <Mail size={18} /> },
          { label: "Task Reviewed", val: summary.taskReviewed, icon: <FileText size={18} /> },
          { label: "Offer Sent", val: summary.offerSent, icon: <Briefcase size={18} /> },
          { label: "Joined", val: summary.joined, icon: <CheckCircle2 size={18} /> },
        ]}
      />

      {/* Filters */}
      <div className="card-premium p-8 flex flex-col gap-6 animate-slideUp" style={{ animationDelay: '0.2s' }}>
        <div className="w-full relative group">
          <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-primary transition-colors" size={20} />
          <input
            type="text"
            placeholder="Search candidates by name or email address..."
            className="input !mb-0 !pl-14 h-14 bg-gray-50/50 border-gray-100 hover:border-gray-200"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <AdminSelect className="input !mb-0 h-12 bg-gray-50/50 border-gray-100" value={filterRole} onChange={e => setFilterRole(e.target.value)}>
            <option value="">All Applied Roles</option>
            <option value="Frontend Developer">Frontend Developer</option>
            <option value="Backend Engineer">Backend Engineer</option>
          </AdminSelect>
          <AdminSelect className="input !mb-0 h-12 bg-gray-50/50 border-gray-100" value={filterSource} onChange={e => setFilterSource(e.target.value)}>
            <option value="">All Traffic Sources</option>
            <option value="Naukri">Naukri</option>
            <option value="LinkedIn">LinkedIn</option>
            <option value="Apna">Apna</option>
            <option value="Other">Other</option>
          </AdminSelect>
          <AdminSelect className="input !mb-0 h-12 bg-gray-50/50 border-gray-100" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
            <option value="">All Pipeline Statuses</option>
            <option value="Added">Added</option>
            <option value="Interview Scheduled">Interview Scheduled</option>
            <option value="Interview Selected">Interview Selected</option>
            <option value="Interview On Hold">Interview On Hold</option>
            <option value="Task Sent">Task Sent</option>
            <option value="HR Round Scheduled">HR Round Scheduled</option>
            <option value="Offer Sent">Offer Sent</option>
            <option value="Closed - Not Shortlisted">Closed - Not Shortlisted</option>
            <option value="Closed - Rejected">Closed - Rejected</option>
          </AdminSelect>
        </div>
      </div>

      {/* Table Section */}
      <div className="card-premium overflow-hidden animate-slideUp" style={{ animationDelay: '0.3s' }}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50/80 border-b border-gray-100">
              <tr>
                <th className="pl-4 py-4 font-bold whitespace-nowrap min-w-[200px]">Candidate Details</th>
                <th className="px-4 py-4 font-bold whitespace-nowrap">Source & Role</th>
                <th className="px-4 py-4 font-bold whitespace-nowrap">Assigned Interviewers</th>
                <th className="px-4 py-4 font-bold whitespace-nowrap">Status</th>
                <th className="px-4 py-4 font-bold whitespace-nowrap">Interview</th>
                <th className="px-4 py-4 font-bold whitespace-nowrap">Interviewer Decision</th>
                <th className="px-4 py-4 font-bold whitespace-nowrap">Note</th>
                <th className="px-4 py-4 font-bold whitespace-nowrap">Task Stage</th>
                <th className="px-4 py-4 font-bold whitespace-nowrap">HR Round</th>
                <th className="px-4 py-4 font-bold whitespace-nowrap">Offer & Onboard</th>
                <th className="px-4 py-4 font-bold text-center">Log</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="11" className="px-4 py-8 text-center text-gray-500">Loading candidates...</td>
                </tr>
              ) : filteredCandidates.length === 0 ? (
                <tr>
                  <td colSpan="11" className="px-4 py-8 text-center text-gray-500">No candidates found</td>
                </tr>
              ) : (
                filteredCandidates.map((c, index) => {
                  const isClosed = c.status.includes("Closed");
                  const assignedInterviewers = getAssignedInterviewers(c);
                  const interviewerDecisionSummary = summarizeInterviewerDecisions(
                    assignedInterviewers,
                    c.interviewDecisions || []
                  );
                  const interviewerNotes = interviewerDecisionSummary.individualDecisions
                    .filter(({ notes }) => notes.trim());
                  return (
                    <React.Fragment key={c._id || c.id}>
                    <tr className={`transition-colors ${isClosed ? "opacity-60 bg-gray-50" : ""}`}>
                      {/* Cand Details */}
                      <td className="pl-4 py-3">
                        <div className="font-bold text-primary">{c.name}</div>
                        <div className="text-xs text-gray-500 mt-0.5">{c.email}</div>
                        <div className="text-xs text-gray-500">{c.phone}</div>
                        <div className="text-[10px] text-gray-500 mt-1">Added: {format(new Date(c.dateAdded), "dd MMM, yy")}</div>
                      </td>

                      {/* Source & Role */}
                      <td className="px-4 py-3">
                        <div className="font-semibold text-primary">{c.role}</div>
                        <span className="inline-flex mt-1 items-center px-2 py-0.5 rounded text-[10px] font-medium bg-gray-50 text-gray-900">
                          {c.source}
                        </span>
                        <div className="mt-2">
                          <a href={c.resumeUrl} className="text-[#1A9DC2] hover:underline text-xs flex items-center gap-1">
                            <FileText size={12} /> Resume
                          </a>
                        </div>
                      </td>

                      {/* Assigned Interviewers */}
                      <td className="px-4 py-3">
                        <div className="space-y-1.5">
                          {assignedInterviewers.length ? assignedInterviewers.map((interviewer) => (
                            <span
                              key={interviewer._id}
                              className="flex w-fit max-w-full flex-wrap items-center gap-x-1 rounded-full border border-cyan-100 bg-cyan-50 px-2 py-1 text-[10px] font-semibold leading-4 text-[#12637E]"
                              title={`${interviewer.name} — ${getInterviewerRoleLabel(interviewer)}`}
                            >
                              <span className="break-words">{interviewer.name}</span>
                              <span className="break-words text-[#1A9DC2]">({getInterviewerRoleLabel(interviewer)})</span>
                            </span>
                          )) : (
                            <span className="text-xs text-gray-500">Not Assigned</span>
                          )}
                        </div>
                        {canAssignInterviewers && (
                          <button
                            type="button"
                            onClick={() => openInterviewerEditModal(c)}
                            disabled={Boolean(interviewerLoadError)}
                            className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-[11px] font-semibold text-[#12637E] shadow-sm transition-colors hover:border-[#12677D] hover:bg-[#12677D] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12677D]/40 disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-50 disabled:text-gray-400 disabled:shadow-none"
                          >
                            <Pencil size={11} aria-hidden="true" />
                            Edit
                          </button>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${getStatusColor(c.status)}`}>
                          {c.status}
                        </span>
                      </td>

                      {/* Interview */}
                      <td className="px-4 py-3 min-w-[160px]">
                        {!c.interviewScheduledDate ? (
                          <button
                            onClick={() => openEmailModal("SCHEDULE_INTERVIEW", c)}
                            disabled={isClosed}
                            className="inline-flex max-w-full items-center gap-1 rounded-lg bg-cyan-50 px-2.5 py-1.5 text-xs font-semibold leading-4 text-[#1A9DC2] hover:bg-cyan-100 disabled:opacity-50"
                          >
                            <CalendarDays size={14} /> Schedule
                          </button>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="flex items-start gap-1 text-xs font-medium leading-4 text-gray-900">
                              <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-green-600" />
                              <span className="break-words">{format(new Date(c.interviewScheduledDate), "dd MMM")} {c.interviewScheduledTime}</span>
                            </div>
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              c.interviewStatus === "Completed"
                                ? "bg-green-50 text-green-700"
                                : c.interviewStatus === "Cancelled"
                                  ? "bg-red-50 text-red-700"
                                  : "bg-cyan-50 text-[#12637E]"
                            }`}>
                              {c.interviewStatus || "Scheduled"}
                            </span>
                            {canManageInterviewSchedule && (c.interviewStatus || "Scheduled") === "Scheduled" && (
                              <button
                                type="button"
                                onClick={() => triggerConfirm(
                                  "Cancel Interview",
                                  `Cancel the scheduled interview for ${c.name}?`,
                                  "Cancel Interview",
                                  "bg-red-600 hover:bg-red-700 text-white",
                                  "danger",
                                  () => updateCandidate(
                                    c._id || c.id,
                                    { interviewStatus: "Cancelled" },
                                    "Interview cancelled by Admin/HR"
                                  )
                                )}
                                className="block text-left text-[10px] font-semibold leading-4 text-red-600 hover:underline"
                              >
                                Cancel Interview
                              </button>
                            )}
                            {c.interviewResult === "Pending" && !isClosed ? (
                              <AdminSelect
                                className="mt-1 w-full min-w-0 rounded border border-gray-200 bg-white p-1 text-[11px] leading-4"
                                onChange={(e) => {
                                  if (e.target.value === "Shortlisted") openEmailModal("TASK_SENT", c);
                                  if (e.target.value === "Not Shortlisted") openEmailModal("INTERVIEW_REJECT", c);
                                }}
                                value=""
                              >
                                <option value="" disabled>Result...</option>
                                <option value="Shortlisted">Shortlist (Send Task)</option>
                                <option value="Not Shortlisted">Reject</option>
                              </AdminSelect>
                            ) : (
                              <div className={`text-xs font-bold ${c.interviewResult === 'Shortlisted' ? 'text-green-600' : 'text-red-500'}`}>
                                {c.status === "Closed - Not Shortlisted" && c.interviewResult !== "Not Shortlisted"
                                  ? "Rejected by Interviewer"
                                  : c.interviewResult}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Interviewer Decision */}
                      <td className="px-4 py-3">
                        <div className="space-y-2.5">
                          {interviewerDecisionSummary.individualDecisions.length ? (
                            <div className="space-y-2">
                              {interviewerDecisionSummary.individualDecisions.map(({ interviewer, decision }) => (
                                <div key={interviewer._id} className="space-y-0.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0 break-words text-xs font-semibold leading-4 text-gray-800" title={interviewer.name}>
                                      {interviewer.name}
                                    </div>
                                    <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold leading-4 ${getDecisionBadgeClasses(decision)}`}>
                                      {decision}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-gray-500">Not Assigned</span>
                          )}
                          <div className="space-y-1 border-t border-gray-100 pt-2">
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Overall Decision</div>
                            <span className={`inline-flex max-w-full whitespace-normal break-words rounded-full px-2 py-0.5 text-[10px] font-semibold leading-4 ${getDecisionBadgeClasses(interviewerDecisionSummary.overallDecision)}`}>
                              {interviewerDecisionSummary.overallDecision}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setInterviewDetailsCandidateId(String(c._id || c.id))}
                            className="inline-flex max-w-full text-left text-[11px] font-semibold leading-4 text-[#1A9DC2] hover:underline"
                          >
                            View Interview Details
                          </button>
                        </div>
                      </td>

                      {/* Interviewer Notes */}
                      <td className="px-4 py-3">
                        {interviewerNotes.length ? (
                          <div className="min-w-[180px] space-y-2">
                            {interviewerNotes.map(({ interviewer, notes }) => (
                              <div key={interviewer._id} className="max-w-[260px]">
                                <div className="text-[11px] font-semibold text-gray-700">{interviewer.name}</div>
                                <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-gray-600">{notes}</p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-500">No notes</span>
                        )}
                      </td>

                      {/* Task */}
                      <td className="px-4 py-3 min-w-[160px]">
                        {!c.taskSentDate ? (
                          <span className="text-xs text-gray-500">Not Sent</span>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="flex items-start gap-1 text-xs font-medium leading-4 text-gray-900">
                              <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-green-600" />
                              <span className="break-words">Sent {format(new Date(c.taskSentDate), "dd MMM")}</span>
                            </div>

                            {c.taskReviewed === "Pending" && !isClosed ? (
                              <button
                                onClick={() => handleMarkReviewed(c)}
                                className="rounded bg-primary/10 px-2 py-1 text-left text-[10px] font-semibold leading-4 text-[#1A9DC2] hover:bg-primary/15"
                              >
                                Mark Reviewed
                              </button>
                            ) : (
                              <div className="text-xs text-gray-500">Reviewed</div>
                            )}

                            {c.taskReviewed === "Reviewed" && c.taskResult === "Pending" && !isClosed ? (
                              <AdminSelect
                                className="mt-1 w-full min-w-0 rounded border border-gray-200 bg-white p-1 text-[10px] leading-4"
                                onChange={(e) => {
                                  if (e.target.value === "Shortlisted") openEmailModal("HR_ROUND_SCHEDULE", c);
                                  if (e.target.value === "Not Shortlisted") openEmailModal("TASK_REJECT", c);
                                }}
                                value=""
                              >
                                <option value="" disabled>Result...</option>
                                <option value="Shortlisted">Shortlist (HR Round)</option>
                                <option value="Not Shortlisted">Reject</option>
                              </AdminSelect>
                            ) : c.taskResult !== "Pending" && (
                              <div className={`text-xs font-bold ${c.taskResult === 'Shortlisted' ? 'text-green-600' : 'text-red-500'}`}>
                                {c.taskResult}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* HR Round */}
                      <td className="px-4 py-3 min-w-[160px]">
                        {!c.hrRoundScheduledDate ? (
                          <span className="text-xs text-gray-500">Not Scheduled</span>
                        ) : (
                          <div className="space-y-1.5">
                            <div className="flex items-start gap-1 text-xs font-medium leading-4 text-gray-900">
                              <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-green-600" />
                              <span className="break-words">{format(new Date(c.hrRoundScheduledDate), "dd MMM")} {c.hrRoundScheduledTime}</span>
                            </div>

                            {c.hrRoundResult === "Pending" && !isClosed ? (
                              <AdminSelect
                                className="w-full min-w-0 rounded border border-gray-200 bg-white p-1 text-[10px] leading-4"
                                onChange={(e) => {
                                  if (e.target.value === "Selected") openEmailModal("OFFER_LETTER", c);
                                  if (e.target.value === "Rejected") openEmailModal("HR_REJECT", c);
                                }}
                                value=""
                              >
                                <option value="" disabled>Result...</option>
                                <option value="Selected">Select (Offer)</option>
                                <option value="Rejected">Reject</option>
                              </AdminSelect>
                            ) : (
                              <div className={`text-xs font-bold ${c.hrRoundResult === 'Selected' ? 'text-green-600' : 'text-red-500'}`}>
                                {c.hrRoundResult}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Offer & Onboard */}
                      <td className="px-4 py-3 min-w-[150px]">
                        {c.offerLetterStatus === "Sent" ? (
                          <div className="flex items-start gap-1 text-xs font-bold leading-4 text-green-600">
                            <CheckCircle2 size={14} /> Docs Sent
                          </div>
                        ) : (
                          <span className="text-xs text-gray-500">Pending</span>
                        )}
                      </td>

                      {/* Log */}
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => setShowLogModal(c._id || c.id)}
                          className="p-1.5 text-secondary hover:bg-gray-50 rounded-lg transition"
                          title="View Activity Log"
                        >
                          <Activity size={18} />
                        </button>
                      </td>
                    </tr>
                    {index < filteredCandidates.length - 1 && (
                      <tr aria-hidden="true">
                        <td colSpan="11" className="h-px bg-gray-200 p-0 text-[0px] leading-[0]" />
                      </tr>
                    )}
                    </React.Fragment>
                  )
                }))}
            </tbody>
          </table>
        </div>
      </div>

      {/* --- ADD CANDIDATE MODAL --- */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm sm:p-6">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-candidate-title"
              className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-gray-50/70 px-5 py-4 sm:px-7">
                <div>
                  <h3 id="add-candidate-title" className="text-lg font-bold text-primary sm:text-xl">Add Candidate</h3>
                  <p className="mt-0.5 text-xs text-gray-500">Add candidate details to the hiring pipeline</p>
                </div>
                <button
                  type="button"
                  aria-label="Close add candidate form"
                  onClick={closeAddCandidateModal}
                  className="rounded-full p-2 text-gray-500 transition hover:bg-gray-100 hover:text-red-500"
                >
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleAddCandidate} className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-600">Full Name</label>
                    <input type="text" className="input !mb-0" placeholder="John Doe" id="add-name" name="name" required />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-600">Phone Number</label>
                    <input type="tel" className="input !mb-0" placeholder="1234567890" id="add-phone" name="phone" required />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-gray-600">Email ID</label>
                  <input type="email" className="input !mb-0" placeholder="john@example.com" id="add-email" name="email" required />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-600">Source</label>
                    <AdminSelect className="input" id="add-source" name="source">
                      <option value="Naukri">Naukri</option>
                      <option value="LinkedIn">LinkedIn</option>
                      <option value="Apna">Apna</option>
                      <option value="Other">Other</option>
                    </AdminSelect>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-600">Applied Role (Vacancy)</label>
                    <AdminSelect
                      className="input"
                      id="add-role-select"
                      name="role"
                      value={selectedHiringRole}
                      onChange={(e) => {
                        const selectedRole = e.target.value;
                        setSelectedHiringRole(selectedRole);
                        setSelectedVacancyForHiring(
                          vacancies.find((vacancy) => vacancy.positionTitle === selectedRole) || null
                        );
                      }}
                    >
                      <option value="">Select a position...</option>
                      {hiringPositions.map((position) => (
                        <option key={position} value={position}>{position}</option>
                      ))}
                    </AdminSelect>
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-gray-600">Resume Upload</label>
                  <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/30 p-4 text-center transition hover:border-blue-300 hover:bg-blue-50">
                    <Upload size={20} className="mb-2 text-blue-600" />
                    <span className="text-sm font-medium text-gray-700">
                      {isParsingResume ? "Parsing PDF contents..." : "Click to upload Resume PDF"}
                    </span>
                    <span className="mt-1 text-xs text-gray-500">PDF files only</span>
                    <input
                      type="file"
                      accept=".pdf"
                      className="hidden"
                      id="add-resume"
                      name="resume"
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) {
                          setSelectedResumeFile(file);
                          handleAutoParseResume(file);
                        }
                      }}
                    />
                  </label>
                  {selectedResumeFile && (
                    <div className="mt-2 flex min-w-0 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800" aria-live="polite">
                      <FileText size={15} className="shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1 break-all font-semibold">{selectedResumeFile.name}</span>
                      <span className="shrink-0 font-bold">Selected</span>
                    </div>
                  )}
                </div>
                {canAssignInterviewers && (
                  <div className="space-y-2.5">
                    {interviewerLoadError && (
                      <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        Interviewers could not be loaded: {interviewerLoadError}
                      </p>
                    )}
                    <InterviewerSelector
                      interviewers={eligibleInterviewers}
                      selectedIds={selectedInterviewerIds}
                      onChange={setSelectedInterviewerIds}
                      dropdown
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-gray-600">Notes <span className="font-normal text-gray-400">(optional)</span></label>
                  <textarea className="input !mb-0 min-h-[96px] resize-y" placeholder="Any additional notes..." id="add-notes" name="notes"></textarea>
                </div>
              </div>
              <div className="flex shrink-0 justify-end gap-3 border-t border-gray-200 bg-gray-50/70 px-5 py-4 sm:px-7">
                <button
                  type="button"
                  onClick={closeAddCandidateModal}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn rounded-lg bg-primary px-5 py-2 text-white hover:bg-secondary"
                  disabled={isSubmittingCandidate}
                >
                  {isSubmittingCandidate ? "Submitting..." : "Submit"}
                </button>
              </div>
              </form>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- EDIT INTERVIEWERS MODAL --- */}
      <AnimatePresence>
        {interviewerEditModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm sm:p-6">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-interviewers-title"
              className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-gray-50/70 px-5 py-4 sm:px-7">
                <div>
                  <h3 id="edit-interviewers-title" className="text-lg font-bold text-primary sm:text-xl">Assign Interviewers</h3>
                  <p className="mt-0.5 text-xs text-gray-500">Update interviewers for {interviewerEditModal.candidateName}</p>
                </div>
                <button
                  type="button"
                  aria-label="Close interviewer assignments"
                  onClick={() => setInterviewerEditModal(null)}
                  className="rounded-full p-2 text-gray-500 transition hover:bg-gray-100 hover:text-red-500"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
                {interviewerLoadError && (
                  <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Interviewers could not be loaded: {interviewerLoadError}
                  </p>
                )}
                <InterviewerSelector
                  interviewers={eligibleInterviewers}
                  selectedIds={interviewerEditModal.selectedIds}
                  onChange={(selectedIds) => setInterviewerEditModal((current) => ({ ...current, selectedIds }))}
                />
              </div>
              <div className="flex shrink-0 justify-end gap-3 border-t border-gray-200 bg-gray-50/70 px-5 py-4 sm:px-7">
                <button
                  type="button"
                  onClick={() => setInterviewerEditModal(null)}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveInterviewerAssignments}
                  disabled={isSavingInterviewers || Boolean(interviewerLoadError)}
                  className="btn rounded-lg bg-primary px-5 py-2 text-white hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSavingInterviewers ? "Saving..." : "Save Assignments"}
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- EMAIL MODAL --- */}
      <AnimatePresence>
        {emailModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm sm:p-6">
            <Motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="compose-email-title"
              className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-gray-50/70 px-5 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Mail size={19} />
                  </div>
                  <div className="min-w-0">
                    <h3 id="compose-email-title" className="text-base font-bold text-primary sm:text-lg">Compose Email</h3>
                    <p className="mt-0.5 text-xs text-gray-500">Review the message and details before sending.</p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close compose email"
                  onClick={() => setEmailModal(null)}
                  className="rounded-full p-2 text-gray-500 transition hover:bg-gray-100 hover:text-red-500"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
                {/* Extra Fields based on type */}
                {(emailModal.type === "SCHEDULE_INTERVIEW" || emailModal.type === "HR_ROUND_SCHEDULE") && (
                  <div className="grid grid-cols-1 gap-4 rounded-xl border border-cyan-200 bg-cyan-50/50 p-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-gray-600">Date</label>
                      <input
                        type="date"
                        className="input !mb-0"
                        value={emailModal.extraFields.date}
                        onChange={(e) => handleExtraFieldChange('date', '[Date]', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-gray-600">Time</label>
                      <input
                        type="time"
                        className="input !mb-0"
                        value={emailModal.extraFields.time}
                        onChange={(e) => handleExtraFieldChange('time', '[Time]', e.target.value)}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs font-semibold text-gray-600">Google Meet Link</label>
                      <input
                        type="url"
                        className="input !mb-0"
                        placeholder="https://meet.google.com/..."
                        value={emailModal.extraFields.link || ""}
                        onChange={(e) => handleExtraFieldChange('link', '[Link]', e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {emailModal.type === "TASK_SENT" && (
                  <div className="space-y-4 rounded-xl border border-primary/20 bg-primary/5 p-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-gray-600">Task Description</label>
                      <textarea
                        className="input !mb-0 min-h-[88px] resize-y"
                        placeholder="Briefly describe the task..."
                        value={emailModal.extraFields.taskDesc}
                        onChange={(e) => handleExtraFieldChange('taskDesc', '[Task Description]', e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-gray-600">Deadline Date</label>
                        <input
                          type="date"
                          className="input !mb-0"
                          value={emailModal.extraFields.deadline}
                          onChange={(e) => handleExtraFieldChange('deadline', '[Deadline Date]', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-gray-600">Attach File</label>
                        <input 
                          type="file" 
                          className="input !mb-0 p-2 text-sm"
                          onChange={(e) => setEmailModal(prev => ({ ...prev, extraFields: { ...prev.extraFields, taskPdf: e.target.files[0] } }))}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {emailModal.type === "OFFER_LETTER" && (
                  <div className="space-y-4 rounded-xl border border-primary/20 bg-primary/5 p-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-gray-600">Offer Letter PDF</label>
                        <input 
                          type="file" 
                          className="input !mb-0 p-2 text-sm"
                          onChange={(e) => setEmailModal(prev => ({ ...prev, extraFields: { ...prev.extraFields, offerPdf: e.target.files[0] } }))}
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-gray-600">Joining Letter PDF</label>
                        <input 
                          type="file" 
                          className="input !mb-0 p-2 text-sm"
                          onChange={(e) => setEmailModal(prev => ({ ...prev, extraFields: { ...prev.extraFields, joiningPdf: e.target.files[0] } }))}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-gray-600">Joining Date</label>
                        <input
                          type="date"
                          className="input !mb-0"
                          value={emailModal.extraFields.joiningDate}
                          onChange={(e) => handleExtraFieldChange('joiningDate', '[Joining Date]', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-gray-600">Joining Time</label>
                        <input
                          type="time"
                          className="input !mb-0"
                          value={emailModal.extraFields.joiningTime}
                          onChange={(e) => handleExtraFieldChange('joiningTime', '[Joining Time]', e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-gray-600">Subject</label>
                  <input
                    type="text"
                    className="input !mb-0 font-semibold"
                    value={emailModal.subject}
                    onChange={e => setEmailModal({ ...emailModal, subject: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-gray-600">Email Body</label>
                  <textarea
                    className="input !mb-0 min-h-[220px] resize-y whitespace-pre-wrap font-sans text-sm leading-6 sm:min-h-[280px]"
                    value={emailModal.body}
                    onChange={e => setEmailModal({ ...emailModal, body: e.target.value })}
                  />
                </div>
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-800">
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  <p>Review the email content carefully. Placeholders like [Date] should be replaced before sending or will be auto-filled if provided.</p>
                </div>
                {emailSendError && (
                  <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm font-medium leading-relaxed text-red-700">
                    <AlertCircle size={16} className="mt-0.5 shrink-0" />
                    <p>{emailSendError}</p>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 justify-end gap-3 border-t border-gray-200 bg-gray-50/70 px-5 py-4 sm:px-6">
                <button
                  type="button"
                  onClick={() => setEmailModal(null)}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-white hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60"
                  onClick={handleSendEmailSubmit}
                  disabled={isSending}
                >
                  {isSending ? <Clock size={16} className="animate-spin" /> : <Mail size={16} />}
                  {isSending ? "Sending..." : "Send Email & Update"}
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- INTERVIEW DETAILS MODAL --- */}
      <AnimatePresence>
        {interviewDetails && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm sm:p-6">
            <Motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="interview-details-title"
              className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-gray-200 bg-gray-50/70 px-5 py-4 sm:px-7">
                <div>
                  <h3 id="interview-details-title" className="text-lg font-bold text-primary sm:text-xl">
                    Interview Details
                  </h3>
                  <p className="mt-0.5 text-xs text-gray-500">{interviewDetails.candidate.name} — {interviewDetails.candidate.role}</p>
                </div>
                <button
                  type="button"
                  aria-label="Close interview details"
                  onClick={() => setInterviewDetailsCandidateId(null)}
                  className="rounded-full p-2 text-gray-500 transition hover:bg-gray-100 hover:text-red-500"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Candidate</p>
                    <p className="mt-1 text-sm font-semibold text-gray-800">{interviewDetails.candidate.name}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Applied Role</p>
                    <p className="mt-1 text-sm font-semibold text-gray-800">{interviewDetails.candidate.role}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Email</p>
                    <p className="mt-1 break-all text-sm text-gray-700">{interviewDetails.candidate.email}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Contact</p>
                    <p className="mt-1 text-sm text-gray-700">{interviewDetails.candidate.phone}</p>
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 text-sm font-bold text-primary">Interview Rounds</h4>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-cyan-100 bg-cyan-50/50 p-3">
                      <p className="text-xs font-semibold text-[#12637E]">Technical Round</p>
                      <p className="mt-1 text-xs text-gray-700">
                        {formatHiringDate(interviewDetails.candidate.interviewScheduledDate)}
                        {interviewDetails.candidate.interviewScheduledTime
                          ? ` · ${interviewDetails.candidate.interviewScheduledTime}`
                          : ""}
                      </p>
                      <p className="mt-1 text-[11px] text-gray-500">
                        Status: {interviewDetails.candidate.interviewStatus || "Not scheduled"}
                      </p>
                    </div>
                    <div className="rounded-xl border border-gray-200 bg-white p-3">
                      <p className="text-xs font-semibold text-gray-700">HR Round</p>
                      <p className="mt-1 text-xs text-gray-700">
                        {formatHiringDate(interviewDetails.candidate.hrRoundScheduledDate)}
                        {interviewDetails.candidate.hrRoundScheduledTime
                          ? ` · ${interviewDetails.candidate.hrRoundScheduledTime}`
                          : ""}
                      </p>
                      <p className="mt-1 text-[11px] text-gray-500">
                        Status: {interviewDetails.candidate.hrRoundScheduledDate
                          ? interviewDetails.candidate.hrRoundResult || "Pending"
                          : "Not scheduled"}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-primary">Interviewer Decisions</h4>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getDecisionBadgeClasses(interviewDetails.overallDecision)}`}>
                      Overall: {interviewDetails.overallDecision}
                    </span>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-gray-200">
                    <table className="w-full min-w-[720px] text-left text-xs">
                      <thead className="bg-gray-50 text-gray-600">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold">Interviewer</th>
                          <th className="px-3 py-2.5 font-semibold">Role</th>
                          <th className="px-3 py-2.5 font-semibold">Round</th>
                          <th className="px-3 py-2.5 font-semibold">Interview Date</th>
                          <th className="px-3 py-2.5 font-semibold">Decision</th>
                          <th className="px-3 py-2.5 font-semibold">Decision Submitted</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {interviewDetails.individualDecisions.length ? (
                          interviewDetails.individualDecisions.map(({ interviewer, decision, timestamp, notes }) => (
                            <tr key={interviewer._id}>
                              <td className="px-3 py-2.5 font-semibold text-gray-800">{interviewer.name}</td>
                              <td className="px-3 py-2.5 text-gray-600">{getInterviewerRoleLabel(interviewer)}</td>
                              <td className="px-3 py-2.5 text-gray-600">Technical</td>
                              <td className="px-3 py-2.5 text-gray-600">
                                {formatHiringDate(interviewDetails.candidate.interviewScheduledDate)}
                                {interviewDetails.candidate.interviewScheduledTime
                                  ? ` · ${interviewDetails.candidate.interviewScheduledTime}`
                                  : ""}
                              </td>
                              <td className="px-3 py-2.5">
                                <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${getDecisionBadgeClasses(decision)}`}>
                                  {decision}
                                </span>
                                {notes && (
                                  <p className="mt-1 max-w-[220px] whitespace-pre-wrap break-words text-[11px] text-gray-600">
                                    {notes}
                                  </p>
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-gray-600">{formatDecisionTimestamp(timestamp)}</td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan="6" className="px-3 py-6 text-center text-gray-500">
                              No interviewers are assigned to this candidate.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-4">
                  <h4 className="text-sm font-bold text-primary">Additional Notes</h4>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-gray-600">
                    {interviewDetails.candidate.notes?.trim() || "No additional notes."}
                  </p>
                </div>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- ACTIVITY LOG MODAL --- */}
      <AnimatePresence>
        {showLogModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[2rem] shadow-2xl w-full max-w-lg overflow-hidden border border-gray-200 max-h-[80vh] flex flex-col"
            >
              <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center bg-gray-50/50">
                <h3 className="text-xl font-black text-primary flex items-center gap-2">
                  <Activity size={20} /> Activity Log
                </h3>
                <button onClick={() => setShowLogModal(null)} className="text-gray-500 hover:text-red-500 transition">
                  <X size={20} />
                </button>
              </div>
              <div className="p-6 overflow-y-auto flex-1">
                {candidates.find(c => c._id === showLogModal || c.id === showLogModal)?.logs.map((log, i, arr) => (
                  <div key={i} className="flex gap-4 mb-6 relative">
                    {/* Line */}
                    {i !== arr.length - 1 && (
                      <div className="absolute left-[11px] top-6 bottom-[-24px] w-0.5 bg-gray-200"></div>
                    )}
                    <div className="w-6 h-6 rounded-full bg-cyan-100 border-2 border-gray-200 shadow-sm flex items-center justify-center shrink-0 z-10 text-[#1A9DC2]">
                      <div className="w-2 h-2 rounded-full bg-[#12637E]"></div>
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-gray-900">{log.text}</div>
                      <div className="text-xs font-medium text-gray-500 mt-0.5">
                        {format(new Date(log.timestamp), "dd MMM yyyy, hh:mm a")}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- CONFIRMATION MODAL --- */}
      <AnimatePresence>
        {confirmModal.show && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[2rem] shadow-2xl w-full max-w-md overflow-hidden flex flex-col border border-gray-200 p-6 text-center"
            >
              <div className="flex justify-center mb-4">
                {(() => {
                  switch (confirmModal.iconType) {
                    case "success":
                      return (
                        <div className="w-16 h-16 bg-green-50 text-green-600 dark:bg-green-950/30 dark:text-green-400 rounded-full flex items-center justify-center border border-green-100 dark:border-green-800 shadow-sm">
                          <CheckCircle2 size={32} />
                        </div>
                      );
                    case "danger":
                      return (
                        <div className="w-16 h-16 bg-red-50 text-red-500 dark:bg-red-950/30 dark:text-red-400 rounded-full flex items-center justify-center border border-red-100 dark:border-red-800 shadow-sm">
                          <AlertCircle size={32} />
                        </div>
                      );
                    case "warning":
                      return (
                        <div className="w-16 h-16 bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400 rounded-full flex items-center justify-center border border-amber-100 dark:border-amber-800 shadow-sm">
                          <AlertCircle size={32} />
                        </div>
                      );
                    case "info":
                    default:
                      return (
                        <div className="w-16 h-16 bg-cyan-50 text-[#1A9DC2] dark:bg-cyan-950/30 dark:text-cyan-400 rounded-full flex items-center justify-center border border-cyan-100 dark:border-cyan-800 shadow-sm">
                          <CheckCircle2 size={32} />
                        </div>
                      );
                  }
                })()}
              </div>
              
              <h3 className="text-2xl font-black text-primary tracking-tight mb-2">
                {confirmModal.title}
              </h3>
              <p className="text-gray-500 font-semibold mb-6">
                {confirmModal.message}
              </p>

              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={() => setConfirmModal((prev) => ({ ...prev, show: false }))}
                  className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmModal.onConfirm}
                  className={`flex-1 py-3 text-white font-bold rounded-xl transition shadow-md hover:shadow-lg ${confirmModal.confirmColor}`}
                >
                  {confirmModal.confirmText}
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
