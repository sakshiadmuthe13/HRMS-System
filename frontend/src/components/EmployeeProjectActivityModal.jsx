import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion as Motion } from "framer-motion";
import { CalendarDays, Clock3, FileText, X } from "lucide-react";
import ProfileAvatar from "./ProfileAvatar";
import AdminSelect, { AdminModuleScope } from "./AdminSelect";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000/api";
const WORK_LOG_STATUSES = ["In Progress", "Completed", "On Hold", "Error"];

const fetchJson = async (path, signal) => {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers,
    signal,
  });
  if (!response.ok) {
    let responseBody = await response.text();
    try {
      responseBody = JSON.parse(responseBody);
    } catch {
      responseBody = String(responseBody);
    }
    throw new Error(responseBody?.message || response.statusText || "Failed to fetch project activity");
  }
  const responseText = await response.text();
  return responseText ? JSON.parse(responseText) : null;
};

const getEntryTimestamp = (entry) => {
  const createdAt = entry.createdAt ? new Date(entry.createdAt).getTime() : Number.NaN;
  if (Number.isFinite(createdAt)) return createdAt;
  const startTime = String(entry.timeSlot || "").split("-")[0].trim();
  const fallback = new Date(`${entry.date || ""} ${startTime}`).getTime();
  return Number.isFinite(fallback) ? fallback : 0;
};

const formatEntryDateTime = (entry) => {
  const timestamp = getEntryTimestamp(entry);
  return timestamp
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(timestamp)
    : `${entry.date || "Date not recorded"}${entry.timeSlot ? ` · ${entry.timeSlot}` : ""}`;
};

const statusClassName = (status) => {
  if (status === "Completed") return "bg-emerald-50 text-emerald-700";
  if (status === "In Progress") return "bg-sky-50 text-sky-700";
  if (status === "Error") return "bg-rose-50 text-rose-700";
  if (status === "On Hold") return "bg-amber-50 text-amber-700";
  return "bg-gray-100 text-gray-600";
};

export default function EmployeeProjectActivityModal({ isOpen, onClose, project }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activityStatus, setActivityStatus] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const projectId = project?._id || project?.id || project?.projectId || "";

  useEffect(() => {
    if (!isOpen) return undefined;
    if (!projectId) {
      setError("Project ID is unavailable, so its activity logs cannot be loaded.");
      return undefined;
    }

    const controller = new AbortController();
    setLogs([]);
    setError("");
    setLoading(true);
    setActivityStatus("all");
    setFromDate("");
    setToDate("");

    fetchJson(`/employee/work-logs?projectId=${encodeURIComponent(projectId)}&date=all`, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setLogs(Array.isArray(response) ? response : []);
      })
      .catch((fetchError) => {
        if (fetchError.name !== "AbortError") {
          console.error("Failed to load employee project activity:", fetchError);
          setError(fetchError.message || "Failed to load project activity.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [isOpen, projectId]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const projectEntries = useMemo(() => {
    return logs.flatMap((userLog) =>
      (userLog.entries || []).map((entry) => ({
        ...entry,
        date: userLog.date,
        user: userLog.user,
      }))
    ).sort((first, second) => getEntryTimestamp(second) - getEntryTimestamp(first));
  }, [logs]);

  const filteredEntries = projectEntries.filter((entry) => {
    if (activityStatus !== "all" && entry.status !== activityStatus) return false;
    if (fromDate && entry.date < fromDate) return false;
    if (toDate && entry.date > toDate) return false;
    return true;
  });

  if (!isOpen || !project) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-3 backdrop-blur-sm sm:p-6">
        <Motion.button
          type="button"
          aria-label="Close project activity logs"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 h-full w-full cursor-default"
        />
        <Motion.section
          role="dialog"
          aria-modal="true"
          aria-labelledby="employee-project-activity-title"
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl"
        >
          <header className="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 sm:px-7 sm:py-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <FileText size={21} />
              </div>
              <div className="min-w-0">
                <h2 id="employee-project-activity-title" className="truncate text-lg font-bold text-gray-900 sm:text-xl">
                  {project.name || project.title || "Project activity"}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                  <span>Project status</span>
                  <span className="rounded-full bg-primary/10 px-2.5 py-1 font-semibold text-primary">
                    {project.status || "Not set"}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <X size={20} />
            </button>
          </header>

          <div className="overflow-y-auto px-5 py-5 sm:px-7">
            <div className="mb-5 grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-4 sm:grid-cols-3">
              <AdminModuleScope>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-gray-600">Work-log status</span>
                  <AdminSelect
                    value={activityStatus}
                    onChange={(event) => setActivityStatus(event.target.value)}
                    aria-label="Filter by work-log status"
                    className="w-full"
                  >
                    <option value="all">All statuses</option>
                    {WORK_LOG_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                  </AdminSelect>
                </label>
              </AdminModuleScope>

              <label className="space-y-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                  <CalendarDays size={14} /> From date
                </span>
                <input
                  type="date"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(event) => setFromDate(event.target.value)}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>

              <label className="space-y-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                  <CalendarDays size={14} /> To date
                </span>
                <input
                  type="date"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(event) => setToDate(event.target.value)}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
            </div>

            <div className="mb-3 flex items-center justify-between text-xs text-gray-500">
              <span>Showing saved work-log activity</span>
              <span className="font-semibold text-primary">{filteredEntries.length} {filteredEntries.length === 1 ? "entry" : "entries"}</span>
            </div>

            {loading ? (
              <div role="status" className="rounded-xl border border-gray-100 py-16 text-center text-sm font-medium text-gray-500">
                Loading project activity…
              </div>
            ) : error ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-10 text-center text-sm font-medium text-rose-700">
                {error}
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50/60 px-4 py-12 text-center">
                <FileText size={32} className="mx-auto mb-3 text-gray-400" aria-hidden="true" />
                <h3 className="text-sm font-bold text-gray-800">
                  {projectEntries.length ? "No entries match these filters" : "No work-log activity yet"}
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  {projectEntries.length
                    ? "Adjust the date or status filters to see other saved entries."
                    : "No employee work-log entries have been recorded for this project."}
                </p>
              </div>
            ) : (
              <ol className="space-y-3">
                {filteredEntries.map((entry, index) => (
                  <li
                    key={entry._id || `${entry.date}-${entry.createdAt || index}`}
                    className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex items-center gap-3">
                        <ProfileAvatar user={entry.user} className="h-10 w-10 text-xs" />
                        <div>
                          <p className="text-sm font-semibold text-gray-900">{entry.user?.name || "Employee"}</p>
                          <p className="text-xs text-gray-500">Updated by</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-gray-50 px-2.5 py-1.5 font-medium text-gray-600">
                          <Clock3 size={13} aria-hidden="true" />
                          {formatEntryDateTime(entry)}
                        </span>
                        {entry.timeSlot && (
                          <span className="rounded-lg bg-gray-50 px-2.5 py-1.5 font-medium text-gray-600">
                            Work slot: {entry.timeSlot}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                        Work log
                      </span>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClassName(entry.status)}`}>
                        Work-log status: {entry.status || "Not recorded"}
                      </span>
                    </div>

                    <div className="mt-3 rounded-lg bg-gray-50 px-3.5 py-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Task name</p>
                      <p className="mt-1 text-sm font-semibold text-gray-800">
                        {entry.task?.description || "No task linked"}
                      </p>
                    </div>

                    <div className="mt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Activity description</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-gray-700">
                        {entry.activity || "No description recorded"}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </Motion.section>
      </div>
    </AnimatePresence>
  );
}
