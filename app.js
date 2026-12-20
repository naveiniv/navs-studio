// ===================== Tabs (sidebar menu) =====================
// Grab all the tab buttons and all the sections
const tabs = document.querySelectorAll(".tab");
const panels = document.querySelectorAll(".panel");

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    // 1. Take "active" off every tab and section
    tabs.forEach((t) => t.classList.remove("active"));
    panels.forEach((p) => p.classList.remove("active"));
    // 2. Put "active" on the clicked tab and on the section whose id matches its data-tab
    tab.classList.add("active");
    document.getElementById(tab.dataset.tab).classList.add("active");
  });
});

// Small helper so we don't repeat the same 3 lines for every button
function makeButton(label, onClick, className) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  if (className) button.className = className;
  button.addEventListener("click", onClick);
  return button;
}

// Small helper to make an element with a class and some text
function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// ===================== Ideas: data =====================

// Load saved ideas from the browser's storage (or start with an empty list)
let ideas = JSON.parse(localStorage.getItem("ideas")) || [];

const COVER_COUNT = 5; // how many cover colours exist in style.css (.cover-0 to .cover-4)

// Fill in anything older ideas are missing
ideas.forEach((idea, index) => {
  if (idea.posted === undefined) idea.posted = idea.stage === "Posted"; // older ideas used a "Posted" column
  if (idea.cover === undefined) idea.cover = index % COVER_COUNT;
  if (!idea.script) idea.script = { hook: "", body: "", cta: "" };
});

function saveIdeas() {
  localStorage.setItem("ideas", JSON.stringify(ideas));
}

// Count the words in a script, and estimate the video length.
// People speak about 150 words a minute, which is 2.5 words a second.
function countWords(idea) {
  const s = idea.script;
  const allText = s.hook + " " + s.body + " " + s.cta;
  return allText.split(/\s+/).filter((word) => word !== "").length;
}
function secondsFor(words) {
  return Math.round(words / 2.5);
}
function lengthText(seconds) {
  return seconds < 60 ? seconds + "s" : Math.floor(seconds / 60) + "m " + (seconds % 60) + "s";
}
function platformName(platform) {
  return platform === "Both" ? "TikTok + IG" : platform;
}

// Make a new idea and open it straight away
function newIdea() {
  const idea = {
    text: "",
    platform: "Both",
    posted: false,
    cover: ideas.length % COVER_COUNT,
    script: { hook: "", body: "", cta: "" },
  };
  ideas.unshift(idea);
  saveIdeas();
  openScript(idea);
}

// ===================== Ideas: board =====================

const board = document.getElementById("board");
const searchBox = document.getElementById("search");
let currentFilter = "All";

// Should this idea show, given the filter chip and the search box?
function matches(idea) {
  const platformOk = currentFilter === "All" || idea.platform === currentFilter || idea.platform === "Both";
  const search = searchBox.value.trim().toLowerCase();
  const searchOk = search === "" || (idea.text + " " + idea.script.hook).toLowerCase().includes(search);
  return platformOk && searchOk;
}

function renderIdeas() {
  board.innerHTML = ""; // clear the old cards first

  // Update the stats in the top right
  document.getElementById("stat-total").textContent = ideas.length;
  document.getElementById("stat-scripted").textContent = ideas.filter((idea) => countWords(idea) > 0).length;
  document.getElementById("stat-posted").textContent = ideas.filter((idea) => idea.posted).length;
  document.getElementById("empty-message").hidden = ideas.length > 0;

  // One card per idea that matches the filter and search, newest first
  ideas.filter(matches).forEach((idea) => board.appendChild(makeCard(idea)));
}

// One idea card: a coloured cover with the platform and hook, then the title and word count
function makeCard(idea) {
  const card = make("div", idea.posted ? "idea posted" : "idea");
  card.addEventListener("click", () => openScript(idea));

  const cover = make("div", "cover cover-" + idea.cover);
  cover.appendChild(make("span", "tag", platformName(idea.platform)));
  if (idea.script.hook) cover.appendChild(make("p", "cover-hook", "\u201C" + idea.script.hook + "\u201D"));

  const words = countWords(idea);
  let meta = "Not started";
  if (idea.posted) meta = "Posted";
  else if (words > 0) meta = words + " words · " + lengthText(secondsFor(words));

  card.append(cover, make("p", "idea-title", idea.text || "Untitled idea"), make("p", "idea-meta", meta));
  return card;
}

// Filter chips
document.querySelectorAll("#filters .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll("#filters .chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    currentFilter = chip.dataset.filter;
    renderIdeas();
  });
});
searchBox.addEventListener("input", renderIdeas);
document.getElementById("new-idea-btn").addEventListener("click", newIdea);

// ===================== Script page =====================

const boardView = document.getElementById("board-view");
const scriptEditor = document.getElementById("script-editor");
const coverBand = document.getElementById("cover-band");
const scriptTitle = document.getElementById("script-title");
const scriptPlatform = document.getElementById("script-platform");
const scriptPosted = document.getElementById("script-posted");
const scriptHook = document.getElementById("script-hook");
const scriptBody = document.getElementById("script-body");
const scriptCta = document.getElementById("script-cta");

// Remembers which idea is open right now (null means none)
let currentIdea = null;

// Make the title box grow to fit long titles
function fitTitle() {
  scriptTitle.style.height = "auto";
  scriptTitle.style.height = scriptTitle.scrollHeight + "px";
}

// Update everything on the page that depends on the idea's details
function refreshScriptInfo() {
  const words = countWords(currentIdea);
  coverBand.className = "cover-band cover-" + currentIdea.cover;
  document.getElementById("script-eyebrow").textContent = "Idea · " + platformName(currentIdea.platform);
  document.getElementById("stat-words").textContent = words + " words";
  document.getElementById("stat-seconds").textContent = "about " + secondsFor(words) + " sec";
}

// Swap the board for the script page and fill in this idea's details
function openScript(idea) {
  currentIdea = idea;
  scriptTitle.value = idea.text;
  scriptPlatform.value = idea.platform;
  scriptPosted.checked = idea.posted;
  scriptHook.value = idea.script.hook;
  scriptBody.value = idea.script.body;
  scriptCta.value = idea.script.cta;
  document.getElementById("saved-label").textContent = "Saved";
  refreshScriptInfo();
  boardView.hidden = true;
  scriptEditor.hidden = false;
  fitTitle();
  window.scrollTo(0, 0);
  if (!idea.text) scriptTitle.focus(); // brand new idea: start typing the title
}

// Go back to the board
function closeScript() {
  // Drop a brand new idea if nothing was written in it
  if (currentIdea && !currentIdea.text && countWords(currentIdea) === 0) {
    ideas = ideas.filter((other) => other !== currentIdea);
    saveIdeas();
  }
  currentIdea = null;
  scriptEditor.hidden = true;
  boardView.hidden = false;
  renderIdeas();
}

// AUTOSAVE: copy everything from the page onto the idea and save it.
// This runs on every keystroke, so there's no Save button to forget.
function saveScript() {
  if (currentIdea === null) return;
  currentIdea.text = scriptTitle.value.trim();
  currentIdea.platform = scriptPlatform.value;
  currentIdea.posted = scriptPosted.checked;
  currentIdea.script = { hook: scriptHook.value, body: scriptBody.value, cta: scriptCta.value };
  saveIdeas();
  refreshScriptInfo();
  document.getElementById("saved-label").textContent = "Saved just now";
}

// "input" fires on every keystroke; "change" fires when a dropdown or checkbox changes
[scriptTitle, scriptHook, scriptBody, scriptCta].forEach((box) => box.addEventListener("input", saveScript));
[scriptPlatform, scriptPosted].forEach((box) => box.addEventListener("change", saveScript));
scriptTitle.addEventListener("input", fitTitle);

document.getElementById("script-close").addEventListener("click", closeScript);

// Cycle through the 5 cover colours
document.getElementById("change-cover").addEventListener("click", () => {
  currentIdea.cover = (currentIdea.cover + 1) % COVER_COUNT;
  saveIdeas();
  refreshScriptInfo();
});

document.getElementById("script-delete").addEventListener("click", () => {
  if (!confirm("Delete this idea and its script?")) return;
  ideas = ideas.filter((other) => other !== currentIdea);
  saveIdeas();
  currentIdea = null;
  closeScript();
});

// ===================== Tools drawer =====================

const drawer = document.getElementById("drawer");
const shade = document.getElementById("drawer-shade");

function openDrawer() {
  drawer.hidden = false;
  shade.hidden = false;
}
function closeDrawer() {
  drawer.hidden = true;
  shade.hidden = true;
}
document.getElementById("tools-btn").addEventListener("click", openDrawer);
document.getElementById("drawer-close").addEventListener("click", closeDrawer);
shade.addEventListener("click", closeDrawer); // clicking the dimmed page also closes it
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeDrawer();
});

// The 3 chips at the top of the drawer switch between tools
document.querySelectorAll("#drawer-tabs .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll("#drawer-tabs .chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    document.querySelectorAll(".tool").forEach((tool) => (tool.hidden = true));
    document.getElementById("tool-" + chip.dataset.tool).hidden = false;
  });
});

// ===================== Idea generator =====================

// A list of prompts. Add your own any time!
const prompts = [
  "Day in my life as a student who also goes to the gym",
  "3 study tips that actually work",
  "What I eat in a day (gym edition)",
  "Get ready with me for a school day",
  "My gym routine in 30 seconds",
  "Things I wish I knew before starting the gym",
  "How I balance school, the gym and content",
  "Rate my study setup",
  "POV: you finally hit a new PR",
  "My weekly reset routine",
  "Answering your most asked questions",
  "A week of outfits",
  "Before and after: my progress so far",
  "Study with me (1 hour timelapse)",
  "My 2027 goals and how I'll track them",
  "Trying a viral trend for the first time",
];

// Show 3 different random prompts
document.getElementById("generate-btn").addEventListener("click", () => {
  const list = document.getElementById("fresh-ideas");
  list.innerHTML = "";
  const shuffled = [...prompts].sort(() => Math.random() - 0.5); // mix up a copy of the list
  shuffled.slice(0, 3).forEach((prompt, index) => {
    const row = make("div", "fresh");
    const saveBtn = makeButton("+", () => {
      ideas.unshift({ text: prompt, platform: "Both", posted: false, cover: index % COVER_COUNT, script: { hook: "", body: "", cta: "" } });
      saveIdeas();
      renderIdeas();
      row.remove();
    });
    saveBtn.setAttribute("aria-label", "Save idea");
    row.append(make("div", "swatch cover-" + index), make("p", "", prompt), saveBtn);
    list.appendChild(row);
  });
});

// ===================== Comment ideas =====================

let comments = JSON.parse(localStorage.getItem("comments")) || [];

function saveComments() {
  localStorage.setItem("comments", JSON.stringify(comments));
}

function renderComments() {
  const list = document.getElementById("comment-list");
  list.innerHTML = "";
  comments.forEach((comment) => {
    const li = make("li");
    li.append(
      make("p", "", "\u201C" + comment.text + "\u201D"),
      make("small", "", comment.video ? "from: " + comment.video : ""),
      // Turn the comment into a new idea on the board, then remove it from this list
      makeButton("Make it a video idea", () => {
        ideas.unshift({ text: "Reply to comment: \u201C" + comment.text + "\u201D", platform: "Both", posted: false, cover: ideas.length % COVER_COUNT, script: { hook: "", body: "", cta: "" } });
        saveIdeas();
        renderIdeas();
        comments = comments.filter((other) => other !== comment);
        saveComments();
        renderComments();
      }),
      makeButton("Delete", () => {
        comments = comments.filter((other) => other !== comment);
        saveComments();
        renderComments();
      })
    );
    list.appendChild(li);
  });
}

document.getElementById("comment-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.getElementById("comment-input");
  const video = document.getElementById("comment-video");
  comments.unshift({ text: input.value.trim(), video: video.value.trim() });
  saveComments();
  renderComments();
  input.value = "";
  video.value = "";
});

// ===================== Cork board (sticky notes + photos) =====================
// Everything pinned on the board lives in one list. Each item remembers:
//   type  "note" or "photo"
//   x, y  where it sits, as a % of the board (so it fits any screen size)
//   rot   how many degrees it's tilted
// Notes also have text + color. Photos have src (the picture) + caption.
const NOTE_COLORS = ["fog", "berry", "blossom", "meadow", "green"]; // the 5 palette colours
const corkboard = document.getElementById("corkboard");
const boardItems = document.getElementById("board-items");
let pins = JSON.parse(localStorage.getItem("board")) || [];

// Move over sticky notes from the earlier version (if any)
const oldNotes = JSON.parse(localStorage.getItem("notes")) || [];
oldNotes.forEach((note) => pins.push(newPin({ type: "note", text: note.text, color: note.color })));
localStorage.removeItem("notes");

// Give a new item a random spot and tilt
function newPin(fields) {
  return { x: 5 + Math.random() * 60, y: 8 + Math.random() * 45, rot: Math.round(Math.random() * 10 - 5), ...fields };
}

function savePins() {
  try {
    localStorage.setItem("board", JSON.stringify(pins));
  } catch (error) {
    alert("Your board is full. Try deleting a photo or two.");
  }
}

function renderPins() {
  boardItems.innerHTML = "";
  pins.forEach((pin) => boardItems.appendChild(makePin(pin)));
}

function removePin(pin) {
  pins = pins.filter((other) => other !== pin);
  savePins();
  renderPins();
}

// Build one note or photo
function makePin(pin) {
  const item = make("div", "board-item");
  item.style.left = pin.x + "%";
  item.style.top = pin.y + "%";
  item.style.transform = "rotate(" + pin.rot + "deg)";
  const bar = make("div", "item-bar");

  if (pin.type === "note") {
    item.classList.add("note", "note-" + pin.color);
    const text = document.createElement("textarea");
    text.value = pin.text;
    text.placeholder = "Write anything...";
    text.addEventListener("input", () => { pin.text = text.value; savePins(); });
    item.append(make("span", "pin"), text);

    // Colour dots
    NOTE_COLORS.forEach((color) => {
      const dot = makeButton("", () => {
        item.classList.replace("note-" + pin.color, "note-" + color);
        pin.color = color;
        bar.querySelectorAll(".dot").forEach((d) => d.classList.toggle("on", d === dot));
        savePins();
      }, "dot note-" + color + (color === pin.color ? " on" : ""));
      dot.title = "Change colour";
      bar.appendChild(dot);
    });

    // Turn the note into a full idea and open its script page
    bar.appendChild(makeButton("Make idea", () => {
      removePin(pin);
      newIdea();
      currentIdea.text = pin.text.trim();
      saveIdeas();
      openScript(currentIdea);
    }, "note-btn"));
  } else if (pin.type === "strip") {
    // Photo booth strip: a tall picture with a piece of tape on top
    item.classList.add("photostrip");
    if (pin.paper) item.classList.add("receipt"); // a paper receipt is a bit wider
    const img = document.createElement("img");
    img.src = pin.src;
    img.alt = pin.paper ? "Receipt" : "Photo booth strip";
    item.append(make("span", "tape"), img);
  } else if (pin.type === "sticker") {
    item.classList.add("sticker");
    if (pin.big) item.classList.add("big");
    const img = document.createElement("img");
    img.src = pin.src;
    img.alt = "Sticker";
    item.appendChild(img);
  } else {
    item.classList.add("polaroid");
    const img = document.createElement("img");
    img.src = pin.src;
    img.alt = pin.caption || "Photo";
    const caption = document.createElement("input");
    caption.value = pin.caption;
    caption.placeholder = "add a caption";
    caption.addEventListener("input", () => { pin.caption = caption.value; savePins(); });
    item.append(make("span", "tape"), img, caption);
  }

  bar.appendChild(makeButton("×", () => {
    const empty = pin.type === "sticker" || pin.type === "strip" || (pin.type === "note" && pin.text.trim() === "");
    if (empty || confirm("Take this off the board?")) removePin(pin);
  }, "note-btn"));
  item.appendChild(bar);

  enableDrag(item, pin);
  return item;
}

// DRAGGING: press on a note or photo (not on the text or buttons), move, let go.
function enableDrag(item, pin) {
  item.addEventListener("pointerdown", (event) => {
    if (event.target.closest("textarea, input, button")) return; // let typing and clicking work normally
    event.preventDefault();
    const boardBox = corkboard.getBoundingClientRect();
    const startX = event.clientX, startY = event.clientY;
    const startLeft = pin.x, startTop = pin.y;

    // Bring it to the front: move it to the end of the list (and of the page)
    pins = pins.filter((other) => other !== pin).concat(pin);
    boardItems.appendChild(item);
    item.classList.add("dragging");
    item.setPointerCapture(event.pointerId);

    function move(e) {
      // How far the mouse moved, turned into % of the board, kept inside the edges
      pin.x = Math.min(88, Math.max(0, startLeft + ((e.clientX - startX) / boardBox.width) * 100));
      pin.y = Math.min(80, Math.max(0, startTop + ((e.clientY - startY) / boardBox.height) * 100));
      item.style.left = pin.x + "%";
      item.style.top = pin.y + "%";
    }
    function stop() {
      item.classList.remove("dragging");
      item.removeEventListener("pointermove", move);
      item.removeEventListener("pointerup", stop);
      savePins();
    }
    item.addEventListener("pointermove", move);
    item.addEventListener("pointerup", stop);
  });
}

// + Sticky note
document.getElementById("add-note-btn").addEventListener("click", () => {
  const color = NOTE_COLORS[pins.length % NOTE_COLORS.length];
  pins.push(newPin({ type: "note", text: "", color: color }));
  savePins();
  renderPins();
  boardItems.lastChild.querySelector("textarea").focus();
});

// + Photo: shrink the picture first so it fits in the browser's storage
document.getElementById("photo-input").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const picture = new Image();
    picture.onload = () => {
      const scale = Math.min(1, 500 / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(picture.width * scale);
      canvas.height = Math.round(picture.height * scale);
      canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
      pins.push(newPin({ type: "photo", src: canvas.toDataURL("image/jpeg", 0.8), caption: "" }));
      savePins();
      renderPins();
    };
    picture.src = reader.result;
  };
  reader.readAsDataURL(file);
  event.target.value = ""; // so picking the same file again still works
});

// ===================== Stickers =====================
// The sticker pictures live in the assets/stickers folder
const STICKERS = ["butterfly-pink", "dragonfly-pink", "flowers", "moth", "butterfly-green", "dragonfly-floral", "butterfly-gold", "bunny-matcha", "strawberry-fawn"];
const stickerFile = (name) => "assets/stickers/" + name + ".png";

// The very first time, scatter the stickers around the edges of the board
if (!localStorage.getItem("stickersPlaced")) {
  const spots = [[2, 2, -12], [83, 62, 18], [30, 74, 0], [55, 70, -8], [86, 18, 10], [14, 58, 25], [64, 0, -6]];
  STICKERS.slice(0, 7).forEach((name, i) => {
    const [x, y, rot] = spots[i];
    pins.unshift({ type: "sticker", src: stickerFile(name), x: x, y: y, rot: rot, big: name === "butterfly-gold" });
  });
  localStorage.setItem("stickersPlaced", "yes");
  savePins();
}

// My photo booth strip, pinned once the first time
if (!localStorage.getItem("stripPlaced")) {
  pins.push({ type: "strip", src: "assets/photos/me-photo-strip.jpg", x: 88, y: 12, rot: 3 });
  localStorage.setItem("stripPlaced", "yes");
  localStorage.setItem("stripMovedRight", "yes");
  savePins();
}

// One time only: move a strip that was saved in the middle over to the right side.
// After this, wherever you drag it is where it stays.
if (!localStorage.getItem("stripMovedRight")) {
  pins.forEach((pin) => {
    if (pin.type === "strip") Object.assign(pin, { x: 88, y: 12, rot: 3 });
  });
  localStorage.setItem("stripMovedRight", "yes");
  savePins();
}

// Second batch: the matcha bunny, the strawberry fawn and my Spotify receipt (added once)
if (!localStorage.getItem("batch2Placed")) {
  pins.unshift(
    { type: "strip", paper: true, src: "assets/photos/receipt.jpg", x: 3, y: 12, rot: -4 },
    { type: "sticker", src: stickerFile("bunny-matcha"), x: 2, y: 60, rot: -6 },
    { type: "sticker", src: stickerFile("strawberry-fawn"), x: 74, y: 62, rot: 5 }
  );
  localStorage.setItem("batch2Placed", "yes");
  savePins();
}

// Fill the tray with one button per sticker
const stickerTray = document.getElementById("sticker-tray");
STICKERS.forEach((name) => {
  const button = makeButton("", () => {
    pins.push(newPin({ type: "sticker", src: stickerFile(name) }));
    savePins();
    renderPins();
  });
  const img = document.createElement("img");
  img.src = stickerFile(name);
  img.alt = name.replace("-", " ");
  button.title = "Add " + img.alt;
  button.appendChild(img);
  stickerTray.appendChild(button);
});

document.getElementById("sticker-btn").addEventListener("click", () => {
  stickerTray.hidden = !stickerTray.hidden;
});

// ===================== Start =====================
renderIdeas();
renderPins();
renderComments();
