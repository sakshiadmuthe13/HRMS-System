import EmployeeIdCounter from "../models/EmployeeIdCounter.js";

export const getNextEmployeeId = async () => {
  const counter = await EmployeeIdCounter.findOneAndUpdate(
    { _id: "employeeId" },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true }
  );
  if (!counter) {
    throw new Error("Failed to generate employee ID");
  }
  return `QTI${String(counter.sequence).padStart(3, "0")}`;
};
