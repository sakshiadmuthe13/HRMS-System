import React, { useState, useEffect, useCallback } from "react";
import { motion as Motion, AnimatePresence } from "framer-motion";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, subMonths, addMonths, getDay } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import { toast } from "react-toastify";
import { ChevronLeft, ChevronRight, CheckCircle, Gift, Award, Heart, LogIn, LogOut, Calendar as CalendarIcon, Eye, X, Coffee, AlertTriangle } from "lucide-react";
import ProfileAvatar from "../../components/ProfileAvatar";
import AdminSelect from "../../components/AdminSelect";
import { hrSystemRoleLabel } from "../../utils/hrSystemRoleLabel";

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
const apiPost = (p, body) => fetchJson(p, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });

const CelebrationCard = ({ title, items, loading, emptyMessage, icon: _Icon, iconColor }) => (
  <Motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    className="flex-1 rounded-2xl border border-border bg-surface p-4 shadow-sm transition-shadow hover:shadow-md"
  >
    {/* Card header */}
    <div className="flex items-center gap-2.5">
      {React.createElement(_Icon, { size: 18, className: iconColor })}
      <h3 className="text-xs font-bold uppercase tracking-wider text-text">{title}</h3>
    </div>
    {/* Card body */}
    {loading ? (
      <div className="animate-pulse space-y-2">
        <div className="h-4 w-3/4 rounded bg-background" />
        <div className="h-3 w-1/2 rounded bg-background" />
      </div>
    ) : items.length === 0 ? (
      <div className="rounded-xl border border-dashed border-border px-4 py-3 text-center">
        <p className="text-[10px] font-semibold text-text-secondary">{emptyMessage}</p>
      </div>
    ) : (
      <ul className="space-y-2">
        {items.map((item, i) => (
          <Motion.li
            key={item.id || i}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.08 }}
            className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-background"
          >
            <ProfileAvatar user={item} className="w-8 h-8 text-[10px]" />
            <div className="min-w-0">
              <span className="block truncate text-xs font-semibold text-text">{item.name}</span>
              <span className="block truncate text-[10px] font-medium uppercase tracking-tight text-text-secondary">{hrSystemRoleLabel(item)}</span>
            </div>
          </Motion.li>
        ))}
      </ul>
    )}
  </Motion.div>
);

const HRAttendancePage = () => {
  const [loading, setLoading] = useState(false);
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [confirmModal, setConfirmModal] = useState({ show: false, title: "", message: "", onConfirm: null });
  const [monthRecords, setMonthRecords] = useState({});
  const [holidayMap, setHolidayMap] = useState({});
  const [leaveMap, setLeaveMap] = useState({});
  const [canCheckIn, setCanCheckIn] = useState(true);
  const [canCheckOut, setCanCheckOut] = useState(false);
  const [isOnBreak, setIsOnBreak] = useState(false);
  const [celebrations, setCelebrations] = useState({ birthdays: [], workAnniversaries: [], marriageAnniversaries: [] });
  const [celebrationsLoading, setCelebrationsLoading] = useState(false);
  const [breakModal, setBreakModal] = useState({ show: false, date: "", breaks: [], total: 0 });

  const TZ = "Asia/Kolkata";
  const toISTDate = useCallback((d) => d ? toZonedTime(new Date(d), TZ) : null, []);
  const toISTDateKey = useCallback((d) => {
    const zoned = toISTDate(d);
    return zoned ? format(zoned, "yyyy-MM-dd") : null;
  }, [toISTDate]);
  const getTodayISTKey = useCallback(() => toISTDateKey(new Date()), [toISTDateKey]);

  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const currentYear = new Date().getFullYear();
  const selectableYears = Array.from({ length: 10 }, (_, i) => currentYear - i);

  const fetchTodayAttendance = useCallback(async () => {
    try {
      const dateStr = getTodayISTKey();
      const res = await apiGet(`/hr/attendance?date=${dateStr}`);
      const hasIn = !!res?.checkIn;
      const hasOut = !!res?.checkOut;
      setCanCheckIn(!hasIn);
      setCanCheckOut(hasIn && !hasOut);
      setIsOnBreak(!!res?.is_on_break);
    } catch (e) {
      console.error(e);
      setCanCheckIn(true);
      setCanCheckOut(false);
      setIsOnBreak(false);
    }
  }, [getTodayISTKey]);

  const fetchMonthAttendance = useCallback(async () => {
    const start = format(startOfMonth(calendarDate), "yyyy-MM-dd");
    const end = format(endOfMonth(calendarDate), "yyyy-MM-dd");
    try {
      const [attRes, holRes, leaveRes] = await Promise.all([
        apiGet(`/hr/attendance?start=${start}&end=${end}`),
        apiGet(`/hr/holidays?start=${start}&end=${end}`),
        apiGet(`/hr/leave/my`)
      ]);
      const attMap = {};
      Object.values(attRes || {}).forEach(rec => {
        const key = toISTDateKey(rec?.date ?? rec?.checkIn ?? rec?.checkOut);
        if (key) attMap[key] = rec;
      });
      setMonthRecords(attMap);

      const hMap = {};
      (holRes || []).forEach(h => { const k = toISTDateKey(h.date); if (k) hMap[k] = h; });
      setHolidayMap(hMap);

      const lMap = {};
      (leaveRes?.leaves || []).forEach(lv => {
        const cursor = new Date(lv.fromDate);
        const to = new Date(lv.toDate);
        cursor.setHours(0, 0, 0, 0);
        while (cursor <= to) { const k = toISTDateKey(new Date(cursor)); if (k) lMap[k] = lv; cursor.setDate(cursor.getDate() + 1); }
      });
      setLeaveMap(lMap);
    } catch (error) { console.error("Failed to load attendance calendar data:", error); }
  }, [calendarDate, toISTDateKey]);

  const fetchTodayCelebrations = useCallback(async () => {
    setCelebrationsLoading(true);
    try {
      const [data, leadershipUsers] = await Promise.all([
        apiGet(`/hr/celebrations/today`),
        apiGet(`/hr/leaders`).catch(() => []),
      ]);
      const leadershipById = new Map((leadershipUsers || []).map((user) => [String(user._id), user]));
      const withRolePositions = (people = []) => people.map((person) => {
        const leadershipUser = leadershipById.get(String(person.id));
        return leadershipUser ? { ...person, position: leadershipUser.position } : person;
      });
      setCelebrations(data ? {
        ...data,
        birthdays: withRolePositions(data.birthdays),
        workAnniversaries: withRolePositions(data.workAnniversaries),
        marriageAnniversaries: withRolePositions(data.marriageAnniversaries),
      } : { birthdays: [], workAnniversaries: [], marriageAnniversaries: [] });
    } catch (error) {
      console.error("Failed to load HR celebrations:", error);
      setCelebrations({ birthdays: [], workAnniversaries: [], marriageAnniversaries: [] });
    } finally { setCelebrationsLoading(false); }
  }, []);

  useEffect(() => {
    fetchTodayAttendance();
    fetchMonthAttendance();
    fetchTodayCelebrations();
  }, [calendarDate, fetchTodayAttendance, fetchMonthAttendance, fetchTodayCelebrations]);

  const checkTimingWarnings = (actionType) => {
    const todayKey = getTodayISTKey();
    const todayLeave = leaveMap[todayKey];
    const isApprovedHalfDay = todayLeave && todayLeave.status === "Approved" && todayLeave.halfDay;
    const halfDayType = isApprovedHalfDay ? todayLeave.halfDayType : null;

    const now = new Date();
    const nowIST = toZonedTime(now, TZ);
    const hours = nowIST.getHours();
    const minutes = nowIST.getMinutes();
    const totalMinutes = hours * 60 + minutes;

    if (actionType === "checkin") {
      if (halfDayType === "first_half") {
        const threshold = 14 * 60 + 30; // 2:30 PM
        if (totalMinutes > threshold) {
          return { isWarning: true, minutes: totalMinutes - threshold, message: `You are checking in late by ${totalMinutes - threshold} minutes. Salary deduction may apply.` };
        }
      } else { // second_half or normal
        const threshold = 10 * 60; // 10:00 AM
        if (totalMinutes > threshold) {
          return { isWarning: true, minutes: totalMinutes - threshold, message: `You are checking in late by ${totalMinutes - threshold} minutes. Salary deduction may apply.` };
        }
      }
    } else if (actionType === "checkout") {
      if (halfDayType === "second_half") {
        const threshold = 14 * 60; // 2:00 PM
        if (totalMinutes < threshold) {
          return { isWarning: true, minutes: threshold - totalMinutes, message: `You are checking out ${threshold - totalMinutes} minutes early. Salary deduction may apply.` };
        }
      } else { // first_half or normal
        const threshold = 18 * 60 + 30; // 6:30 PM
        if (totalMinutes < threshold) {
          return { isWarning: true, minutes: threshold - totalMinutes, message: `You are checking out ${threshold - totalMinutes} minutes early. Salary deduction may apply.` };
        }
      }
    }
    return { isWarning: false };
  };

  const executeCheckAction = async (type) => {
    setConfirmModal({ show: false, title: "", message: "", onConfirm: null });
    setLoading(true);
    try {
      await apiPost(`/hr/attendance/${type}`, {});
      toast.success(`Successfully ${type === 'checkin' ? 'checked in' : 'checked out'}!`);
      await fetchTodayAttendance();
      await fetchMonthAttendance();
    } catch (e) {
      toast.error(e.message);
    } finally { setLoading(false); }
  };

  const handleBreakAction = async () => {
    setLoading(true);
    const action = isOnBreak ? "end" : "start";
    try {
      const res = await apiPost(`/hr/attendance/break/${action}`, {});
      toast.success(isOnBreak ? "Break ended! Welcome back." : "Break started! Enjoy your break.");
      
      if (isOnBreak && res?.total_break_minutes > 60) {
        const exceeded = res.total_break_minutes - 60;
        setConfirmModal({
          show: true,
          title: "Break Time Exceeded",
          message: `Your break time exceeded by ${exceeded} minutes (Total break: ${res.total_break_minutes} mins). This will affect your salary calculation.`,
          onConfirm: () => setConfirmModal({ show: false, title: "", message: "", onConfirm: null })
        });
      }

      await fetchTodayAttendance();
      await fetchMonthAttendance();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckAction = async (type) => {
    const warning = checkTimingWarnings(type);
    if (warning.isWarning) {
      setConfirmModal({
        show: true,
        title: type === "checkin" ? "Late Check-In Alert" : "Early Check-Out Alert",
        message: warning.message,
        onConfirm: () => executeCheckAction(type)
      });
    } else {
      await executeCheckAction(type);
    }
  };

  const days = (() => {
    const zonedStart = toISTDate(startOfMonth(calendarDate));
    const firstWeekday = getDay(zonedStart);
    const monthDays = eachDayOfInterval({ start: zonedStart, end: toISTDate(endOfMonth(calendarDate)) }).map(d => toISTDateKey(d));
    const cells = Array(firstWeekday).fill(null).concat(monthDays);
    return cells;
  })();

  return (
    <div className="min-h-screen animate-fadeIn space-y-6 bg-background text-text">
      <div className="flex flex-col items-start justify-between gap-5 lg:flex-row lg:items-center">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <CalendarIcon size={28} />
          </div>
          <div>
            <h2 className="mb-2 text-4xl font-black leading-tight tracking-tight text-text">Attendance</h2>
            <div className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-text-secondary shadow-sm">
              <CalendarIcon size={16} className="text-primary" aria-hidden="true" />
              {format(new Date(), 'EEEE, do MMMM yyyy')}
            </div>
          </div>
        </div>

        <div className="flex w-full items-center gap-3 lg:w-auto">
          <AnimatePresence mode="wait">
            {canCheckIn ? (
              <Motion.button
                key="in"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                onClick={() => handleCheckAction('checkin')}
                disabled={loading}
                className="btn btn-primary h-12 w-full rounded-xl lg:w-40 disabled:opacity-50"
              >
                <LogIn size={18} /> Check In
              </Motion.button>
            ) : canCheckOut ? (
              <div className="flex gap-3 w-full lg:w-auto">
                <Motion.button
                  key="break"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  onClick={handleBreakAction}
                  disabled={loading}
                  className="btn btn-secondary h-12 w-full rounded-xl lg:w-40 disabled:opacity-50"
                >
                  <Coffee size={18} /> {isOnBreak ? "Resume Work" : "Take Break"}
                </Motion.button>
                <Motion.button
                  key="out"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  onClick={() => handleCheckAction('checkout')}
                  disabled={loading}
                  className="btn btn-primary h-12 w-full rounded-xl lg:w-40 disabled:opacity-50"
                >
                  <LogOut size={18} /> Check Out
                </Motion.button>
              </div>
            ) : (
              <div className="flex-1 rounded-xl border border-emerald-200 bg-surface px-6 py-3 font-bold text-text-secondary shadow-sm lg:flex-none">
                <span className="flex items-center justify-center gap-2">
                <CheckCircle size={22} className="text-green-500" /> SHIFT COMPLETE
                </span>
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="space-y-5">

        {/* Calendar + Legend */}
        <div className="space-y-4">

          {/* Calendar Card */}
          <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
            <div className="p-4 sm:p-5 md:p-6">
              {/* Month/Year controls */}
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AdminSelect
                    value={calendarDate.getMonth()}
                    onChange={(e) => setCalendarDate(new Date(calendarDate.setMonth(e.target.value)))}
                    className="cursor-pointer appearance-none rounded-xl border border-border bg-background px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-text outline-none transition-all focus:ring-2 focus:ring-primary/20"
                  >
                    {months.map((m, i) => <option key={m} value={i}>{m}</option>)}
                  </AdminSelect>
                  <AdminSelect
                    value={calendarDate.getFullYear()}
                    onChange={(e) => setCalendarDate(new Date(calendarDate.setFullYear(e.target.value)))}
                    className="cursor-pointer appearance-none rounded-xl border border-border bg-background px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-text outline-none transition-all focus:ring-2 focus:ring-primary/20"
                  >
                    {selectableYears.map(y => <option key={y} value={y}>{y}</option>)}
                  </AdminSelect>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setCalendarDate(subMonths(calendarDate, 1))} className="rounded-xl border border-border bg-background p-2.5 text-text-secondary transition-colors hover:bg-primary hover:text-white">
                    <ChevronLeft size={18} />
                  </button>
                  <button onClick={() => setCalendarDate(addMonths(calendarDate, 1))} className="rounded-xl border border-border bg-background p-2.5 text-text-secondary transition-colors hover:bg-primary hover:text-white">
                    <ChevronRight size={18} />
                  </button>
                </div>
              </div>

              {/* Calendar grid */}
              <div className="grid grid-cols-7 gap-2 sm:gap-3">
                {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map(d => (
                  <div key={d} className="pb-2 text-center text-[9px] font-bold tracking-wider text-text-secondary">{d}</div>
                ))}
                {days.map((cell, i) => {
                  if (!cell) return <div key={`empty-${i}`} className="aspect-square" />;
                  const rec = monthRecords[cell];
                  const isHoliday = holidayMap[cell];
                  const isLeave = leaveMap[cell];
                  const isToday = cell === getTodayISTKey();
                  const isPresent = !!rec?.checkIn && !!rec?.checkOut;

                  let cellClass = "border-transparent bg-background text-text";
                  if (isHoliday) cellClass = "border-red-200 bg-red-50 text-red-600";
                  else if (isPresent) cellClass = "border-emerald-200 bg-emerald-50 text-emerald-700";
                  else if (isLeave) cellClass = "border-cyan-200 bg-cyan-50 text-primary";
                  if (isToday) cellClass = "border-primary bg-primary/10 text-primary shadow-sm";

                  return (
                    <Motion.div
                      key={cell}
                      whileHover={{ y: -2, scale: 1.04 }}
                      className={`relative flex aspect-square cursor-default flex-col items-center justify-center rounded-xl border p-1 transition-colors sm:rounded-2xl sm:p-1.5 ${cellClass}`}
                    >
                      <span className="mb-0.5 text-xs font-bold leading-none sm:text-sm">{Number(cell.split("-")[2])}</span>
                      {rec?.checkIn && !isHoliday && !isLeave && (
                        <div className="flex flex-col items-center gap-0.5 mt-1">
                          <div className="rounded-full bg-white/70 px-1 py-0.5 text-[8px] font-semibold uppercase leading-none tracking-tight opacity-80 sm:text-[10px]">
                            {format(new Date(rec.checkIn), "h:mm a").toLowerCase()} - {rec.checkOut ? format(new Date(rec.checkOut), "h:mm a").toLowerCase() : "…"}
                          </div>
                          {rec.breaks && rec.breaks.length > 0 && (
                            <button
                              onClick={(e) => { e.stopPropagation(); setBreakModal({ show: true, date: cell, breaks: rec.breaks, total: rec.total_break_minutes || 0 }); }}
                              className="mt-0.5 flex items-center gap-0.5 rounded-full bg-amber-100 px-1 py-0.5 text-amber-700 transition-colors hover:bg-amber-200"
                              title="View break history"
                            >
                              <span className="text-[8px] font-bold sm:text-[10px]">Break:</span>
                              <Eye size={14} />
                            </button>
                          )}
                        </div>
                      )}
                      {isHoliday && <div className="w-full truncate px-0.5 text-center text-[7px] font-bold uppercase leading-none tracking-tight">Holiday</div>}
                      {isLeave && <div className="text-[7px] font-bold uppercase leading-none tracking-tight">Leave</div>}
                      {isToday && <div className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-primary" />}
                    </Motion.div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap justify-center gap-5 rounded-2xl border border-border bg-surface px-4 py-3 shadow-sm sm:gap-8">
            {[
              { label: "Holiday", color: "bg-red-500" },
              { label: "Present", color: "bg-green-500" },
              { label: "Leave", color: "bg-secondary" },
              { label: "Today", color: "bg-primary" },
            ].map(k => (
              <div key={k.label} className="flex items-center gap-2">
                <div className={`h-2.5 w-2.5 rounded-full ${k.color}`} />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary">{k.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Sidebar */}
        {/* <div className="lg:col-span-4 space-y-6">

          <div className="card-premium p-10 bg-white text-center flex flex-col justify-center items-center group relative overflow-hidden h-full min-h-[400px]">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-150 duration-700" />

            <div className="w-20 h-20 bg-primary/10 rounded-3xl flex items-center justify-center mb-8 shadow-inner">
              <CalendarIcon size={40} className="text-primary" />
            </div>

            <h3 className="text-2xl font-black text-primary mb-4 tracking-tight">Attendance Protocol</h3>
            <p className="text-base text-secondary/80 font-medium leading-relaxed px-4">
              Precision in attendance tracking ensures smooth payroll and resource management.
              Please record your entries and exits promptly.
            </p>

            <div className="mt-10 p-5 bg-gray-50 rounded-2xl w-full border border-gray-100">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold text-secondary">Completion Status</span>
                <span className="text-xs font-black text-primary">85%</span>
              </div>
              <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden">
                <div className="bg-primary h-full w-[85%] rounded-full shadow-sm"></div>
              </div>
            </div>
          </div>

        </div> */}
      </div>

      {/* ── Social Pulse ── */}
      <div className="space-y-4">
        {/* Section heading */}
        <div className="flex items-center gap-2">
          <div className="h-5 w-1 rounded-full bg-primary" />
          <h3 className="text-lg font-bold text-text">Today's Celebrations</h3>
        </div>
        {/* Three-column cards row */}
        <div className="flex flex-col md:flex-row gap-4">
          <CelebrationCard
            title="Birthdays"
            items={celebrations.birthdays}
            loading={celebrationsLoading}
            emptyMessage="No Birthday Celebrations Today"
            icon={Gift}
            iconColor="text-primary"
          />
          <CelebrationCard
            title="Work Tenure"
            items={celebrations.workAnniversaries}
            loading={celebrationsLoading}
            emptyMessage="No Career Milestones Today"
            icon={Award}
            iconColor="text-primary"
          />
          <CelebrationCard
            title="Marital Milestones"
            items={celebrations.marriageAnniversaries}
            loading={celebrationsLoading}
            emptyMessage="No Social Events Today"
            icon={Heart}
            iconColor="text-rose-500"
          />
        </div>
      </div>

      {/* ── Break History Modal ── */}
      <AnimatePresence>
        {breakModal.show && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <Motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-3xl shadow-2xl max-w-md w-full relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-400 to-orange-500" />
              <div className="flex items-center justify-between px-7 pt-8 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-amber-100 rounded-2xl flex items-center justify-center">
                    <Coffee size={20} className="text-amber-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-gray-800 tracking-tight">Break History</h3>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{breakModal.date}</p>
                  </div>
                </div>
                <button
                  onClick={() => setBreakModal({ show: false, date: "", breaks: [], total: 0 })}
                  className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-500 transition-all"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="mx-7 mb-4 px-4 py-2.5 bg-amber-50 rounded-2xl border border-amber-100 flex items-center justify-between">
                <span className="text-xs font-bold text-amber-700">Total Break Time</span>
                <span className="text-sm font-black text-amber-600">
                  {Math.floor(breakModal.total / 60) > 0 ? `${Math.floor(breakModal.total / 60)}h ` : ""}{breakModal.total % 60}m
                </span>
              </div>
              <div className="px-7 pb-7 space-y-3 max-h-64 overflow-y-auto">
                {breakModal.breaks.map((b, idx) => {
                  const startTime = b.start ? format(new Date(b.start), "h:mm a").toLowerCase() : "–";
                  const endTime = b.end ? format(new Date(b.end), "h:mm a").toLowerCase() : "Ongoing";
                  const diffMin = b.start && b.end ? Math.round((new Date(b.end) - new Date(b.start)) / 60000) : null;
                  return (
                    <Motion.div
                      key={idx}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.06 }}
                      className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100 hover:border-amber-200 hover:bg-amber-50/50 transition-all"
                    >
                      <div className="w-8 h-8 bg-amber-100 rounded-xl flex items-center justify-center shrink-0">
                        <span className="text-[11px] font-black text-amber-700">#{idx + 1}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-gray-700">{startTime}</span>
                          <span className="text-gray-300 font-bold">→</span>
                          <span className={`text-xs font-black ${b.end ? "text-gray-700" : "text-amber-500"}`}>{endTime}</span>
                        </div>
                        {diffMin !== null && (
                          <p className="text-[10px] font-bold text-gray-400 mt-0.5">
                            Duration: {diffMin >= 60 ? `${Math.floor(diffMin / 60)}h ${diffMin % 60}m` : `${diffMin} min`}
                          </p>
                        )}
                      </div>
                    </Motion.div>
                  );
                })}
              </div>
            </Motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Confirmation Modal ── */}
      <AnimatePresence>
        {confirmModal.show && (
          <Motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-primary/20 p-4 backdrop-blur-md"
          >
            <Motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="relative w-full max-w-[400px] overflow-hidden rounded-2xl border border-gray-200 bg-white p-6 text-left shadow-xl sm:p-7"
            >
              <div className="absolute inset-x-0 top-0 h-1.5 bg-primary" />
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/10 bg-primary/10 text-primary">
                  <AlertTriangle size={20} />
                </div>
                <h3 className="text-lg font-bold tracking-tight text-gray-900">
                  {confirmModal.title}
                </h3>
              </div>
              <p className="mb-6 text-sm font-medium leading-relaxed text-secondary">
                {confirmModal.message}
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                {confirmModal.title !== "Break Time Exceeded" && (
                  <button
                    onClick={() => setConfirmModal({ show: false, title: "", message: "", onConfirm: null })}
                    className="btn btn-secondary flex-1 justify-center rounded-xl py-3 text-xs font-semibold uppercase tracking-wide"
                  >
                    Cancel
                  </button>
                )}
                <button
                  onClick={confirmModal.onConfirm || (() => setConfirmModal({ show: false, title: "", message: "", onConfirm: null }))}
                  className="btn btn-primary flex-1 justify-center rounded-xl py-3 text-xs font-semibold uppercase tracking-wide"
                >
                  {confirmModal.title === "Break Time Exceeded" ? "OK" : (confirmModal.title.includes("Check-In") ? "Continue Check-In" : "Check Out Anyway")}
                </button>
              </div>
            </Motion.div>
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default HRAttendancePage;
