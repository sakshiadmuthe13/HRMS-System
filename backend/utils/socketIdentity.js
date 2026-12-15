import jwt from "jsonwebtoken";

export const getSocketIdentity = (token) => {
  if (typeof token !== "string" || !token) return null;

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded?.id || !decoded?.role) return null;
    return { userId: String(decoded.id), role: String(decoded.role) };
  } catch {
    return null;
  }
};
