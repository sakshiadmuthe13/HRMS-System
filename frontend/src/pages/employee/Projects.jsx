import { motion as Motion } from "framer-motion";
import React, { useState, useEffect } from "react";
import { FolderKanban, ArrowRight, Layers, CheckCircle2, Clock3, ListTodo } from "lucide-react";

import EmployeeProjectActivityModal from "../../components/EmployeeProjectActivityModal";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";

const fetchJson = async (path, opts = {}) => {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");
  const headers = { ...(opts.headers || {}) };
  if (token && !headers.Authorization && !headers.authorization) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...opts,
    headers,
  });
  if (!res.ok) {
    let text = await res.text();
    try { text = JSON.parse(text); } catch { text = String(text); }
    throw new Error(text?.message || res.statusText || "API error");
  }
  const t = await res.text();
  return t ? JSON.parse(t) : null;
};

const getInitials = (name) => {
  if (!name) return "EM";
  const parts = name.trim().split(" ");
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
};

const getProjectProgress = (project) => {
  const progress = Number(project.completion);
  return Number.isFinite(progress) ? Math.min(100, Math.max(0, progress)) : 0;
};

const getProjectStatus = (project, progress) => {
  if (project.status === "Completed" || progress >= 100) {
    return { label: "Completed", className: "bg-emerald-50 text-emerald-700 ring-emerald-600/15", icon: CheckCircle2 };
  }
  if (project.status === "In Progress") {
    return { label: "In Progress", className: "bg-sky-50 text-sky-700 ring-sky-600/15", icon: Clock3 };
  }
  return { label: "Pending", className: "bg-amber-50 text-amber-700 ring-amber-600/15", icon: ListTodo };
};

const Projects = () => {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);

  useEffect(() => {
    const fetchMyProjects = async () => {
      try {
        const data = await fetchJson("/employee/projects");
        setProjects(data || []);
      } catch (err) { console.error(err); }
      finally { setLoading(false); }
    };
    fetchMyProjects();
  }, []);

  if (loading) return (
    <div className="flex justify-center items-center h-64">
      <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary/10 border-t-primary"></div>
    </div>
  );

  return (
    <div className="animate-fadeIn max-w-7xl mx-auto space-y-12 pb-20">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center text-primary shrink-0">
            <FolderKanban size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black text-primary tracking-tight">My Projects</h2>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {projects.length > 0 ? projects.map((p, i) => {
          const progress = getProjectProgress(p);
          const status = getProjectStatus(p, progress);
          const StatusIcon = status.icon;
          const completedTasks = Math.max(0, Number(p.completedTasks) || 0);
          const totalTasks = Math.max(0, Number(p.totalTasks) || 0);
          const members = Array.isArray(p.members) ? p.members : [];

          return (
          <Motion.article
            key={p._id || `${p.name}-${i}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(i * 0.06, 0.3) }}
            className="group flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg sm:p-6"
          >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                        <Layers size={21} />
                      </div>
                      <h3 className="min-w-0 truncate text-lg font-bold tracking-tight text-gray-900" title={p.name}>
                        {p.name}
                      </h3>
                    </div>
                    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${status.className}`}>
                      <StatusIcon size={13} aria-hidden="true" />
                      {status.label}
                    </span>
                  </div>

                  <p className="mt-4 min-h-10 text-sm leading-5 text-gray-600 line-clamp-2">
                    {p.description || "No project description provided."}
                  </p>

                  <div className="mt-5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-gray-600">Development progress</span>
                      <span className="text-sm font-bold tabular-nums text-primary">{progress}%</span>
                    </div>
                    <div
                      className="h-2.5 overflow-hidden rounded-full bg-gray-100"
                      role="progressbar"
                      aria-label={`${p.name} development progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={progress}
                    >
                      <Motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${progress}%` }}
                        transition={{ duration: 0.7, delay: Math.min(i * 0.06, 0.3) }}
                        className="h-full rounded-full bg-gradient-to-r from-primary to-secondary"
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-gray-50 px-3 py-2.5">
                      <span className="text-xs font-medium text-gray-600">Tasks completed</span>
                      <span className="text-xs font-bold tabular-nums text-gray-900">
                        {completedTasks} / {totalTasks}
                      </span>
                    </div>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
                    <div className="min-w-0">
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-gray-500">Team members</p>
                      {members.length ? (
                        <div className="flex items-center pl-1">
                          {members.slice(0, 5).map((member, idx) => (
                            <div
                              key={member._id || idx}
                              title={`${member.name || "Team member"}${member.position ? ` · ${member.position}` : ""}`}
                              className={`-ml-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold text-white shadow-sm ${idx % 3 === 0 ? "bg-primary" : idx % 3 === 1 ? "bg-secondary" : "bg-slate-600"}`}
                            >
                              {getInitials(member.name)}
                            </div>
                          ))}
                          {members.length > 5 && (
                            <div className="-ml-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-gray-100 text-[10px] font-bold text-gray-600">
                              +{members.length - 5}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-gray-500">No members assigned</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedProject(p)}
                      aria-label={`View project logs for ${p.name}`}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-primary/15 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:border-primary/30 hover:bg-primary/5 focus:outline-none focus:ring-2 focus:ring-primary/30"
                    >
                      Project Logs <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  </div>
          </Motion.article>
          );
        }) : (
          <div className="col-span-full py-20 bg-gray-50/50 rounded-[3rem] border border-dashed border-gray-200 flex flex-col items-center justify-center text-center">
            <div className="p-6 bg-white rounded-full shadow-xl mb-4 text-secondary/20"><FolderKanban size={48} /></div>
            <h4 className="text-xl font-black text-primary tracking-tight">No Active Assignments</h4>
            <p className="text-xs font-bold text-secondary/50 uppercase tracking-widest mt-2">Check back later for new task allocations</p>
          </div>
        )}
      </div>

      <EmployeeProjectActivityModal
        isOpen={!!selectedProject}
        onClose={() => setSelectedProject(null)}
        project={selectedProject}
      />
    </div>
  );
};

export default Projects;
