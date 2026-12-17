import React, { useState, useEffect } from "react";
import { motion as Motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, Layout, Clock, AlertCircle, Send, History, Filter, ClipboardCheck, Paperclip, Plus } from "lucide-react";
import AdminSelect from "../../components/AdminSelect";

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

const apiGet = (p) => fetchJson(p);
const getTaskAttachments = (task) =>
  Array.isArray(task?.attachments) && task.attachments.length
    ? task.attachments
    : task?.attachmentUrl
      ? [{ url: task.attachmentUrl, name: task.attachmentName || "View Attachment" }]
      : [];

export default function AssignTaskPage() {
  const [projects, setProjects] = useState([]);
  const [teammates, setTeammates] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);

  const [form, setForm] = useState({ project: "", assignedTo: "", description: "", deadline: "", files: [] });

  useEffect(() => { fetchProjects(); fetchMyTasks(); }, []);

  const fetchProjects = async () => { try { setProjects(await apiGet("/leader/projects") || []); } catch (e) { console.error(e); } };
  const fetchTeammates = async (projectId) => {
    setTeammates([]);
    setForm(f => ({ ...f, assignedTo: "" }));
    if (!projectId) return;

    try {
      const res = await apiGet(`/leader/team-members?projectId=${encodeURIComponent(projectId)}`);
      setTeammates(Array.isArray(res) ? res : []);
    } catch (e) {
      console.error("Failed to fetch project teammates:", e);
      setTeammates([]);
    }
  };
  const fetchMyTasks = async () => { try { setTasks(await apiGet("/leader/my-assigned-tasks") || []); } catch (e) { console.error(e); } };

  const assignTask = async () => {
    if (!form.assignedTo || !form.description.trim()) {
      setSuccessMessage("Please select an employee and enter task description.");
      return;
    }
    try {
      setLoading(true);
      const formData = new FormData();
      formData.append("projectId", form.project);
      formData.append("assignedTo", form.assignedTo);
      formData.append("description", form.description);
      if (form.deadline) {
        formData.append("deadline", new Date(form.deadline).toISOString());
      }
      form.files.forEach((file) => formData.append("files", file));

      const token = localStorage.getItem("token") || sessionStorage.getItem("token");
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch(`${API_BASE}/leader/assign-task`, {
        method: "POST",
        body: formData,
        headers,
        credentials: "include",
      });
      if (!res.ok) {
        let text = await res.text();
        try { text = JSON.parse(text); } catch { text = String(text); }
        throw new Error(text?.message || res.statusText || "API error");
      }

      setForm({ project: "", assignedTo: "", description: "", deadline: "", files: [] });
      await fetchMyTasks();
      setIsTaskFormOpen(false);
      setSuccessMessage("Task assigned successfully.");
    } catch (e) { setSuccessMessage(e.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="animate-fadeIn mx-auto max-w-7xl space-y-6 pb-10">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center text-primary shrink-0">
            <ClipboardCheck size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black text-primary tracking-tight">Assign Tasks</h2>
          </div>
        </div>
        <div className="p-3 bg-primary/10 rounded-2xl text-primary"><Send size={24} /></div>
      </div>

      {/* Task Dispatcher Form */}
      {isTaskFormOpen && <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center gap-3 border-b border-gray-100 pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Layout size={20} /></div>
          <div>
            <h3 className="text-lg font-black tracking-tight text-primary">New Task</h3>
            <p className="text-xs font-medium text-secondary">Create and assign a task to your team member.</p>
          </div>
          <button
            type="button"
            onClick={() => setIsTaskFormOpen(false)}
            className="ml-auto rounded-xl border border-gray-200 px-4 py-2 text-xs font-bold text-secondary transition hover:border-primary/30 hover:text-primary"
          >
            Cancel
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-secondary">Project</label>
            <AdminSelect
              value={form.project}
              onChange={e => {
                const projectId = e.target.value;
                setForm(f => ({ ...f, project: projectId, assignedTo: "" }));
                fetchTeammates(projectId);
              }}
              className="h-12 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 text-sm font-semibold text-primary outline-none transition-all focus:border-primary focus:ring-4 focus:ring-primary/10"
            >
              <option value="">Select Project</option>
              {projects.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
            </AdminSelect>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-secondary">Assignee</label>
            <AdminSelect
              value={form.assignedTo}
              onChange={e => setForm(f => ({ ...f, assignedTo: e.target.value }))}
              className="h-12 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 text-sm font-semibold text-primary outline-none transition-all focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!form.project || teammates.length === 0}
            >
              <option value="">{form.project ? (teammates.length ? "Select Teammate" : "No teammates found") : "Select project first"}</option>
              {teammates.map(t => (
                <option key={t._id} value={t._id} disabled={t.isOnHoliday} className={t.isOnHoliday ? "text-red-400 font-normal" : ""}>
                  {t.name} {t.isOnHoliday ? " (On Holiday / Leave)" : ""}
                </option>
              ))}
            </AdminSelect>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-secondary">Task Deadline</label>
            <input
              type="datetime-local"
              value={form.deadline}
              onChange={e => setForm(f => ({ ...f, deadline: e.target.value }))}
              className="h-12 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 text-sm font-semibold text-primary outline-none transition-all focus:border-primary focus:ring-4 focus:ring-primary/10"
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-secondary">Task Description</label>
            <textarea
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              className="min-h-[112px] w-full resize-y rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm font-semibold text-primary outline-none transition-all placeholder:text-secondary/50 focus:border-primary focus:ring-4 focus:ring-primary/10"
              placeholder="Detailed instructions..."
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-secondary">Attachment</label>
            <label className="flex h-12 w-full cursor-pointer items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 text-sm font-semibold text-primary transition-all hover:border-primary/30 hover:bg-primary/5">
              <Paperclip size={16} />
              <span className="truncate text-xs">{form.files.length ? `${form.files.length} file${form.files.length === 1 ? "" : "s"} selected` : "Upload Files (Optional)"}</span>
              <input
                type="file"
                multiple
                onChange={(event) => {
                  const selectedFiles = Array.from(event.target.files || []);
                  if (form.files.length + selectedFiles.length > 5) {
                    setSuccessMessage("You can attach up to 5 files.");
                  }
                  const availableSlots = Math.max(0, 5 - form.files.length);
                  setForm((current) => ({ ...current, files: [...current.files, ...selectedFiles.slice(0, availableSlots)] }));
                  event.target.value = "";
                }}
                className="hidden"
              />
            </label>
            {form.files.length > 0 && (
              <ul className="space-y-1 pt-1">
                {form.files.map((file, index) => (
                  <li key={`${file.name}-${file.size}-${index}`} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2 py-1.5 text-xs text-secondary">
                    <span className="min-w-0 truncate" title={file.name}>{file.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      onClick={() => setForm((current) => ({ ...current, files: current.files.filter((_, fileIndex) => fileIndex !== index) }))}
                      className="shrink-0 font-bold text-red-500 hover:text-red-700"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-end md:col-start-3">
            <button onClick={assignTask} disabled={loading} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60">
              {loading ? "Processing..." : <><Send size={16} /> Assign Task</>}
            </button>
          </div>
        </div>
      </div>}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setIsTaskFormOpen((open) => !open)}
          aria-expanded={isTaskFormOpen}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-secondary"
        >
          <Plus size={16} /> Create Task
        </button>
      </div>

      {/* Operational Ledger */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-gray-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><History size={20} /></div>
            <div>
              <h3 className="text-lg font-black tracking-tight text-primary">Assigned Tasks Log</h3>
              <p className="text-xs font-medium text-secondary">{tasks.length} task{tasks.length === 1 ? "" : "s"} assigned</p>
            </div>
          </div>
          <div className="flex w-fit items-center gap-2 rounded-full border border-gray-100 bg-gray-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-secondary">
            <Filter size={12} /> Filtered Views
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead>
              <tr className="bg-gray-50">
                <th className="px-5 py-3 text-[10px] font-bold uppercase tracking-wider text-secondary">Project & Assignee</th>
                <th className="px-5 py-3 text-[10px] font-bold uppercase tracking-wider text-secondary">Timeline</th>
                <th className="px-5 py-3 text-center text-[10px] font-bold uppercase tracking-wider text-secondary">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {tasks.length === 0 ? (
                <tr><td colSpan="3" className="px-5 py-14 text-center text-sm font-medium text-secondary">No tasks assigned yet</td></tr>
              ) : (
                tasks.map((t, i) => (
                  <Motion.tr key={t._id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="transition-colors hover:bg-primary/[0.03]">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold uppercase text-primary">{t.assignedTo?.name?.charAt(0) || "?"}</div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-primary">{t.assignedTo?.name || "Unknown"}</p>
                          <p className="max-w-[260px] truncate text-xs font-medium text-secondary">{t.description}</p>
                          {t.project?.name && (
                            <p className="mt-0.5 text-[11px] font-medium text-secondary">Project: {t.project.name}</p>
                          )}
                          {getTaskAttachments(t).length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {getTaskAttachments(t).map((attachment, index) => (
                                <div key={`${attachment.url}-${index}`} className="flex max-w-max items-center gap-1.5 rounded-lg border border-gray-100 bg-gray-50 px-2 py-1">
                                  <Paperclip size={11} className="text-primary" />
                                  <a href={attachment.url} target="_blank" rel="noreferrer" className="max-w-[180px] truncate text-[10px] font-bold text-primary hover:underline">
                                    {attachment.name || "View Attachment"}
                                  </a>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-medium text-secondary">
                          <Clock size={13} className="text-primary" />
                          <span>Started: {t.assignedAt ? new Date(t.assignedAt).toLocaleDateString() : 'N/A'}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-medium text-secondary">
                          <AlertCircle size={13} className="text-red-500" />
                          <span>Deadline: {t.deadline ? new Date(t.deadline).toLocaleDateString() : 'Continuous'}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-center">
                      <span className={`inline-flex rounded-full border px-3 py-1 text-[10px] font-bold ${
                        t.status === "Completed" ? "bg-green-50 text-green-600 border-green-200" :
                        t.status === "In Progress" ? "bg-amber-50 text-amber-600 border-amber-200" :
                        "bg-red-50 text-red-500 border-red-200"
                      }`}>{t.status || "Pending"}</span>
                    </td>
                  </Motion.tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Success Notification Modal */}
      <AnimatePresence>
        {successMessage && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <Motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSuccessMessage("")} className="absolute inset-0 bg-primary/20 backdrop-blur-sm" />
            <Motion.div initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0, y: 20 }} className="relative bg-white p-12 rounded-[3.5rem] shadow-2xl border border-gray-200 max-w-md w-full text-center space-y-8">
              <div className="flex justify-center">
                <div className="p-6 bg-green-50 text-green-600 rounded-[2rem]">
                  <CheckCircle2 size={48} />
                </div>
              </div>
              <div>
                <h3 className="text-2xl font-black text-primary uppercase tracking-tight mb-2">Notification</h3>
                <p className="text-sm font-bold text-secondary/60 leading-relaxed">{successMessage}</p>
              </div>
              <button onClick={() => setSuccessMessage("")} className="w-full py-4 bg-primary text-white font-black rounded-2xl shadow-xl shadow-primary/20 transition-all uppercase tracking-widest text-[10px]">Acknowledge</button>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
