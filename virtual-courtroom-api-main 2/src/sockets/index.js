const socketIo = require("socket.io");

const initSockets = (server) => {
  const io = socketIo(server, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  io.on("connection", (socket) => {
    console.log(`🔌 New client connected: ${socket.id}`);

    // Join a virtual courtroom
    socket.on("join-courtroom", (courtroomId) => {
      socket.join(courtroomId);
      console.log(`User ${socket.id} joined courtroom: ${courtroomId}`);
      io.to(courtroomId).emit("notification", `A new user joined courtroom ${courtroomId}`);
    });

    // Handle real-time arguments
    socket.on("send-argument", (data) => {
      const { courtroomId, sender, message } = data;
      console.log(`Argument in ${courtroomId} from ${sender}: ${message}`);
      
      // Broadcast to everyone else in the courtroom
      socket.to(courtroomId).emit("receive-argument", {
        sender,
        message,
        timestamp: new Date()
      });
    });

    socket.on("disconnect", () => {
      console.log(`❌ Client disconnected: ${socket.id}`);
    });
  });

  return io;
};

module.exports = { initSockets };
