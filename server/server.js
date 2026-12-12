const express = require("express");
const http = require("http");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" }
});

app.use(cors());
app.use(express.json());

const DATA_FILE = path.join(__dirname, "notes.json");

function readNotes() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return [];
  }
}

function writeNotes(notes) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(notes, null, 2));
}

app.get("/", (req, res) => {
  res.send("CozyScript server is running!");
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/notes", (req, res) => {
  res.json(readNotes());
});

app.put("/api/notes", (req, res) => {
  if (!Array.isArray(req.body)) {
    return res.status(400).json({ error: "Notes must be an array" });
  }

  writeNotes(req.body);
  io.emit("notes:changed");

  res.json({ message: "Notes saved successfully" });
});

app.get("/api/share/:id", (req, res) => {
  const note = readNotes().find(n => String(n.id) === req.params.id);

  if (!note) {
    return res.status(404).json({ error: "Note not found" });
  }

  res.json(note);
});

app.delete("/api/notes/:id", (req, res) => {
  const notes = readNotes();
  const updatedNotes = notes.filter(n => String(n.id) !== req.params.id);

  writeNotes(updatedNotes);
  io.emit("notes:changed");

  res.json({ message: "Note deleted successfully" });
});

io.on("connection", () => {
  console.log("A user connected to CozyScript");
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`CozyScript server running on port ${PORT}`);
});