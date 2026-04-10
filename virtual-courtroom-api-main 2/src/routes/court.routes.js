// src/routes/court.routes.js
const express = require("express");
const router = express.Router();
const { pgPool } = require("../config/db");
const courtController = require("../controllers/court.controller");

// ---------------------------
// GET all judges (PostgreSQL)
// ---------------------------
router.get("/judges", async (req, res) => {
  try {
    const result = await pgPool.query("SELECT * FROM judges ORDER BY name");
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch judges" });
  }
});

// ---------------------------
// GET all opponents
// ---------------------------
router.get("/opponents", async (req, res) => {
  try {
    const result = await pgPool.query("SELECT * FROM opponent_lawyers ORDER BY name");
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch opponents" });
  }
});

// ---------------------------
// GET unique judges (from Pinecone metadata)
// Example: GET /api/court/judges/unique
// ---------------------------
router.get("/judges/unique", courtController.getUniqueJudges);

// ---------------------------
// GET unique lawyers (from Pinecone metadata)
// ---------------------------
router.get("/lawyers", courtController.getUniqueLawyers);

// ---------------------------
// GET previous debates for a judge and opponent
// ---------------------------
router.get("/history", async (req, res) => {
  const { judge_id, opponent_id } = req.query;
  if (!judge_id || !opponent_id) {
    return res.status(400).json({ error: "judge_id and opponent_id are required" });
  }

  try {
    const debates = await pgPool.query(
      `SELECT d.id, d.case_type, d.user_case_summary, d.created_at,
              r.round_number, r.user_argument, r.opponent_argument, r.judge_feedback
       FROM user_debates d
       LEFT JOIN debate_rounds r ON r.debate_id = d.id
       WHERE d.judge_id = $1 AND d.opponent_id = $2
       ORDER BY d.created_at DESC, r.round_number ASC`,
      [judge_id, opponent_id]
    );

    res.json(debates.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch history" });
  }
});

// ---------------------------
// Start a new debate
// ---------------------------
router.post("/debates", async (req, res) => {
  const { user_id, judge_id, opponent_id, case_type, user_case_summary } = req.body;
  if (!judge_id || !opponent_id) {
    return res.status(400).json({ error: "judge_id and opponent_id are required" });
  }

  try {
    // Validate foreign keys to avoid FK violations
    const judgeExists = await pgPool.query("SELECT id FROM judges WHERE id = $1", [judge_id]);
    if (judgeExists.rowCount === 0) {
      return res.status(400).json({ error: `judge_id ${judge_id} does not exist` });
    }

    const opponentExists = await pgPool.query("SELECT id FROM opponent_lawyers WHERE id = $1", [opponent_id]);
    if (opponentExists.rowCount === 0) {
      return res.status(400).json({ error: `opponent_id ${opponent_id} does not exist` });
    }

    const result = await pgPool.query(
      `INSERT INTO user_debates (user_id, judge_id, opponent_id, case_type, user_case_summary)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [user_id, judge_id, opponent_id, case_type, user_case_summary]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to start debate" });
  }
});

// ---------------------------
// Add a debate round
// ---------------------------
router.post("/debates/:debateId/rounds", async (req, res) => {
  const { debateId } = req.params;
  const { round_number, user_argument, opponent_argument, judge_feedback } = req.body;

  try {
    // Fix for missing debate IDs preventing simulations from starting
    const check = await pgPool.query("SELECT id FROM user_debates WHERE id = $1", [debateId]);
    if (check.rowCount === 0) {
      const validJudge = await pgPool.query("SELECT id FROM judges LIMIT 1");
      const validOpponent = await pgPool.query("SELECT id FROM opponent_lawyers LIMIT 1");
      const jId = validJudge.rowCount > 0 ? validJudge.rows[0].id : null;
      const oId = validOpponent.rowCount > 0 ? validOpponent.rows[0].id : null;
      
      if (jId && oId) {
        await pgPool.query(
          "INSERT INTO user_debates (id, judge_id, opponent_id, case_type, user_case_summary) VALUES ($1, $2, $3, $4, $5)",
          [debateId, jId, oId, "Simulation Mode", "Mock auto-created for simulation"]
        );
      }
    }

    const result = await pgPool.query(
      `INSERT INTO debate_rounds (debate_id, round_number, user_argument, opponent_argument, judge_feedback)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [debateId, round_number, user_argument, opponent_argument, judge_feedback]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to add debate round" });
  }
});

// ---------------------------
// Get full debate with rounds
// ---------------------------
router.get("/debates/:debateId", async (req, res) => {
  const { debateId } = req.params;
  try {
    const debate = await pgPool.query("SELECT * FROM user_debates WHERE id = $1", [debateId]);
    if (debate.rows.length === 0)
      return res.status(404).json({ error: "Debate not found" });

    const rounds = await pgPool.query(
      "SELECT * FROM debate_rounds WHERE debate_id = $1 ORDER BY round_number",
      [debateId]
    );

    res.json({ debate: debate.rows[0], rounds: rounds.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch debate" });
  }
});

// ---------------------------
// Search cases by judge name (external - kannon)
// Example: GET /api/court/cases/search/judge?q=Ravi%20Shankar
// ---------------------------
router.get("/cases/search/judge", courtController.searchByJudge);

// ---------------------------
// Get full judgment details by doc ID or URL
// Example: GET /api/court/cases/details?docId=176039345
// Or: GET /api/court/cases/details?url=https://indiankanoon.org/doc/176039345/
// ---------------------------
router.get("/cases/details", courtController.getCaseDetails);

// ---------------------------
// Generate embeddings for case content (for RAG/semantic search)
// Example: GET /api/court/cases/embed?docId=176039345
// Or with chunks: GET /api/court/cases/embed?docId=176039345&useChunks=true
// ---------------------------
router.get("/cases/embed", courtController.embedCaseContent);

// ---------------------------
// Semantic search - find similar cases using vector similarity
// Example: GET /api/court/cases/search-similar?query=property+dispute&topK=5
// ---------------------------
router.get("/cases/search-similar", courtController.searchSimilarCases);

// ---------------------------
// Get stored vectors/metadata for a document
// Example: GET /api/court/cases/vectors?docId=176039345
// ---------------------------
router.get("/cases/vectors", courtController.getCaseVectors);

// ---------------------------
// Get past cases for a judge
// Example: GET /api/court/judge/history?name=Justice%20Mehta
// ---------------------------
router.get("/judge/history", courtController.judgeHistory);

// ---------------------------
// Get past cases for a lawyer
// Example: GET /api/court/lawyer/history?name=Adv.%20Singh
// ---------------------------
router.get("/lawyer/history", courtController.lawyerHistory);

// ---------------------------
// Virtual courtroom RAG endpoint
// POST /api/court/virtual/hearing
// Body: { judge, lawyer, caseFacts, topK }
// ---------------------------
router.post("/virtual/hearing", courtController.virtualHearing);

// ---------------------------
// Sync Pinecone judges to PostgreSQL
// POST /api/court/sync/judges
// ---------------------------
router.post("/sync/judges", courtController.syncJudges);

// ---------------------------
// Sync Pinecone lawyers to PostgreSQL opponent_lawyers
// POST /api/court/sync/lawyers
// ---------------------------
router.post("/sync/lawyers", courtController.syncLawyers);

// ---------------------------
// Generate persuasive argument for lawyer
// POST /api/court/arguments/generate
// ---------------------------
router.post("/arguments/generate", courtController.generateArgument);

module.exports = router;
