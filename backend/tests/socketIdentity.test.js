import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import { getSocketIdentity } from "../utils/socketIdentity.js";

test("socket identity uses only verified token claims", () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "socket-test-secret";
  try {
    const token = jwt.sign({ id: "trusted-user", role: "hr" }, process.env.JWT_SECRET);
    assert.deepEqual(getSocketIdentity(token), { userId: "trusted-user", role: "hr" });
    assert.equal(getSocketIdentity("invalid-token"), null);
    assert.equal(getSocketIdentity(""), null);
    assert.equal(getSocketIdentity(null), null);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
