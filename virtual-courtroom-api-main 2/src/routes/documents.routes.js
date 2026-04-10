const express = require("express");
const multer = require("multer");
const pdfParse = require("pdf-parse");

const router = express.Router();

// Set up Multer for memory storage
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// POST /api/documents/upload - Upload a PDF and parse its contents using OCR / extract text
router.post("/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No document file uploaded." });
    }

    if (req.file.mimetype !== "application/pdf") {
      return res.status(400).json({ error: "Only PDFs are supported for document processing." });
    }

    // Parse the PDF
    const data = await pdfParse(req.file.buffer);

    res.json({
      message: "Document successfully processed.",
      metadata: req.file.originalname,
      numpages: data.numpages,
      extractedContent: data.text,
    });
  } catch (error) {
    console.error("❌ Document upload error:", error);
    res.status(500).json({ error: "Internal Server Error during document processing." });
  }
});

module.exports = router;
