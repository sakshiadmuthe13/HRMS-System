export const normalizeReportValue = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const isEmployeeReportUser = (user) =>
  user.role === "employee" &&
  (user.department === "Technical" || ["Technical", "Sales Executive"].includes(user.position));

export const matchesReportCategory = (user, categoryId) => {
  const position = normalizeReportValue(user.position);
  if (categoryId === "employee") return isEmployeeReportUser(user);
  if (categoryId === "team-lead") {
    return user.role === "team_lead" ||
      (["leader", "employee"].includes(user.role) && position === "team lead");
  }
  if (categoryId === "tech-lead") {
    return user.role === "tech_lead" ||
      (["leader", "employee"].includes(user.role) && position === "tech lead");
  }
  if (categoryId === "ba") {
    return user.role === "employee" && ["ba", "business analyst"].includes(position);
  }
  return false;
};

export const reportRoleLabel = (user) => {
  if (user?.role === "team_lead") return "Team Lead";
  if (user?.role === "tech_lead") return "Tech Lead";
  if (user?.role === "leader") {
    const position = normalizeReportValue(user.position);
    if (position === "team lead") return "Team Lead";
    if (position === "tech lead") return "Tech Lead";
  }
  return user?.role || "—";
};

export const reportTypeForUser = (user) => {
  const position = normalizeReportValue(user?.position);
  if (user?.role === "team_lead") return "team-lead";
  if (user?.role === "tech_lead") return "tech-lead";
  if (position === "team lead") return "team-lead";
  if (position === "tech lead") return "tech-lead";
  if (["ba", "business analyst"].includes(position)) return "ba";
  if (position === "sales executive") return "sales-executive";
  return "";
};
