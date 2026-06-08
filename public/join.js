const socket = io();

let myName = null;
let myScore = 0;

const el = (id) => document.getElementById(id);

function show(screenId) {
  for (const id of ["joinScreen", "waitScreen", "questionScreen"]) {
    el(id).classList.toggle("hidden", id !== screenId);
  }
}

function toast(msg) {
  const t = el("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add("hidden"), 2500);
}

function setScore(n) {
  myScore = n;
  el("myScore").textContent = `Score: ${n}`;
  el("myScore2").textContent = `Score: ${n}`;
}

// Pre-fill the room code from ?code=ABCD if present.
const params = new URLSearchParams(location.search);
if (params.get("code")) {
  el("codeInput").value = params.get("code").toUpperCase().slice(0, 4);
}

// Force uppercase as the user types the code.
el("codeInput").addEventListener("input", (e) => {
  e.target.value = e.target.value.toUpperCase();
});

el("joinForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const code = el("codeInput").value.trim().toUpperCase();
  const name = el("nameInput").value.trim();
  if (!code || !name) return showError("Enter a code and a name.");
  socket.emit("join_room", { code, name });
});

function showError(msg) {
  const e = el("joinError");
  e.textContent = msg;
  e.classList.remove("hidden");
}

socket.on("join_error", (msg) => showError(msg));

socket.on("join_success", ({ name }) => {
  myName = name;
  el("myName").textContent = name;
  el("joinError").classList.add("hidden");
  show("waitScreen");
});

socket.on("new_question", ({ text, alreadyAnswered }) => {
  el("questionText").textContent = text;
  el("answerInput").value = "";
  el("answerForm").classList.toggle("hidden", !!alreadyAnswered);
  el("answeredMsg").classList.toggle("hidden", !alreadyAnswered);
  show("questionScreen");
  if (!alreadyAnswered) el("answerInput").focus();
});

el("answerForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const answer = el("answerInput").value.trim();
  if (!answer) return toast("Type an answer first.");
  socket.emit("submit_answer", { answer });
});

socket.on("answer_confirmed", () => {
  el("answerForm").classList.add("hidden");
  el("answeredMsg").classList.remove("hidden");
});

socket.on("points_awarded", ({ points, total }) => {
  setScore(total);
  toast(`+${points} points!`);
});

// Keep score in sync from the broadcast scoreboard too.
socket.on("scoreboard", (rows) => {
  const me = rows.find((r) => r.name === myName);
  if (me) setScore(me.score);
});

socket.on("kicked", () => {
  toast("You were removed from the game.");
  setTimeout(() => location.reload(), 1500);
});

socket.on("room_closed", () => {
  toast("The host ended the game.");
  setTimeout(() => location.reload(), 1500);
});
