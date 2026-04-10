const express = require("express");
const crypto = require("crypto");

const router = express.Router();

// Mock database to store hashes
const evidenceChain = [];

// POST /api/audit/hash - Hash evidence to preserve its integrity
router.post("/hash", (req, res) => {
  try {
    const { documentName, content } = req.body;
    
    if (!documentName || !content) {
      return res.status(400).json({ error: "documentName and content are required." });
    }

    const hash = crypto.createHash('sha256').update(content).digest('hex');
    const auditRecord = {
      documentName,
      hash,
      timestamp: new Date()
    };

    evidenceChain.push(auditRecord);

    res.json({
      message: "Evidence integrity hash generated",
      auditRecord
    });
  } catch (error) {
    console.error("❌ Auditing error:", error);
    res.status(500).json({ error: "Failed to hash evidence." });
  }
});

// POST /api/audit/verify - Verify evidence integrity
router.post("/verify", (req, res) => {
  try {
    const { documentName, content } = req.body;
    
    const submittedHash = crypto.createHash('sha256').update(content).digest('hex');
    const records = evidenceChain.filter(r => r.documentName === documentName);

    if (records.length === 0) {
      return res.status(404).json({ error: "No audit records found for this document." });
    }

    // Check if the current hash matches any of the stored hashes for this document
    const isAuthentic = records.some(r => r.hash === submittedHash);

    res.json({
      documentName,
      isAuthentic,
      message: isAuthentic ? "Evidence is verified and untampered." : "Evidence has been tampered with or is unrecognized!"
    });
  } catch (error) {
     console.error("❌ Audit verification error:", error);
     res.status(500).json({ error: "Failed to verify evidence." });
  }
});

module.exports = router;
