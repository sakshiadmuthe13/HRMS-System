import assert from "node:assert/strict";
import test from "node:test";
import { summarizeInterviewerDecisions } from "../src/utils/interviewDecisions.js";

const interviewers = [
  { _id: "lead-1", name: "Amit", role: "team_lead" },
  { _id: "lead-2", name: "Sneha", role: "tech_lead" },
];

test("summarizes the latest decision for each assigned interviewer", () => {
  const summary = summarizeInterviewerDecisions(interviewers, [
    { interviewer: "lead-1", decision: "Rejected", timestamp: "2026-12-17T10:00:00Z" },
    { interviewer: { _id: "lead-1" }, decision: "Selected", timestamp: "2026-12-18T10:00:00Z", notes: "Strong technical skills." },
    { interviewer: "lead-2", decision: "Selected", timestamp: "2026-12-18T11:00:00Z" },
  ]);

  assert.deepEqual(summary.individualDecisions.map(({ decision }) => decision), ["Selected", "Selected"]);
  assert.equal(summary.individualDecisions[0].notes, "Strong technical skills.");
  assert.equal(summary.overallDecision, "Selected / Next Round");
});

test("applies the overall decision priority and handles unassigned interviewers", () => {
  assert.equal(
    summarizeInterviewerDecisions(interviewers, [
      { interviewer: "lead-1", decision: "On Hold" },
      { interviewer: "lead-2", decision: "Rejected" },
    ]).overallDecision,
    "Rejected"
  );
  assert.equal(
    summarizeInterviewerDecisions(interviewers, [
      { interviewer: "lead-1", decision: "On Hold" },
      { interviewer: "lead-2", decision: "On Hold" },
    ]).overallDecision,
    "On Hold"
  );
  assert.equal(
    summarizeInterviewerDecisions(interviewers, [
      { interviewer: "lead-1", decision: "Selected" },
    ]).overallDecision,
    "Awaiting Decision"
  );
  assert.equal(summarizeInterviewerDecisions([], []).overallDecision, "Not Assigned");
});
