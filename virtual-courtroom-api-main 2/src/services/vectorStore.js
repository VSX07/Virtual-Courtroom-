// services/vectorStore.js
const { Pinecone } = require("@pinecone-database/pinecone");

const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY,
});

const INDEX_NAME = "judgments";

/**
 * Reduce 3072-dim OpenAI embedding to 1024-dim for Pinecone
 * Uses simple averaging over chunks of the vector
 */
function reduceEmbeddingDimensions(vector, targetDim = 1024) {
  if (vector.length <= targetDim) return vector;
  
  const reduced = new Array(targetDim).fill(0);
  const chunkSize = vector.length / targetDim;
  
  for (let i = 0; i < vector.length; i++) {
    const idx = Math.floor(i / chunkSize);
    if (idx < targetDim) {
      reduced[idx] += vector[i];
    }
  }
  
  // Average the values
  for (let i = 0; i < targetDim; i++) {
    reduced[i] /= Math.ceil(chunkSize);
  }
  
  return reduced;
}

/**
 * Save embedding to Pinecone vector database
 * Converts 3072-dim OpenAI embedding to 1024-dim for Pinecone
 * @param {string} docId - Document ID from indiankanoon.org
 * @param {string} text - Text chunk being embedded
 * @param {array} vector - Embedding vector (3072 dims for text-embedding-3-large)
 * @param {number} index - Chunk index for this document
 * @param {object} metadata - Additional metadata to store
 */
async function saveEmbedding(docId, text, vector, index, metadata = {}) {
  try {
    const indexObj = pinecone.Index(INDEX_NAME);

    const pointId = `${docId}-${index}`;
    const payload = {
      docId,
      index,
      text: text.substring(0, 1000), // Store first 1000 chars
      ...metadata,
    };

    // Reduce from 3072 to 1024 dimensions for Pinecone
    const reducedVector = reduceEmbeddingDimensions(vector, 1024);

    await indexObj.upsert([
      {
        id: pointId,
        values: reducedVector,
        metadata: payload,
      },
    ]);

    console.log(`✓ Saved embedding ${pointId} to Pinecone (1024 dims)`);
    return { success: true, pointId };
  } catch (err) {
    console.error("Error saving embedding to Pinecone:", err.message);
    throw new Error(`Failed to save embedding: ${err.message}`);
  }
}

/**
 * Save multiple embeddings in batch
 * @param {array} embeddings - Array of { docId, text, vector, index, metadata }
 */
async function saveEmbeddingsBatch(embeddings) {
  try {
    const indexObj = pinecone.Index(INDEX_NAME);

    const vectors = embeddings.map((emb) => ({
      id: `${emb.docId}-${emb.index}`,
      values: reduceEmbeddingDimensions(emb.vector, 1024), // Reduce to 1024 dims
      metadata: {
        docId: emb.docId,
        index: emb.index,
        text: emb.text.substring(0, 1000),
        ...emb.metadata,
      },
    }));

    await indexObj.upsert(vectors);

    console.log(`✓ Saved ${embeddings.length} embeddings to Pinecone (1024 dims each)`);
    return { success: true, count: embeddings.length };
  } catch (err) {
    console.error("Error saving embeddings batch to Pinecone:", err.message);
    throw new Error(`Failed to save embeddings: ${err.message}`);
  }
}

/**
 * Search for similar embeddings using semantic similarity
 * @param {array} queryVector - Query embedding vector (3072 dims from OpenAI)
 * @param {number} topK - Number of results to return (default: 5)
 * @param {object} filter - Metadata filter for results
 */
async function searchSimilar(queryVector, topK = 5, filter = null) {
  try {
    const indexObj = pinecone.Index(INDEX_NAME);

    // Reduce query vector to 1024 dims to match index
    const reducedQueryVector = reduceEmbeddingDimensions(queryVector, 1024);

    const results = await indexObj.query({
      vector: reducedQueryVector,
      topK,
      includeMetadata: true,
      filter,
    });

    return results.matches.map((match) => ({
      score: match.score,
      docId: match.metadata?.docId,
      index: match.metadata?.index,
      text: match.metadata?.text,
      title: match.metadata?.title,
      court: match.metadata?.court,
      date: match.metadata?.date,
    }));
  } catch (err) {
    console.error("Error searching embeddings:", err.message);
    throw new Error(`Failed to search embeddings: ${err.message}`);
  }
}

/**
 * Get all embeddings for a specific document
 * @param {string} docId - Document ID to retrieve embeddings for
 */
async function getDocumentEmbeddings(docId) {
  try {
    const indexObj = pinecone.Index(INDEX_NAME);

    // Pinecone's query API requires either a "vector" or an "id".
    // To return items filtered by metadata only, provide a dummy zero-vector
    // with the same dimensionality as the index (1024) so the filter is applied.
    const dummyVector = new Array(1024).fill(0);

    const results = await indexObj.query({
      vector: dummyVector,
      topK: 100,
      includeMetadata: true,
      filter: {
        docId: { $eq: docId },
      },
    });

    return results.matches.map((match) => ({
      id: match.id,
      index: match.metadata?.index,
      text: match.metadata?.text,
      title: match.metadata?.title,
      court: match.metadata?.court,
      date: match.metadata?.date,
      judge: match.metadata?.judge,
      lawyers: match.metadata?.lawyers,
      metadata: match.metadata,
      score: match.score,
    }));
  } catch (err) {
    console.error("Error retrieving document embeddings:", err.message);
    throw new Error(`Failed to retrieve embeddings: ${err.message}`);
  }
}

/**
 * Delete embeddings for a specific document
 * @param {string} docId - Document ID to delete
 * @param {number} maxIndex - Maximum chunk index for this document
 */
async function deleteDocumentEmbeddings(docId, maxIndex) {
  try {
    const indexObj = pinecone.Index(INDEX_NAME);

    const ids = Array.from({ length: maxIndex + 1 }, (_, i) => `${docId}-${i}`);
    await indexObj.deleteMany(ids);

    console.log(`✓ Deleted ${ids.length} embeddings for doc ${docId}`);
    return { success: true, deletedCount: ids.length };
  } catch (err) {
    console.error("Error deleting embeddings:", err.message);
    throw new Error(`Failed to delete embeddings: ${err.message}`);
  }
}

/**
 * Find recent unique cases decided by a judge (based on metadata.judge)
 * @param {string} judgeName
 * @param {number} limit
 */
async function findCasesByJudge(judgeName, limit = 10) {
  try {
    const indexObj = pinecone.Index(INDEX_NAME);
    const dummyVector = new Array(1024).fill(0);

    const results = await indexObj.query({
      vector: dummyVector,
      topK: 200,
      includeMetadata: true,
      filter: {
        judge: { $eq: judgeName },
      },
    });

    // Collect unique docIds and pick latest by date
    const docs = new Map();
    for (const m of results.matches || []) {
      const md = m.metadata || {};
      const id = md.docId || m.id;
      if (!id) continue;
      const existing = docs.get(id);
      const dateStr = md.date || "";
      const t = Date.parse(dateStr) || 0;
      if (!existing || t > existing._t) {
        docs.set(id, {
          docId: id,
          title: md.title,
          court: md.court,
          date: md.date,
          judge: md.judge || md.judges,
          lawyers: md.lawyers,
          snippet: md.text,
          _t: t,
        });
      }
    }

    const arr = Array.from(docs.values()).sort((a, b) => b._t - a._t).slice(0, limit);
    // clean out _t
    return arr.map(({ _t, ...rest }) => rest);
  } catch (err) {
    console.error("Error finding cases by judge:", err.message);
    throw new Error(`Failed to find cases by judge: ${err.message}`);
  }
}

/**
 * Find recent unique cases where a lawyer appeared (metadata.lawyers array contains the name)
 * @param {string} lawyerName
 * @param {number} limit
 */
async function findCasesByLawyer(lawyerName, limit = 10) {
  try {
    const indexObj = pinecone.Index(INDEX_NAME);
    const dummyVector = new Array(1024).fill(0);

    // Use $contains to match within array metadata where supported
    const results = await indexObj.query({
      vector: dummyVector,
      topK: 200,
      includeMetadata: true,
      filter: {
        lawyers: { $in: [lawyerName] },
      },
    });

    const docs = new Map();
    for (const m of results.matches || []) {
      const md = m.metadata || {};
      const id = md.docId || m.id;
      if (!id) continue;
      const existing = docs.get(id);
      const dateStr = md.date || "";
      const t = Date.parse(dateStr) || 0;
      if (!existing || t > existing._t) {
        docs.set(id, {
          docId: id,
          title: md.title,
          court: md.court,
          date: md.date,
          judge: md.judge || md.judges,
          lawyers: md.lawyers,
          snippet: md.text,
          _t: t,
        });
      }
    }

    const arr = Array.from(docs.values()).sort((a, b) => b._t - a._t).slice(0, limit);
    return arr.map(({ _t, ...rest }) => rest);
  } catch (err) {
    console.error("Error finding cases by lawyer:", err.message);
    throw new Error(`Failed to find cases by lawyer: ${err.message}`);
  }
}

/**
 * List unique judge names from index metadata
 * @param {number} topK
 */
async function listUniqueJudges(topK = 2000) {
  try {
    const indexObj = pinecone.Index(INDEX_NAME);
    const dummyVector = new Array(1024).fill(0);

    const results = await indexObj.query({
      vector: dummyVector,
      topK,
      includeMetadata: true,
    });

    const set = new Set();
    for (const m of results.matches || []) {
      const j = m.metadata?.judge;
      if (j && typeof j === 'string' && j.trim().length > 1) set.add(j.trim());
    }

    return Array.from(set);
  } catch (err) {
    console.error('Error listing unique judges:', err.message);
    throw new Error(`Failed to list judges: ${err.message}`);
  }
}

/**
 * List unique lawyer names from index metadata arrays
 * @param {number} topK
 */
async function listUniqueLawyers(topK = 2000) {
  try {
    const indexObj = pinecone.Index(INDEX_NAME);
    const dummyVector = new Array(1024).fill(0);

    const results = await indexObj.query({
      vector: dummyVector,
      topK,
      includeMetadata: true,
    });

    const set = new Set();
    for (const m of results.matches || []) {
      const arr = m.metadata?.lawyers;
      if (Array.isArray(arr)) {
        for (const name of arr) {
          if (name && typeof name === 'string' && name.trim().length > 2) set.add(name.trim());
        }
      }
    }

    return Array.from(set);
  } catch (err) {
    console.error('Error listing unique lawyers:', err.message);
    throw new Error(`Failed to list lawyers: ${err.message}`);
  }
}

module.exports = {
  saveEmbedding,
  saveEmbeddingsBatch,
  searchSimilar,
  getDocumentEmbeddings,
  deleteDocumentEmbeddings,
  // New helpers
  findCasesByJudge,
  findCasesByLawyer,
  listUniqueJudges,
  listUniqueLawyers,
};
