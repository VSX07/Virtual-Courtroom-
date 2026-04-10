const axios = require("axios");
const cheerio = require("cheerio");
const { URL } = require("url");
const { cleanContent, chunkContent } = require("../utils/prepareText");
const { generateEmbedding, generateEmbeddings } = require("../services/embedding");
const { saveEmbedding, saveEmbeddingsBatch, searchSimilar, getDocumentEmbeddings, findCasesByJudge, findCasesByLawyer, listUniqueJudges, listUniqueLawyers } = require("../services/vectorStore");

// Helper: clean and normalize names (remove titles, extra spaces, noise)
function cleanName(name) {
  if (!name || typeof name !== "string") return null;
  
  // Remove common titles and prefixes
  let cleaned = name
    .replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.|Shri|Smt\.|Adv\.|Advocate|Justice|Hon'ble)\s+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  
  // Filter out noise patterns and locations
  const noisePatterns = [
    /^(In|For|The|And|Or|With|On|At|By|From|To)\s/i,
    /^(SLP|CRPIL|Vs|Versus|Author|Bench|Court|Daily Orders|Assets|Petitioner|Respondent)/i,
    /^(New Delhi|Mumbai|Chennai|Kolkata|Bangalore|Hyderabad|Delhi|India)$/i, // common locations
    /\d{4,}/, // contains 4+ digits
  ];
  
  for (const pattern of noisePatterns) {
    if (pattern.test(cleaned)) return null;
  }
  
  // Must have at least one alpha character at end and reasonable length (allow initials like "A. K. Patnaik")
  if (!/[A-Za-z]/.test(cleaned) || cleaned.length < 3 || cleaned.length > 80) return null;
  
  return cleaned;
}

// Helper: extract lawyer names from petitioner/respondent text
function extractLawyersFromText(text) {
  if (!text || typeof text !== "string") return [];
  const results = new Set();

  // Common patterns: 'Adv. Name', 'Advocate Name', 'Mr. Name', 'Ms. Name' when prefixed with Adv
  const advRegex = /Adv(?:\.|ocate)?\s+([A-Z][A-Za-z\-\.\s]{2,80})/g;
  let m;
  while ((m = advRegex.exec(text)) !== null) {
    const cleaned = cleanName(m[1]);
    if (cleaned) results.add(cleaned);
  }

  // Look for 'for the Petitioner/Respondent: Name' or 'Represented by Name'
  const repRegex = /(?:Represented by|for the|for\s+the)\s+(?:Petitioner|Respondent)?\s*[:\-]?\s*([A-Z][A-Za-z\-\.\s]{2,80})/gi;
  while ((m = repRegex.exec(text)) !== null) {
    if (m[1]) {
      const cleaned = cleanName(m[1]);
      if (cleaned) results.add(cleaned);
    }
  }

  // Fallback: capture capitalized name sequences separated by commas in petitioner/respondent
  const capsRegex = /([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})/g;
  // limit matches to avoid noise
  let count = 0;
  while ((m = capsRegex.exec(text)) !== null && count < 6) {
    const candidate = m[1].trim();
    // avoid adding long headings like 'Supreme Court'
    if (/Court|Supreme|Bench|Author|Author:/.test(candidate)) continue;
    const cleaned = cleanName(candidate);
    if (cleaned) results.add(cleaned);
    count++;
  }

  return Array.from(results).slice(0, 10);
}

// Helper: fetch search results from indiankanoon.org
async function fetchSearchHtml(query) {
  // Use plain formInput text search (keyword search across judge/lawyer/case content)
  // Example: https://indiankanoon.org/search/?formInput=harshad+govardhan+sondagar
  const searchUrl = `https://indiankanoon.org/search/?formInput=${encodeURIComponent(query.replace(/\s+/g, "+"))}`;

  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: "https://indiankanoon.org/",
  };

  try {
    const resp = await axios.get(searchUrl, { timeout: 15000, headers });
    if (resp.status === 200 && resp.data && resp.data.length > 500) {
      return { html: resp.data, url: searchUrl };
    }
  } catch (err) {
    console.error("Fetch error:", err.message);
    throw new Error(`Failed to fetch from indiankanoon.org: ${err.message}`);
  }

  throw new Error("No data received from indiankanoon.org");
}

function absolutify(href, base) {
  try {
    return new URL(href, base).toString();
  } catch (e) {
    return href;
  }
}

async function parseSearchResults(html, baseUrl) {
  const $ = cheerio.load(html);
  const results = [];
  const seen = new Set();

  // Indian Kanoon wraps search results in divs with specific classes
  // Look for result divs that contain document links
  
  // Try to find case result blocks (usually in divs with class like "result" or similar)
  $("div").each((i, el) => {
    const $el = $(el);
    
    // Check if this div contains a case link
    const caseLink = $el.find("a[href*='/doc/']").first();
    if (caseLink.length > 0) {
      const href = caseLink.attr("href");
      const title = caseLink.text().trim();
      
      // Also try to get the case summary/snippet from nearby text
      const summary = $el.find("div, span").text().trim().substring(0, 200);
      
      if (href && title && title.length > 5) {
        const absUrl = absolutify(href, baseUrl);
        const key = absUrl;
        
        if (!seen.has(key)) {
          seen.add(key);
          results.push({
            title: title,
            link: absUrl,
            snippet: summary && summary !== title ? summary : undefined,
          });
        }
      }
    }

    if (results.length >= 20) return false;
  });

  // Fallback: extract any links to case documents
  if (results.length === 0) {
    $("a[href*='/doc/']").each((i, el) => {
      const href = $(el).attr("href");
      const text = $(el).text().trim();
      
      if (href && text && text.length > 5) {
        const absUrl = absolutify(href, baseUrl);
        const key = absUrl;
        
        if (!seen.has(key)) {
          seen.add(key);
          results.push({
            title: text,
            link: absUrl,
          });
        }
      }

      if (results.length >= 20) return false;
    });
  }

  return results;
}

exports.searchByJudge = async (req, res) => {
  const q = (req.query.q || "").trim();
  if (!q) return res.status(400).json({ error: "Query parameter 'q' is required" });

  try {
    const { html, url } = await fetchSearchHtml(q);
    const results = await parseSearchResults(html, url);
    return res.json({ source: "indiankanoon.org", query: q, url, results });
  } catch (err) {
    console.error("searchByJudge error:", err.message || err);
    return res.status(502).json({ error: "Failed to fetch results from indiankanoon.org", details: err.message });
  }
};

// Virtual courtroom RAG endpoint handler — enhanced with judge & lawyer history
exports.virtualHearing = async (req, res) => {
  const { judge = "Hon'ble Judge", lawyer = "Defense Counsel", caseFacts, topK = 5 } = req.body || {};

  if (!caseFacts || typeof caseFacts !== "string" || caseFacts.trim().length === 0) {
    return res.status(400).json({ error: "Request body must include non-empty 'caseFacts' string" });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: "Gemini API key not configured" });
  }

  try {
    // 1. Fetch Judge and Lawyer histories
    let judgeHistory = [];
    let lawyerHistory = [];
    try {
      if (judge && judge !== "Hon'ble Judge") {
        judgeHistory = await findCasesByJudge(judge, 10);
      }
    } catch (e) {
      console.warn("judgeHistory fetch failed:", e.message || e);
    }
    try {
      if (lawyer && lawyer !== "Defense Counsel") {
        lawyerHistory = await findCasesByLawyer(lawyer, 10);
      }
    } catch (e) {
      console.warn("lawyerHistory fetch failed:", e.message || e);
    }

    // 2. Retrieve relevant cases for the new facts using semantic search
    const queryEmbedding = await generateEmbedding(caseFacts);
    const similar = await searchSimilar(queryEmbedding, parseInt(topK) || 5);

    const similarCasesText = (similar || [])
      .map((m, i) => `Case ${i + 1}: ${m.title || m.docId}\n${(m.text || "").slice(0, 500)}...`)
      .join("\n\n");

    const judgeHistoryText = (judgeHistory || [])
      .map((c, i) => `J${i + 1}: ${c.title || c.docId}\n${(c.snippet || "").slice(0, 350)}...`)
      .join("\n\n") || "No judge history found.";

    const lawyerHistoryText = (lawyerHistory || [])
      .map((c, i) => `L${i + 1}: ${c.title || c.docId}\n${(c.snippet || "").slice(0, 350)}...`)
      .join("\n\n") || "No lawyer history found.";

    // 3. Build final prompt
    const prompt = `You are a virtual court AI. Use real case history to simulate a realistic hearing.

Judge selected: ${judge}
Past Judgements:
${judgeHistoryText}

Lawyer selected: ${lawyer}
Previous Cases Handled:
${lawyerHistoryText}

Relevant Related Cases:
${similarCasesText}

New case facts:
${caseFacts}

Generate:
1. Judge opening remarks based on past ruling pattern
2. Defense opening from lawyer style history
3. How this judge is likely to approach the issue
4. Predict argument flow

Respond like a court script:
👨‍⚖ Judge: ...
🧑‍⚖ Lawyer 1: ...
🧑‍💼 Lawyer 2: ...
`;

    // 4. Call Google Gemini Chat Completion
    const { GoogleGenerativeAI } = require("@google/generative-ai");
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

    const modelObj = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    const result = await modelObj.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 1500 }
    });

    const hearing = result.response.text() || "";

    return res.json({
      source: "AI RAG Virtual Court",
      judge,
      lawyer,
      used_history: {
        judge_cases: (judgeHistory || []).length,
        lawyer_cases: (lawyerHistory || []).length,
      },
      hearing,
      retrieved_similar: similar,
      action_needed: {
        type: "argument_generation_available",
        message: `${judge} has asked ${lawyer} to present arguments. You can generate a persuasive argument now.`,
        endpoint: "/api/court/arguments/generate",
        generate_button: {
          label: "🎯 Generate Winning Argument",
          payload: {
            judge,
            lawyer,
            caseFacts,
            against: "opposing counsel",
            topK: 5,
          },
        },
      },
    });
  } catch (err) {
    console.error("virtualHearing error:", err.message || err);
    return res.status(502).json({ error: "Virtual hearing failed", details: err.message });
  }
};

// Helper: fetch and parse full judgment content from indiankanoon.org/doc/*
async function fetchJudgmentContent(docUrl) {
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: "https://indiankanoon.org/",
  };

  try {
    const resp = await axios.get(docUrl, { timeout: 15000, headers });
    if (resp.status === 200 && resp.data && resp.data.length > 300) {
      return resp.data;
    }
  } catch (err) {
    console.error("Fetch judgment error:", err.message);
    throw new Error(`Failed to fetch judgment from ${docUrl}: ${err.message}`);
  }

  throw new Error("No data received from indiankanoon.org");
}

async function parseJudgmentContent(html) {
  const $ = cheerio.load(html);
  const judgment = {};

  // Extract case title/heading
  const title = $("h1, h2, .case-title, [class*='title']").first().text().trim();
  judgment.title = cleanContent(title) || "Unknown Case";

  // Extract court name
  const court = $("[class*='court'], [class*='bench']").first().text().trim();
  judgment.court = cleanContent(court) || "Unknown Court";

  // Extract date - look for date patterns
  const datePattern = /(\d{1,2}\s+\w+,?\s+\d{4})|(\d{1,2}[-/]\d{1,2}[-/]\d{4})/;
  const dateMatch = html.match(datePattern);
  judgment.date = dateMatch ? dateMatch[0] : "Unknown Date";

  // Extract judge names - prioritize HTML structure elements
  const judges = [];
  
  // Pattern 1: Extract from doc_author or doc_bench class (structured data)
  const authorText = $(".doc_author").text().trim();
  const benchText = $(".doc_bench").text().trim();
  
  if (authorText) {
    const authorMatch = authorText.match(/Author:\s*(.+)/i);
    if (authorMatch) {
      const name = cleanName(authorMatch[1].trim());
      if (name && !judges.includes(name)) {
        judges.push(name);
      }
    }
  }
  
  if (benchText) {
    const benchMatch = benchText.match(/Bench:\s*(.+)/i);
    if (benchMatch) {
      const name = cleanName(benchMatch[1].trim());
      if (name && !judges.includes(name)) {
        judges.push(name);
      }
    }
  }
  
  // Pattern 2: Fall back to text patterns if no judges found
  if (judges.length === 0) {
    const judgePattern1 = /(?:Justice|Hon'ble|Honourable)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/gi;
    let match;
    while ((match = judgePattern1.exec(html)) !== null && judges.length < 5) {
      const name = cleanName(match[1].trim());
      if (name && !judges.includes(name)) {
        judges.push(name);
      }
    }
  }
  
  // Pattern 3: Names ending with "J."
  if (judges.length === 0) {
    const judgePattern2 = /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*),?\s+J\./gi;
    let match;
    while ((match = judgePattern2.exec(html)) !== null && judges.length < 5) {
      const name = cleanName(match[1].trim());
      if (name && !judges.includes(name)) {
        judges.push(name);
      }
    }
  }
  
  judgment.judges = judges.length > 0 ? judges : ["Unknown"];
  judgment.judgeName = judgment.judges && judgment.judges.length > 0 ? judgment.judges[0] : "Unknown";

  // Extract parties (petitioner vs respondent)
  const mainContent = $("body").text() || html;
  const vsPattern = /([A-Z][A-Za-z\s&.,\-']*?)\s+(?:vs?\.?|Versus)\s+([A-Z][A-Za-z\s&.,\-']*?)(?:\s+on\s+|\n|$)/i;
  const vsMatch = mainContent.match(vsPattern);
  judgment.petitioner = vsMatch ? cleanContent(vsMatch[1].trim()) : "Unknown";
  judgment.respondent = vsMatch ? cleanContent(vsMatch[2].trim()) : "Unknown";

  // Extract lawyer names from petitioner/respondent sections
  const lawyersFound = new Set();
  if (judgment.petitioner && judgment.petitioner !== "Unknown") {
    extractLawyersFromText(judgment.petitioner).forEach((n) => lawyersFound.add(n));
  }
  if (judgment.respondent && judgment.respondent !== "Unknown") {
    extractLawyersFromText(judgment.respondent).forEach((n) => lawyersFound.add(n));
  }
  // Also try to parse nearby mainContent for lawyer mentions
  extractLawyersFromText(mainContent).forEach((n) => lawyersFound.add(n));
  judgment.lawyers = Array.from(lawyersFound);

  // Extract full judgment text - get main content sections
  let fullText = "";
  
  // Try common content containers
  const contentSelectors = [
    "article",
    "[class*='content']",
    "[class*='judgment']",
    "[class*='decision']",
    "#content",
    ".main",
  ];

  for (const selector of contentSelectors) {
    const content = $(selector).text().trim();
    if (content && content.length > fullText.length) {
      fullText = content;
    }
  }

  // Fallback: get body text if no specific container found
  if (fullText.length < 200) {
    fullText = $("body").text().trim();
  }

  // Clean up and limit text
  fullText = cleanContent(fullText).substring(0, 5000); // Limit to first 5000 chars for API response

  judgment.content = fullText;

  return judgment;
}

exports.getCaseDetails = async (req, res) => {
  const { docId, url, chunks } = req.query;

  // Accept either docId (e.g., "176039345") or full URL
  let docUrl = url;
  if (!docUrl && docId) {
    docUrl = `https://indiankanoon.org/doc/${docId}/`;
  }

  if (!docUrl) {
    return res.status(400).json({ error: "Either 'url' or 'docId' query parameter is required" });
  }

  // Validate it's an indiankanoon URL
  if (!docUrl.includes("indiankanoon.org")) {
    return res.status(400).json({ error: "URL must be from indiankanoon.org" });
  }

  try {
    const html = await fetchJudgmentContent(docUrl);
    const judgment = await parseJudgmentContent(html);

    // If chunks=true, split content into smaller chunks for easier processing
    if (chunks === "true") {
      judgment.contentChunks = chunkContent(judgment.content, 2000);
      delete judgment.content; // Remove full content if chunked
    }

    return res.json({ source: "indiankanoon.org", url: docUrl, ...judgment });
  } catch (err) {
    console.error("getCaseDetails error:", err.message || err);
    return res.status(502).json({ error: "Failed to fetch case details", details: err.message });
  }
};

// Return stored vectors (with metadata) for a given docId from Pinecone
exports.getCaseVectors = async (req, res) => {
  const { docId } = req.query;
  if (!docId) return res.status(400).json({ error: "Query parameter 'docId' is required" });

  try {
    const matches = await getDocumentEmbeddings(docId);
    return res.json({ docId, count: matches.length, matches });
  } catch (err) {
    console.error("getCaseVectors error:", err.message || err);
    return res.status(502).json({ error: "Failed to retrieve vectors for docId", details: err.message });
  }
};

// GET /api/court/judge/history?name=
exports.judgeHistory = async (req, res) => {
  const name = (req.query.name || "").trim();
  if (!name) return res.status(400).json({ error: "Query parameter 'name' is required" });

  try {
    const cases = await findCasesByJudge(name, 10);
    return res.json({ judge: name, count: cases.length, cases });
  } catch (err) {
    console.error("judgeHistory error:", err.message || err);
    return res.status(502).json({ error: "Failed to fetch judge history", details: err.message });
  }
};

// GET /api/court/lawyer/history?name=
exports.lawyerHistory = async (req, res) => {
  const name = (req.query.name || "").trim();
  if (!name) return res.status(400).json({ error: "Query parameter 'name' is required" });

  try {
    const cases = await findCasesByLawyer(name, 10);
    return res.json({ lawyer: name, count: cases.length, cases });
  } catch (err) {
    console.error("lawyerHistory error:", err.message || err);
    return res.status(502).json({ error: "Failed to fetch lawyer history", details: err.message });
  }
};

// GET /api/court/judges (list unique judges from Pinecone)
exports.getUniqueJudges = async (req, res) => {
  try {
    const list = await listUniqueJudges(2000);
    const out = list.map((name, i) => ({ id: i, name }));
    return res.json(out);
  } catch (err) {
    console.error('getUniqueJudges error:', err.message || err);
    return res.status(502).json({ error: 'Failed to fetch judges', details: err.message });
  }
};

// GET /api/court/lawyers (list unique lawyers from Pinecone)
exports.getUniqueLawyers = async (req, res) => {
  try {
    const list = await listUniqueLawyers(2000);
    const out = list.map((name, i) => ({ id: i, name }));
    return res.json(out);
  } catch (err) {
    console.error('getUniqueLawyers error:', err.message || err);
    return res.status(502).json({ error: 'Failed to fetch lawyers', details: err.message });
  }
};

// POST /api/court/sync/judges - sync Pinecone judges to PostgreSQL
exports.syncJudges = async (req, res) => {
  const { pgPool } = require('../config/db');
  try {
    const pineconeJudges = await listUniqueJudges(2000);
    let inserted = 0;
    let skipped = 0;
    let filtered = 0;

    for (const rawName of pineconeJudges) {
      const name = cleanName(rawName);
      if (!name) {
        filtered++;
        continue;
      }
      
      const existing = await pgPool.query('SELECT id FROM judges WHERE name = $1', [name]);
      if (existing.rowCount === 0) {
        await pgPool.query('INSERT INTO judges (name) VALUES ($1)', [name]);
        inserted++;
      } else {
        skipped++;
      }
    }

    const allJudges = await pgPool.query('SELECT * FROM judges ORDER BY name');
    return res.json({ inserted, skipped, filtered, total: allJudges.rowCount, judges: allJudges.rows });
  } catch (err) {
    console.error('syncJudges error:', err.message || err);
    return res.status(502).json({ error: 'Failed to sync judges', details: err.message });
  }
};

// POST /api/court/sync/lawyers - sync Pinecone lawyers to PostgreSQL opponent_lawyers
exports.syncLawyers = async (req, res) => {
  const { pgPool } = require('../config/db');
  try {
    const pineconeLawyers = await listUniqueLawyers(2000);
    let inserted = 0;
    let skipped = 0;
    let filtered = 0;

    for (const rawName of pineconeLawyers) {
      const name = cleanName(rawName);
      if (!name) {
        filtered++;
        continue;
      }
      
      const existing = await pgPool.query('SELECT id FROM opponent_lawyers WHERE name = $1', [name]);
      if (existing.rowCount === 0) {
        await pgPool.query('INSERT INTO opponent_lawyers (name) VALUES ($1)', [name]);
        inserted++;
      } else {
        skipped++;
      }
    }

    const allLawyers = await pgPool.query('SELECT * FROM opponent_lawyers ORDER BY name');
    return res.json({ inserted, skipped, filtered, total: allLawyers.rowCount, lawyers: allLawyers.rows });
  } catch (err) {
    console.error('syncLawyers error:', err.message || err);
    return res.status(502).json({ error: 'Failed to sync lawyers', details: err.message });
  }
};

// Generate embeddings for case content (useful for semantic search and RAG)
exports.embedCaseContent = async (req, res) => {
  const { docId, url, useChunks } = req.query;

  // Accept either docId or full URL
  let docUrl = url;
  if (!docUrl && docId) {
    docUrl = `https://indiankanoon.org/doc/${docId}/`;
  }

  if (!docUrl) {
    return res.status(400).json({ error: "Either 'url' or 'docId' query parameter is required" });
  }

  // Validate it's an indiankanoon URL
  if (!docUrl.includes("indiankanoon.org")) {
    return res.status(400).json({ error: "URL must be from indiankanoon.org" });
  }

  try {
    // Fetch judgment content
    const html = await fetchJudgmentContent(docUrl);
    const judgment = await parseJudgmentContent(html);

    let embeddings = [];
    let metadata = {
      title: judgment.title,
      court: judgment.court,
      date: judgment.date,
      judges: judgment.judges,
      petitioner: judgment.petitioner,
      respondent: judgment.respondent,
      url: docUrl,
    };

    // Generate embeddings for chunks or full content
    if (useChunks === "true") {
      const chunks = chunkContent(judgment.content, 2000);
      embeddings = await generateEmbeddings(chunks);

      // Save embeddings to vector DB
      if (process.env.PINECONE_API_KEY) {
        const embeddingsToSave = chunks.map((chunk, idx) => ({
          docId,
          text: chunk,
          vector: embeddings[idx],
          index: idx,
          metadata: {
            title: judgment.title,
            court: judgment.court,
            date: judgment.date,
            judges: judgment.judges,
            judge: judgment.judgeName,
            lawyers: judgment.lawyers,
            petitioner: judgment.petitioner,
            respondent: judgment.respondent,
            url: docUrl,
          },
        }));

        try {
          await saveEmbeddingsBatch(embeddingsToSave);
          metadata.saved_to_vector_db = true;
        } catch (err) {
          console.warn("Vector DB save failed:", err.message);
          metadata.saved_to_vector_db = false;
          metadata.vector_db_error = err.message;
        }
      }

      metadata.chunks = chunks.map((chunk, idx) => ({
        index: idx,
        text: chunk.substring(0, 500), // Return first 500 chars only
      }));
    } else {
      // Generate single embedding for full content
      const embedding = await generateEmbedding(judgment.content);
      metadata.embedding = embedding;

      // Save to vector DB
      if (process.env.PINECONE_API_KEY) {
        try {
          await saveEmbedding(docId, judgment.content, embedding, 0, {
            title: judgment.title,
            court: judgment.court,
            date: judgment.date,
            judges: judgment.judges,
            judge: judgment.judgeName,
            lawyers: judgment.lawyers,
            petitioner: judgment.petitioner,
            respondent: judgment.respondent,
            url: docUrl,
          });
          metadata.saved_to_vector_db = true;
        } catch (err) {
          console.warn("Vector DB save failed:", err.message);
          metadata.saved_to_vector_db = false;
          metadata.vector_db_error = err.message;
        }
      }
    }

    return res.json({
      source: "indiankanoon.org",
      ...metadata,
    });
  } catch (err) {
    console.error("embedCaseContent error:", err.message || err);
    return res.status(502).json({ error: "Failed to generate embeddings", details: err.message });
  }
};

// Search for similar cases using semantic similarity (RAG)
exports.searchSimilarCases = async (req, res) => {
  const { query, topK } = req.query;
  const k = parseInt(topK) || 5;

  if (!query) {
    return res.status(400).json({ error: "Query parameter 'query' is required" });
  }

  if (!process.env.PINECONE_API_KEY) {
    return res.status(400).json({ error: "Pinecone API key not configured" });
  }

  try {
    // Generate embedding for the query
    const queryEmbedding = await generateEmbedding(query);

    // Search similar embeddings in vector DB
    const results = await searchSimilar(queryEmbedding, k);

    return res.json({
      query,
      similar_cases: results.map((result) => ({
        doc_id: result.docId,
        chunk_index: result.index,
        similarity_score: (result.score * 100).toFixed(2) + "%",
        title: result.title,
        court: result.court,
        date: result.date,
        snippet: result.text?.substring(0, 300),
      })),
    });
  } catch (err) {
    console.error("searchSimilarCases error:", err.message || err);
    return res.status(502).json({ error: "Failed to search similar cases", details: err.message });
  }
};

// POST /api/court/arguments/generate - Generate persuasive argument for lawyer using RAG
exports.generateArgument = async (req, res) => {
  const { judge = "Hon'ble Judge", lawyer = "Defense Counsel", caseFacts, against = "Opposing Party", topK = 5 } = req.body || {};

  if (!caseFacts || typeof caseFacts !== "string" || caseFacts.trim().length === 0) {
    return res.status(400).json({ error: "Request body must include non-empty 'caseFacts' string" });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: "Gemini API key not configured" });
  }

  try {
    // 1. Fetch lawyer's case history
    let lawyerHistory = [];
    try {
      if (lawyer && lawyer !== "Defense Counsel") {
        const { findCasesByLawyer } = require('../services/vectorStore');
        lawyerHistory = await findCasesByLawyer(lawyer, 10);
      }
    } catch (e) {
      console.warn("lawyerHistory fetch failed:", e.message || e);
    }

    // 2. Generate embedding for case facts and search for similar cases
    const { generateEmbedding } = require('../services/embedding');
    const { searchSimilar } = require('../services/vectorStore');

    let similar = [];
    try {
      const embedding = await generateEmbedding(caseFacts);
      similar = await searchSimilar(embedding, topK);
    } catch (e) {
      console.warn("Semantic search failed:", e.message || e);
    }

    // 3. Compile context from similar cases and lawyer history
    let context = "";
    if (similar && similar.length > 0) {
      context = "# Precedent Cases:\n";
      similar.forEach((item, idx) => {
        context += `\n## Case ${idx + 1}:\n${item.text.substring(0, 500)}\n`;
      });
    }

    // 4. Build persuasive argument prompt
    const prompt = `You are an expert legal advocate representing a client before ${judge}. Your client is involved in the following case:

**Case Facts:**
${caseFacts}

**Your Client's Position:** 
${lawyer} is representing the petitioner/complainant against ${against}.

**Precedent Cases (from court database):**
${context || "No similar precedents found in the database."}

${lawyerHistory && lawyerHistory.length > 0 ? `
**${lawyer}'s Past Cases (showing legal track record):**
${lawyerHistory.slice(0, 3).map((h, i) => `${i + 1}. ${h.title || "Case"} - Decided by ${h.judge || "Unknown Judge"}`).join("\n")}
` : ""}

**Task:** Generate a compelling, legally sound argument that:
1. Clearly states the legal position and facts
2. Cites relevant precedent cases from the database
3. Addresses potential counter-arguments
4. Uses persuasive legal language
5. Concludes with clear relief sought

Format the argument as if ${lawyer} is presenting directly to the court. Make it professional, strategic, and persuasive to win the case.`;

    // 5. Call Google Gemini Chat Completion
    const { GoogleGenerativeAI } = require("@google/generative-ai");
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

    const modelObj = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    const result = await modelObj.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 2000 }
    });

    const argument = result.response.text() || "";

    return res.json({
      lawyer,
      judge,
      against,
      argument,
      context_used: {
        similar_cases: (similar || []).length,
        lawyer_history: (lawyerHistory || []).length,
      },
    });
  } catch (err) {
    console.error("generateArgument error:", err.message || err);
    return res.status(502).json({ error: "Failed to generate argument", details: err.message });
  }
};

