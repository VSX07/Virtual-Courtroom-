// src/middleware/auth.js
const jwt = require("jsonwebtoken");
const JWT_SECRET = process.env.JWT_SECRET || "supersecretkey";

module.exports = (req, res, next) => {
  // Expect "Authorization: Bearer <token>"
  const auth = req.headers.authorization;
  let token = null;

  if (auth && auth.startsWith("Bearer ")) token = auth.split(" ")[1];

  // (Optional) Fallback to cookie if you still want:
  if (!token && req.cookies?.token) token = req.cookies.token;

  if (!token) return res.status(401).json({ message: "Unauthorized" });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = { id: decoded.id };
    next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
};
