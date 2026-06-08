const socket = io();

let roomCode = null;
const POINT_OPTIONS = [100, 200, 500, 1000];

// Track answers currently on screen: playerId -> { name, answer, graded }
const answers = {};

const el = (id) => document.getElementById(id);

function toast(msg) {
  const t = el("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add("hidden"), 2500);
}

socket.on("connect", () => {
  socket.emit("create_room");
});

socket.on("room_created", ({ code }) => {
  roomCode = code;
  el("roomCode").textContent = code;
  el("roomCodePill").textContent = code;
});

socket.on("players_update", (players) => {
  el("lobbyCount").textContent = players.length;
  const list = el("lobbyPlayers");
  if (players.length === 0) {
    list.innerHTML = '<li class="empty">Waiting for players…</li>';
    return;
  }
  list.innerHTML = players
    .map((p) => `<li class="chip">${escapeHtml(p.name)}</li>`)
    .join("");
});

el("startBtn").addEventListener("click", () => {
  el("lobby").classList.add("hidden");
  el("game").classList.remove("hidden");
});

el("sendBtn").addEventListener("click", sendQuestion);
el("questionInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) sendQuestion();
});

function sendQuestion() {
  const text = el("questionInput").value.trim();
  if (!text) return toast("Type a question first.");
  socket.emit("new_question", { text });
  el("currentQuestion").classList.remove("hidden");
  el("currentQuestionText").textContent = text;
  el("questionInput").value = "";
}

socket.on("answers_cleared", () => {
  for (const k of Object.keys(answers)) delete answers[k];
  renderAnswers();
});

socket.on("answer_received", ({ id, name, answer }) => {
  answers[id] = { name, answer, graded: false };
  renderAnswers();
});

socket.on("answer_graded", ({ playerId }) => {
  if (answers[playerId]) answers[playerId].graded = true;
  renderAnswers();
});

function renderAnswers() {
  const ids = Object.keys(answers);
  el("answerCount").textContent = ids.length;
  const list = el("answers");
  if (ids.length === 0) {
    list.innerHTML =
      '<li class="empty">Answers will appear here as players respond.</li>';
    return;
  }
  list.innerHTML = ids
    .map((id) => {
      const a = answers[id];
      const pointBtns = POINT_OPTIONS.map(
        (pts) =>
          `<button class="btn btn-points" data-id="${id}" data-points="${pts}">+${pts}</button>`
      ).join("");
      return `
        <li class="answer ${a.graded ? "graded" : ""}">
          <div class="answer-main">
            <span class="answer-name">${escapeHtml(a.name)}</span>
            <span class="answer-text">${escapeHtml(a.answer)}</span>
          </div>
          <div class="answer-actions">
            ${a.graded ? '<span class="badge ok">✓ awarded</span>' : pointBtns}
          </div>
        </li>`;
    })
    .join("");
}

el("answers").addEventListener("click", (e) => {
  const btn = e.target.closest(".btn-points");
  if (!btn) return;
  const playerId = btn.dataset.id;
  const points = Number(btn.dataset.points);
  socket.emit("award_points", { playerId, points });
});

socket.on("scoreboard", (rows) => {
  renderBoard(el("scoreboard"), rows, "No scores yet.");
});

function renderBoard(board, rows, emptyMsg) {
  if (!rows || rows.length === 0) {
    board.innerHTML = `<li class="empty">${emptyMsg}</li>`;
    return;
  }
  const medals = ["gold", "silver", "bronze"];
  board.innerHTML = rows
    .map(
      (r, i) => `
      <li class="score-row ${i === 0 ? "leader" : ""} ${medals[i] || ""}">
        <span class="rank">${i + 1}</span>
        <span class="score-name">${escapeHtml(r.name)}</span>
        <span class="score-val">${r.score}</span>
      </li>`
    )
    .join("");
}

// ---- End game / final leaderboard ----
el("endBtn").addEventListener("click", () => {
  if (confirm("End the game and show the final leaderboard to everyone?")) {
    socket.emit("end_game");
  }
});

socket.on("game_over", (rows) => {
  renderBoard(el("finalBoard"), rows, "No scores recorded.");
  el("game").classList.add("hidden");
  el("lobby").classList.add("hidden");
  el("finalScreen").classList.remove("hidden");
});

el("newGameBtn").addEventListener("click", () => location.reload());

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
