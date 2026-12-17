"use client";

import React, { useCallback, useEffect, useState } from "react";
import { clearCurrentDashboardFilter } from "../../utils/dashboardNavigation";
import AdminSelect from "../../components/AdminSelect";
import { motion as Motion, AnimatePresence } from "framer-motion";
import { Folder, Plus, Edit2, Trash2, Users, Calendar, Info, AlertCircle, LoaderCircle } from "lucide-react";
import { toast } from "react-toastify";
import DatePicker from "../../components/DatePicker";

import ProjectLogsModal from "../../components/ProjectLogsModal";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const fetchJson = async (path, opts = {}) => {
  const token = (() => {
    try {
      return localStorage.getItem("token") || sessionStorage.getItem("token");
    } catch {
      return null;
    }
  })();
  const headers = { ...(opts.headers || {}) };
  if (token && !headers.Authorization && !headers.authorization)
    headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...opts,
    headers,
  });
  if (!res.ok) {
    let text = await res.text();
    try {
      text = JSON.parse(text);
    } catch {
      // Ignore JSON parse errors, use text as-is
    }
    throw new Error(text?.message || res.statusText || "API error");
  }
  const t = await res.text();
  return t ? JSON.parse(t) : null;
};

const apiGet = (p) => fetchJson(p);
const apiPost = (p, body) =>
  fetchJson(p, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const apiPut = (p, body) =>
  fetchJson(p, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const apiPatch = (p, body) =>
  fetchJson(p, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const apiDelete = (p) => fetchJson(p, { method: "DELETE" });

const LEADER_PROJECT_STATUSES = ["To Do", "In Progress", "On Hold", "Completed", "Cancelled"];
const getLeaderStatus = (status) => status === "Planning" ? "To Do" : status;
const getLeaderProgress = (status, currentProgress) => {
  if (status === "To Do" || status === "Planning") return 0;
  if (status === "In Progress") return 50;
  if (status === "Completed") return 100;
  const progress = Number(currentProgress);
  return Number.isFinite(progress) ? progress : 0;
};

const emptyProject = {
  name: "",
  description: "",
  startDate: "",
  endDate: "",
  status: "Planning",
  completion: 0,
  assignedTeams: [],
};

const convertYMDtoDMY = (ymd) => {
  if (!ymd) return "";
  const parts = ymd.split("-");
  if (parts.length !== 3) return "";
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const convertDMYtoYMD = (dmy) => {
  if (!dmy) return "";
  const parts = dmy.split("/");
  if (parts.length !== 3) return "";
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
};

const ProjectsPage = ({ isLeader = false, readOnly = false, hideSubtitle = false, initialStatus = "All" }) => {
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [form, setForm] = useState(emptyProject);
  const [displayStartDate, setDisplayStartDate] = useState("");
  const [displayEndDate, setDisplayEndDate] = useState("");
  const [editing, setEditing] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [teamsLoading, setTeamsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [selectedProjectLogs, setSelectedProjectLogs] = useState(null);
  const [statusEditingId, setStatusEditingId] = useState(null);
  const [statusSavingId, setStatusSavingId] = useState(null);
  const [statusFilter, setStatusFilter] = useState(initialStatus);

  const prefix = isLeader ? "/leader" : "/admin";
  const getProjectsPath = isLeader ? "/leader/projects" : "/admin/projects";
  const getTeamsPath = isLeader ? "/leader/all-teams" : "/admin/teams";

  useEffect(() => {
    setStatusFilter(initialStatus || "All");
  }, [initialStatus]);

  const visibleProjects = projects.filter((project) => {
    if (!statusFilter || statusFilter === "All") return true;
    if (statusFilter === "Ongoing") return !["Completed", "Cancelled"].includes(project.status);
    return project.status === statusFilter;
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [proj, tms] = await Promise.all([
        apiGet(getProjectsPath),
        apiGet(getTeamsPath),
      ]);
      setProjects(proj || []);
      setTeams(tms || []);
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to fetch data");
    } finally {
      setLoading(false);
    }
  }, [getProjectsPath, getTeamsPath]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreate = () => {
    setForm(emptyProject);
    setDisplayStartDate("");
    setDisplayEndDate("");
    setEditing(null);
    setError("");
    setIsModalOpen(true);
    refreshTeams();
  };

  const refreshTeams = async () => {
    setTeamsLoading(true);
    try {
      const availableTeams = await apiGet(getTeamsPath);
      setTeams(Array.isArray(availableTeams) ? availableTeams : []);
    } catch (err) {
      console.error("Error fetching teams for project assignment:", err);
      setError(err.message || "Failed to load teams");
    } finally {
      setTeamsLoading(false);
    }
  };

  const handleEdit = (project) => {
    const startDateYMD = project.startDate ? project.startDate.split("T")[0] : "";
    const endDateYMD = project.endDate ? project.endDate.split("T")[0] : "";
    setForm({
      ...project,
      startDate: startDateYMD,
      endDate: endDateYMD,
      assignedTeams: project.assignedTeams.map((t) => t._id),
    });
    setDisplayStartDate(convertYMDtoDMY(startDateYMD));
    setDisplayEndDate(convertYMDtoDMY(endDateYMD));
    setEditing(project._id);
    setError("");
    setIsModalOpen(true);
    refreshTeams();
  };

  const handleSave = async () => {
    if (isSaving) return;
    setError("");

    // Basic validation
    if (!form.name) {
      setError("Project name is required");
      return;
    }

    // Prepare payload with correct types
    const payload = {
      name: form.name,
      description: form.description || "",
      startDate: form.startDate ? new Date(form.startDate) : null,
      endDate: form.endDate ? new Date(form.endDate) : null,
      status: form.status || "Planning",
      completion: Number(form.completion) || 0,
      assignedTeams: Array.isArray(form.assignedTeams)
        ? form.assignedTeams.filter((id) => id)
        : [],
    };

    setIsSaving(true);
    try {
      if (editing) {
        await apiPut(`${prefix}/projects/${editing}`, payload);
      } else {
        await apiPost(`${prefix}/projects`, payload);
      }
      setEditing(null);
      setIsModalOpen(false);
      fetchData();
    } catch (err) {
      console.error("Error saving project:", err);
      setError(err.message || "Failed to save project");
    } finally {
      setIsSaving(false);
    }
  };

  const handleLeaderStatusChange = async (project, status) => {
    if (status === project.status) {
      setStatusEditingId(null);
      return;
    }

    setStatusSavingId(project._id);
    try {
      const updatedProject = await apiPatch(
        `/leader/projects/${project._id}/status`,
        { status }
      );
      setProjects((currentProjects) =>
        currentProjects.map((currentProject) =>
          currentProject._id === project._id
            ? {
                ...currentProject,
                status: updatedProject.status,
                completion: updatedProject.completion,
              }
            : currentProject
        )
      );
      setStatusEditingId(null);
      toast.success("Project status updated successfully");
    } catch (err) {
      console.error("Error updating leader project status:", err);
      setStatusEditingId(null);
      toast.error(err.message || "Failed to update project status");
    } finally {
      setStatusSavingId(null);
    }
  };

  const handleDeleteClick = (project) => setDeleteTarget(project);
  const confirmDelete = async () => {
    if (!deleteTarget) return;

    try {
      console.log("Deleting project with ID:", deleteTarget._id); // Log the ID being sent

      await apiDelete(`${prefix}/projects/${deleteTarget._id}`);
      setDeleteTarget(null);
      fetchData(); // Refresh the project list
    } catch (e) {
      console.error("Error deleting project:", e);
      alert("Failed to delete project");
    }
  };
  const cancelDelete = () => setDeleteTarget(null);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const toggleTeam = (id) => {
    setForm((prev) => ({
      ...prev,
      assignedTeams: prev.assignedTeams.includes(id)
        ? prev.assignedTeams.filter((tid) => tid !== id)
        : [...prev.assignedTeams, id],
    }));
  };

  return (
    <div className="min-h-screen bg-background text-primary animate-fadeIn">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-4xl font-black text-primary tracking-tight mb-2">Projects</h2>
          {!hideSubtitle && <p className="text-secondary font-medium opacity-80">Track and manage organizational initiatives.</p>}
        </div>
        {!readOnly && (
          <button
            onClick={handleCreate}
            className="flex items-center gap-2 bg-primary hover:bg-secondary text-white px-6 py-3 rounded-2xl font-bold shadow-xl shadow-primary/20 transition-all duration-300 active:scale-95"
          >
            <Plus size={20} />
            New Project
          </button>
        )}
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <AdminSelect
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          aria-label="Filter projects by status"
          className="w-full max-w-xs rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm font-semibold text-primary outline-none focus:border-primary"
        >
          <option value="All">All project statuses</option>
          <option value="Planning">Planning</option>
          <option value="To Do">To Do</option>
          <option value="In Progress">In Progress</option>
          <option value="On Hold">On Hold</option>
          <option value="Completed">Completed</option>
          <option value="Ongoing">Ongoing</option>
          <option value="Cancelled">Cancelled</option>
        </AdminSelect>
        {statusFilter !== "All" && (
          <button type="button" onClick={() => { setStatusFilter("All"); clearCurrentDashboardFilter(); }} className="text-xs font-bold text-primary hover:underline">
            Clear filter
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-50 text-red-500 border border-red-200 p-4 rounded-2xl mb-6 font-bold flex items-center gap-2">
          <AlertCircle size={20} />
          {error}
        </div>
      )}

      {/* Table Section */}
      <div className="bg-white rounded-[2rem] shadow-xl shadow-primary/5 border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="p-20 text-center text-secondary font-bold animate-pulse">
            Retrieving project matrix...
          </div>
        ) : projects.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/50 border-b border-gray-200">
                  <th className="p-5 font-bold text-secondary uppercase tracking-widest text-xs">Project</th>
                  <th className="p-5 font-bold text-secondary uppercase tracking-widest text-xs hidden lg:table-cell">Dates</th>
                  <th className="p-5 font-bold text-secondary uppercase tracking-widest text-xs">Status</th>
                  <th className="p-5 font-bold text-secondary uppercase tracking-widest text-xs">Progress</th>
                  <th className="p-5 font-bold text-secondary uppercase tracking-widest text-xs hidden md:table-cell">Teams</th>
                  {!readOnly && <th className="p-5 font-bold text-secondary uppercase tracking-widest text-xs text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleProjects.map((p) => (
                  <tr key={p._id} className="hover:bg-primary/5 transition-colors group">
                    <td className="p-5">
                      <div className="font-bold text-primary text-lg">{p.name}</div>
                      <div className="text-xs text-secondary font-medium mt-1 line-clamp-1 max-w-xs">{p.description}</div>
                    </td>
                    <td className="p-5 hidden lg:table-cell text-secondary font-medium">
                      <div className="flex flex-col gap-1">
                        <span className="flex items-center gap-2 text-xs">
                          <Calendar size={12} className="text-primary" />
                          {p.startDate ? new Date(p.startDate).toLocaleDateString('en-GB') : "-"}
                        </span>
                        <span className="flex items-center gap-2 text-xs">
                          <Calendar size={12} className="text-secondary" />
                          {p.endDate ? new Date(p.endDate).toLocaleDateString('en-GB') : "-"}
                        </span>
                      </div>
                    </td>
                    <td className="p-5">
                      {(() => {
                        const displayStatus = isLeader ? getLeaderStatus(p.status) : p.status;
                        const statusColors = isLeader
                          ? {
                              "To Do": "bg-cyan-50 text-[#1A9DC2] border-cyan-200",
                              "In Progress": "bg-amber-50 text-amber-600 border-amber-200",
                              Completed: "bg-green-50 text-green-600 border-green-200",
                              "On Hold": "bg-red-50 text-red-500 border-red-200",
                              Cancelled: "bg-gray-100 text-gray-600 border-gray-300",
                            }
                          : {
                              Planning: "bg-cyan-50 text-[#1A9DC2] border-cyan-200",
                              "In Progress": "bg-amber-50 text-amber-600 border-amber-200",
                              Completed: "bg-green-50 text-green-600 border-green-200",
                              "On Hold": "bg-red-50 text-red-500 border-red-200",
                            };
                        const cls = statusColors[displayStatus] || "bg-gray-50 text-gray-500 border-gray-200";
                        if (isLeader && !readOnly && statusEditingId === p._id) {
                          return (
                            <AdminSelect
                              autoFocus
                              aria-label={`Update status for ${p.name}`}
                              value={displayStatus}
                              disabled={statusSavingId === p._id}
                              onChange={(event) => handleLeaderStatusChange(p, event.target.value)}
                              onBlur={() => {
                                if (statusSavingId !== p._id) setStatusEditingId(null);
                              }}
                              className="w-36 rounded-xl border border-primary/20 bg-white px-3 py-2 text-xs font-bold text-primary outline-none focus:ring-4 focus:ring-primary/10 disabled:opacity-60"
                            >
                              {LEADER_PROJECT_STATUSES.map((status) => (
                                <option key={status} value={status}>{status}</option>
                              ))}
                            </AdminSelect>
                          );
                        }
                        return (
                          isLeader && !readOnly ? (
                            <button
                              type="button"
                              onClick={() => setStatusEditingId(p._id)}
                              aria-label={`Change ${p.name} status`}
                              className={`rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-widest transition-opacity hover:opacity-75 ${cls}`}
                            >
                              {displayStatus}
                            </button>
                          ) : (
                            <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${cls}`}>
                              {p.status}
                            </span>
                          )
                        );
                      })()}
                    </td>
                    <td className="p-5">
                      {(() => {
                        const progress = isLeader
                          ? getLeaderProgress(p.status, p.completion)
                          : p.completion;
                        return (
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-2 bg-gray-50 rounded-full overflow-hidden">
                          <div 
                            className={`h-full bg-primary ${isLeader ? "transition-all duration-700 ease-in-out" : "transition-all duration-1000"}`}
                            style={{ width: `${progress}%` }}
                          ></div>
                        </div>
                        <span className="text-xs font-black text-primary">{progress}%</span>
                      </div>
                        );
                      })()}
                    </td>
                    <td className="p-5 hidden md:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {p.assignedTeams.map((t, idx) => (
                          <span key={idx} className="px-2 py-0.5 bg-gray-50 text-secondary rounded-md text-[10px] font-bold">
                            {t.name}
                          </span>
                        ))}
                      </div>
                    </td>
                    {!readOnly && (
                      <td className="p-5 text-right">
                        <div className="flex justify-end gap-2">
                          <button onClick={() => handleEdit(p)} className="p-2 bg-primary/10 text-primary rounded-xl hover:bg-primary hover:text-white transition-all">
                            <Edit2 size={18} />
                          </button>
                          <button onClick={() => handleDeleteClick(p)} className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all">
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-20 text-center text-secondary font-medium">No active projects found.</div>
        )}
      </div>

      {/* Modal */}
      <AnimatePresence>
        {!readOnly && isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/20 backdrop-blur-md p-4">
            <Motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white p-8 rounded-[2rem] w-full max-w-xl shadow-2xl border border-gray-200 animate-fadeIn max-h-[90vh] overflow-y-auto no-scrollbar"
            >
              <h3 className="text-3xl font-black mb-8 text-primary tracking-tight">
                {editing ? "Refine Project Details" : "Initiate Project"}
              </h3>
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-primary/70 uppercase tracking-widest ml-1">Project Name</label>
                  <input
                    type="text"
                    name="name"
                    value={form.name}
                    onChange={handleInputChange}
                    placeholder="e.g. NextGen Mobile Banking"
                    className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl text-primary font-medium focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-primary/70 uppercase tracking-widest ml-1">Project Description</label>
                  <textarea
                    name="description"
                    rows={3}
                    value={form.description}
                    onChange={handleInputChange}
                    placeholder="Brief architectural overview..."
                    className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl text-primary font-medium focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-primary/70 uppercase tracking-widest ml-1">Start Date</label>
                    <DatePicker
                      value={displayStartDate}
                      onChange={(d) => {
                        setDisplayStartDate(d);
                        setForm((prev) => ({ ...prev, startDate: convertDMYtoYMD(d) }));
                      }}
                      placeholder="DD/MM/YYYY"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-primary/70 uppercase tracking-widest ml-1">Target End Date</label>
                    <DatePicker
                      value={displayEndDate}
                      onChange={(d) => {
                        setDisplayEndDate(d);
                        setForm((prev) => ({ ...prev, endDate: convertDMYtoYMD(d) }));
                      }}
                      placeholder="DD/MM/YYYY"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-primary/70 uppercase tracking-widest ml-1">Lifecycle Status</label>
                    <AdminSelect
                      name="status"
                      value={form.status}
                      onChange={handleInputChange}
                      className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl text-primary font-medium focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all"
                    >
                      {isLeader && <option value="To Do">To Do</option>}
                      <option value="Planning">Planning</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                      <option value="On Hold">On Hold</option>
                      {isLeader && <option value="Cancelled">Cancelled</option>}
                    </AdminSelect>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-primary/70 uppercase tracking-widest ml-1">Completion (%): {form.completion}</label>
                    <input
                      type="range"
                      name="completion"
                      min="0"
                      max="100"
                      value={form.completion}
                      onChange={handleInputChange}
                      className="w-full h-3 bg-gray-100 rounded-lg appearance-none cursor-pointer accent-primary mt-4"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="block text-xs font-bold text-primary/70 uppercase tracking-widest ml-1">Assigned Operational Teams</label>
                  <div className="bg-gray-50 border border-gray-200 rounded-[1.5rem] p-4 max-h-48 overflow-y-auto no-scrollbar">
                    {teamsLoading ? (
                      <p className="py-2 text-sm text-secondary">Loading teams...</p>
                    ) : teams.length === 0 ? (
                      <p className="py-2 text-sm text-secondary">
                        {error || "No teams found. Create a team first, then reopen this form."}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {teams.map((t) => (
                        <button
                          key={t._id}
                          type="button"
                          onClick={() => toggleTeam(t._id)}
                          className={`flex items-center gap-3 p-3 rounded-xl transition-all border ${
                            form.assignedTeams.includes(t._id)
                              ? "bg-primary text-white border-primary shadow-lg shadow-primary/10"
                              : "bg-white text-secondary border-gray-200 hover:border-primary/30"
                          }`}
                        >
                          <div className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                            form.assignedTeams.includes(t._id) ? "border-white bg-white/20" : "border-gray-300"
                          }`}>
                            {form.assignedTeams.includes(t._id) && <Info size={12} />}
                          </div>
                          <span className="text-sm font-bold truncate">{t.name}</span>
                        </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex justify-end gap-4 pt-6 border-t border-gray-100">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => setIsModalOpen(false)}
                    className="px-8 py-4 font-bold text-secondary hover:text-primary transition-all disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={isSaving}
                    aria-busy={isSaving}
                    className="flex min-w-44 items-center justify-center gap-2 bg-primary hover:bg-secondary text-white px-10 py-4 rounded-2xl font-bold shadow-xl shadow-primary/20 transition-all duration-300 disabled:cursor-wait disabled:opacity-75"
                  >
                    {isSaving && <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />}
                    {isSaving ? (editing ? "Updating..." : "Deploying...") : editing ? "Update Matrix" : "Deploy Project"}
                  </button>
                </div>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation */}
      <AnimatePresence>
        {!readOnly && deleteTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-red-50 backdrop-blur-md p-4">
            <Motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-white p-8 rounded-[2rem] w-full max-w-md shadow-2xl border border-red-50 text-center"
            >
              <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-6">
                <Trash2 size={32} />
              </div>
              <h3 className="text-2xl font-black mb-3 text-primary tracking-tight">Remove Project?</h3>
              <p className="text-secondary font-medium mb-8">Are you certain you want to delete <span className="text-primary font-black">{deleteTarget.name}</span>? All associated data will be lost.</p>
              <div className="flex gap-4">
                <button onClick={cancelDelete} className="flex-1 px-6 py-4 font-bold text-secondary border border-gray-200 rounded-2xl hover:bg-gray-50 transition-all">Keep</button>
                <button onClick={confirmDelete} className="flex-1 bg-red-500 hover:bg-red-500 text-white px-6 py-4 rounded-2xl font-bold shadow-xl shadow-red-500/20 transition-all">Delete</button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      <ProjectLogsModal
        isOpen={!!selectedProjectLogs}
        onClose={() => setSelectedProjectLogs(null)}
        project={selectedProjectLogs}
      />
    </div>
  );
};

export default ProjectsPage;
