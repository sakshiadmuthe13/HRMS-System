import mongoose from "mongoose";

const employeeIdCounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  sequence: { type: Number, required: true, default: 0 },
}, { versionKey: false });

const EmployeeIdCounter = mongoose.models.EmployeeIdCounter
  || mongoose.model("EmployeeIdCounter", employeeIdCounterSchema);

export default EmployeeIdCounter;
