// src/controllers/auth.controller.js
const User = require("../models/user.model");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "supersecretkey";
const TOKEN_TTL_DAYS = 7;

const signToken = (userId) =>
  jwt.sign({ id: userId }, JWT_SECRET, { expiresIn: `${TOKEN_TTL_DAYS}d` });

// POST /api/auth/signup
exports.signup = async (req, res) => {
  try {
    const { name = "", email = "", password = "" } = req.body;

    if (!name.trim() || !email.trim() || !password.trim()) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) return res.status(409).json({ message: "Email already in use" });

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase(),
      password: hashed,
    });

    const token = signToken(user._id);
    return res.status(201).json({
      token,
      user: { id: String(user._id), name: user.name, email: user.email },
    });
  } catch (e) {
    return res.status(500).json({ message: "Server error", error: e.message });
  }
};

// POST /api/auth/login
exports.login = async (req, res) => {
  try {
    const { email = "", password = "" } = req.body;

    if (!email.trim() || !password.trim()) {
      return res.status(400).json({ message: "Email and password required" });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(401).json({ message: "Invalid credentials" });

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ message: "Invalid credentials" });

    const token = signToken(user._id);
    return res.json({
      token,
      user: { id: String(user._id), name: user.name, email: user.email },
    });
  } catch (e) {
    return res.status(500).json({ message: "Server error", error: e.message });
  }
};

// POST /api/auth/logout  (stateless JWT; client can just delete token)
exports.logout = async (_req, res) => {
  return res.json({ message: "Logged out" });
};

// GET /api/auth/me
exports.me = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("_id name email");
    if (!user) return res.status(404).json({ message: "User not found" });
    return res.json({ user: { id: String(user._id), name: user.name, email: user.email } });
  } catch (e) {
    return res.status(500).json({ message: "Server error", error: e.message });
  }
};
