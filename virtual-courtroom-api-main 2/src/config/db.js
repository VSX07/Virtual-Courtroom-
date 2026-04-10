// src/config/db.js

const mongoose = require("mongoose");
const { Pool } = require("pg");
require("dotenv").config();

// ---------------- MongoDB Connection ----------------
const connectMongoDB = async () => {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing in .env");
    }

    await mongoose.connect(process.env.MONGO_URI);

    console.log("✅ MongoDB connected");
  } catch (err) {
    console.error("❌ MongoDB Connection Failed:", err.message);
    process.exit(1);
  }
};

// ---------------- PostgreSQL Pool ----------------
const pgPool = new Pool({
  user: process.env.PG_USER || "postgres",
  host: process.env.PG_HOST || "localhost",
  database: process.env.PG_DATABASE || "virtual_court",
  password: process.env.PG_PASSWORD, // no default for safety
  port: process.env.PG_PORT || 5432,
});

// ---------------- PostgreSQL Connection Test ----------------
const connectPostgres = async () => {
  try {
    const client = await pgPool.connect();

    const res = await client.query("SELECT NOW()");
    console.log("✅ PostgreSQL connected at:", res.rows[0].now);

    client.release(); // VERY IMPORTANT
  } catch (err) {
    console.error("❌ PostgreSQL Connection Failed:", err.message);
    process.exit(1);
  }
};

// ---------------- Graceful Shutdown ----------------
process.on("SIGINT", async () => {
  await pgPool.end();
  console.log("🔴 PostgreSQL pool closed");
  process.exit(0);
});

// ---------------- Export ----------------
module.exports = {
  connectMongoDB,
  connectPostgres,
  pgPool,
};