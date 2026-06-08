# Jaceri's Quiz Game

A live, host/participant quiz game (Kahoot/Jackbox style).

- **Host** creates a room, gets a 4-letter code, and sends free-text questions.
- **Participants** join with the code, type their answers, and send them in.
- **Host** sees every answer live and clicks to award points. A scoreboard updates in real time.

Built with **Node.js + Express + Socket.IO** and plain HTML/CSS/JS. No database — game state lives in memory for the session.

## Run it locally

```bash
npm install
npm start
```

The console prints the addresses to open:

- **Host:** open `http://localhost:3000` on your computer and click **Host a game**.
- **Players (same Wi-Fi):** open the printed `Network:` address (e.g. `http://192.168.1.42:3000`) on their phones and click **Join a game**.

> On Windows, the first time you run it you may get a firewall prompt — click **Allow** so other devices on your network can connect.

## How to play

1. Host clicks **Host a game** → a room code appears (e.g. `ABCD`).
2. Players open the site, click **Join a game**, enter the code + their name.
3. Host clicks **Start asking questions**, types a question, and hits **Send question**.
4. Players type an answer and submit. Answers stream onto the host's screen.
5. Host clicks a point button (`+100`, `+200`, `+500`, `+1000`) next to each correct answer.
6. The scoreboard updates live. Send the next question and repeat.

## Deploy to Railway (one public link for everyone)

1. Push this project to a GitHub repo.
2. In [Railway](https://railway.app): **New Project → Deploy from GitHub repo** and pick the repo.
3. Railway auto-detects Node, runs `npm install`, then `npm start`.
4. Open the service → **Settings → Networking → Generate Domain** to get a public URL.
5. Share that URL — everyone (host and players) uses the same link.

No config needed: the server reads `process.env.PORT` and the client connects back to its own origin, so it works on Railway and locally without changes. WebSockets work on Railway out of the box.

### Notes

- Game state is in memory, so a redeploy/restart resets active games. Fine for a single session.
- The room closes automatically if the host disconnects.
