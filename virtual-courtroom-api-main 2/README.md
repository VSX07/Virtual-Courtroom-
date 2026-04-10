# Virtual Courtroom API

AI-powered virtual courtroom system with RAG (Retrieval-Augmented Generation) for legal hearings and argument generation.

## Features

- 🎭 Virtual hearing simulation with AI judges and lawyers
- 🎯 AI-powered argument generation with precedent research
- ⚖️ Judge and lawyer case history tracking
- 🔍 Semantic search across legal documents
- 📚 Integration with IndianKanoon case database
- 🗄️ Vector database (Pinecone) for embeddings
- 🔗 PostgreSQL for relational data

## Tech Stack

- **Backend**: Node.js, Express
- **Databases**: MongoDB (auth), PostgreSQL (relational), Pinecone (vectors)
- **AI**: OpenAI GPT-4.1-mini, text-embedding-3-large
- **Scraping**: Axios, Cheerio
- **UI**: HTML/JavaScript (static demo)
## Roadmap & Future Enhancements

- 🔐 **Role-Based Access Control (RBAC)**: Secure APIs for different user roles (Admin, Judge, Lawyer, Client).
- 📄 **Advanced Document Processing**: Support for uploading and OCR-scanning PDFs (contracts, FIRs, court orders) automatically.
- ⚡ **Real-time WebSockets**: Implement live streaming and real-time chat for seamless remote virtual hearings.
- 📊 **Analytics Dashboard**: Visual analytics for case win-loss tracks, hearing durations, and precedent success rates.
- 🌐 **Multi-lingual AI Support**: Translation and language-processing capabilities for regional Indian languages.
- 🔗 **Tamper-Proof Evidence Auditing**: Digital signatures or Blockchain integration to verify evidence and case history integrity.

## Installation

```bash
npm install
```

## Environment Variables

Create a `.env` file:

```env
# Server
PORT=3000

# MongoDB
MONGO_URI=mongodb://localhost:27017/virtual_court

# PostgreSQL
PG_USER=harshsingh
PG_HOST=localhost
PG_DATABASE=virtual_court
PG_PASSWORD=
PG_PORT=5432

# OpenAI
OPENAI_API_KEY=your_openai_api_key

# Pinecone
PINECONE_API_KEY=your_pinecone_api_key
```

## Run

```bash
npm start
```

Server runs at: `http://localhost:3000`

## API Endpoints

### Virtual Courtroom
- `POST /api/court/virtual/hearing` - Start virtual hearing
- `POST /api/court/arguments/generate` - Generate winning argument

### Judges & Lawyers
- `GET /api/court/judges` - Get all judges
- `GET /api/court/lawyers` - Get all lawyers
- `GET /api/court/judge/history?name=name` - Judge case history
- `GET /api/court/lawyer/history?name=name` - Lawyer case history

### Case Management
- `GET /api/court/cases/search/judge?q=name` - Search cases by judge
- `GET /api/court/cases/details?docId=id` - Get case details
- `GET /api/court/cases/embed?docId=id&useChunks=true` - Embed case
- `GET /api/court/cases/search-similar?query=text&topK=5` - Semantic search

### Sync
- `POST /api/court/sync/judges` - Sync judges from Pinecone to PostgreSQL
- `POST /api/court/sync/lawyers` - Sync lawyers from Pinecone to PostgreSQL

## UI Demo

Access the web UI at: `http://localhost:3000/courtroom.html`

## License

MIT
