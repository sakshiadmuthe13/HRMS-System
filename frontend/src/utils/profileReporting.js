export const shouldShowTechnicalReporting = (profile) => {
  const role = String(profile?.role || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  const position = String(profile?.position || profile?.designation || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  return !["hr", "team_lead", "leader"].includes(role) && !["hr", "ba", "team_lead"].includes(position);
};
