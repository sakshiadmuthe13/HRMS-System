const getInterviewerId = (interviewer) => {
  const id = interviewer && typeof interviewer === "object"
    ? interviewer._id
    : interviewer;
  return id === undefined || id === null ? "" : String(id);
};

export const summarizeInterviewerDecisions = (interviewers = [], decisions = []) => {
  const latestDecisions = new Map();
  decisions.forEach((entry) => {
    const interviewerId = getInterviewerId(entry?.interviewer);
    if (interviewerId) latestDecisions.set(interviewerId, entry);
  });

  const individualDecisions = interviewers.map((interviewer) => {
    const record = latestDecisions.get(getInterviewerId(interviewer));
    const decision = ["Selected", "Rejected", "On Hold"].includes(record?.decision)
      ? record.decision
      : "Pending";
    return {
      interviewer,
      decision,
      timestamp: record?.timestamp || null,
      notes: record?.notes || "",
    };
  });

  let overallDecision = "Not Assigned";
  if (individualDecisions.length) {
    const decisionsList = individualDecisions.map(({ decision }) => decision);
    if (decisionsList.includes("Rejected")) {
      overallDecision = "Rejected";
    } else if (decisionsList.every((decision) => decision === "Selected")) {
      overallDecision = "Selected / Next Round";
    } else if (decisionsList.every((decision) => decision === "On Hold")) {
      overallDecision = "On Hold";
    } else {
      overallDecision = "Awaiting Decision";
    }
  }

  return { individualDecisions, overallDecision };
};
