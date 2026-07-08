const STORAGE_KEY = "whyHighlightNotes";

const countNode = document.querySelector("#count");
const listNode = document.querySelector("#list");
const captureButton = document.querySelector("#capture");
const exportJsonButton = document.querySelector("#exportJson");
const exportCsvButton = document.querySelector("#exportCsv");
const statusNode = document.querySelector("#status");

function readNotes() {
  return new Promise(resolve => {
    chrome.storage.local.get({ [STORAGE_KEY]: [] }, result => {
      resolve(Array.isArray(result[STORAGE_KEY]) ? result[STORAGE_KEY] : []);
    });
  });
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatDate(value) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${month}-${day}`;
}

function renderNotes(notes) {
  countNode.textContent = notes.length;
  if (!notes.length) {
    listNode.innerHTML = `<div class="empty">还没有记录。选中一段文字后，按 Alt+Shift+Y 试一下。</div>`;
    return;
  }
  listNode.innerHTML = notes.slice(0, 20).map(note => {
    const tags = [
      note.kind,
      ...(note.tagGroups || []),
      ...(note.tags || []),
      note.portfolioUse ? `用途：${note.portfolioUse}` : ""
    ].filter(Boolean);
    return `
      <article class="note">
        <div class="note-head">
          <span class="book">${escapeHtml(note.bookTitle || note.pageTitle || "未识别书名")}</span>
          <span class="date">${escapeHtml(formatDate(note.createdAt))}</span>
        </div>
        <p class="quote">“${escapeHtml(note.quote).slice(0, 120)}${note.quote && note.quote.length > 120 ? "..." : ""}”</p>
        <p class="reason">${escapeHtml(note.reason)}</p>
        <div class="chips">
          ${tags.map(tag => `<span class="chip">${escapeHtml(tag)}</span>`).join("")}
        </div>
      </article>
    `;
  }).join("");
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function setStatus(message, type = "info") {
  statusNode.textContent = message;
  statusNode.className = `status ${type}`;
}

function toCsv(notes) {
  const headers = [
    "createdAt",
    "bookTitle",
    "chapterTitle",
    "kind",
    "tagGroups",
    "tags",
    "portfolioUse",
    "quote",
    "reason",
    "url"
  ];
  const rows = notes.map(note => ({
    createdAt: note.createdAt || "",
    bookTitle: note.bookTitle || "",
    chapterTitle: note.chapterTitle || "",
    kind: note.kind || "",
    tagGroups: (note.tagGroups || []).join("、"),
    tags: (note.tags || []).join("、"),
    portfolioUse: note.portfolioUse || "",
    quote: note.quote || "",
    reason: note.reason || "",
    url: note.url || ""
  }));
  const encode = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
  return [headers.join(","), ...rows.map(row => headers.map(key => encode(row[key])).join(","))].join("\n");
}

captureButton.addEventListener("click", async () => {
  setStatus("正在唤起页面里的记录面板...", "info");
  chrome.runtime.sendMessage({ type: "WHYHL_CAPTURE_ACTIVE_TAB" }, response => {
    const error = chrome.runtime.lastError;
    if (error) {
      setStatus(error.message || "助手启动失败，请刷新微信读书页面后再试。", "error");
      return;
    }
    if (!response?.ok) {
      setStatus(response?.reason || "助手启动失败，请刷新微信读书页面后再试。", "error");
      return;
    }
    window.close();
  });
});

exportJsonButton.addEventListener("click", async () => {
  const notes = await readNotes();
  downloadFile("why-highlight-notes.json", JSON.stringify(notes, null, 2), "application/json;charset=utf-8");
});

exportCsvButton.addEventListener("click", async () => {
  const notes = await readNotes();
  downloadFile("why-highlight-notes.csv", `\ufeff${toCsv(notes)}`, "text/csv;charset=utf-8");
});

readNotes().then(renderNotes);
