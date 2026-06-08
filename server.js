const path = require("path");
const os = require("os");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
app.use(express.static(path.join(__dirname, "public")));

const server = http.createServer(app);
const io = new Server(server);

/**
 * In-memory game state.
 * rooms = {
 *   ABCD: {
 *     hostId: socketId,
 *     players: { socketId: { name, score } },
 *     currentQuestion: { id, text } | null,
 *     // answers for the current question: socketId -> { name, answer, graded }
 *     answers: { socketId: { name, answer, graded } }
 *   }
 * }
 */
const rooms = {};

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no easily-confused chars

function makeCode() {
  let code;
  do {
    code = "";
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
  } while (rooms[code]);
  return code;
}

function scoreboard(room) {
  return Object.entries(room.players)
    .map(([id, p]) => ({ id, name: p.name, score: p.score }))
    .sort((a, b) => b.score - a.score);
}

function playerList(room) {
  return Object.entries(room.players).map(([id, p]) => ({ id, name: p.name }));
}

io.on("connection", (socket) => {
  // ---- Host creates a room ----
  socket.on("create_room", () => {
    const code = makeCode();
    rooms[code] = {
      hostId: socket.id,
      players: {},
      currentQuestion: null,
      answers: {},
    };
    socket.join(code);
    socket.data.code = code;
    socket.data.role = "host";
    socket.emit("room_created", { code });
  });

  // ---- Participant joins a room ----
  socket.on("join_room", ({ code, name }) => {
    code = (code || "").toUpperCase().trim();
    name = (name || "").trim();
    const room = rooms[code];

    if (!room) return socket.emit("join_error", "That room code doesn't exist.");
    if (!name) return socket.emit("join_error", "Please enter a name.");

    const nameTaken = Object.values(room.players).some(
      (p) => p.name.toLowerCase() === name.toLowerCase()
    );
    if (nameTaken) return socket.emit("join_error", "That name is already taken.");

    room.players[socket.id] = { name, score: 0 };
    socket.join(code);
    socket.data.code = code;
    socket.data.role = "player";

    socket.emit("join_success", { code, name });

    // Send current question immediately if one is active.
    if (room.currentQuestion) {
      const alreadyAnswered = !!room.answers[socket.id];
      socket.emit("new_question", {
        ...room.currentQuestion,
        alreadyAnswered,
      });
    }

    io.to(room.hostId).emit("players_update", playerList(room));
    io.to(code).emit("scoreboard", scoreboard(room));
  });

  // ---- Host sends a new question ----
  socket.on("new_question", ({ text }) => {
    const code = socket.data.code;
    const room = rooms[code];
    if (!room || room.hostId !== socket.id) return;
    text = (text || "").trim();
    if (!text) return;

    room.currentQuestion = { id: Date.now().toString(), text };
    room.answers = {};

    io.to(code).emit("new_question", { ...room.currentQuestion, alreadyAnswered: false });
    socket.emit("answers_cleared");
  });

  // ---- Participant submits an answer ----
  socket.on("submit_answer", ({ answer }) => {
    const code = socket.data.code;
    const room = rooms[code];
    if (!room || !room.currentQuestion) return;
    const player = room.players[socket.id];
    if (!player) return;

    answer = (answer || "").trim();
    if (!answer) return;

    room.answers[socket.id] = { name: player.name, answer, graded: false };
    socket.emit("answer_confirmed");

    io.to(room.hostId).emit("answer_received", {
      id: socket.id,
      name: player.name,
      answer,
    });
  });

  // ---- Host awards points to a participant ----
  socket.on("award_points", ({ playerId, points }) => {
    const code = socket.data.code;
    const room = rooms[code];
    if (!room || room.hostId !== socket.id) return;
    const player = room.players[playerId];
    if (!player) return;

    points = Number(points) || 0;
    player.score += points;
    if (room.answers[playerId]) room.answers[playerId].graded = true;

    io.to(code).emit("scoreboard", scoreboard(room));
    io.to(room.hostId).emit("answer_graded", { playerId, score: player.score });

    // Notify the specific player they earned points.
    io.to(playerId).emit("points_awarded", { points, total: player.score });
  });

  // ---- Host ends the game ----
  socket.on("end_game", () => {
    const code = socket.data.code;
    const room = rooms[code];
    if (!room || room.hostId !== socket.id) return;
    room.currentQuestion = null;
    room.answers = {};
    io.to(code).emit("game_over", scoreboard(room));
  });

  // ---- Host kicks a player ----
  socket.on("kick_player", ({ playerId }) => {
    const code = socket.data.code;
    const room = rooms[code];
    if (!room || room.hostId !== socket.id) return;
    if (room.players[playerId]) {
      delete room.players[playerId];
      delete room.answers[playerId];
      io.to(playerId).emit("kicked");
      io.to(room.hostId).emit("players_update", playerList(room));
      io.to(code).emit("scoreboard", scoreboard(room));
    }
  });

  // ---- Disconnect handling ----
  socket.on("disconnect", () => {
    const code = socket.data.code;
    const room = rooms[code];
    if (!room) return;

    if (room.hostId === socket.id) {
      // Host left: close the room and notify everyone.
      io.to(code).emit("room_closed");
      delete rooms[code];
    } else if (room.players[socket.id]) {
      delete room.players[socket.id];
      delete room.answers[socket.id];
      io.to(room.hostId).emit("players_update", playerList(room));
      io.to(code).emit("scoreboard", scoreboard(room));
    }
  });
});

function lanAddresses(port) {
  const nets = os.networkInterfaces();
  const addrs = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        addrs.push(`http://${net.address}:${port}`);
      }
    }
  }
  return addrs;
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log("\n  Jaceri's Quiz Game is running!\n");
  console.log(`  Local:   http://localhost:${PORT}`);
  for (const addr of lanAddresses(PORT)) {
    console.log(`  Network: ${addr}   (share this on your Wi-Fi)`);
  }
  console.log("\n  On Railway, just open the generated public domain.\n");
});
