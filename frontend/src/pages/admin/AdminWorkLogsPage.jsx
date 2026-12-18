import React, { useCallback, useState, useEffect } from "react";
import AdminSelect from "../../components/AdminSelect";
import { motion as Motion, AnimatePresence } from "framer-motion";
import { Clock, Calendar as CalendarIcon, User, CheckCircle2, RefreshCw, Link, Image, ExternalLink, X, Pencil } from "lucide-react";
import ProfileAvatar from "../../components/ProfileAvatar";
import { isLeaderRole } from "../../utils/roleRouting";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const fetchJson = async (path, opts = {}) => {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");
  const headers = { ...(opts.headers || {}) };
  if (token && !headers.Authorization) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { credentials: "include", ...opts, headers });
  if (!res.ok) {
    let text = await res.text();
    try { text = JSON.parse(text); } catch {
      // Retain the response text when the server does not return JSON.
    }
    throw new Error(text?.message || res.statusText || "API error");
  }
  const t = await res.text();
  return t ? JSON.parse(t) : null;
};

const TIME_SLOTS = [
  "09:00 AM - 10:00 AM",
  "10:00 AM - 11:00 AM",
  "11:00 AM - 12:00 PM",
  "12:00 PM - 01:00 PM",
  "01:00 PM - 02:00 PM",
  "02:00 PM - 03:00 PM",
  "03:00 PM - 04:00 PM",
  "04:00 PM - 05:00 PM",
  "05:00 PM - 06:00 PM",
  "06:00 PM - 07:00 PM",
  "07:00 PM - 08:00 PM"
];

const getTodayInIndia = () => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const dateParts = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
};

export default function AdminWorkLogsPage({ readOnly = false, hideSubtitle = false }) {
  const [logs, setLogs] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [projects, setProjects] = useState([]);
  const [myTasks, setMyTasks] = useState([]);
  const [selectedDate, setSelectedDate] = useState(getTodayInIndia);
  const [selectedUser, setSelectedUser] = useState("All");
  const [loading, setLoading] = useState(false);

  // Add Log Modal State for Employees & Leaders
  const [showAddModal, setShowAddModal] = useState(false);
  const [logForm, setLogForm] = useState({ timeSlot: "09:00 AM - 10:00 AM", activity: "", projectId: "", taskId: "", linkUrl: "", files: [], status: "Completed" });
  const [submittedTimeSlots, setSubmittedTimeSlots] = useState([]);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [submitLoading, setSubmitLoading] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [editLoading, setEditLoading] = useState(false);

  const role = localStorage.getItem("role") || "admin";
  const isLeader = isLeaderRole({ role, position: localStorage.getItem("position") });
  const apiPrefix = isLeader ? "/leader" : (role === "employee" ? "/employee" : (role === "hr" ? "/hr" : "/admin"));
  const activityApiPrefix = isLeader ? "/leader" : "/employee";
  const employeeName = localStorage.getItem("name") || "Employee";

  const fetchEmployees = useCallback(async () => {
    try {
      if (isLeader) {
        const teams = await fetchJson("/leader/teams");
        const uniqueMembers = new Map();
        (Array.isArray(teams) ? teams : []).forEach((team) => {
          (team.members || []).forEach((member) => {
            if (member?._id) uniqueMembers.set(member._id, member);
          });
        });
        setEmployees(Array.from(uniqueMembers.values()));
        return;
      }
      const res = await fetchJson(role === "hr" ? "/hr/employees" : `${apiPrefix}/all-employees`);
      setEmployees(Array.isArray(res) ? res : []);
    } catch (e) {
      if (role === "hr" || isLeader) {
        console.error(`Failed to fetch ${role} work-log employee list:`, e);
        return;
      }
      try {
        const res = await fetchJson("/admin/employees");
        setEmployees(Array.isArray(res) ? res : []);
      } catch (err) { console.error("Failed to fetch employees:", err); }
    }
  }, [apiPrefix, isLeader, role]);

  const fetchProjects = useCallback(async () => {
    try {
      if (role === "employee") {
        const res = await fetchJson("/employee/projects");
        setProjects(Array.isArray(res) ? res : []);
        return;
      }
      const projectsPath = isLeader ? "/leader/projects" : `${apiPrefix}/all-projects`;
      const res = await fetchJson(projectsPath);
      setProjects(Array.isArray(res) ? res : []);
    } catch (e) {
      if (isLeader) {
        console.error("Failed to fetch leader team projects for work logs:", e);
        return;
      }
      try {
        const res = await fetchJson("/admin/projects");
        setProjects(Array.isArray(res) ? res : []);
      } catch (err) { console.error("Failed to fetch projects:", err); }
    }
  }, [apiPrefix, isLeader, role]);

  const fetchMyTasks = useCallback(async () => {
    try {
      const res = await fetchJson("/employee/tasks");
      setMyTasks(Array.isArray(res) ? res : []);
    } catch {
      try {
        const res = await fetchJson("/leader/my-assigned-tasks");
        setMyTasks(Array.isArray(res) ? res : []);
      } catch (err) { console.error("Failed to fetch my tasks:", err); }
    }
  }, []);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      let url = `${apiPrefix}/work-logs?date=${selectedDate}`;
      if (selectedUser !== "All") url += `&userId=${selectedUser}`;
      const res = await fetchJson(url);
      
      // If single log array returned from user query, convert to list format
      const logList = Array.isArray(res) ? res : (res && res.entries ? [res] : []);
      setLogs(logList);
    } catch (e) {
      console.error("Failed to fetch work logs:", e);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [apiPrefix, selectedDate, selectedUser]);

  useEffect(() => {
    if (role !== "employee") fetchEmployees();
    if (role !== "hr") {
      fetchProjects();
      fetchMyTasks();
    }
  }, [fetchEmployees, fetchMyTasks, fetchProjects, role]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const refreshAvailability = useCallback(async (date) => {
    const result = await fetchJson(
      `${activityApiPrefix}/work-logs/availability?date=${encodeURIComponent(date)}`
    );
    const availableSlots = Array.isArray(result?.submittedTimeSlots) ? result.submittedTimeSlots : [];
    setSubmittedTimeSlots(availableSlots);
    setAvailabilityError("");
    setLogForm((current) => ({
      ...current,
      timeSlot: availableSlots.includes(current.timeSlot)
        ? TIME_SLOTS.find((slot) => !availableSlots.includes(slot)) || current.timeSlot
        : current.timeSlot
    }));
    return availableSlots;
  }, [activityApiPrefix]);

  useEffect(() => {
    let isCurrentRequest = true;
    setAvailabilityLoading(true);
    setAvailabilityError("");
    setSubmittedTimeSlots([]);
    fetchJson(`${activityApiPrefix}/work-logs/availability?date=${encodeURIComponent(selectedDate)}`)
      .then((result) => {
        if (!isCurrentRequest) return;
        const availableSlots = Array.isArray(result?.submittedTimeSlots) ? result.submittedTimeSlots : [];
        setSubmittedTimeSlots(availableSlots);
        setLogForm((current) => ({
          ...current,
          timeSlot: availableSlots.includes(current.timeSlot)
            ? TIME_SLOTS.find((slot) => !availableSlots.includes(slot)) || current.timeSlot
            : current.timeSlot
        }));
      })
      .catch((error) => {
        if (!isCurrentRequest) return;
        setAvailabilityError(error.message || "Failed to fetch submitted time slots.");
        console.error("Failed to fetch work log availability:", error);
      })
      .finally(() => {
        if (isCurrentRequest) setAvailabilityLoading(false);
      });
    return () => {
      isCurrentRequest = false;
    };
  }, [activityApiPrefix, selectedDate]);

  const handleAddLogSubmit = async (e) => {
    e.preventDefault();
    if (!logForm.activity.trim()) {
      alert("Please enter activity / work description.");
      return;
    }
    if (submittedTimeSlots.includes(logForm.timeSlot)) {
      alert("This time slot has already been submitted for the selected date.");
      return;
    }
    setSubmitLoading(true);
    try {
      const formData = new FormData();
      formData.append("date", selectedDate);
      formData.append("timeSlot", logForm.timeSlot);
      formData.append("activity", logForm.activity);
      if (logForm.projectId) formData.append("projectId", logForm.projectId);
      if (logForm.taskId) formData.append("taskId", logForm.taskId);
      if (logForm.linkUrl) formData.append("linkUrl", logForm.linkUrl);
      if (logForm.status) formData.append("status", logForm.status);
      
      if (Array.isArray(logForm.files) && logForm.files.length > 0) {
        logForm.files.forEach((file) => formData.append("files", file));
      } else if (logForm.file) {
        formData.append("file", logForm.file);
      }

      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(`${API_BASE}${activityApiPrefix}/work-logs`, {
        method: "POST",
        body: formData,
        headers,
        credentials: "include"
      });

      if (!res.ok) {
        let text = await res.text();
        try { text = JSON.parse(text); } catch {
          // Retain the response text when the server does not return JSON.
        }
        throw new Error(text?.message || text?.error?.message || text?.error || res.statusText || "API error");
      }

      const updatedSubmittedSlots = Array.from(new Set([...submittedTimeSlots, logForm.timeSlot]));
      setSubmittedTimeSlots(updatedSubmittedSlots);
      setLogForm((current) => ({
        ...current,
        timeSlot: TIME_SLOTS.find((slot) => !updatedSubmittedSlots.includes(slot)) || current.timeSlot
      }));
      try {
        await refreshAvailability(selectedDate);
      } catch (error) {
        setAvailabilityError(error.message || "Failed to refresh submitted time slots.");
        console.error("Failed to refresh work log availability:", error);
      }
      alert("Work log entry added successfully!");
      setShowAddModal(false);
      setLogForm((current) => ({ ...current, activity: "", projectId: "", taskId: "", linkUrl: "", files: [], status: "Completed" }));
      await fetchLogs();
    } catch (err) {
      alert(err.message || "Failed to add work log entry");
    } finally {
      setSubmitLoading(false);
    }
  };

  const openEditLog = (userLog, entry) => {
    setEditingEntry({ userId: userLog.user?._id || userLog.user, entryId: entry._id });
    setEditForm({
      timeSlot: entry.timeSlot || TIME_SLOTS[0],
      activity: entry.activity || "",
      projectId: entry.project?._id || entry.project || "",
      taskId: entry.task?._id || entry.task || "",
      linkUrl: entry.linkUrl || "",
      status: entry.status === "Blocked" ? "Error" : (entry.status || "Completed"),
    });
  };

  const handleEditLogSubmit = async (event) => {
    event.preventDefault();
    if (!editingEntry || !editForm?.activity.trim()) {
      alert("Please enter activity / work description.");
      return;
    }

    setEditLoading(true);
    try {
      await fetchJson(`${apiPrefix}/work-logs/${encodeURIComponent(editingEntry.userId)}/${encodeURIComponent(editingEntry.entryId)}`, {
        method: "PUT",
        body: JSON.stringify(editForm),
      });
      setEditingEntry(null);
      setEditForm(null);
      await fetchLogs();
      alert("Work log entry updated successfully.");
    } catch (error) {
      alert(error.message || "Failed to update work log entry");
    } finally {
      setEditLoading(false);
    }
  };

  return (
    <div className="admin-work-logs-page animate-fadeIn max-w-7xl mx-auto space-y-8 pb-20 p-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center text-primary shrink-0">
            <Clock size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black text-primary tracking-tight">Hourly Work Activity Logs</h2>
            {!hideSubtitle && <p className="text-xs font-bold text-secondary/60 uppercase tracking-widest mt-1">Real-time 1-Hour Employee Task Timeline</p>}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {!readOnly && (
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 px-5 py-3 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-bold shadow-lg shadow-primary/20 transition-all"
            >
              <Clock size={16} /> Log Hourly Activity
            </button>
          )}
          <button
            onClick={fetchLogs}
            className="flex items-center gap-2 px-4 py-3 bg-primary/10 text-primary rounded-xl text-xs font-bold transition-all"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      {/* Controls / Filters Card */}
      <div className="grid w-full max-w-2xl grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <label className="text-xs font-bold text-secondary uppercase tracking-widest flex items-center gap-1.5">
            <CalendarIcon size={14} /> Select Date
          </label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
          />
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold text-secondary uppercase tracking-widest flex items-center gap-1.5">
            <User size={14} /> {role === "employee" ? "Employee" : "Select Employee"}
          </label>
          {role === "employee" ? (
            <div className="flex h-11 w-full items-center rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary">
              {employeeName}
            </div>
          ) : (
            <AdminSelect
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
              className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
            >
              <option value="All">All Employees</option>
              {employees.map((e) => (
                <option key={e._id} value={e._id}>
                  {e.name}{e.employeeId ? ` (${e.employeeId})` : isLeader ? "" : " (QT-B66A0F)"}
                </option>
              ))}
            </AdminSelect>
          )}
        </div>
      </div>

      {/* Logs Timeline Table / Cards */}
      <div className="bg-white rounded-2xl shadow-sm border border-border overflow-hidden">
        <div className="p-4 border-b border-border flex justify-between items-center bg-background/50">
          <h3 className="text-lg font-bold text-text flex items-center gap-2">
            <Clock size={18} className="text-primary" /> Activity Log Timeline ({selectedDate})
          </h3>
          <span className="px-2.5 py-0.5 bg-primary/10 text-primary text-[10px] font-bold rounded-full uppercase tracking-wider">
            30-Min Interval Tracking
          </span>
        </div>

        {loading ? (
          <div className="p-16 text-center text-secondary font-medium animate-pulse">Loading half-hourly activity logs...</div>
        ) : logs.length === 0 || !logs.some(l => l.entries && l.entries.length > 0) ? (
          <div className="p-16 text-center text-secondary font-medium">
            No half-hourly activity entries found for {selectedDate}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-background/70 border-b border-border">
                  <th className="w-[13%] p-3 font-semibold text-text-secondary uppercase tracking-wider text-[11px]">Time Slot</th>
                  <th className="w-[18%] p-3 font-semibold text-text-secondary uppercase tracking-wider text-[11px]">Employee</th>
                  <th className="w-[22%] p-3 font-semibold text-text-secondary uppercase tracking-wider text-[11px]">Project & Task</th>
                  <th className="w-[27%] p-3 font-semibold text-text-secondary uppercase tracking-wider text-[11px]">Half-Hourly Activity Log</th>
                  <th className="w-[10%] p-3 text-center font-semibold text-text-secondary uppercase tracking-wider text-[11px]">Action</th>
                  <th className="w-[10%] p-3 text-center font-semibold text-text-secondary uppercase tracking-wider text-[11px]">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.flatMap((userLog) =>
                  (userLog.entries || []).map((entry, idx) => (
                    <tr key={`${userLog._id}-${entry._id || idx}`} className="hover:bg-background/50 transition-colors">
                      <td className="w-[13%] p-3 text-center align-middle text-text font-medium text-[12px]">
                        <span className="px-2 py-1 bg-primary/10 text-primary rounded-lg border border-primary/20 font-mono text-[11px]">
                          {entry.timeSlot}
                        </span>
                      </td>
                      <td className="w-[18%] p-3 align-middle text-left">
                        <div className="flex items-center gap-2.5">
                          <ProfileAvatar user={userLog.user} className="w-7 h-7 text-xs" />
                          <div>
                            <div className="text-sm font-medium text-text">{userLog.user?.name || "Employee"}</div>
                            <div className="text-[10px] font-medium text-text-secondary/60">{userLog.user?.position || "Developer"}</div>
                          </div>
                        </div>
                      </td>
                      <td className="w-[22%] p-3 align-middle text-left">
                        <div className="text-sm font-semibold text-text">
                          {entry.project?.name || "General Project Work"}
                        </div>
                        {entry.task && (
                          <div className="mt-1 flex items-center gap-1 text-[11px] font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-md w-fit border border-primary/20">
                            🎯 Task: {entry.task.description || entry.task}
                          </div>
                        )}
                      </td>
                      <td className="w-[27%] p-3 align-middle text-left break-words">
                        <div className="text-[13px] text-text break-words">{entry.activity}</div>
                        {entry.linkUrl && (
                          <a
                            href={entry.linkUrl.startsWith("http") ? entry.linkUrl : `https://${entry.linkUrl}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:text-primary/90 bg-primary/10 px-2.5 py-1 rounded-lg border border-primary/20 transition-all w-fit"
                          >
                            <ExternalLink size={13} /> {entry.linkUrl.length > 30 ? entry.linkUrl.slice(0, 30) + "..." : entry.linkUrl}
                          </a>
                        )}
                        {((Array.isArray(entry.attachments) && entry.attachments.length > 0) || entry.attachmentUrl) && (
                          <div className="flex flex-wrap gap-2 pt-1.5">
                            {(Array.isArray(entry.attachments) && entry.attachments.length > 0
                              ? entry.attachments
                              : [entry.attachmentUrl]
                            ).map((imgUrl, i) => (
                              <a key={i} href={imgUrl} target="_blank" rel="noreferrer" className="block">
                                <img
                                  src={imgUrl}
                                  alt={`Screenshot ${i + 1}`}
                                  className="h-16 w-auto rounded-lg object-cover border border-gray-200 shadow-sm hover:scale-105 transition-all"
                                />
                              </a>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="w-[10%] p-3 align-middle text-center">
                        <button
                          type="button"
                          onClick={() => openEditLog(userLog, entry)}
                          aria-label={`Edit work log for ${userLog.user?.name || "employee"}`}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-primary/20 bg-primary/10 px-2.5 py-2 text-xs font-bold text-primary transition hover:bg-primary hover:text-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                        >
                          <Pencil size={13} /> <span>Edit</span>
                        </button>
                      </td>
                      <td className="w-[10%] p-3 align-middle text-center">
                        <span className="px-2.5 py-1 bg-primary/10 text-primary rounded-full border border-primary/20 flex items-center gap-1.5 w-fit text-[11px] font-bold">
                          <CheckCircle2 size={12} /> {entry.status || "Completed"}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editingEntry && editForm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-primary/20 p-4 backdrop-blur-sm">
          <Motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-xl sm:p-7"
          >
            <div className="mb-5 flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-xl font-black tracking-tight text-primary">Edit Activity Log</h3>
                <p className="mt-1 text-xs font-medium text-secondary">Update this work log entry.</p>
              </div>
              <button
                type="button"
                onClick={() => { setEditingEntry(null); setEditForm(null); }}
                aria-label="Close edit work log form"
                className="rounded-lg p-2 text-secondary transition hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditLogSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-secondary">Time Slot</label>
                <AdminSelect
                  value={editForm.timeSlot}
                  onChange={(event) => setEditForm((current) => ({ ...current, timeSlot: event.target.value }))}
                  className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                >
                  {TIME_SLOTS.map((slot) => <option key={slot} value={slot}>{slot}</option>)}
                  {!TIME_SLOTS.includes(editForm.timeSlot) && <option value={editForm.timeSlot}>{editForm.timeSlot}</option>}
                </AdminSelect>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-secondary">Activity / Work Description</label>
                <textarea
                  required
                  rows={4}
                  value={editForm.activity}
                  onChange={(event) => setEditForm((current) => ({ ...current, activity: event.target.value }))}
                  className="min-h-[100px] w-full resize-y rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm font-semibold text-primary outline-none placeholder:text-secondary/50 focus:border-primary focus:ring-4 focus:ring-primary/10"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-secondary">Project</label>
                  <AdminSelect
                    value={editForm.projectId}
                    onChange={(event) => setEditForm((current) => ({ ...current, projectId: event.target.value }))}
                    className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                  >
                    <option value="">General Project Work</option>
                    {projects.map((project) => <option key={project._id} value={project._id}>{project.name}</option>)}
                    {editForm.projectId && !projects.some((project) => project._id === editForm.projectId) && (
                      <option value={editForm.projectId}>Previously selected project</option>
                    )}
                  </AdminSelect>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-secondary">Assigned Task</label>
                  <AdminSelect
                    value={editForm.taskId}
                    onChange={(event) => setEditForm((current) => ({ ...current, taskId: event.target.value }))}
                    className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                  >
                    <option value="">General / No Specific Task</option>
                    {myTasks.map((task) => <option key={task._id} value={task._id}>{task.description}</option>)}
                    {editForm.taskId && !myTasks.some((task) => task._id === editForm.taskId) && (
                      <option value={editForm.taskId}>Previously selected task</option>
                    )}
                  </AdminSelect>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-secondary">Vercel / Live Deployment Link</label>
                <input
                  type="url"
                  value={editForm.linkUrl}
                  onChange={(event) => setEditForm((current) => ({ ...current, linkUrl: event.target.value }))}
                  className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary outline-none placeholder:text-secondary/50 focus:border-primary focus:ring-4 focus:ring-primary/10"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-secondary">Status</label>
                <AdminSelect
                  value={editForm.status}
                  onChange={(event) => setEditForm((current) => ({ ...current, status: event.target.value }))}
                  className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                >
                  <option value="Completed">Completed</option>
                  <option value="In Progress">In Progress</option>
                  <option value="On Hold">On Hold</option>
                  <option value="Error">Error</option>
                </AdminSelect>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => { setEditingEntry(null); setEditForm(null); }}
                  className="rounded-xl border border-gray-200 px-5 py-2.5 text-xs font-semibold text-secondary transition hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editLoading}
                  className="rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {editLoading ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </Motion.div>
        </div>
      )}

      {/* Add Work Log Modal */}
      {!readOnly && showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/20 p-4 backdrop-blur-sm">
          <Motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-xl sm:p-7"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Clock size={20} />
                </div>
                <div>
                  <h3 className="text-xl font-black tracking-tight text-primary">Log Hourly Activity</h3>
                  <p className="text-xs font-medium text-secondary">Record a 1-hour work update</p>
                </div>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                aria-label="Close work log form"
                className="rounded-lg p-2 text-secondary transition hover:bg-gray-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddLogSubmit} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                  Select Time Slot <span className="text-red-500">*</span>
                </label>
                <AdminSelect
                  required
                  value={logForm.timeSlot}
                  onChange={(e) => setLogForm({ ...logForm, timeSlot: e.target.value })}
                  disabled={availabilityLoading || TIME_SLOTS.every((slot) => submittedTimeSlots.includes(slot))}
                  className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot} disabled={submittedTimeSlots.includes(slot)}>
                      {slot}{submittedTimeSlots.includes(slot) ? " — Already Submitted" : ""}
                    </option>
                  ))}
                </AdminSelect>
                {availabilityError && <p className="text-xs font-medium text-red-600">{availabilityError}</p>}
                {!availabilityError && availabilityLoading && <p className="text-xs font-medium text-secondary">Checking submitted time slots…</p>}
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-secondary">
                  <CheckCircle2 size={14} className="text-primary" /> Select Assigned Task (Optional)
                </label>
                <AdminSelect
                  value={logForm.taskId}
                  onChange={(e) => {
                    const selTask = myTasks.find(t => t._id === e.target.value);
                    setLogForm({
                      ...logForm,
                      taskId: e.target.value,
                      projectId: selTask?.project?._id || selTask?.project || logForm.projectId,
                      linkUrl: selTask?.referenceUrl || logForm.linkUrl
                    });
                  }}
                  className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                >
                  <option value="">-- General / No Specific Task --</option>
                  {myTasks.filter(t => t.status !== "Completed").map((t) => (
                    <option key={t._id} value={t._id}>
                      🎯 {t.description?.slice(0, 50)} {t.project?.name ? `(${t.project.name})` : ""}
                    </option>
                  ))}
                </AdminSelect>
                {logForm.taskId && myTasks.find(t => t._id === logForm.taskId)?.referenceUrl && (
                  <div className="mt-2 flex items-center gap-2 text-xs font-bold text-blue-600 bg-blue-50 p-2.5 rounded-xl border border-blue-200">
                    <Link size={14} className="shrink-0 text-blue-500" />
                    <span className="shrink-0">Task Ref Link:</span>
                    <a
                      href={myTasks.find(t => t._id === logForm.taskId).referenceUrl.startsWith("http") ? myTasks.find(t => t._id === logForm.taskId).referenceUrl : `https://${myTasks.find(t => t._id === logForm.taskId).referenceUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="underline truncate max-w-[200px]"
                    >
                      {myTasks.find(t => t._id === logForm.taskId).referenceUrl}
                    </a>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                  Project (Optional)
                </label>
                <AdminSelect
                  value={logForm.projectId}
                  onChange={(e) => setLogForm({ ...logForm, projectId: e.target.value })}
                  className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                >
                  <option value="">-- General Task (No Specific Project) --</option>
                  {projects.filter(p => p.status !== "Completed").map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name}
                    </option>
                  ))}
                </AdminSelect>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-secondary">
                  <Link size={14} className="text-primary" /> Vercel / Live Deployment Link (Optional)
                </label>
                <input
                  type="url"
                  placeholder="https://my-app.vercel.app or https://github.com/..."
                  value={logForm.linkUrl}
                  onChange={(e) => setLogForm({ ...logForm, linkUrl: e.target.value })}
                  className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary outline-none placeholder:text-secondary/50 focus:border-primary focus:ring-4 focus:ring-primary/10"
                />
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-secondary">
                  <Image size={14} className="text-primary" /> Image / Screenshot Attachments (Multiple Allowed)
                </label>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={(e) => setLogForm({ ...logForm, files: Array.from(e.target.files) })}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 p-2.5 text-xs font-medium text-secondary file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary"
                />
                {Array.isArray(logForm.files) && logForm.files.length > 0 && (
                  <div className="text-[11px] font-semibold text-primary">
                    📎 {logForm.files.length} screenshot(s) selected: {logForm.files.map(f => f.name).join(", ")}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                  Activity / Work Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="What task or work did you perform during this 30-minute interval?"
                  value={logForm.activity}
                  onChange={(e) => setLogForm({ ...logForm, activity: e.target.value })}
                  className="min-h-[88px] w-full resize-y rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm font-semibold text-primary outline-none placeholder:text-secondary/50 focus:border-primary focus:ring-4 focus:ring-primary/10"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                  Status
                </label>
                <AdminSelect
                  value={logForm.status}
                  onChange={(e) => setLogForm({ ...logForm, status: e.target.value })}
                  placement="bottom"
                  className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-primary outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                >
                  <option value="Completed">Completed</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Error">Error</option>
                </AdminSelect>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-gray-200 px-5 py-2.5 text-xs font-semibold text-secondary transition hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitLoading}
                  className="rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitLoading ? "Saving..." : "Save Work Log"}
                </button>
              </div>
            </form>
          </Motion.div>
        </div>
      )}
    </div>
  );
}
