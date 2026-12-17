import assert from "node:assert/strict";
import test from "node:test";
import EmployeeIdCounter from "../models/EmployeeIdCounter.js";
import { getNextEmployeeId } from "../utils/employeeId.js";

test("Employee IDs increment atomically and use the QTI prefix", async () => {
  const originalFindOneAndUpdate = EmployeeIdCounter.findOneAndUpdate;
  const sequences = [1, 2, 1000];
  const calls = [];
  EmployeeIdCounter.findOneAndUpdate = async (...args) => {
    calls.push(args);
    return { sequence: sequences.shift() };
  };

  try {
    assert.deepEqual(
      await Promise.all([
        getNextEmployeeId(),
        getNextEmployeeId(),
        getNextEmployeeId(),
      ]),
      ["QTI001", "QTI002", "QTI1000"]
    );
  } finally {
    EmployeeIdCounter.findOneAndUpdate = originalFindOneAndUpdate;
  }

  assert.equal(calls.length, 3);
  for (const [filter, update, options] of calls) {
    assert.deepEqual(filter, { _id: "employeeId" });
    assert.deepEqual(update, { $inc: { sequence: 1 } });
    assert.deepEqual(options, { new: true, upsert: true });
  }
});
