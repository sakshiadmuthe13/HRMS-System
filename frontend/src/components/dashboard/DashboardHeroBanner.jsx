import React from "react";
import { Calendar } from "lucide-react";
import QuickAttendanceActions from "./QuickAttendanceActions";

const DashboardHeroBanner = ({ userName, roleLabel = "Admin", currentTime, attendanceRole }) => {
  return (
    <header className="relative admin-hero-banner rounded-2xl border shadow-sm px-5 sm:px-6 py-3.5 lg:py-0 lg:min-h-[100px] animate-slideUp overflow-hidden flex items-center">
      <div className="relative z-10 w-full flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-4">
        {/* Left: Vertical teal accent line + Welcome greeting + dynamic role subtitle */}
        <div className="w-full lg:w-auto flex items-center gap-3 text-left lg:py-3 shrink-0">
          <span className="w-1.5 h-10 rounded-full bg-primary shrink-0" aria-hidden="true" />
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-lg sm:text-[22px] font-extrabold text-text tracking-tight leading-snug">
              Welcome back, <span className="text-primary">{userName || roleLabel}</span>!{" "}
              <span aria-hidden="true">👋</span>
            </h2>
          </div>
        </div>

        {/* Center: Quote vertically centered and positioned closer to date/time */}
        <div className="w-full lg:flex-1 flex flex-col items-center lg:items-end justify-center lg:pr-1">
          <div className="flex flex-col items-center lg:items-start lg:-rotate-2">
            <p className="text-sm sm:text-[15px] font-semibold italic text-text-secondary leading-snug text-center lg:text-left">
              &ldquo;Great teams build
              <br />
              great achievements&rdquo;
            </p>
            <svg
              className="w-32 h-2.5 mt-0.5 text-primary/45"
              viewBox="0 0 120 14"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3 10C34 4 74 2 117 6"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* Right: Attendance actions and compact date & time */}
        <div className="w-full lg:w-[210px] flex flex-col items-stretch gap-2 shrink-0 lg:py-2">
          {attendanceRole && <QuickAttendanceActions role={attendanceRole} />}
          <div className="admin-hero-datetime-card w-full rounded-xl border px-3.5 py-2 flex flex-col items-center justify-center text-center">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-text-secondary whitespace-nowrap">
              <Calendar size={12} className="text-primary shrink-0" />
              <time dateTime={currentTime.toISOString()}>
                {currentTime.toLocaleDateString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "Asia/Kolkata",
                })}
              </time>
            </div>
            <time
              className="text-lg sm:text-[20px] font-extrabold text-primary tabular-nums tracking-tight leading-tight mt-0.5 whitespace-nowrap"
              dateTime={currentTime.toISOString()}
            >
              {currentTime.toLocaleTimeString("en-US", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
                timeZone: "Asia/Kolkata",
              })}
            </time>
          </div>
        </div>
      </div>
    </header>
  );
};

export default DashboardHeroBanner;
