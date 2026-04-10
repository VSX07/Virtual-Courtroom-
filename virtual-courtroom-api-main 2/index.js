// index.js
require("dotenv").config();
const app = require("./src/app");

const http = require("http");
const { initSockets } = require("./src/sockets");

const PORT = process.env.PORT || 3000;
const HOST = "0.0.0.0";

const server = http.createServer(app);

// Initialize WebSockets
initSockets(server);

server.listen(PORT, HOST, () => {
  console.log(`🚀 Server running on http://${HOST}:${PORT}`);
  console.log(`⚡ WebSocket Server initialized.`);
});
