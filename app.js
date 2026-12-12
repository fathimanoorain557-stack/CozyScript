
const STORAGE_KEY = "♡ CozyScript_notes_v2";

// Change this URL to your Render backend URL after deployment.
const API_URL = "https://cozyscript.onrender.com";

const COLORS = ["cream", "pink", "blue", "green", "lavender", "peach"];

const emptyNote = {
  title: "",
  content: "",
  tags: [],
  colour: "cream",
  pinned: false
};

let notes = [];
let searchText = "";
let selectedTag = "";
let pinnedOnly = false;
let editingId = null;
let previewMode = false;

const app = document.getElementById("app");

// Load existing browser notes as a backup.
function loadLocalNotes() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

// Save notes locally and to the online server.
function saveNotes() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));

  return fetch(`${API_URL}/api/notes`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(notes)
  }).catch(error => {
    console.error("Online save failed:", error);
  });
}

// Connect to the backend and load notes.
async function initialize() {
  const localNotes = loadLocalNotes();

  try {
    const response = await fetch(`${API_URL}/api/notes`);

    if (!response.ok) {
      throw new Error("Could not load server notes");
    }

    const remoteNotes = await response.json();

    if (remoteNotes.length === 0 && localNotes.length > 0) {
      notes = localNotes;
      await saveNotes();
    } else {
      notes = remoteNotes;
    }

    render();
    connectLiveSync();

  } catch (error) {
    console.error("Server connection failed:", error);
    notes = localNotes;
    render();
  }
}

// Live synchronisation using Socket.IO.
function connectLiveSync() {
  if (typeof io === "undefined") {
    console.error("Socket.IO client is missing.");
    return;
  }

  const socket = io(API_URL);

  socket.on("connect", () => {
    console.log("Connected to CozyScript live sync.");
  });

  socket.on("notes:changed", async () => {
    try {
      const response = await fetch(`${API_URL}/api/notes`);

      if (!response.ok) return;

      notes = await response.json();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));

      if (!new URLSearchParams(window.location.search).has("note")) {
        render();
      }
    } catch (error) {
      console.error("Live sync update failed:", error);
    }
  });

  socket.on("connect_error", error => {
    console.error("Live sync connection error:", error.message);
  });
}

function makeId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

// Basic Markdown rendering.
function renderMarkdown(markdown = "") {
  let text = escapeHTML(markdown);

  text = text.replace(/```([\s\S]*?)```/g,
    (_, code) => `<pre><code>${code.trim()}</code></pre>`);

  text = text.replace(/^### (.*)$/gm, "<h3>$1</h3>");
  text = text.replace(/^## (.*)$/gm, "<h2>$1</h2>");
  text = text.replace(/^# (.*)$/gm, "<h1>$1</h1>");
  text = text.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*(.*?)\*/g, "<em>$1</em>");
  text = text.replace(/~~(.*?)~~/g, "<del>$1</del>");
  text = text.replace(/`([^`]+)`/g, "<code>$1</code>");

  const lines = text.split("\n");
  const output = [];
  let listType = null;

  function closeList() {
    if (listType) {
      output.push(listType === "ul" ? "</ul>" : "</ol>");
      listType = null;
    }
  }

  for (const line of lines) {
    const unordered = line.match(/^\s*[-*]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+\.\s+(.+)$/);

    if (unordered || ordered) {
      const nextType = unordered ? "ul" : "ol";

      if (listType !== nextType) {
        closeList();
        listType = nextType;
        output.push(`<${listType}>`);
      }

      output.push(`<li>${(unordered || ordered)[1]}</li>`);
    } else {
      closeList();

      if (/^<h[1-3]>/.test(line)) {
        output.push(line);
      } else if (line.trim() === "") {
        output.push("");
      } else {
        output.push(`<p>${line}</p>`);
      }
    }
  }

  closeList();
  return output.join("\n");
}

function formatDate(date) {
  return new Date(date).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function getTags() {
  return [...new Set(notes.flatMap(note => note.tags || []))].sort();
}

function getVisibleNotes() {
  return notes
    .filter(note => {
      const content =
        `${note.title} ${note.content} ${(note.tags || []).join(" ")}`.toLowerCase();

      return (
        (!searchText || content.includes(searchText.toLowerCase())) &&
        (!selectedTag || (note.tags || []).includes(selectedTag)) &&
        (!pinnedOnly || note.pinned)
      );
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));
}

// Main application display.
function render() {
  const visibleNotes = getVisibleNotes();
  const tags = getTags();

  app.innerHTML = `
    <header>
      <a class="brand" href="#" aria-label="CozyScript home">
        <b> ♡ </b>CozyScript 🤎
      </a>
      <nav>
        <span class="live">● Online storage</span>
        <button class="light" id="exportMd">↓ Export .md</button>
        <button class="light" id="printPdf">↓ Save as PDF</button>
        <button class="solid" id="newNote">＋ New Thought 🤎</button>
      </nav>
    </header>

    <main>
      <section class="hero">
        <div>
          <small>YOUR LITTLE CORNER OF CALM 🤎</small>
          <h1>A little space for<br><i>beautiful thoughts.</i></h1>
          <p>A warm little corner to keep your memories, dreams and everyday thoughts. ☕</p>
        </div>
        <div class="flower">
          <small>♡ Keep your memories<br> ♡ Save your little inspirations</small>
        </div>
      </section>

      <section class="tools">
        <input
          id="search"
          type="search"
          placeholder="⌕  Search your notes..."
          value="${escapeHTML(searchText)}"
          aria-label="Search notes"
        >
        <button id="pinnedFilter" class="${pinnedOnly ? "chosen" : ""}">
          ♢ Pinned
        </button>
      </section>

      <div class="tags">
        <button data-tag="" class="${!selectedTag ? "chosen" : ""}">All notes</button>
        ${tags.map(tag => `
          <button data-tag="${escapeHTML(tag)}"
            class="${selectedTag === tag ? "chosen" : ""}">
            #${escapeHTML(tag)}
          </button>
        `).join("")}
      </div>

      <div class="heading">
        <h2>${selectedTag ? "#" + escapeHTML(selectedTag) : pinnedOnly ? "Pinned notes" : "Your notes"}</h2>
        <small>${visibleNotes.length} notes</small>
      </div>

      ${visibleNotes.length ? `
        <div class="grid">
          ${visibleNotes.map(note => `
            <article class="note ${COLORS.includes(note.colour) ? note.colour : "cream"}">
              <div class="meta">
                <small>${formatDate(note.createdAt)}</small>
                <button data-action="pin" data-id="${escapeHTML(note.id)}" title="Pin note">
                  ${note.pinned ? "📌" : "♢"}
                </button>
              </div>

              <h3>${escapeHTML(note.title)}</h3>

              <div class="markdown">
                ${renderMarkdown(note.content)}
              </div>

              <div class="bottom">
                <div>
                  ${(note.tags || []).map(tag => `
                    <button class="chip" data-tag="${escapeHTML(tag)}">
                      #${escapeHTML(tag)}
                    </button>
                  `).join("")}
                </div>

                <span>
                  <button data-action="edit" data-id="${escapeHTML(note.id)}" title="Edit">✎</button>
                  <button data-action="share" data-id="${escapeHTML(note.id)}" title="Share link">↗</button>
                  <button data-action="export" data-id="${escapeHTML(note.id)}" title="Export note">↓</button>
                  <button data-action="delete" data-id="${escapeHTML(note.id)}" title="Delete">⌫</button>
                </span>
              </div>
            </article>
          `).join("")}
        </div>
      ` : `
        <div class="empty">
          <b>♡</b>
          <h2>${searchText || selectedTag || pinnedOnly ? "No matching notes" : "Your cozy corner is waiting 🤎"}</h2>
          <p>A beautiful idea begins with a little thought. Create your first note and give it a home! ☕</p>
          <button class="solid" id="firstNote">＋ Create your first note</button>
        </div>
      `}

      <footer>A Cozy Home For Every Little Thought 🤎</footer>
    </main>

    <div id="modalRoot"></div>
  `;

  document.getElementById("newNote").addEventListener("click", createNote);
  document.getElementById("exportMd").addEventListener("click", exportMarkdown);
  document.getElementById("printPdf").addEventListener("click", () => window.print());

  const search = document.getElementById("search");

  search.addEventListener("input", event => {
    searchText = event.target.value;
    const position = event.target.selectionStart;
    render();

    const newSearch = document.getElementById("search");
    newSearch.focus();
    newSearch.setSelectionRange(position, position);
  });

  document.getElementById("pinnedFilter").addEventListener("click", () => {
    pinnedOnly = !pinnedOnly;
    render();
  });

  document.querySelectorAll("[data-tag]").forEach(button => {
    button.addEventListener("click", () => {
      const value = button.dataset.tag;
      selectedTag = selectedTag === value ? "" : value;
      render();
    });
  });

  document.querySelectorAll("[data-action]").forEach(button => {
    button.addEventListener("click", () => {
      const id = button.dataset.id;
      const action = button.dataset.action;

      if (action === "edit") editNote(id);
      if (action === "delete") deleteNote(id);
      if (action === "pin") togglePin(id);
      if (action === "export") exportSingleNote(id);
      if (action === "share") shareNote(id);
    });
  });

  const firstNote = document.getElementById("firstNote");
  if (firstNote) firstNote.addEventListener("click", createNote);
}

// Create a public link for an individual note.
async function shareNote(id) {
  const note = notes.find(item => item.id === id);
  if (!note) return;

  const shareURL = new URL(window.location.href);
  shareURL.search = "";
  shareURL.searchParams.set("note", id);

  try {
    await navigator.clipboard.writeText(shareURL.toString());
    alert("Your CozyScript share link has been copied! 🤎");
  } catch {
    prompt("Copy your CozyScript share link:", shareURL.toString());
  }
}

// Display a shared note without editing controls.
async function showSharedNote(id) {
  try {
    const response = await fetch(
      `${API_URL}/api/share/${encodeURIComponent(id)}`
    );

    if (!response.ok) {
      throw new Error("This shared note could not be found.");
    }

    const note = await response.json();

    app.innerHTML = `
      <header>
        <a class="brand" href="${window.location.pathname}">
          </b>CozyScript 🤎
        </a>
        <nav>
          <span class="live">♡ Shared thought</span>
        </nav>
      </header>

      <main>
        <section class="hero">
          <div>
            <small>A LITTLE THOUGHT SHARED WITH YOU 🤎</small>
            <h1>Someone saved<br><i>a beautiful thought.</i></h1>
            <p>A little piece of CozyScript, shared with you. ☕</p>
          </div>
        </section>

        <div class="grid">
          <article class="note ${COLORS.includes(note.colour) ? note.colour : "cream"}">
            <div class="meta">
              <small>${formatDate(note.createdAt)}</small>
            </div>
            <h3>${escapeHTML(note.title)}</h3>
            <div class="markdown">
              ${renderMarkdown(note.content)}
            </div>
            <div class="bottom">
              <div>
                ${(note.tags || []).map(tag => `
                  <span class="chip">#${escapeHTML(tag)}</span>
                `).join("")}
              </div>
            </div>
          </article>
        </div>

        <footer>A Cozy Home For Every Little Thought 🤎</footer>
      </main>
    `;

  } catch (error) {
    app.innerHTML = `
      <main class="empty">
        <b>♡</b>
        <h2>Oops! Note not found.</h2>
        <p>This shared note may have been deleted or the link may be incorrect.</p>
        <a class="solid" href="${window.location.pathname}">Back to CozyScript</a>
      </main>
    `;
  }
}

function createNote() {
  editingId = null;
  previewMode = false;
  showEditor({ ...emptyNote });
}

function editNote(id) {
  const note = notes.find(item => item.id === id);
  if (!note) return;

  editingId = id;
  previewMode = false;
  showEditor({ ...note });
}

function showEditor(note) {
  const root = document.getElementById("modalRoot");
  let draftContent = note.content || "";

  root.innerHTML = `
    <div class="shade" id="shade">
      <form class="modal" id="noteForm">
        <div class="modalhead">
          <div>
            <small>CAPTURE A THOUGHT</small>
            <h2>${editingId ? "Edit note" : "New note"}</h2>
          </div>
          <button type="button" id="closeModal" aria-label="Close">×</button>
        </div>

        <input
          class="title"
          id="noteTitle"
          required
          maxlength="120"
          placeholder="Give your note a title..."
          value="${escapeHTML(note.title)}"
        >

        <div class="switch">
          <b>YOUR NOTE</b>
          <span>
            <button type="button" id="editMode" class="chosen">Edit</button>
            <button type="button" id="previewMode">Preview</button>
          </span>
        </div>

        <div id="editorArea">
          <textarea id="noteContent" maxlength="20000"
            placeholder="Write your thoughts here...

Markdown examples:
# Heading
**Bold text**
*Italic text*
- First item
- Second item">${escapeHTML(draftContent)}</textarea>
        </div>

        <label class="label">
          TAGS
          <input id="noteTags" maxlength="300"
            placeholder="work, ideas, personal (comma separated)"
            value="${escapeHTML((note.tags || []).join(", "))}">
        </label>

        <div class="modalbottom">
          <div>
            <label class="label">CARD COLOUR</label>
            <div class="swatches">
              ${COLORS.map(color => `
                <button type="button"
                  class="swatch ${color} ${note.colour === color ? "selected" : ""}"
                  data-colour="${color}"
                  aria-label="${color} colour">
                </button>
              `).join("")}
            </div>
          </div>

          <label class="pincheck">
            <input type="checkbox" id="notePinned" ${note.pinned ? "checked" : ""}>
            Pin to top
          </label>
        </div>

        <p id="formError" class="error" hidden></p>

        <div class="actions">
          <button type="button" class="light" id="cancelModal">Cancel</button>
          <button type="button" class="light" id="exportCurrentMd">Export .md</button>
          <button type="submit" class="solid">Save note</button>
        </div>
      </form>
    </div>
  `;

  let selectedColour = COLORS.includes(note.colour) ? note.colour : "cream";

  function closeEditor() {
    root.innerHTML = "";
  }

  document.getElementById("closeModal").addEventListener("click", closeEditor);
  document.getElementById("cancelModal").addEventListener("click", closeEditor);

  document.getElementById("shade").addEventListener("click", event => {
    if (event.target.id === "shade") closeEditor();
  });

  document.querySelectorAll("[data-colour]").forEach(button => {
    button.addEventListener("click", () => {
      selectedColour = button.dataset.colour;

      document.querySelectorAll("[data-colour]").forEach(item => {
        item.classList.toggle("selected", item.dataset.colour === selectedColour);
      });
    });
  });

  document.getElementById("editMode").addEventListener("click", () => {
    previewMode = false;
    updatePreview();
  });

  document.getElementById("previewMode").addEventListener("click", () => {
    previewMode = true;
    updatePreview();
  });

  document.getElementById("exportCurrentMd").addEventListener("click", () => {
    const currentTitle = document.getElementById("noteTitle").value.trim() || "Untitled";
    const currentContent = document.getElementById("noteContent")?.value ?? draftContent;
    const currentTags = document.getElementById("noteTags").value;

    const markdown = `# ${currentTitle}\n\n${currentContent}\n\n**Tags:** ${currentTags}`;
    downloadFile(`${safeFilename(currentTitle)}.md`, markdown, "text/markdown");
  });

  function updatePreview() {
    const area = document.getElementById("editorArea");
    const currentTextarea = document.getElementById("noteContent");

    if (currentTextarea) {
      draftContent = currentTextarea.value;
    }

    document.getElementById("editMode").classList.toggle("chosen", !previewMode);
    document.getElementById("previewMode").classList.toggle("chosen", previewMode);

    if (previewMode) {
      area.innerHTML = `<div class="preview">${renderMarkdown(draftContent || "*Nothing to preview yet.*")}</div>`;
    } else {
      area.innerHTML = `<textarea id="noteContent" maxlength="20000" placeholder="Write your thoughts here...">${escapeHTML(draftContent)}</textarea>`;
    }
  }

  document.getElementById("noteForm").addEventListener("submit", async event => {
    event.preventDefault();

    const title = document.getElementById("noteTitle").value.trim();
    const content = document.getElementById("noteContent")?.value ?? draftContent;
    const tagInput = document.getElementById("noteTags").value;
    const error = document.getElementById("formError");

    if (!title) {
      error.textContent = "Please enter a title for your note.";
      error.hidden = false;
      return;
    }

    const tags = [...new Set(
      tagInput.split(",").map(tag => tag.trim()).filter(Boolean)
    )];

    if (tags.some(tag => tag.length > 30)) {
      error.textContent = "Each tag must be 30 characters or fewer.";
      error.hidden = false;
      return;
    }

    if (content.length > 20000) {
      error.textContent = "Your note is too long.";
      error.hidden = false;
      return;
    }

    const updatedNote = {
      id: editingId || makeId(),
      title,
      content,
      tags,
      colour: selectedColour,
      pinned: document.getElementById("notePinned").checked,
      createdAt: note.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (editingId) {
      notes = notes.map(item =>
        item.id === editingId ? updatedNote : item
      );
    } else {
      notes.push(updatedNote);
    }

    await saveNotes();
    closeEditor();
    render();
  });
}

function deleteNote(id) {
  const note = notes.find(item => item.id === id);
  if (!note) return;

  if (!confirm(`Delete "${note.title}"? This cannot be undone.`)) return;

  notes = notes.filter(item => item.id !== id);
  saveNotes();
  render();
}

function togglePin(id) {
  notes = notes.map(note =>
    note.id === id ? { ...note, pinned: !note.pinned } : note
  );

  saveNotes();
  render();
}

function exportMarkdown() {
  const markdown = notes.map(note => {
    return `# ${note.title}

${note.content}

**Tags:** ${(note.tags || []).join(", ")}

**Pinned:** ${note.pinned ? "Yes" : "No"}

---`;
  }).join("\n\n");

  downloadFile("CozyScript-notes.md", markdown, "text/markdown");
}

function exportSingleNote(id) {
  const note = notes.find(item => item.id === id);
  if (!note) return;

  const markdown = `# ${note.title}

${note.content}

**Tags:** ${(note.tags || []).join(", ")}

**Pinned:** ${note.pinned ? "Yes" : "No"}`;

  downloadFile(`${safeFilename(note.title)}.md`, markdown, "text/markdown");
}

function safeFilename(name) {
  return String(name || "note")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .trim()
    .slice(0, 80) || "note";
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Open a shared note if the URL contains ?note=...
const sharedNoteId = new URLSearchParams(window.location.search).get("note");

if (sharedNoteId) {
  showSharedNote(sharedNoteId);
} else {
  initialize();
}
