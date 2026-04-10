require("dotenv").config();
const { Pinecone } = require("@pinecone-database/pinecone");

const pc = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY,
});

async function initializeIndex() {
  try {
    const indexName = "judgments";

    // Check if the index already exists
    const indexesList = await pc.listIndexes();
    const exists = indexesList.indexes && indexesList.indexes.some((i) => i.name === indexName);

    if (exists) {
      console.log(`✅ Pinecone index "${indexName}" already exists.`);
      process.exit(0);
    }

    console.log(`⏳ Creating Pinecone index "${indexName}" (this might take a few moments)...`);

    await pc.createIndex({
      name: indexName,
      dimension: 1024, 
      metric: "cosine",
      spec: {
        serverless: {
          cloud: "aws",
          region: "us-east-1", 
        },
      },
    });

    console.log(`✅ Successfully created Pinecone index: "${indexName}"`);
    process.exit(0);
  } catch (err) {
    console.error("❌ Failed to create Pinecone index:", err.message);
    process.exit(1);
  }
}

initializeIndex();
