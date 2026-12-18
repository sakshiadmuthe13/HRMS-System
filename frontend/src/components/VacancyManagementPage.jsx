import React, { useState, useEffect, useCallback, useRef } from "react";
import AdminSelect from "./AdminSelect";
import axios from "axios";
import { format } from "date-fns";
import { Plus, Edit2, Trash2, X, Users, CheckCircle2, AlertCircle, FileText, Briefcase, Search, CalendarDays } from "lucide-react";
import { motion as Motion, AnimatePresence } from "framer-motion";
import { toast } from "react-hot-toast";
import DashboardKpiGrid from "./dashboard/DashboardKpiGrid";
import { useNotifications } from "../contexts/useNotifications";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";
const normalizeRole = (value) => String(value || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
const formatRoleLabel = (user) => {
  const roleLabels = {
    admin: "Admin",
    hr: "HR",
    leader: "Team Lead",
    team_lead: "Team Lead",
    tech_lead: "Tech Lead",
  };
  return roleLabels[normalizeRole(user?.position)] || roleLabels[normalizeRole(user?.role)] || user?.position || user?.role || "Interviewer";
};

export default function VacancyManagementPage({
  readOnly = false,
  hideSubtitle = false,
  initialHiringTab = "vacancies",
}) {
  const { hiringCandidateUpdate } = useNotifications();
  const currentRole = normalizeRole(localStorage.getItem("role"));
  const currentPosition = normalizeRole(localStorage.getItem("position"));
  const isLeaderInterviewer = ["team_lead", "tech_lead"].includes(currentRole) ||
    (currentRole === "leader" && ["team_lead", "tech_lead"].includes(currentPosition)) ||
    (currentRole === "employee" && ["team_lead", "tech_lead"].includes(currentPosition));
  const [vacancies, setVacancies] = useState([]);
  const [activeHiringTab, setActiveHiringTab] = useState(
    initialHiringTab === "interviews" ? "interviews" : "vacancies"
  );
  const [assignedInterviews, setAssignedInterviews] = useState([]);
  const [assignedInterviewsLoading, setAssignedInterviewsLoading] = useState(false);
  const [assignedInterviewsError, setAssignedInterviewsError] = useState("");
  const [interviewSearch, setInterviewSearch] = useState("");
  const [interviewDateFilter, setInterviewDateFilter] = useState("");
  const [interviewStatusFilter, setInterviewStatusFilter] = useState("");
  const [interviewDetails, setInterviewDetails] = useState(null);
  const [decisionModal, setDecisionModal] = useState(null);
  const [decisionValue, setDecisionValue] = useState("Selected");
  const [decisionNotes, setDecisionNotes] = useState("");
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isSavingVacancy, setIsSavingVacancy] = useState(false);
  const isSavingVacancyRef = useRef(false);
  const [showModal, setShowModal] = useState(false);
  const [editingVacancy, setEditingVacancy] = useState(null);
  const [confirmModal, setConfirmModal] = useState({
    show: false,
    title: "",
    message: "",
    confirmText: "Delete",
    confirmColor: "bg-red-600 hover:bg-red-700",
    onConfirm: null,
  });

  const triggerConfirm = (title, message, confirmText, confirmColor, onConfirm) => {
    setConfirmModal({
      show: true,
      title,
      message,
      confirmText,
      confirmColor,
      onConfirm: () => {
        onConfirm();
        setConfirmModal((prev) => ({ ...prev, show: false }));
      }
    });
  };

  // Form state
  const [formData, setFormData] = useState({
    jobRole: "",
    department: "",
    positionTitle: "",
    requiredSkills: "",
    experienceRequired: "",
    employmentType: "Full-Time",
    numberOfEmployeesRequired: 1,
    priorityLevel: "Medium",
    salaryRange: "",
    jobDescription: "",
    lastDateToApply: "",
    status: "Active",
  });

  useEffect(() => {
    fetchVacancies();
  }, []);

  const fetchAssignedInterviews = useCallback(async () => {
    if (!isLeaderInterviewer) return;
    try {
      setAssignedInterviewsLoading(true);
      setAssignedInterviewsError("");
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      const response = await axios.get(`${API_BASE}/leader/hiring/assigned-interviews`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setAssignedInterviews(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error("Error fetching assigned interviews:", error);
      const message = error.response?.data?.message || "Failed to load assigned interviews.";
      setAssignedInterviewsError(message);
      toast.error(message);
    } finally {
      setAssignedInterviewsLoading(false);
    }
  }, [isLeaderInterviewer]);

  useEffect(() => {
    fetchAssignedInterviews();
  }, [fetchAssignedInterviews]);

  useEffect(() => {
    if (hiringCandidateUpdate && isLeaderInterviewer) fetchAssignedInterviews();
  }, [fetchAssignedInterviews, hiringCandidateUpdate, isLeaderInterviewer]);

  const fetchVacancies = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      const res = await axios.get(`${API_BASE}/vacancies`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setVacancies(res.data);
    } catch (err) {
      console.error("Error fetching vacancies:", err);
      toast.error("Failed to load vacancies");
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSavingVacancyRef.current) return;
    isSavingVacancyRef.current = true;
    setIsSavingVacancy(true);
    try {
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      if (editingVacancy) {
        const res = await axios.put(`${API_BASE}/vacancies/${editingVacancy._id}`, formData, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setVacancies((prev) => prev.map((v) => (v._id === editingVacancy._id ? res.data : v)));
        toast.success("Vacancy updated successfully");
      } else {
        const res = await axios.post(`${API_BASE}/vacancies`, formData, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setVacancies((previous) => [
          res.data,
          ...previous.filter((vacancy) => String(vacancy._id) !== String(res.data._id)),
        ]);
        toast.success("Vacancy created successfully");
      }
      closeModal();
    } catch (err) {
      console.error("Error saving vacancy:", err);
      toast.error(err.response?.data?.message || "Failed to save vacancy");
    } finally {
      isSavingVacancyRef.current = false;
      setIsSavingVacancy(false);
    }
  };

  const handleDelete = async (id) => {
    triggerConfirm(
      "Delete Vacancy",
      "Are you sure you want to delete this vacancy? This action cannot be undone.",
      "Delete",
      "bg-red-600 hover:bg-red-700",
      async () => {
        try {
          const token = localStorage.getItem("token") || sessionStorage.getItem("token");
          await axios.delete(`${API_BASE}/vacancies/${id}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          setVacancies((prev) => prev.filter((v) => v._id !== id));
          toast.success("Vacancy deleted");
        } catch (err) {
          console.error("Error deleting vacancy:", err);
          toast.error("Failed to delete vacancy");
        }
      }
    );
  };

  const handleStatusToggle = async (vacancy) => {
    try {
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      const newStatus = vacancy.status === "Active" ? "Inactive" : "Active";
      const res = await axios.put(`${API_BASE}/vacancies/${vacancy._id}`, { status: newStatus }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setVacancies((prev) => prev.map((v) => (v._id === vacancy._id ? res.data : v)));
      toast.success(`Vacancy marked as ${newStatus}`);
    } catch {
      toast.error("Failed to update status");
    }
  };

  const openEditModal = (vacancy) => {
    setEditingVacancy(vacancy);
    setFormData({
      jobRole: vacancy.jobRole,
      department: vacancy.department,
      positionTitle: vacancy.positionTitle,
      requiredSkills: vacancy.requiredSkills,
      experienceRequired: vacancy.experienceRequired,
      employmentType: vacancy.employmentType,
      numberOfEmployeesRequired: vacancy.numberOfEmployeesRequired,
      priorityLevel: vacancy.priorityLevel,
      salaryRange: vacancy.salaryRange,
      jobDescription: vacancy.jobDescription,
      lastDateToApply: vacancy.lastDateToApply ? new Date(vacancy.lastDateToApply).toISOString().split('T')[0] : "",
      status: vacancy.status,
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingVacancy(null);
    setFormData({
      jobRole: "",
      department: "",
      positionTitle: "",
      requiredSkills: "",
      experienceRequired: "",
      employmentType: "Full-Time",
      numberOfEmployeesRequired: 1,
      priorityLevel: "Medium",
      salaryRange: "",
      jobDescription: "",
      lastDateToApply: "",
      status: "Active",
    });
  };

  const filteredAssignedInterviews = assignedInterviews.filter((interview) => {
    const query = interviewSearch.trim().toLowerCase();
    const matchesSearch = !query ||
      [interview.name, interview.role, interview.email]
        .some((value) => String(value || "").toLowerCase().includes(query));
    const matchesDate = !interviewDateFilter || interview.interviewScheduledDate === interviewDateFilter;
    const matchesStatus = !interviewStatusFilter ||
      (interview.interviewStatus || "Scheduled") === interviewStatusFilter;
    return matchesSearch && matchesDate && matchesStatus;
  });
  const scheduledInterviewCount = assignedInterviews.filter(
    (interview) => (interview.interviewStatus || "Scheduled") === "Scheduled"
  ).length;

  const formatInterviewDate = (date) => {
    if (!date) return "Not scheduled";
    const parsedDate = new Date(`${date}T00:00:00`);
    return Number.isNaN(parsedDate.getTime()) ? date : format(parsedDate, "dd MMM yyyy");
  };

  const getInterviewStatusClasses = (status) => {
    if (status === "Completed") return "border-green-200 bg-green-50 text-green-700";
    if (status === "Cancelled") return "border-red-200 bg-red-50 text-red-700";
    return "border-cyan-200 bg-cyan-50 text-[#12637E]";
  };

  const submitDecision = async () => {
    if (!decisionModal) return;
    setIsSubmittingDecision(true);
    try {
      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      const response = await axios.patch(
        `${API_BASE}/leader/hiring/candidates/${decisionModal._id}/interview-decision`,
        { decision: decisionValue, notes: decisionNotes },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setAssignedInterviews((previous) => previous.map((interview) => (
        String(interview._id) === String(decisionModal._id) ? response.data.interview : interview
      )));
      setDecisionModal(null);
      toast.success("Interview decision submitted");
    } catch (error) {
      console.error("Error submitting interview decision:", error);
      toast.error(error.response?.data?.message || "Failed to submit interview decision");
    } finally {
      setIsSubmittingDecision(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Briefcase size={24} />
          </div>
          <div>
            <h2 className="text-2xl font-black tracking-tight text-primary sm:text-3xl">Vacancy Management</h2>
            {!hideSubtitle && <p className="mt-1 text-sm font-medium text-secondary">Create and manage hiring requirements</p>}
          </div>
        </div>
        {!readOnly && (
          <button
            onClick={() => setShowModal(true)}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-secondary"
          >
            <Plus size={20} /> Publish Vacancy
          </button>
        )}
      </div>

      <DashboardKpiGrid
        columnsClassName="grid-cols-1 gap-4 sm:grid-cols-3 max-w-3xl"
        showActions={false}
        cards={[
          { label: "Total Vacancies", val: vacancies.length, icon: <Briefcase size={18} /> },
          { label: "Active Vacancies", val: vacancies.filter(v => v.status === 'Active').length, icon: <CheckCircle2 size={18} /> },
          {
            label: "Positions Open",
            val: vacancies.reduce((acc, curr) => acc + (curr.numberOfEmployeesRequired - curr.hiredEmployeesCount), 0),
            icon: <Users size={18} />,
          },
        ]}
      />

      {isLeaderInterviewer && (
        <div className="flex justify-start">
          <div
            role="tablist"
            aria-label="Vacancy management sections"
            className="inline-flex flex-wrap items-center justify-start gap-1.5 rounded-2xl border border-[#D7E5E9] bg-white/80 p-1.5 shadow-sm"
          >
            {[
              { id: "vacancies", label: "Vacancies" },
              { id: "interviews", label: "Scheduled Interviews" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeHiringTab === tab.id}
                aria-controls={tab.id === "vacancies" ? "vacancies-panel" : "scheduled-interviews-panel"}
                onClick={() => setActiveHiringTab(tab.id)}
                className={`min-h-10 rounded-full px-5 py-2 text-sm font-semibold shadow-sm transition-all duration-200 hover:shadow-md sm:px-6 ${
                  activeHiringTab === tab.id
                    ? "bg-[#12677A] text-white shadow-md"
                    : "bg-[#E8F1F4] text-[#12677A] hover:bg-[#DCE9ED]"
                }`}
              >
                {tab.label}
                {tab.id === "interviews" && (
                  <span
                    className={`ml-2 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                      activeHiringTab === tab.id
                        ? "bg-white/20 text-white"
                        : "bg-[#12677A]/10 text-[#12677A]"
                    }`}
                  >
                    {scheduledInterviewCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
      {isLeaderInterviewer && activeHiringTab === "interviews" && (
        <Motion.section
          key="scheduled-interviews-panel"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18 }}
          role="tabpanel"
          id="scheduled-interviews-panel"
          aria-label="Scheduled Interviews"
          className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <CalendarDays size={20} />
              </div>
              <div>
                <h3 className="text-xl font-black text-primary">My Assigned Interviews</h3>
              </div>
            </div>
            <button
              type="button"
              onClick={fetchAssignedInterviews}
              disabled={assignedInterviewsLoading}
              className="self-start rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-secondary transition hover:bg-gray-50 disabled:opacity-50 sm:self-auto"
            >
              {assignedInterviewsLoading ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(220px,1fr)_180px_180px]">
            <label className="relative block">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={interviewSearch}
                onChange={(event) => setInterviewSearch(event.target.value)}
                placeholder="Search candidate, role, or email..."
                aria-label="Search assigned interviews"
                className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
              />
            </label>
            <input
              type="date"
              value={interviewDateFilter}
              onChange={(event) => setInterviewDateFilter(event.target.value)}
              aria-label="Filter interviews by date"
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
            />
            <AdminSelect
              value={interviewStatusFilter}
              onChange={(event) => setInterviewStatusFilter(event.target.value)}
              aria-label="Filter interviews by status"
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
            >
              <option value="">All interview statuses</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </AdminSelect>
          </div>

          {assignedInterviewsError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {assignedInterviewsError}
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-gray-200">
            <table className="w-full min-w-[1180px] text-left text-sm">
              <thead className="bg-gray-50 text-xs font-bold uppercase tracking-wide text-secondary">
                <tr>
                  <th className="px-4 py-3">Candidate Name</th>
                  <th className="px-4 py-3">Applied Role</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Interview Round</th>
                  <th className="px-4 py-3">Interview Date</th>
                  <th className="px-4 py-3">Interview Time</th>
                  <th className="px-4 py-3">Assigned By</th>
                  <th className="px-4 py-3">Interview Status</th>
                  <th className="min-w-[160px] px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {assignedInterviewsLoading && assignedInterviews.length === 0 ? (
                  <tr><td colSpan="10" className="px-4 py-10 text-center text-sm text-secondary">Loading assigned interviews...</td></tr>
                ) : assignedInterviewsError ? (
                  <tr><td colSpan="10" className="px-4 py-10 text-center text-sm text-red-600">Assigned interviews could not be loaded.</td></tr>
                ) : filteredAssignedInterviews.length === 0 ? (
                  <tr>
                    <td colSpan="10" className="px-4 py-10 text-center text-sm text-secondary">
                      {assignedInterviews.length === 0 && !interviewSearch && !interviewDateFilter && !interviewStatusFilter
                        ? "No interviews assigned to you yet."
                        : "No interviews match your filters."}
                    </td>
                  </tr>
                ) : filteredAssignedInterviews.map((interview) => {
                  const interviewStatus = interview.interviewStatus || "Scheduled";
                  return (
                    <tr key={interview._id} className="align-top transition hover:bg-gray-50/70">
                      <td className="px-4 py-3 font-semibold text-primary">{interview.name}</td>
                      <td className="px-4 py-3 text-gray-700">{interview.role}</td>
                      <td className="px-4 py-3 text-gray-600">{interview.email}</td>
                      <td className="px-4 py-3 text-gray-600">{interview.phone}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-[#12637E]">
                          {interview.interviewRound || "Technical"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-700">{formatInterviewDate(interview.interviewScheduledDate)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-700">{interview.interviewScheduledTime}</td>
                      <td className="px-4 py-3 text-gray-700">{interview.interviewScheduledBy?.name || "Admin / HR"}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${getInterviewStatusClasses(interviewStatus)}`}>
                          {interviewStatus}
                        </span>
                        {interview.myDecision && (
                          <div className="mt-1 text-[11px] font-medium text-secondary">Your decision: {interview.myDecision}</div>
                        )}
                      </td>
                      <td className="min-w-[160px] px-4 py-3">
                        <div className="flex flex-col items-start gap-2">
                          <button
                            type="button"
                            onClick={() => setInterviewDetails(interview)}
                            className="inline-flex min-w-[132px] items-center justify-center rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-[#12637E] transition hover:bg-cyan-100"
                          >
                            View Details
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDecisionValue(interview.myDecision || "Selected");
                              setDecisionNotes(interview.myNotes || "");
                              setDecisionModal(interview);
                            }}
                            disabled={interviewStatus === "Cancelled"}
                            className="inline-flex min-w-[132px] items-center justify-center rounded-full border border-primary/20 bg-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-secondary disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400"
                          >
                            {interview.myDecision ? "Update Decision" : "Submit Decision"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Motion.section>
      )}

      {(!isLeaderInterviewer || activeHiringTab === "vacancies") && (
      <Motion.div
        key="vacancies-panel"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.18 }}
        role={isLeaderInterviewer ? "tabpanel" : undefined}
        id={isLeaderInterviewer ? "vacancies-panel" : undefined}
        aria-label={isLeaderInterviewer ? "Vacancies" : undefined}
      >
      {/* Vacancy List */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {loading ? (
          <div className="col-span-full rounded-2xl border border-gray-200 bg-white p-12 text-center text-sm font-medium text-secondary shadow-sm">Loading vacancies...</div>
        ) : vacancies.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-gray-200 bg-white p-12 text-center text-sm font-medium text-secondary shadow-sm">
            No vacancies found.{!readOnly && " Create a new hiring requirement to get started."}
          </div>
        ) : (
          vacancies.map((v) => (
            <div key={v._id} className={`rounded-2xl border bg-white p-5 shadow-sm transition hover:border-primary/20 ${v.status === 'Closed' ? 'opacity-70 border-gray-200' : 'border-gray-200'}`}>
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-black text-primary">{v.positionTitle}</h3>
                  <div className="mt-1 truncate text-xs font-medium text-secondary">{v.department} • {v.jobRole}</div>
                </div>
                <span className={`shrink-0 rounded-full border px-3 py-1 text-[10px] font-bold ${
                  v.status === 'Active' ? 'border-primary/20 bg-primary/10 text-primary' :
                  v.status === 'Inactive' ? 'border-amber-200 bg-amber-50 text-amber-700' :
                  'border-gray-200 bg-gray-50 text-gray-600'
                }`}>
                  {v.status}
                </span>
              </div>
              
              <div className="mb-5 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-medium text-secondary">
                  <Users size={15} className="text-primary" />
                  <span>Required: {v.numberOfEmployeesRequired}</span>
                  <span className="text-gray-300">|</span>
                  <span className="font-semibold text-primary">Hired: {v.hiredEmployeesCount}</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-secondary">
                  <AlertCircle size={15} className="text-primary" /> Priority: <span className="font-semibold text-primary">{v.priorityLevel}</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-secondary">
                  <FileText size={15} className="text-primary" /> Last Date: <span className="font-semibold text-primary">{format(new Date(v.lastDateToApply), 'dd MMM, yyyy')}</span>
                </div>
              </div>

              {!readOnly && (
                <div className="flex items-center justify-between border-t border-gray-100 pt-4">
                  <div className="flex gap-2">
                    <button onClick={() => handleStatusToggle(v)} className="text-xs font-semibold text-secondary transition hover:text-primary" disabled={v.status === 'Closed'}>
                      {v.status === 'Active' ? 'Deactivate' : 'Activate'}
                    </button>
                    {v.status !== 'Closed' && (
                      <button onClick={() => {
                          triggerConfirm(
                            "Close Vacancy",
                            "Are you sure you want to close this vacancy? This will mark it as closed.",
                            "Close Vacancy",
                            "bg-red-600 hover:bg-red-700",
                            () => {
                              const token = localStorage.getItem("token") || sessionStorage.getItem("token");
                              axios.put(`${API_BASE}/vacancies/${v._id}`, { status: 'Closed' }, { headers: { Authorization: `Bearer ${token}` } })
                                .then(res => setVacancies(prev => prev.map(vac => vac._id === v._id ? res.data : vac)))
                                .catch(() => toast.error('Failed to close vacancy'));
                            }
                          );
                        }} className="text-xs font-semibold text-red-500 transition hover:text-red-700">
                        Close
                      </button>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => openEditModal(v)} className="rounded-lg bg-primary/10 p-2 text-primary transition hover:bg-primary hover:text-white" title="Edit">
                      <Edit2 size={16} />
                    </button>
                    <button onClick={() => handleDelete(v._id)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition" title="Delete">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
      </Motion.div>
      )}
      </AnimatePresence>

      {/* --- VACANCY MODAL --- */}
      <AnimatePresence>
        {!readOnly && showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl"
            >
              <div className="px-8 py-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                <h3 className="text-2xl font-black text-primary tracking-tight">
                  {editingVacancy ? "Edit Vacancy" : "Create Hiring Requirement"}
                </h3>
                <button onClick={closeModal} className="text-gray-500 hover:text-red-500 transition">
                  <X size={24} />
                </button>
              </div>
              <div className="p-8 overflow-y-auto flex-1">
                <form id="vacancyForm" onSubmit={handleSubmit} className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-2">Job Role</label>
                      <input type="text" name="jobRole" required value={formData.jobRole} onChange={handleInputChange} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition" placeholder="e.g. Developer" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-2">Position Title</label>
                      <input type="text" name="positionTitle" required value={formData.positionTitle} onChange={handleInputChange} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition" placeholder="e.g. Senior Frontend Engineer" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-2">Department</label>
                      <input type="text" name="department" required value={formData.department} onChange={handleInputChange} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition" placeholder="e.g. Engineering" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-2">Required Skills</label>
                      <input type="text" name="requiredSkills" required value={formData.requiredSkills} onChange={handleInputChange} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition" placeholder="e.g. React, Node.js" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-2">Experience Required</label>
                      <input type="text" name="experienceRequired" required value={formData.experienceRequired} onChange={handleInputChange} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition" placeholder="e.g. 2-4 Years" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-2">Salary Range</label>
                      <input type="text" name="salaryRange" value={formData.salaryRange} onChange={handleInputChange} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition" placeholder="e.g. 5LPA - 8LPA" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-2">Employment Type</label>
                      <AdminSelect name="employmentType" required value={formData.employmentType} onChange={handleInputChange} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition">
                        <option value="Full-Time">Full-Time</option>
                        <option value="Part-Time">Part-Time</option>
                        <option value="Contract">Contract</option>
                        <option value="Internship">Internship</option>
                      </AdminSelect>
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-2">Priority Level</label>
                      <AdminSelect name="priorityLevel" required value={formData.priorityLevel} onChange={handleInputChange} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition">
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                        <option value="Urgent">Urgent</option>
                      </AdminSelect>
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-2">Employees Required</label>
                      <input type="number" min="1" name="numberOfEmployeesRequired" required value={formData.numberOfEmployeesRequired} onChange={handleInputChange} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-2">Last Date To Apply</label>
                      <input type="date" name="lastDateToApply" required value={formData.lastDateToApply} onChange={handleInputChange} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-2">Job Description</label>
                    <textarea name="jobDescription" required value={formData.jobDescription} onChange={handleInputChange} rows="4" className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition" placeholder="Detailed job description..."></textarea>
                  </div>
                </form>
              </div>
              <div className="px-8 py-5 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-4">
                <button type="button" onClick={closeModal} className="px-6 py-3 font-bold text-gray-600 hover:text-gray-900 transition">Cancel</button>
                <button
                  type="submit"
                  form="vacancyForm"
                  disabled={isSavingVacancy}
                  className="rounded-xl bg-primary px-8 py-3 font-bold text-white shadow-md transition hover:bg-secondary hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSavingVacancy
                    ? (editingVacancy ? "Updating..." : "Publishing...")
                    : (editingVacancy ? "Update Vacancy" : "Publish Vacancy")}
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {interviewDetails && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="assigned-interview-details-title"
              className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50/70 px-5 py-4 sm:px-7">
                <div>
                  <h3 id="assigned-interview-details-title" className="text-xl font-bold tracking-tight text-primary">Interview Details</h3>
                </div>
                <button
                  type="button"
                  aria-label="Close interview details"
                  onClick={() => setInterviewDetails(null)}
                  className="rounded-full p-2 text-gray-500 transition hover:bg-gray-100 hover:text-red-500"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="grid gap-4 overflow-y-auto p-5 sm:grid-cols-2 sm:p-7">
                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Candidate Name</div>
                  <div className="mt-1.5 text-sm font-semibold leading-5 text-gray-800">{interviewDetails.name}</div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Applied Position</div>
                  <div className="mt-1.5 text-sm font-semibold leading-5 text-gray-800">{interviewDetails.role}</div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Candidate Email</div>
                  <div className="mt-1.5 break-all text-sm font-semibold leading-5 text-gray-800">{interviewDetails.email}</div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Contact Number</div>
                  <div className="mt-1.5 text-sm font-semibold leading-5 text-gray-800">{interviewDetails.phone}</div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Interview Date</div>
                  <div className="mt-1.5 text-sm font-semibold leading-5 text-gray-800">{formatInterviewDate(interviewDetails.interviewScheduledDate)}</div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Interview Time</div>
                  <div className="mt-1.5 text-sm font-semibold leading-5 text-gray-800">{interviewDetails.interviewScheduledTime}</div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Interview Round</div>
                  <div className="mt-1.5 text-sm font-semibold leading-5 text-gray-800">{interviewDetails.interviewRound || "Technical"}</div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Resume</div>
                  {interviewDetails.resumeUrl && interviewDetails.resumeUrl !== "#" ? (
                    <a
                      href={interviewDetails.resumeUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#12637E] hover:text-[#1A9DC2] hover:underline"
                    >
                      <FileText size={15} /> View / Download
                    </a>
                  ) : <div className="mt-1 text-sm text-gray-500">Resume not available</div>}
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4 sm:col-span-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Assigned Interviewers</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(interviewDetails.interviewers || []).length ? interviewDetails.interviewers.map((interviewer) => (
                      <span key={interviewer._id} className="rounded-full border border-cyan-100 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-[#12637E]">
                        {interviewer.name} — {formatRoleLabel(interviewer)}
                      </span>
                    )) : <span className="text-sm text-gray-500">No interviewers assigned</span>}
                  </div>
                </div>
              </div>
              <div className="flex justify-end border-t border-gray-100 bg-gray-50/70 px-5 py-4 sm:px-7">
                <button
                  type="button"
                  onClick={() => setInterviewDetails(null)}
                  className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white transition hover:bg-secondary"
                >
                  Close
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {decisionModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="interview-decision-title"
              className="w-full max-w-lg overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50/70 px-5 py-4 sm:px-6">
                <div>
                  <h3 id="interview-decision-title" className="text-lg font-black text-primary">Submit Interview Decision</h3>
                  <p className="mt-1 text-xs text-secondary">{decisionModal.name} — {decisionModal.role}</p>
                </div>
                <button
                  type="button"
                  aria-label="Close decision form"
                  onClick={() => setDecisionModal(null)}
                  className="rounded-full p-2 text-gray-500 transition hover:bg-gray-100 hover:text-red-500"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="space-y-4 p-5 sm:p-6">
                <p className="text-sm text-gray-600">Select your decision. Admin/HR will continue the existing hiring workflow.</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {["Selected", "Rejected", "On Hold"].map((decision) => (
                    <button
                      key={decision}
                      type="button"
                      aria-pressed={decisionValue === decision}
                      onClick={() => setDecisionValue(decision)}
                      className={`rounded-xl border px-3 py-3 text-sm font-semibold transition ${
                        decisionValue === decision
                          ? decision === "Rejected"
                            ? "border-red-300 bg-red-50 text-red-700"
                            : decision === "On Hold"
                              ? "border-amber-300 bg-amber-50 text-amber-700"
                              : "border-green-300 bg-green-50 text-green-700"
                          : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                      }`}
                    >
                      {decision}
                    </button>
                  ))}
                </div>
                <div>
                  <label htmlFor="interview-decision-notes" className="mb-1.5 block text-xs font-semibold text-gray-600">
                    Note <span className="font-normal text-gray-400">(optional)</span>
                  </label>
                  <textarea
                    id="interview-decision-notes"
                    value={decisionNotes}
                    onChange={(event) => setDecisionNotes(event.target.value)}
                    rows={3}
                    maxLength={2000}
                    placeholder="Add a note about your decision..."
                    className="w-full resize-y rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 border-t border-gray-100 bg-gray-50/70 px-5 py-4 sm:px-6">
                <button
                  type="button"
                  onClick={() => setDecisionModal(null)}
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-gray-600 transition hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitDecision}
                  disabled={isSubmittingDecision}
                  className="rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-white transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmittingDecision ? "Submitting..." : "Submit Decision"}
                </button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- CONFIRMATION MODAL --- */}
      <AnimatePresence>
        {!readOnly && confirmModal.show && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[2rem] shadow-2xl w-full max-w-md overflow-hidden flex flex-col border border-gray-100 p-6 text-center"
            >
              <div className="flex justify-center mb-4">
                <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center border border-red-100 text-red-500">
                  <AlertCircle size={32} />
                </div>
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
