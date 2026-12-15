import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import User from "../models/User.js";

const DEPARTMENT_POSITIONS = {
  Technical: [
    "Frontend Developer",
    "Backend Developer",
    "Full Stack Developer Intern",
    "Frontend Developer Intern",
    "UI-UX Developer Intern",
    "AI-Developer Intern",
    "SDE1",
    "SDE2",
    "UI-UX Developer",
    "Team Lead",
    "Tech Lead",
  ],
  Sales: ["BA", "Sales Executive"],
  HR: ["HR"],
};

const SYSTEM_ROLES = new Set(["admin", "manager", "hr", "leader", "team_lead", "tech_lead", "employee"]);
const REPORTING_ROLES = new Set(["admin", "manager", "hr", "leader", "team_lead", "tech_lead"]);

const getAuthorityDesignation = (user) => {
  if (user?.role === "team_lead") return "Team Lead";
  if (user?.role === "tech_lead") return "Tech Lead";
  if (user?.role === "admin") return "Admin";
  if (user?.role === "manager") return "Manager";
  return user?.position || "";
};

const getReportingAuthorityRules = ({ department, position, role }) => {
  if (role === "team_lead" || ["BA", "HR"].includes(position)) {
    return {
      reportingManager: ["Manager"],
      administrativeReporting: ["Admin"],
      technicalReporting: null,
    };
  }
  if (role === "tech_lead" || position === "Tech Lead") {
    return {
      reportingManager: ["Team Lead"],
      administrativeReporting: ["Manager"],
      technicalReporting: ["Team Lead"],
    };
  }
  if (position === "Sales Executive") {
    return {
      reportingManager: ["BA"],
      administrativeReporting: ["Manager"],
      technicalReporting: ["BA"],
    };
  }
  if (department === "Technical" && position) {
    return {
      reportingManager: ["Team Lead", "BA"],
      administrativeReporting: ["Manager"],
      technicalReporting: ["Tech Lead"],
    };
  }
  return null;
};

const inputError = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
};

const cleanString = (value) => {
  if (value === undefined || value === null) return value;
  if (typeof value !== "string") throw inputError("Text fields must be strings");
  return value.trim() || undefined;
};

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

const parseDateOfBirth = (value) => {
  if (!value) return undefined;
  let date;
  if (value instanceof Date) {
    date = new Date(value);
  } else {
    if (typeof value !== "string") throw inputError("Date of Birth is invalid");
    const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!match) throw inputError("Date of Birth must use DD/MM/YYYY format");

    const [, dayText, monthText, yearText] = match;
    const day = Number(dayText);
    const month = Number(monthText);
    const year = Number(yearText);
    date = new Date(year, month - 1, day);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      throw inputError("Date of Birth is invalid");
    }
  }
  if (Number.isNaN(date.getTime())) throw inputError("Date of Birth is invalid");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  date.setHours(0, 0, 0, 0);
  if (date > today) throw inputError("Date of Birth cannot be in the future");
  return date;
};

const normalizeReference = (value) => {
  if (!value) return null;
  const id = typeof value === "object" && value._id ? value._id : value;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw inputError("Reporting authority is invalid");
  }
  return new mongoose.Types.ObjectId(id);
};

export const buildUserData = (body, previous = {}) => {
  const value = (field) => hasOwn(body, field) ? body[field] : previous[field];
  if (value("isActive") !== undefined && typeof value("isActive") !== "boolean") {
    throw inputError("Employment Status is invalid");
  }
  if (value("pfEnabled") !== undefined && typeof value("pfEnabled") !== "boolean") {
    throw inputError("Provident Fund setting is invalid");
  }
  const data = {
    name: cleanString(value("name")),
    email: cleanString(value("email"))?.toLowerCase(),
    phone: cleanString(value("phone")),
    address: cleanString(value("address")),
    department: cleanString(value("department")),
    position: cleanString(value("position")),
    role: cleanString(value("role"))?.toLowerCase(),
    bankAccount: cleanString(value("bankAccount")),
    bankIFSC: cleanString(value("bankIFSC")),
    panNumber: cleanString(value("panNumber")),
    aadhaarNumber: cleanString(value("aadhaarNumber")),
    pfNumber: cleanString(value("pfNumber")),
    uanNumber: cleanString(value("uanNumber")),
    salaryPaymentStatus: value("salaryPaymentStatus") ?? "Unpaid",
    leaveAllowance: value("leaveAllowance") ?? 12,
    isActive: value("isActive") ?? true,
    pfEnabled: value("pfEnabled") ?? false,
    employeeId: cleanString(value("employeeId")),
    location: cleanString(value("location")) || "Pune",
    dateOfBirth: parseDateOfBirth(value("dateOfBirth")),
    reportingManager: normalizeReference(value("reportingManager")),
    administrativeReporting: normalizeReference(value("administrativeReporting")),
    technicalReporting: normalizeReference(value("technicalReporting")),
    projectReporting: normalizeReference(value("projectReporting")),
  };

  if (!data.name || !data.email || !data.phone) {
    throw inputError("Full Name, Email, and Mobile Number are required");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    throw inputError("Enter a valid email address");
  }
  const departmentOptional = ["admin", "manager", "hr"].includes(data.role);
  if (!departmentOptional && (!data.department || !Object.prototype.hasOwnProperty.call(DEPARTMENT_POSITIONS, data.department))) {
    throw inputError("Select a valid Department");
  }
  if (!data.role || !SYSTEM_ROLES.has(data.role)) {
    throw inputError("Select a valid System Role");
  }

  const rolePosition = { admin: "Admin", manager: "Manager", hr: "HR" }[data.role];
  if (rolePosition) {
    if (data.position !== rolePosition) {
      throw inputError(`${rolePosition} role must use the ${rolePosition} position`);
    }
  } else if (!departmentOptional && !DEPARTMENT_POSITIONS[data.department].includes(data.position)) {
    throw inputError("Position does not belong to the selected Department");
  }

  if (!["Paid", "Unpaid"].includes(data.salaryPaymentStatus)) {
    throw inputError("Salary Payment Status must be Paid or Unpaid");
  }
  if (data.salaryPaymentStatus === "Paid") {
    const salaryValue = body.salary ?? previous.salary;
    const salary = Number(salaryValue);
    if (salaryValue === undefined || salaryValue === "" || !Number.isFinite(salary) || salary < 0) {
      throw inputError("Enter a valid Salary when payment status is Paid");
    }
    data.salary = salary;
  }

  const leaveAllowance = Number(data.leaveAllowance);
  if (!Number.isFinite(leaveAllowance) || leaveAllowance < 0) {
    throw inputError("Leave Allowance must be a non-negative number");
  }
  data.leaveAllowance = leaveAllowance;
  data.isActive = Boolean(data.isActive);
  data.pfEnabled = Boolean(data.pfEnabled);

  return data;
};

export const validateReportingAuthorities = async (data, currentUserId, enforceAdminRules = false) => {
  const referenceFields = [
    "reportingManager",
    "administrativeReporting",
    "technicalReporting",
    ...(!enforceAdminRules ? ["projectReporting"] : []),
  ];
  const references = referenceFields
    .map((field) => [field, data[field]])
    .filter(([, id]) => id);

  if (!references.length) return;

  for (const [field, id] of references) {
    if (currentUserId && id.equals(currentUserId)) {
      throw inputError("A user cannot report to themselves");
    }
  }

  const authorityIds = [...new Set(references.map(([, id]) => id.toString()))];
  const authorities = await User.find({ _id: { $in: authorityIds } }).select(
    "_id role department position isActive reportingManager"
  );
  const authorityById = new Map(authorities.map((user) => [user._id.toString(), user]));
  const reportingRules = enforceAdminRules ? getReportingAuthorityRules(data) : null;

  for (const [field, id] of references) {
    const authority = authorityById.get(id.toString());
    if (!authority) throw inputError("Selected reporting authority was not found");
    if (authority.isActive === false) {
      throw inputError("Selected reporting authority is inactive");
    }
    if (enforceAdminRules) {
      const allowedPositions = reportingRules?.[field];
      const authorityPosition = getAuthorityDesignation(authority);
      if (!allowedPositions || !allowedPositions.includes(authorityPosition)) {
        throw inputError(`Selected ${field} authority is not eligible for ${data.position || "this position"}`);
      }
      if (authorityPosition === "Admin" && authority.role !== "admin") {
        throw inputError("Administrative Reporting must be assigned to an Admin");
      }
    } else {
      if (!REPORTING_ROLES.has(authority.role)) {
        throw inputError("Selected reporting authority is not eligible");
      }
      if (field === "technicalReporting" && authority.department !== "Technical") {
        throw inputError("Technical Reporting must be assigned to an authorized Technical user");
      }
    }
  }

  const managerReference = references.find(([field]) => field === "reportingManager");
  if (!currentUserId || !managerReference) return;

  let nextManagerId = managerReference[1].toString();
  const visited = new Set();
  while (nextManagerId) {
    if (nextManagerId === currentUserId.toString()) {
      throw inputError("Reporting Manager would create a circular reporting relationship");
    }
    if (visited.has(nextManagerId)) {
      throw inputError("Reporting Manager has a circular reporting relationship");
    }
    visited.add(nextManagerId);
    const manager = authorityById.get(nextManagerId) ||
      await User.findById(nextManagerId).select("_id reportingManager");
    nextManagerId = manager?.reportingManager?.toString() || null;
  }
};

const publicUserQuery = (filter = {}) =>
  User.find(filter).select("-password").sort({ name: 1 });

export const getManagedUsers = async (req, res) => {
  try {
    const filter = ["hr", "manager"].includes(req.user?.role) ? { role: { $ne: "admin" } } : {};
    const users = await publicUserQuery(filter);
    return res.json(users);
  } catch (error) {
    console.error("Failed to fetch managed users:", error);
    return res.status(500).json({ message: "Failed to fetch users" });
  }
};

export const getReportingAuthorities = async (req, res) => {
  try {
    const positions = ["Admin", "Manager", "Team Lead", "Tech Lead", "BA", "HR"];
    const users = await User.find({
      isActive: { $ne: false },
      $or: [
        { position: { $in: positions } },
        { role: { $in: ["team_lead", "tech_lead"] } },
        ...(req.user?.role === "manager" ? [] : [{ role: "admin" }]),
      ],
    })
      .select("_id name position role department isActive")
      .sort({ name: 1 });
    return res.json(users);
  } catch (error) {
    console.error("Failed to fetch reporting authorities:", error);
    return res.status(500).json({ message: "Failed to fetch reporting authorities" });
  }
};

export const createManagedUser = async (req, res) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({ message: "A user details object is required" });
    }
    if (typeof req.body.password !== "string" || !req.body.password.trim()) {
      return res.status(400).json({ message: "Password is required" });
    }
    if (["hr", "manager"].includes(req.user?.role) && String(req.body.role).toLowerCase() === "admin") {
      return res.status(403).json({ message: `${req.user.role === "hr" ? "HR" : "Manager"} cannot create Admin accounts` });
    }
    const data = buildUserData(req.body);
    await validateReportingAuthorities(data, undefined, ["admin", "hr", "manager"].includes(req.user?.role));
    data.password = await bcrypt.hash(req.body.password, 10);

    const user = await User.create(data);
    if (!user.employeeId) {
      user.employeeId = `QT-${user._id.toString().slice(-8).toUpperCase()}`;
      await user.save();
    }
    const safeUser = await User.findById(user._id).select("-password");
    return res.status(201).json(safeUser);
  } catch (error) {
    console.error("Failed to create managed user:", error);
    if (error?.code === 11000) {
      return res.status(409).json({ message: "Email already exists" });
    }
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    if (error?.statusCode === 400) {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Failed to create user" });
  }
};

export const updateManagedUser = async (req, res) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({ message: "A user details object is required" });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "User ID is invalid" });
    }
    if (hasOwn(req.body, "password") && req.body.password !== "" && typeof req.body.password !== "string") {
      return res.status(400).json({ message: "Password must be a string" });
    }
    const previous = await User.findById(req.params.id);
    if (!previous) return res.status(404).json({ message: "User not found" });
    if (
      ["hr", "manager"].includes(req.user?.role) &&
      (previous.role === "admin" || String(req.body.role).toLowerCase() === "admin")
    ) {
      return res.status(403).json({ message: `${req.user.role === "hr" ? "HR" : "Manager"} cannot modify Admin accounts` });
    }

    const data = buildUserData(req.body, previous.toObject());
    await validateReportingAuthorities(data, previous._id, ["admin", "hr", "manager"].includes(req.user?.role));
    if (req.body.password?.trim()) {
      data.password = await bcrypt.hash(req.body.password, 10);
    }

    const update = { $set: data };
    const optionalFields = [
      "address",
      "bankAccount",
      "bankIFSC",
      "panNumber",
      "aadhaarNumber",
      "pfNumber",
      "uanNumber",
      "dateOfBirth",
    ];
    const unsetFields = {};
    for (const field of optionalFields) {
      if (hasOwn(req.body, field) && (req.body[field] === "" || req.body[field] === null)) {
        delete update.$set[field];
        unsetFields[field] = 1;
      }
    }
    if (data.salaryPaymentStatus === "Unpaid") {
      delete update.$set.salary;
      unsetFields.salary = 1;
    }
    if (Object.keys(unsetFields).length) update.$unset = unsetFields;
    const userFilter = ["hr", "manager"].includes(req.user?.role)
      ? { _id: req.params.id, role: { $ne: "admin" } }
      : { _id: req.params.id };
    const user = await User.findOneAndUpdate(userFilter, update, {
      new: true,
      runValidators: true,
    }).select("-password");
    if (!user && ["hr", "manager"].includes(req.user?.role)) {
      return res.status(403).json({ message: `${req.user.role === "hr" ? "HR" : "Manager"} cannot modify Admin accounts` });
    }
    return res.json(user);
  } catch (error) {
    console.error("Failed to update managed user:", error);
    if (error?.code === 11000) {
      return res.status(409).json({ message: "Email already exists" });
    }
    if (error?.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    if (error?.statusCode === 400) {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: "Failed to update user" });
  }
};

export const deleteManagedUser = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "User ID is invalid" });
    }
    if (req.user._id.equals(req.params.id)) {
      return res.status(400).json({ message: "You cannot delete your own account" });
    }
    const user = ["hr", "manager"].includes(req.user?.role)
      ? await User.findOneAndDelete({ _id: req.params.id, role: { $ne: "admin" } })
      : await User.findByIdAndDelete(req.params.id);
    if (!user && ["hr", "manager"].includes(req.user?.role)) {
      const target = await User.findById(req.params.id).select("role");
      if (target?.role === "admin") {
        return res.status(403).json({ message: `${req.user.role === "hr" ? "HR" : "Manager"} cannot delete Admin accounts` });
      }
    }
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.json({ message: "User deleted successfully" });
  } catch (error) {
    console.error("Failed to delete managed user:", error);
    return res.status(500).json({ message: "Failed to delete user" });
  }
};
