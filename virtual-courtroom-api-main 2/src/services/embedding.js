// services/embedding.js
const { GoogleGenerativeAI } = require("@google/generative-ai");

let genAI;
if (process.env.GEMINI_API_KEY) {
  genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
}

/**
 * Generate embedding vector for given text using Gemini
 * @param {string} text - The text to generate embedding for
 * @returns {Promise<array>} - Vector array (768 dimensions for text-embedding-004)
 */
async function generateEmbedding(text) {
  if (!text || text.trim().length === 0) {
    throw new Error("Text cannot be empty");
  }
  
  if (!genAI) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  try {
    const model = genAI.getGenerativeModel({ model: "gemini-embedding-001" });
    const result = await model.embedContent(text);
    const embedding = result.embedding;
    
    if (!embedding || !embedding.values) {
      throw new Error("No embedding returned from Gemini");
    }

    return embedding.values; // Returns vector array (768 dimensions)
  } catch (err) {
    console.error("Embedding generation error:", err.message);
    throw new Error(`Failed to generate embedding: ${err.message}`);
  }
}

/**
 * Generate embeddings for multiple texts using Gemini
 * @param {array} texts - Array of texts to embed
 * @returns {Promise<array>} - Array of embedding vectors
 */
async function generateEmbeddings(texts) {
  if (!Array.isArray(texts) || texts.length === 0) {
    throw new Error("Texts must be a non-empty array");
  }

  if (!genAI) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  try {
    const model = genAI.getGenerativeModel({ model: "gemini-embedding-001" });
    
    // Batch embed content via Promise.all
    const promises = texts.map((text) => model.embedContent(text));
    const results = await Promise.all(promises);
    
    // Extract embedding values
    return results.map(result => {
      if (!result.embedding || !result.embedding.values) {
        throw new Error("No embedding returned from Gemini in batch");
      }
      return result.embedding.values;
    });
  } catch (err) {
    console.error("Batch embedding generation error:", err.message);
    throw new Error(`Failed to generate embeddings: ${err.message}`);
  }
}

module.exports = {
  generateEmbedding,
  generateEmbeddings,
};
