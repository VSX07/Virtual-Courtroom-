const express = require("express");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const router = express.Router();

let genAI;
if (process.env.GEMINI_API_KEY) {
  genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
}

// POST /api/translate - Multi-lingual AI translation endpoint
router.post("/", async (req, res) => {
  try {
    if (!genAI) {
      return res.status(500).json({ error: "GEMINI_API_KEY is not configured." });
    }

    const { text, targetLanguage } = req.body;

    if (!text || !targetLanguage) {
      return res.status(400).json({ error: "Text and targetLanguage are required." });
    }

    const prompt = `Translate the following legal text accurately into ${targetLanguage}:\n\n${text}`;

    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    const result = await model.generateContent(prompt);
    const translatedText = result.response.text();

    res.json({
      success: true,
      translatedText
    });
  } catch (error) {
    console.error("❌ Translation error:", error);
    res.status(500).json({ error: "Translation failed." });
  }
});

module.exports = router;
