// src/app.js

const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const path = require("path");

const { connectMongoDB, connectPostgres } = require("./config/db");
const authRoutes = require("./routes/auth.routes");
const courtRoutes = require("./routes/court.routes");
const documentRoutes = require("./routes/documents.routes");
const analyticsRoutes = require("./routes/analytics.routes");
const translateRoutes = require("./routes/translate.routes");
const auditingRoutes = require("./routes/auditing.routes");
const app = express();

// ---------------- Middlewares ----------------
app.use(
  cors({
    origin: "*", // ⚠️ restrict in production
    credentials: true,
  })
);

app.use(express.json());
app.use(cookieParser());

// ---------------- Static Files ----------------
app.use(express.static(path.join(__dirname, "../public")));

// ---------------- Health Check Route ----------------
app.get("/", (req, res) => {
  res.send("🚀 Virtual Courtroom API is running");
});

// ---------------- Routes ----------------
app.use("/api/auth", authRoutes);     // MongoDB
app.use("/api/court", courtRoutes);   // PostgreSQL
app.use("/api/documents", documentRoutes); // Advanced PDF processing
app.use("/api/analytics", analyticsRoutes); // Virtual Court Dashboard
app.use("/api/translate", translateRoutes); // Multi-lingual Support
app.use("/api/audit", auditingRoutes); // Evidence Hashing

// ---------------- DB Connections ----------------
connectMongoDB();
connectPostgres();

// ---------------- Error Handler ----------------
app.use((err, req, res, next) => {
  console.error("❌ Error:", err.message);
  res.status(500).json({ error: "Internal Server Error" });
});

module.exports = app;