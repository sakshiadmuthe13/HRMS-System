"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import AdminSelect from "../../components/AdminSelect";
import { motion as Motion, AnimatePresence } from "framer-motion";
import { Users, Plus, Edit2, Trash2, UserCheck, ShieldAlert, CheckCircle2, ChevronDown } from "lucide-react";

import ProjectLogsModal from "../../components/ProjectLogsModal";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const fetchJson = async (path, opts = {}) => {
  const token = (() => {
    try { return localStorage.getItem("token") || sessionStorage.getItem("token"); } catch { return null; }
  })();
  const headers = { ...(opts.headers || {}) };
  if (token && !headers.Authorization && !headers.authorization)
    headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { credentials: "include", ...opts, headers });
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
const apiDelete = (p) => fetchJson(p, { method: "DELETE" });
const apiPut = (p, body) =>
  fetchJson(p, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const emptyForm = { name: "", leader: "", members: [] };

const TeamsPage = ({ isLeader = false, readOnly = false, hideSubtitle = false }) => {
  const [teams, setTeams] = useState([]);
  const [availableProjects, setAvailableProjects] = useState([]);
  const [leaders, setLeaders] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingTeam, setEditingTeam] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEmployeeDropdownOpen, setIsEmployeeDropdownOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState(null);
  const savingRef = useRef(false);
  const employeeDropdownRef = useRef(null);

  const prefix = isLeader ? "/leader" : "/admin";
  const getTeamsPath = isLeader ? "/leader/all-teams" : "/admin/teams";
  const getLeadersPath = isLeader ? "/leader/all-leaders" : "/admin/leaders";
  const getEmployeesPath = isLeader ? "/leader/all-employees" : "/admin/employees";

  const loadData = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [teamsData, leadersData, employeesData, projectsData] = await Promise.all([
        apiGet(getTeamsPath),
        isLeader ? Promise.resolve([]) : apiGet(getLeadersPath),
        apiGet(getEmployeesPath),
        isLeader ? Promise.resolve([]) : apiGet("/admin/projects"),
      ]);
      setTeams(teamsData || []);
      setAvailableProjects(projectsData || []);
      setLeaders(leadersData || []);
      setEmployees(employeesData || []);
    } catch (err) {
      setError(err.message || "Failed to load data");
    } finally { setLoading(false); }
  }, [getEmployeesPath, getLeadersPath, getTeamsPath, isLeader]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (!isEmployeeDropdownOpen) return undefined;

    const closeDropdown = (event) => {
      if (!employeeDropdownRef.current?.contains(event.target)) {
        setIsEmployeeDropdownOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setIsEmployeeDropdownOpen(false);
    };

    document.addEventListener("pointerdown", closeDropdown);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeDropdown);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isEmployeeDropdownOpen]);

  const handleCreate = () => {
    setForm(emptyForm);
    setEditingTeam(null);
    setError("");
    setIsEmployeeDropdownOpen(false);
    setIsModalOpen(true);
  };

  const openTeamProjectLogs = (team) => {
    const teamId = String(team._id);
    const teamProjectIds = new Set(
      (team.projects || []).map((assignedProject) =>
        String(typeof assignedProject === "object" ? assignedProject?._id : assignedProject)
      )
    );
    const teamProjects = availableProjects.filter((project) => {
      const assignedTeamIds = (project.assignedTeams || []).map((assignedTeam) =>
        String(typeof assignedTeam === "object" ? assignedTeam?._id : assignedTeam)
      );
      return teamProjectIds.has(String(project._id)) || assignedTeamIds.includes(teamId);
    });

    setSelectedProject({ name: team.name, projects: teamProjects, isTeamLogs: true });
  };

  const handleSave = async () => {
    if (savingRef.current) return;
    if (!form.name.trim()) {
      setError("Team designation is required");
      return;
    }
    if (isLeader && form.members.length === 0) {
      setError("Select at least one employee");
      return;
    }
    if (!isLeader && !form.leader) {
      setError("Select a team lead");
      return;
    }
    savingRef.current = true;
    setIsSaving(true);
    setError("");
    try {
      const teamData = isLeader
        ? { name: form.name.trim(), members: form.members }
        : {
            name: form.name.trim(),
            leader: form.leader,
            members: form.members,
          };
      if (editingTeam) {
        await apiPut(`${prefix}/teams/${editingTeam._id}`, teamData);
      } else {
        await apiPost(`${prefix}/teams`, teamData);
      }
      setEditingTeam(null);
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to save team");
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleEdit = (team) => {
    setEditingTeam(team);
    setError("");
    setForm({
      name: team.name,
      leader: team.leader?._id || "",
      members: team.members.map((m) => m._id),
    });
    setIsEmployeeDropdownOpen(false);
    setIsModalOpen(true);
  };

  const handleDeleteClick = (team) => setDeleteTarget(team);
  const confirmDelete = async () => {
    try {
      await apiDelete(`${prefix}/teams/${deleteTarget._id}`);
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to delete team");
    }
  };
  const cancelDelete = () => setDeleteTarget(null);

  const toggleMember = (id) => {
    setForm((prev) => ({
      ...prev,
      members: prev.members.includes(id)
        ? prev.members.filter((m) => m !== id)
        : [...prev.members, id],
    }));
  };

  return (
    <div className="min-h-screen bg-background text-primary animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-10">
        <div>
          <h2 className="text-4xl font-black text-primary tracking-tight mb-2">Team Management</h2>
          {!hideSubtitle && <p className="text-secondary font-medium opacity-80">Organize your workforce into high-performance units.</p>}
        </div>
        {!readOnly && (
          <button
            onClick={handleCreate}
            className="flex items-center gap-2 bg-primary hover:bg-secondary text-white px-6 py-3 rounded-2xl font-bold shadow-xl shadow-primary/20 transition-all duration-300 active:scale-95"
          >
            <Plus size={20} />
            Create Team
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-50 text-red-500 border border-red-200 p-4 rounded-2xl mb-6 font-bold flex items-center gap-2">
          <ShieldAlert size={20} />
          {error}
        </div>
      )}

      {/* Teams Table */}
      <div className="bg-white rounded-[2.5rem] shadow-xl shadow-primary/5 border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="p-20 text-center text-secondary font-bold animate-pulse">
            Retrieving team structures...
          </div>
        ) : teams.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] table-fixed text-left border-collapse">
              <colgroup>
                <col style={{ width: "26%" }} />
                <col style={{ width: "24%" }} />
                <col style={{ width: "28%" }} />
                <col style={{ width: "22%" }} />
              </colgroup>
              <thead>
                <tr className="bg-gray-50/50 border-b border-gray-200">
                  <th className="px-4 py-3.5 font-bold text-secondary uppercase tracking-widest text-xs">Team Name</th>
                  <th className="px-4 py-3.5 font-bold text-secondary uppercase tracking-widest text-xs">Team Lead</th>
                  <th className="px-4 py-3.5 font-bold text-secondary uppercase tracking-widest text-xs hidden md:table-cell">Members</th>
                  <th className="px-4 py-3.5 font-bold text-secondary uppercase tracking-widest text-xs">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {teams.map((team, i) => (
                  <tr key={team._id || i} className="hover:bg-primary/5 transition-colors group">
                    <td className="px-4 py-4 align-middle">
                      <div className="flex items-center gap-2 text-base font-semibold leading-tight text-primary">
                        <Users size={17} className="shrink-0 text-primary/40" />
                        {team.name}
                      </div>
                    </td>
                    <td className="px-4 py-4 align-middle">
                      <div className="flex items-center gap-2 text-sm font-medium text-secondary">
                        <UserCheck size={15} className="shrink-0 text-primary" />
                        {team.leader?.name || "-"}
                      </div>
                    </td>
                    <td className="hidden max-w-xs px-4 py-4 align-middle md:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {team.members.map((m, idx) => (
                          <span key={idx} className="rounded-lg bg-gray-50 px-2 py-0.5 text-xs font-medium text-secondary">
                            {m.name}
                          </span>
                        ))}
                        {team.members.length === 0 && <span className="text-secondary opacity-40 italic">No members</span>}
                      </div>
                    </td>
                    <td className="px-4 py-4 align-middle">
                      <div className="flex flex-wrap items-center justify-start gap-2">
                        {!isLeader && (
                          <button
                            onClick={() => openTeamProjectLogs(team)}
                            className="px-3 py-1.5 bg-blue-50 text-blue-600 font-bold rounded-xl text-xs flex items-center gap-1 hover:bg-blue-600 hover:text-white transition-all shadow-sm"
                          >
                            <CheckCircle2 size={13} /> Project Logs
                          </button>
                        )}
                        {!readOnly && (
                          <>
                            <button onClick={() => handleEdit(team)} className="p-2 bg-primary/10 text-primary rounded-xl hover:bg-primary hover:text-white transition-all">
                              <Edit2 size={18} />
                            </button>
                            <button onClick={() => handleDeleteClick(team)} className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all">
                              <Trash2 size={18} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-20 text-center text-secondary font-medium">No teams defined yet.</div>
        )}
      </div>

      {/* Modal */}
      <AnimatePresence>
        {!readOnly && isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/20 p-4 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-xl sm:p-7"
            >
              <div className="mb-6 flex items-center gap-3 border-b border-gray-100 pb-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Users size={20} />
                </div>
                <div>
                  <h3 className="text-xl font-black tracking-tight text-primary sm:text-2xl">
                    {editingTeam ? "Refine Team Structure" : isLeader ? "Create Team" : "Assemble New Team"}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-secondary">
                    Add a team name and select its employees.
                  </p>
                </div>
              </div>
              {error && (
                <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-600">
                  {error}
                </div>
              )}
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-secondary">Team Designation</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Frontend Development"
                    className="h-12 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 text-sm font-semibold text-primary outline-none transition-all placeholder:text-secondary/50 focus:border-primary focus:ring-4 focus:ring-primary/10"
                  />
                </div>

                {isLeader ? (
                  <>
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-secondary">Employee Name</label>
                      <div ref={employeeDropdownRef} className="relative">
                        <button
                          type="button"
                          aria-expanded={isEmployeeDropdownOpen}
                          aria-haspopup="listbox"
                          onClick={() => setIsEmployeeDropdownOpen((open) => !open)}
                          className="flex h-12 w-full items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-4 text-sm font-semibold text-primary outline-none transition-all focus:border-primary focus:ring-4 focus:ring-primary/10"
                        >
                          <span>{form.members.length ? `${form.members.length} employees selected` : "Select employees"}</span>
                          <ChevronDown size={16} className={`text-secondary transition-transform ${isEmployeeDropdownOpen ? "rotate-180" : ""}`} />
                        </button>
                        {isEmployeeDropdownOpen && (
                          <div
                            role="listbox"
                            aria-multiselectable="true"
                            className="mt-2 max-h-60 overflow-y-auto rounded-xl border border-gray-200 bg-white p-2 shadow-sm"
                          >
                          {employees.length > 0 ? employees.map((employee) => (
                            <label
                              key={employee._id}
                              className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-primary/5"
                            >
                              <input
                                type="checkbox"
                                checked={form.members.includes(employee._id)}
                                onChange={() => toggleMember(employee._id)}
                                className="h-4 w-4 shrink-0 accent-primary"
                              />
                              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-primary">{employee.name}</span>
                              <span className="max-w-[45%] truncate text-right text-xs font-medium text-secondary">
                                {employee.position || "Position not set"}
                              </span>
                            </label>
                          )) : (
                            <p className="p-3 text-sm font-medium text-secondary/60">No eligible employees available.</p>
                          )}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-primary/70 uppercase tracking-widest ml-1">Assigned Team Lead</label>
                      <AdminSelect
                        value={form.leader}
                        onChange={(e) => setForm({ ...form, leader: e.target.value })}
                        className="w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl text-primary font-medium focus:ring-4 focus:ring-primary/10 focus:border-primary outline-none transition-all"
                      >
                        <option value="">Select an Authority</option>
                        {leaders.filter((leader) => ["team_lead", "tech_lead", "leader"].includes(leader.role) || leader._id === form.leader).map((leader) => (
                          <option key={leader._id} value={leader._id}>
                            {leader.name}{leader.position ? ` — ${leader.position}` : ""}
                          </option>
                        ))}
                      </AdminSelect>
                    </div>

                    <div className="space-y-3">
                      <label className="block text-xs font-bold text-primary/70 uppercase tracking-widest ml-1">Personnel Allocation</label>
                      <div className="bg-gray-50 border border-gray-200 rounded-[1.5rem] p-4 max-h-60 overflow-y-auto no-scrollbar">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {employees.map((employee) => (
                            <button
                              key={employee._id}
                              type="button"
                              onClick={() => toggleMember(employee._id)}
                              className={`flex items-center gap-3 p-3 rounded-xl transition-all border ${
                                form.members.includes(employee._id)
                                  ? "bg-primary text-white border-primary shadow-lg shadow-primary/10"
                                  : "bg-white text-secondary border-gray-200 hover:border-primary/30"
                              }`}
                            >
                              <div className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                                form.members.includes(employee._id) ? "border-white bg-white/20" : "border-gray-300"
                              }`}>
                                {form.members.includes(employee._id) && <CheckCircle2 size={12} className="text-white" />}
                              </div>
                              <span className="text-sm font-bold truncate">{employee.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}

                <div className="flex flex-col-reverse gap-3 border-t border-gray-100 pt-5 sm:flex-row sm:justify-end">
                  <button
                    onClick={() => {
                      setIsEmployeeDropdownOpen(false);
                      setIsModalOpen(false);
                    }}
                    disabled={isSaving}
                    className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-semibold text-secondary transition hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSaving ? "Saving..." : editingTeam ? "Update Team" : isLeader ? "Create Team" : "Deploy Team"}
                  </button>
                </div>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {!readOnly && deleteTarget && (
          <div className="fixed inset-0 bg-primary/20 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <Motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="bg-white p-8 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-gray-200 text-center"
            >
              <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-6">
                <Trash2 size={32} />
              </div>
              <h3 className="text-2xl font-black mb-3 text-primary tracking-tight">Disband Team?</h3>
              <p className="text-secondary font-medium mb-8">Are you certain you want to delete <span className="text-primary font-black">{deleteTarget.name}</span>? This action will remove the team designation.</p>
              <div className="flex gap-4">
                <button onClick={cancelDelete} className="flex-1 px-6 py-4 font-bold text-secondary border border-gray-200 rounded-2xl hover:bg-gray-50 transition-all">Cancel</button>
                <button onClick={confirmDelete} className="flex-1 bg-red-500 hover:bg-red-500 text-white px-6 py-4 rounded-2xl font-bold shadow-xl shadow-red-500/20 transition-all">Disband</button>
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      <ProjectLogsModal
        isOpen={!!selectedProject}
        onClose={() => setSelectedProject(null)}
        project={selectedProject}
      />
    </div>
  );
};

export default TeamsPage;
