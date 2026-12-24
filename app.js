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
      addNote(prompt); // pin it to the board as a sticky note
      row.remove();
    });
    saveBtn.setAttribute("aria-label", "Pin to board");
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
      // Turn the comment into a sticky note on the board, then remove it from this list
      makeButton("Pin to board", () => {
        addNote("Reply to comment: \u201C" + comment.text + "\u201D");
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

// The stickers used to be .png files. Now they're .webp, which look the same but are 7 times smaller.
// Stickers already on your board still point at the old files, so fix those.
pins.forEach((pin) => {
  if (pin.type === "sticker") pin.src = pin.src.replace(/^(assets\/stickers\/.+)\.png$/, "$1.webp");
});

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
  item.pin = pin; // so movement.js can look up which pin this is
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
// Add a sticky note to the board (used by the button, the idea generator and comment ideas)
function addNote(text) {
  const color = NOTE_COLORS[pins.length % NOTE_COLORS.length];
  pins.push(newPin({ type: "note", text: text, color: color }));
  savePins();
  renderPins();
}

document.getElementById("add-note-btn").addEventListener("click", () => {
  addNote("");
  boardItems.lastChild.querySelector("textarea").focus();
});

// ===================== Voice notes =====================
// The browser can turn speech into text ("speech recognition").
// Chrome calls it webkitSpeechRecognition, so we check for both names.
const Listener = window.SpeechRecognition || window.webkitSpeechRecognition;
const voiceButton = document.getElementById("voice-btn");
const voiceStatus = document.getElementById("voice-status");
let listening = null; // the listener while it's on, otherwise null

function showVoice(text) {
  voiceStatus.hidden = !text;
  voiceStatus.textContent = text;
}

voiceButton.addEventListener("click", () => {
  if (!Listener) return showVoice("This browser can't listen. Try Chrome or Safari.");
  if (listening) return listening.stop(); // tapping again = done talking

  listening = new Listener();
  listening.lang = "en-CA";          // Canadian English
  listening.interimResults = true;   // show the words while you're still talking
  let words = "";

  listening.onresult = (event) => {
    // The results come in pieces; glue them together into one sentence
    words = Array.from(event.results).map((result) => result[0].transcript).join("");
    showVoice("\u201C" + words + "\u201D");
  };
  listening.onerror = (event) => {
    if (event.error === "not-allowed") showVoice("Allow the microphone for this site, then try again.");
    else if (event.error === "no-speech") showVoice("I didn't hear anything. Tap and try again.");
    else showVoice("Couldn't listen: " + event.error);
  };
  listening.onend = () => {
    // Done listening: turn the words into a sticky note
    listening = null;
    voiceButton.classList.remove("recording");
    voiceButton.innerHTML = "&#127908; Say an idea";
    const idea = words.trim();
    if (idea) {
      addNote(idea.charAt(0).toUpperCase() + idea.slice(1)); // start with a capital letter
      showVoice("Pinned to your board!");
      setTimeout(() => showVoice(""), 2500);
    }
  };

  listening.start();
  voiceButton.classList.add("recording");
  voiceButton.textContent = "\u25CF Listening... tap when done";
  showVoice("Say your idea...");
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
const STICKERS = ["butterfly-pink", "dragonfly-pink", "flowers", "moth", "butterfly-green", "dragonfly-floral", "butterfly-gold", "bunny-matcha", "strawberry-fawn",
  "cute-strawberries", "cute-bouquet", "cute-film", "cute-drink", "cute-letters", "cute-sandals", "cute-camera", "cute-keys", "cute-pen"];
const stickerFile = (name) => "assets/stickers/" + name + ".webp";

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

// ===================== Growth =====================
// Each time you log your numbers we save one "snapshot":
//   { date: "2026-12-20", tiktok: 1200 }
// All snapshots live in a list, saved in the browser under the name "growth".
let snapshots = JSON.parse(localStorage.getItem("growth")) || [];
let topVideos = JSON.parse(localStorage.getItem("topVideos")) || [];

function saveGrowth() {
  localStorage.setItem("growth", JSON.stringify(snapshots));
}
function saveVideos() {
  localStorage.setItem("topVideos", JSON.stringify(topVideos));
}

// Turn 12345 into "12,345" so big numbers are easy to read
function nice(number) {
  return number.toLocaleString();
}

// Show a change like "↑ 186" (or "↓ 12" if it went down)
function changeText(amount) {
  if (amount > 0) return "\u2191 " + nice(amount);
  if (amount < 0) return "\u2193 " + nice(-amount);
  return "";
}

// Fill in every number on the Growth page from the snapshots
function renderGrowth() {
  drawGrowthCharts(); // redraw the chart and sparklines (piece 4)
  // Today's month and year for the top line, e.g. "DECEMBER 2026 · THE GROWTH ISSUE"
  const month = new Date().toLocaleString("en", { month: "long", year: "numeric" });
  document.getElementById("growth-issue").textContent = month + " \u00B7 The growth issue";

  if (snapshots.length === 0) return; // nothing logged yet, keep the zeros

  const latest = snapshots[snapshots.length - 1];             // the newest snapshot
  const before = snapshots[snapshots.length - 2] || latest;    // the one before it (or the same one if there's only one)

  const total = latest.tiktok;
  const totalBefore = before.tiktok;
  const gained = total - totalBefore;

  document.getElementById("total-followers").textContent = nice(total);
  document.getElementById("tiktok-count").textContent = nice(latest.tiktok);
  document.getElementById("tiktok-change").textContent = changeText(latest.tiktok - before.tiktok);

  // The round sticker: growth in % since the last snapshot
  const percent = totalBefore > 0 ? Math.round((gained / totalBefore) * 100) : 0;
  document.getElementById("growth-percent").textContent = (percent >= 0 ? "+" : "") + percent + "%";

  // The pink quote changes depending on how you did
  let quote = "Log again next week to see your growth.";
  if (snapshots.length > 1 && gained > 0) quote = "\u201C+" + nice(gained) + " since last time. Keep going.\u201D";
  if (snapshots.length > 1 && gained <= 0) quote = "\u201CQuiet week. Post the thing anyway.\u201D";
  document.getElementById("growth-quote").textContent = quote;
}

// Top 3 videos: sort by views (biggest first) and show only the first 3
// ===================== What to film next =====================
const THEMES = ["Parents & family", "Hot takes", "Uni life", "Day in my life", "Other"];

// Your "usual" views = the middle number when all your videos are lined up (the median).
// One huge viral video can't drag the median up, so it's a fair "normal".
function usualViews() {
  const views = topVideos.map((v) => v.views).sort((a, b) => a - b);
  if (views.length === 0) return 0;
  return views[Math.floor(views.length / 2)];
}

// The name we show: the words on screen, else the caption, else "Untitled"
function videoName(video) {
  return video.screen || video.title || "Untitled";
}

function renderVideos() {
  const list = document.getElementById("top-videos");
  list.innerHTML = "";
  const usual = usualViews();
  const sorted = [...topVideos].sort((a, b) => b.views - a.views);

  sorted.forEach((video, index) => {
    const li = make("li");

    // The name: you can click it and fix it if the AI read it wrong
    const name = document.createElement("input");
    name.className = "video-name";
    name.value = videoName(video);
    name.addEventListener("change", () => {
      video.screen = name.value.trim();
      video.fixed = true; // you fixed it yourself, so the AI won't change it again
      saveVideos();
    });

    // The theme: a small dropdown, so you can fix that too
    const theme = document.createElement("select");
    theme.className = "theme-chip";
    ["Not sure yet"].concat(THEMES).forEach((option) => {
      const choice = make("option", null, option);
      choice.value = option === "Not sure yet" ? "" : option;
      theme.appendChild(choice);
    });
    theme.value = THEMES.includes(video.theme) ? video.theme : "";
    theme.addEventListener("change", () => {
      video.theme = theme.value;
      video.fixed = true;
      saveVideos();
      renderInsights();
    });

    const meta = make("div", "video-meta");
    meta.append(theme, make("span", null, nice(video.views) + " views"));
    // Standout: at least 2x your usual views
    if (usual > 0 && video.views >= usual * 2) {
      meta.appendChild(make("span", "standout", Math.round(video.views / usual) + "x your usual"));
    }

    const info = make("div", "video-info");
    info.append(name, meta);
    li.append(
      makeCover(video, index % 3),
      info,
      makeButton("\u00D7", () => {
        topVideos = topVideos.filter((other) => other !== video);
        saveVideos();
        renderVideos();
      }, "text-btn")
    );
    // Click the cover to play the video
    if (video.embed || video.link) {
      li.classList.add("playable");
      li.querySelector(".mini-polaroid").addEventListener("click", () => playVideo(video));
    }
    list.appendChild(li);
  });
  renderInsights();
  renderBestTime();
}

// The theme bars + the one-line advice at the top
function renderInsights() {
  const box = document.getElementById("theme-bars");
  const headline = document.getElementById("film-next");
  box.innerHTML = "";

  // Group your videos by theme (videos with no theme are left out, so we don't guess)
  const groups = {};
  topVideos.forEach((video) => {
    if (!THEMES.includes(video.theme)) return;
    groups[video.theme] = groups[video.theme] || [];
    groups[video.theme].push(video.views);
  });
  // Turn each group into { theme, average, count }, best first
  const rows = Object.keys(groups).map((theme) => {
    const views = groups[theme];
    return { theme, count: views.length, average: views.reduce((sum, v) => sum + v, 0) / views.length };
  }).sort((a, b) => b.average - a.average);

  if (rows.length === 0) {
    headline.textContent = "Connect TikTok and your themes show up here.";
    return;
  }

  const usual = usualViews();
  const top = rows[0];
  const times = usual > 0 ? (top.average / usual).toFixed(1) : "1";
  headline.textContent = "Your " + top.theme.toLowerCase() + " videos get " + times + "x your usual views. Make another one.";

  rows.forEach((row, index) => {
    const line = make("div", "theme-row" + (index === 0 ? " best" : ""));
    const label = make("div", "theme-top");
    label.append(make("b", null, row.theme), make("span", null, nice(Math.round(row.average)) + " avg \u00B7 " + row.count + " video" + (row.count > 1 ? "s" : "")));
    const bar = make("div", "theme-bar");
    const fill = make("i");
    fill.style.width = Math.max(4, (row.average / top.average) * 100) + "%"; // the best theme fills the whole bar
    bar.appendChild(fill);
    line.append(label, bar);
    box.appendChild(line);
  });
}

// ===================== Best time to post =====================
// We sort your videos into groups (Monday, Tuesday... / morning, afternoon...)
// and compare each group's MEDIAN views to your usual. The median is the middle
// number, so one viral video can't make a whole day look amazing.
const MIN_VIDEOS = 3; // a group needs at least 3 videos before we trust it
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const TIMES = ["Morning", "Afternoon", "Evening", "Late night"];

function median(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

// 6am-12pm morning, 12-5pm afternoon, 5-10pm evening, 10pm-6am late night (your own time zone)
function timeOfDay(hour) {
  if (hour >= 6 && hour < 12) return "Morning";
  if (hour >= 12 && hour < 17) return "Afternoon";
  if (hour >= 17 && hour < 22) return "Evening";
  return "Late night";
}

// Draw one set of bars. Groups with too few videos are greyed out.
function drawTimeBars(boxId, labels, groups, usual) {
  const box = document.getElementById(boxId);
  box.innerHTML = "";
  const medians = labels.map((label) => (groups[label] ? median(groups[label]) : 0));
  // The longest bar = the best group we TRUST (3+ videos), so a group with
  // one lucky video can't squash everyone else's bars
  const trusted = medians.filter((m, i) => groups[labels[i]] && groups[labels[i]].length >= MIN_VIDEOS);
  const most = Math.max(...(trusted.length ? trusted : medians)) || 1;
  const best = bestGroup(labels, groups);
  labels.forEach((label, i) => {
    const count = groups[label] ? groups[label].length : 0;
    const row = make("div", "time-row" + (count < MIN_VIDEOS ? " few" : "") + (label === best ? " best" : ""));
    const bar = make("div", "theme-bar");
    const fill = make("i");
    fill.style.width = (count ? Math.min(100, Math.max(4, (medians[i] / most) * 100)) : 0) + "%";
    bar.appendChild(fill);
    const info = count === 0 ? "no videos" : count < MIN_VIDEOS ? count + " video" + (count > 1 ? "s" : "") + ", too few" : (medians[i] / usual).toFixed(1) + "x \u00B7 " + count + " videos";
    row.append(make("b", null, label), bar, make("span", null, info));
    box.appendChild(row);
  });
}

// Find the group with the highest median, only counting groups with enough videos
function bestGroup(labels, groups) {
  let best = null;
  labels.forEach((label) => {
    if (!groups[label] || groups[label].length < MIN_VIDEOS) return;
    if (!best || median(groups[label]) > median(groups[best])) best = label;
  });
  return best;
}

function renderBestTime() {
  const headline = document.getElementById("best-time-headline");
  const note = document.getElementById("best-time-note");
  const videos = topVideos.filter((v) => v.postedAt);
  const days = {}, times = {};
  videos.forEach((video) => {
    const when = new Date(video.postedAt); // shown in your own time zone
    const day = DAYS[when.getDay()];
    const time = timeOfDay(when.getHours());
    (days[day] = days[day] || []).push(video.views);
    (times[time] = times[time] || []).push(video.views);
  });
  const usual = videos.length ? median(videos.map((v) => v.views)) || 1 : 1;
  drawTimeBars("best-days", DAYS, days, usual);
  drawTimeBars("best-hours", TIMES, times, usual);

  if (videos.length === 0) {
    headline.textContent = "Connect TikTok to see your best times.";
    note.textContent = "";
    return;
  }
  const bestDay = bestGroup(DAYS, days);
  const bestTime = bestGroup(TIMES, times);
  if (!bestDay && !bestTime) {
    headline.textContent = "Not enough videos yet to be sure.";
    note.textContent = "Each day or time needs at least " + MIN_VIDEOS + " videos before it counts. Keep posting and check back.";
    return;
  }
  const dayText = bestDay ? DAY_NAMES[DAYS.indexOf(bestDay)] : "";
  const timeText = bestTime ? bestTime.toLowerCase() + "s" : "";
  if (bestDay && bestTime) headline.textContent = "Try posting on " + dayText + ", in the " + bestTime.toLowerCase() + ".";
  else headline.textContent = "Try posting on " + (dayText || timeText) + ".";
  if (bestTime === "Late night" && bestDay) headline.textContent = "Try posting late at night, on " + dayText + ".";
  if (bestTime === "Late night" && !bestDay) headline.textContent = "Try posting late at night.";
  note.textContent = "Based on your last " + videos.length + " videos, comparing typical (median) views so one viral video doesn't skew it." +
    (videos.length < 15 ? " That's not a lot of videos, so treat it as a hint, not a rule." : "");
}

// ===================== Idea generator =====================
// Takes your best theme, sends a few of its winning hooks to the AI, and gets 5 new ones back.
// Tap one and it becomes a sticky note on your cork board (addNote is from the cork board code).
function bestTheme() {
  const groups = {};
  topVideos.forEach((video) => {
    if (!THEMES.includes(video.theme)) return;
    groups[video.theme] = groups[video.theme] || [];
    groups[video.theme].push(video);
  });
  let best = null, bestAverage = -1;
  Object.keys(groups).forEach((theme) => {
    const average = groups[theme].reduce((sum, v) => sum + v.views, 0) / groups[theme].length;
    if (average > bestAverage) { best = theme; bestAverage = average; }
  });
  if (!best) return null;
  // Its 5 biggest videos' names are the examples the AI copies the style from
  const examples = groups[best].sort((a, b) => b.views - a.views).slice(0, 5).map(videoName);
  return { theme: best, examples };
}

const ideasButton = document.getElementById("ideas-btn");
const ideasStatus = document.getElementById("ideas-status");
const ideasList = document.getElementById("ideas-list");

ideasButton.addEventListener("click", async () => {
  const best = bestTheme();
  if (!best) {
    const hasVideos = topVideos.some((v) => v.source === "tiktok");
    if (!tiktokAuth && !hasVideos) ideasStatus.textContent = "Connect TikTok first, so I know which theme is winning.";
    else if (lastReadError) ideasStatus.textContent = "No themes yet, because the AI couldn't read your covers. It said: " + lastReadError;
    else ideasStatus.textContent = "No themes found yet. The AI may still be reading your covers, so try again in a moment, or pick a theme for a few videos yourself.";
    return;
  }
  ideasButton.disabled = true;
  ideasStatus.textContent = "Writing ideas for " + best.theme.toLowerCase() + "...";
  ideasList.innerHTML = "";
  let answer;
  try {
    answer = await askServer("/ideas", best);
  } catch (error) {
    answer = { error: "offline" };
  }
  ideasButton.disabled = false;

  // Explain what went wrong in plain words
  if (answer.error === "no-ai") return (ideasStatus.textContent = "The AI isn't turned on in Cloudflare yet. Add the Workers AI binding named AI to your worker, then try again.");
  if (answer.error === "Not found") return (ideasStatus.textContent = "Your Cloudflare server has the old code. Paste the new worker code in and click Deploy.");
  if (answer.error === "offline") return (ideasStatus.textContent = "Couldn't reach your Cloudflare server. Check your internet and try again.");
  if (answer.error || !answer.ideas || answer.ideas.length === 0) return (ideasStatus.textContent = "Couldn't get ideas. The server said: " + (answer.error || "no ideas came back"));

  ideasStatus.textContent = "Tap an idea to pin it to your cork board.";
  answer.ideas.forEach((idea) => {
    const item = make("li", null, idea);
    item.addEventListener("click", () => {
      addNote(idea);
      item.classList.add("pinned");
      item.textContent = "\u2713 Pinned: " + idea;
    }, { once: true }); // once: tapping it again won't pin it twice
    ideasList.appendChild(item);
  });
});

let lastReadError = ""; // the last thing that went wrong reading covers

// ===================== Ideas from Substack =====================
// Your list of Substack feeds, saved in the browser. perfume & letters is the first one.
let substacks = JSON.parse(localStorage.getItem("substacks")) || ["https://teoocriss.substack.com/feed"];
function saveSubstacks() {
  localStorage.setItem("substacks", JSON.stringify(substacks));
}

// Turn whatever you type into a feed address:
//   "teoocriss", "teoocriss.substack.com", "https://substack.com/@teoocriss",
//   a post link, or a custom web address -> "https://.../feed"
function toFeed(typed) {
  let text = typed.trim();
  const handle = text.match(/substack\.com\/@([\w-]+)/);           // https://substack.com/@name
  if (handle) return "https://" + handle[1] + ".substack.com/feed";
  if (/^@?[\w-]+$/.test(text)) return "https://" + text.replace("@", "") + ".substack.com/feed"; // just a name
  if (!text.startsWith("http")) text = "https://" + text;
  try {
    return "https://" + new URL(text).hostname + "/feed";            // keep only the site, add /feed
  } catch (error) {
    return null;
  }
}

// The name we show for a feed, e.g. "teoocriss.substack.com"
function feedName(feed) {
  return feed.replace("https://", "").replace("/feed", "");
}

function renderSubstacks() {
  const list = document.getElementById("substack-list");
  list.innerHTML = "";
  substacks.forEach((feed) => {
    const item = make("li", null, feedName(feed));
    item.appendChild(makeButton("\u00D7", () => {
      substacks = substacks.filter((other) => other !== feed);
      saveSubstacks();
      renderSubstacks();
    }, "text-btn"));
    list.appendChild(item);
  });
}

// The "Substack ideas" button on the board opens and closes the panel
document.getElementById("substack-open").addEventListener("click", () => {
  const panel = document.getElementById("substack-panel");
  panel.hidden = !panel.hidden;
});

document.getElementById("substack-edit").addEventListener("click", () => {
  const box = document.getElementById("substack-box");
  box.hidden = !box.hidden;
});

document.getElementById("substack-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.getElementById("substack-input");
  const feed = toFeed(input.value);
  if (feed && !substacks.includes(feed)) {
    substacks.push(feed);
    saveSubstacks();
    renderSubstacks();
  }
  input.value = "";
});

const substackButton = document.getElementById("substack-btn");
const substackStatus = document.getElementById("substack-status");
const substackIdeas = document.getElementById("substack-ideas");

substackButton.addEventListener("click", async () => {
  if (substacks.length === 0) return (substackStatus.textContent = "Add a Substack first (Edit list).");
  substackButton.disabled = true;
  substackStatus.textContent = "Reading your Substacks...";
  substackIdeas.innerHTML = "";
  let answer;
  try {
    answer = await askServer("/substack", { feeds: substacks });
  } catch (error) {
    answer = { error: "offline" };
  }
  substackButton.disabled = false;

  if (answer.error === "no-ai") return (substackStatus.textContent = "The AI isn't turned on in Cloudflare yet. Add the Workers AI binding named AI.");
  if (answer.error === "Not found") return (substackStatus.textContent = "Your Cloudflare server has the old code. Paste the new worker code in and click Deploy.");
  if (answer.error === "offline") return (substackStatus.textContent = "Couldn't reach your Cloudflare server. Check your internet and try again.");
  if (answer.error) return (substackStatus.textContent = "Couldn't get ideas. The server said: " + answer.error);

  // Show what went wrong with any feed, word for word, so it's easy to fix
  const problems = (answer.errors || []).map((e) => feedName(e.feed) + ": " + e.error).join(" \u00B7 ");
  if (!answer.ideas || answer.ideas.length === 0) return (substackStatus.textContent = "No ideas this time. " + problems);
  substackStatus.textContent = "Tap an idea to pin it to your cork board." + (problems ? " (Problems: " + problems + ")" : "");

  answer.ideas.forEach((idea) => substackIdeas.appendChild(makeIdeaCard(idea)));
});

// One card: the post's picture on top, then the newsletter's name, your idea, and a link to the post
function makeIdeaCard(idea) {
  const card = make("li", "idea-card");

  // The picture: the post's own image, else the newsletter's logo, else a soft gradient with its first letter
  const picture = make("div", "idea-picture");
  const src = [idea.picture, idea.logo].find((url) => /^https:\/\//.test(url || ""));
  if (src) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    img.loading = "lazy";
    img.addEventListener("error", () => img.remove()); // broken picture? show the gradient instead
    picture.appendChild(img);
  }
  picture.appendChild(make("span", "idea-letter", (idea.source || "S").charAt(0).toUpperCase()));
  const badge = make("span", "idea-badge", "\u2713 Pinned");
  picture.appendChild(badge);

  const body = make("div", "idea-body");
  body.append(make("p", "idea-from", idea.source || "Substack"), make("p", "idea-text", idea.idea));
  // A small link to the post that inspired it (opens in a new tab, doesn't pin)
  const link = document.createElement("a");
  link.className = "idea-source";
  link.textContent = idea.title + " \u2197";
  if (/^https:\/\//.test(idea.link)) link.href = idea.link; // only real https links
  link.target = "_blank";
  link.rel = "noopener";
  link.addEventListener("click", (event) => event.stopPropagation());
  body.appendChild(link);
  card.append(picture, body);

  card.addEventListener("click", () => {
    addNote(idea.idea + "\n(from: " + idea.title + ")");
    card.classList.add("pinned");
  }, { once: true }); // once: tapping again won't pin it twice
  return card;
}

// Paste one article's link: 3 ideas from just that post
document.getElementById("article-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = document.getElementById("article-input");
  const button = event.target.querySelector("button");
  button.disabled = true;
  substackStatus.textContent = "Reading the article...";
  substackIdeas.innerHTML = "";
  let answer;
  try {
    answer = await askServer("/article", { link: input.value.trim() });
  } catch (error) {
    answer = { error: "Couldn't reach your Cloudflare server. Check your internet and try again." };
  }
  button.disabled = false;
  if (answer.error === "no-ai") return (substackStatus.textContent = "The AI isn't turned on in Cloudflare yet. Add the Workers AI binding named AI.");
  if (answer.error === "Not found") return (substackStatus.textContent = "Your Cloudflare server has the old code. Paste the new worker code in and click Deploy.");
  if (answer.error) return (substackStatus.textContent = answer.error);
  substackStatus.textContent = "Tap an idea to pin it to your cork board.";
  input.value = "";
  answer.ideas.forEach((idea) => substackIdeas.appendChild(makeIdeaCard(idea)));
});

// ===================== Growth coach =====================
// Step 1: the app works out the facts (all the maths happens HERE, in normal code).
// Step 2: the facts + your question go to the AI, which explains them in plain words.
function per1000(count, views) {
  return typeof count === "number" && views > 0 ? Math.round((count / views) * 1000 * 10) / 10 : null;
}

function coachFacts() {
  const videos = topVideos.filter((v) => v.source === "tiktok");
  const usual = usualViews();
  const when = (v) => {
    if (!v.postedAt) return null;
    const d = new Date(v.postedAt);
    return DAY_NAMES[d.getDay()].slice(0, -1) + " " + timeOfDay(d.getHours()).toLowerCase();
  };
  const describe = (v) => ({
    name: videoName(v),
    theme: v.theme || "unknown",
    views: v.views,
    times_usual: usual ? Math.round((v.views / usual) * 10) / 10 : null,
    posted: when(v),
    likes_per_1000_views: per1000(v.likes, v.views),
    comments_per_1000_views: per1000(v.comments, v.views),
    shares_per_1000_views: per1000(v.shares, v.views),
  });
  const sorted = [...videos].sort((a, b) => b.views - a.views);

  // Themes, best first (same maths as "What's working")
  const groups = {};
  videos.forEach((v) => { if (THEMES.includes(v.theme)) (groups[v.theme] = groups[v.theme] || []).push(v.views); });
  const themes = Object.keys(groups).map((theme) => ({
    theme,
    videos: groups[theme].length,
    median_views: median(groups[theme]),
    times_usual: usual ? Math.round((median(groups[theme]) / usual) * 10) / 10 : null,
    enough_data: groups[theme].length >= MIN_VIDEOS,
  })).sort((a, b) => b.median_views - a.median_views);

  // Days and times (same maths as "Best time to post")
  const days = {}, times = {};
  videos.filter((v) => v.postedAt).forEach((v) => {
    const d = new Date(v.postedAt);
    (days[DAYS[d.getDay()]] = days[DAYS[d.getDay()]] || []).push(v.views);
    (times[timeOfDay(d.getHours())] = times[timeOfDay(d.getHours())] || []).push(v.views);
  });
  const bestDay = bestGroup(DAYS, days);
  const bestTime = bestGroup(TIMES, times);

  const first = snapshots[0], last = snapshots[snapshots.length - 1];
  return {
    tiktok_followers_now: last ? last.tiktok : null,
    follower_history: first && last && first !== last
      ? { since: first.date, gained: last.tiktok - first.tiktok, days_tracked: snapshots.length }
      : "Only one day of follower data so far",
    videos_analysed: videos.length,
    usual_views_median: usual,
    best_videos: sorted.slice(0, 5).map(describe),
    weakest_videos: sorted.slice(-3).reverse().map(describe),
    themes_best_first: themes,
    videos_without_theme: videos.filter((v) => !THEMES.includes(v.theme)).length,
    best_day: bestDay ? DAY_NAMES[DAYS.indexOf(bestDay)] + " (" + days[bestDay].length + " videos)" : "not enough data yet",
    best_time_of_day: bestTime ? bestTime + " (" + times[bestTime].length + " videos)" : "not enough data yet",
    not_available: "watch time, average watch %, saves, audience age/location, traffic sources",
  };
}

const coachPanel = document.getElementById("coach");
const coachShade = document.getElementById("coach-shade");
const coachMessages = document.getElementById("coach-messages");
const coachInput = document.getElementById("coach-input");
let coachHistory = []; // this chat's messages: { role: "user" or "assistant", text }

function showCoach(open) {
  coachPanel.hidden = !open;
  coachShade.hidden = !open;
  if (open) {
    if (coachHistory.length === 0) addBubble("assistant", "Hi! I've looked at your last " + topVideos.filter((v) => v.source === "tiktok").length + " TikToks. Ask me anything about how they're doing.", false);
    coachInput.focus();
  }
}

// Add one chat bubble. save = remember it, so follow-up questions make sense
function addBubble(role, text, save = true) {
  const bubble = make("div", "bubble " + role, text);
  coachMessages.appendChild(bubble);
  coachMessages.scrollTop = coachMessages.scrollHeight; // scroll to the newest message
  if (save) coachHistory.push({ role, text });
  return bubble;
}

async function askCoach(question) {
  if (topVideos.filter((v) => v.source === "tiktok").length === 0) {
    addBubble("user", question);
    addBubble("assistant", "Connect TikTok on the Growth page first, so I have real numbers to look at.", false);
    return;
  }
  const history = coachHistory.slice(); // the chat so far, before this question
  addBubble("user", question);
  const thinking = addBubble("assistant thinking", "Looking at your numbers...", false);
  let answer;
  try {
    answer = await askServer("/coach", { question, facts: coachFacts(), history });
  } catch (error) {
    answer = { error: "Couldn't reach your Cloudflare server. Check your internet and try again." };
  }
  thinking.remove();
  if (answer.error === "no-ai") return addBubble("assistant", "The AI isn't turned on in Cloudflare yet. Add the Workers AI binding named AI.", false);
  if (answer.error === "Not found") return addBubble("assistant", "Your Cloudflare server has the old code. Paste the new worker code in and click Deploy.", false);
  if (answer.error) return addBubble("assistant", "Something went wrong: " + answer.error, false);
  addBubble("assistant", answer.answer);
}

document.getElementById("coach-open").addEventListener("click", () => showCoach(true));
document.getElementById("coach-close").addEventListener("click", () => showCoach(false));
coachShade.addEventListener("click", () => showCoach(false));
document.getElementById("coach-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const question = coachInput.value.trim();
  coachInput.value = "";
  if (question) askCoach(question);
});
document.querySelectorAll("#coach-suggestions .chip").forEach((chip) => {
  chip.addEventListener("click", () => askCoach(chip.textContent));
});

// Ask the server's AI to read each new cover. Each video is read only once.
async function readNewCovers() {
  // readVersion 2: covers read before a bug fix get one more try
  const toRead = topVideos.filter((v) => v.source === "tiktok" && v.cover && v.readVersion !== 2 && !v.fixed);
  for (const video of toRead) {
    const found = await askServer("/read", { image_url: video.cover, caption: video.title });
    if (found.error) {
      lastReadError = found.error; // remembered, so the idea button can explain it
      return; // AI not set up yet, or out of free reads today: try again next time
    }
    lastReadError = "";
    video.screen = found.text;
    video.theme = found.theme === "Unknown" ? "" : found.theme;
    video.read = true;
    video.readVersion = 2;
    saveVideos();
    renderVideos();
  }
}

// The little polaroid: the real TikTok cover if we have one, otherwise a gradient
function makeCover(video, index) {
  const box = make("div", "mini-polaroid cover-" + index);
  if (video.cover) {
    const img = document.createElement("img");
    img.src = video.cover;
    img.alt = "";
    // TikTok's cover links expire after a while. If it's broken, keep the gradient;
    // the next sync (every time you open the app) brings a fresh link.
    img.addEventListener("error", () => img.remove());
    box.appendChild(img);
    box.classList.add("play-badge");
  }
  return box;
}

// Open the pop-up player with TikTok's own video player inside
const videoPlayer = document.getElementById("video-player");
const videoShade = document.getElementById("video-shade");
const videoFrame = document.getElementById("video-frame");

function playVideo(video) {
  if (!video.embed) return window.open(video.link, "_blank"); // no player link? open it on TikTok instead
  videoFrame.src = video.embed;
  videoPlayer.hidden = false;
  videoShade.hidden = false;
}
function closeVideo() {
  videoFrame.src = ""; // emptying the frame stops the video (and its sound)
  videoPlayer.hidden = true;
  videoShade.hidden = true;
}
document.getElementById("video-close").addEventListener("click", closeVideo);
videoShade.addEventListener("click", closeVideo);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !videoPlayer.hidden) closeVideo();
});

// Today's date as "2026-12-20" (the format a date box uses), in your own time zone
function today() {
  const now = new Date();
  return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
}

// SAVE button on the log form
const logDate = document.getElementById("log-date");
logDate.value = today(); // start the date box on today

document.getElementById("growth-form").addEventListener("submit", (event) => {
  event.preventDefault(); // stop the page from reloading (that's what forms do by default)
  const snapshot = {
    date: logDate.value,
    tiktok: Number(document.getElementById("log-tiktok").value),       // inputs give text, Number() turns it into a number
  };
  snapshots = snapshots.filter((other) => other.date !== snapshot.date); // logging the same day twice replaces it
  snapshots.push(snapshot);
  snapshots.sort((a, b) => a.date.localeCompare(b.date)); // keep them in date order, oldest first
  saveGrowth();
  renderGrowth();
  event.target.reset();
  logDate.value = today();
});



// ===================== Growth chart =====================
// An SVG is a drawing made of shapes. We build the shapes with code.
// The box is measured in "units": (0, 0) is the TOP-left corner, and y goes DOWN.

// Make an SVG shape, e.g. svgShape("path", { d: "M 0 0 L 10 10", stroke: "red" })
function svgShape(tag, attributes) {
  const shape = document.createElementNS("http://www.w3.org/2000/svg", tag); // SVG shapes need this special "namespace"
  for (const name in attributes) shape.setAttribute(name, attributes[name]);
  return shape;
}

// Turn a list of numbers into points that fit inside a box.
// The smallest number sits at the bottom, the biggest at the top.
function toPoints(values, width, height, low, high, padding) {
  const range = high - low || 1; // "|| 1" avoids dividing by 0 if every number is the same
  return values.map((value, i) => ({
    x: padding + (i / (values.length - 1)) * (width - padding * 2),
    y: height - padding - ((value - low) / range) * (height - padding * 2),
  }));
}

// Join points into path instructions: "M" = move the pen here, "L" = draw a line to here
function pathFrom(points) {
  return points.map((p, i) => (i === 0 ? "M " : "L ") + p.x.toFixed(1) + " " + p.y.toFixed(1)).join(" ");
}

// Which chart is showing: "followers" (lines over time) or "views" (one bar per video)
let chartMode = "followers";
const short = (date) => new Date(date + "T12:00").toLocaleDateString("en", { month: "short", day: "numeric" });

function drawChart() {
  const svg = document.getElementById("growth-chart");
  svg.innerHTML = ""; // wipe the old drawing first
  if (chartMode === "views") return drawViewsChart(svg);

  document.getElementById("chart-headline").textContent = "Slow and steady, then whoosh.";
  const W = 400, H = 200, PAD = 14, LEFT = 44; // LEFT leaves room for the numbers on the side

  if (snapshots.length === 0) {
    svg.appendChild(svgShape("text", { x: W / 2, y: H / 2, "text-anchor": "middle", class: "chart-empty" }))
       .textContent = "Connect TikTok or log your numbers to start";
    return;
  }
  if (snapshots.length === 1) {
    // Day one: just one dot, and a promise of more
    svg.appendChild(svgShape("circle", { cx: W / 2, cy: H / 2 - 20, r: 6, fill: "#9B6B78" }));
    svg.appendChild(svgShape("text", { x: W / 2, y: H / 2 + 20, "text-anchor": "middle", class: "chart-empty" }))
       .textContent = "Day 1! A new dot appears each day you sync.";
    return;
  }

  const tiktok = snapshots.map((s) => s.tiktok);
  // The line's lowest point sits at the bottom and its highest at the top,
  // so even small growth is easy to see.
  const low = Math.min(...tiktok);
  const high = Math.max(...tiktok);

  // Points are worked out in a box that starts after the side labels
  const shift = (points) => points.map((p) => ({ x: p.x + LEFT, y: p.y }));
  const tikPoints = shift(toPoints(tiktok, W - LEFT, H - 20, low, high, PAD));

  // Side labels: your lowest and highest TikTok follower counts
  svg.appendChild(svgShape("text", { x: LEFT - 6, y: PAD + 4, "text-anchor": "end", class: "chart-axis" })).textContent = nice(high);
  svg.appendChild(svgShape("text", { x: LEFT - 6, y: H - 20 - PAD + 4, "text-anchor": "end", class: "chart-axis" })).textContent = nice(low);

  // The fill: the TikTok line, then down to the bottom, back to the start ("Z" closes the shape)
  const bottom = H - 20 - PAD;
  const fill = pathFrom(tikPoints) + " L " + tikPoints[tikPoints.length - 1].x + " " + bottom + " L " + tikPoints[0].x + " " + bottom + " Z";
  svg.appendChild(svgShape("path", { d: fill, fill: "rgba(201, 154, 158, 0.3)" }));
  svg.appendChild(svgShape("path", { d: pathFrom(tikPoints), fill: "none", stroke: "#9B6B78", "stroke-width": 3, "stroke-linecap": "round", "stroke-linejoin": "round" }));
  // A dot on the newest TikTok point, so "today" stands out
  const last = tikPoints[tikPoints.length - 1];
  svg.appendChild(svgShape("circle", { cx: last.x, cy: last.y, r: 5, fill: "#9B6B78" }));

  // Dates under both ends of the chart
  svg.appendChild(svgShape("text", { x: LEFT + PAD, y: H - 2, class: "chart-date" })).textContent = short(snapshots[0].date);
  svg.appendChild(svgShape("text", { x: W - PAD, y: H - 2, "text-anchor": "end", class: "chart-date" })).textContent = short(snapshots[snapshots.length - 1].date);
}

// Video views: one bar per TikTok video, oldest on the left, newest on the right
function drawViewsChart(svg) {
  document.getElementById("chart-headline").textContent = "Every video, side by side.";
  const W = 400, H = 200, PAD = 14, BOTTOM = H - 20;

  const videos = topVideos.filter((v) => v.source === "tiktok" && v.date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-12); // the 12 newest
  if (videos.length === 0) {
    svg.appendChild(svgShape("text", { x: W / 2, y: H / 2, "text-anchor": "middle", class: "chart-empty" }))
       .textContent = "Connect TikTok to see your video views";
    return;
  }

  const most = Math.max(...videos.map((v) => v.views)) || 1;
  const slot = (W - PAD * 2) / videos.length; // how much width each bar gets
  videos.forEach((video, i) => {
    const height = (video.views / most) * (BOTTOM - PAD - 14); // tallest bar = most views
    const x = PAD + i * slot + slot * 0.15;
    const bar = svgShape("rect", { x: x, y: BOTTOM - height, width: slot * 0.7, height: height, rx: 4,
                                   fill: video.views === most ? "#9B6B78" : "#E9CFCF" });
    // Hovering a bar shows its title and views (the browser's little tooltip)
    bar.appendChild(svgShape("title", {})).textContent = video.title + " \u00B7 " + nice(video.views) + " views";
    svg.appendChild(bar);
    if (video.views === most) {
      svg.appendChild(svgShape("text", { x: x + slot * 0.35, y: BOTTOM - height - 4, "text-anchor": "middle", class: "chart-bar-label" }))
         .textContent = nice(video.views);
    }
  });
  svg.appendChild(svgShape("text", { x: PAD, y: H - 2, class: "chart-date" })).textContent = short(videos[0].date);
  svg.appendChild(svgShape("text", { x: W - PAD, y: H - 2, "text-anchor": "end", class: "chart-date" })).textContent = short(videos[videos.length - 1].date);
}

// Clicking Followers / Video views switches the chart
document.querySelectorAll("#chart-tabs .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll("#chart-tabs .chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    chartMode = chip.dataset.chart;
    drawChart();
  });
});

// The tiny line under each platform's number
function drawSparkline(id, values, color) {
  const svg = document.getElementById(id);
  svg.innerHTML = "";
  if (values.length < 2) return;
  const points = toPoints(values, 200, 40, Math.min(...values), Math.max(...values), 3);
  svg.appendChild(svgShape("path", { d: pathFrom(points), fill: "none", stroke: color, "stroke-width": 2, "stroke-linecap": "round" }));
}

function drawGrowthCharts() {
  drawChart();
  drawSparkline("tiktok-spark", snapshots.map((s) => s.tiktok), "#9B6B78");
}

// ===================== Connect TikTok =====================
// The address of your little Cloudflare server (it holds the secret, this file doesn't)
const TIKTOK_SERVER = "https://navs-studio-tiktok.vnaveini.workers.dev";

// Your TikTok "visitor pass" is saved in the browser:
//   { access_token, refresh_token, expires_at, name }
let tiktokAuth = JSON.parse(localStorage.getItem("tiktokAuth")) || null;
const tiktokButton = document.getElementById("tiktok-connect");
const tiktokStatus = document.getElementById("tiktok-status");

// Talk to one of the server's "doors" (/login-url, /token, /refresh, /stats)
async function askServer(door, data) {
  const response = await fetch(TIKTOK_SERVER + door, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  // "await" = wait for the answer before moving on.
  // If the server crashed, its answer isn't JSON; say so instead of breaking.
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch (error) {
    return { error: "Server error " + response.status + ": " + text.slice(0, 120) };
  }
}

// Save the tokens TikTok gave us, and work out when the pass runs out
function saveTokens(tokens) {
  tiktokAuth = {
    ...tiktokAuth,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    scope: tokens.scope, // what TikTok lets us do, e.g. "user.info.basic,video.list"
    expires_at: Date.now() + tokens.expires_in * 1000, // expires_in is in seconds; Date.now() is in milliseconds
  };
  localStorage.setItem("tiktokAuth", JSON.stringify(tiktokAuth));
}

function showTikTokStatus(text) {
  tiktokButton.textContent = tiktokAuth ? "Disconnect" : "Connect TikTok";
  tiktokStatus.textContent = text || "";
}

// Pass expired? Get a fresh one (no login needed). Answers false if you have to connect again.
async function freshenTikTokPass() {
  if (Date.now() < tiktokAuth.expires_at - 60000) return true;
  const tokens = await askServer("/refresh", { refresh_token: tiktokAuth.refresh_token });
  if (!tokens.access_token) {
    tiktokAuth = null;
    localStorage.removeItem("tiktokAuth");
    return false;
  }
  saveTokens(tokens);
  return true;
}

// STEP 1: click Connect -> go to TikTok's login page
async function connectTikTok() {
  const state = Math.random().toString(36).slice(2); // a random word, e.g. "k3j9x2"
  sessionStorage.setItem("tiktokState", state);        // remember it until we come back
  const answer = await askServer("/login-url", { state: state });
  window.location.href = answer.url;                  // leave our site and open TikTok
}

// STEP 2: TikTok sends us back with ?code=...&state=... in the address bar
async function finishTikTokLogin() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  if (!code) return; // normal visit, nothing to do

  window.history.replaceState({}, "", window.location.pathname); // tidy the address bar
  document.querySelector('[data-tab="growth"]').click();          // jump to the Growth tab

  // The video editor logs in from a small extra window (see editor-tiktok.js), so its word is kept somewhere both windows can see
  const fromEditor = params.get("state") === localStorage.getItem("tiktokDraftState");
  localStorage.removeItem("tiktokDraftState"); // each word only works once
  if (!fromEditor && params.get("state") !== sessionStorage.getItem("tiktokState")) {
    showTikTokStatus("Login didn't match. Try again.");
    return;
  }
  const tokens = await askServer("/token", { code: code }); // swap the one-time code for a pass
  if (!tokens.access_token) {
    showTikTokStatus("TikTok said no: " + (tokens.error_description || tokens.error || "unknown error"));
    return;
  }
  saveTokens(tokens);
  if (fromEditor) window.close(); // the editor's window notices the new pass by itself
  await syncTikTok();
}

// STEP 3: get your stats and put them on the page
async function syncTikTok() {
  if (!tiktokAuth) return showTikTokStatus();
  showTikTokStatus("Syncing...");

  if (!(await freshenTikTokPass())) return showTikTokStatus("Please connect again.");

  const stats = await askServer("/stats", { access_token: tiktokAuth.access_token });
  if (!stats.user) return showTikTokStatus("Couldn't load stats right now.");

  // Today's snapshot: your follower count from TikTok
  const snapshot = { date: today(), tiktok: stats.user.follower_count };
  snapshots = snapshots.filter((s) => s.date !== snapshot.date).concat(snapshot);
  snapshots.sort((a, b) => a.date.localeCompare(b.date));
  saveGrowth();

  // Your TikTok videos replace the TikTok ones in "Top 3" (videos you typed in yourself stay)
  // Keep what the AI already read (or what you fixed) for videos we've seen before
  const before = {};
  topVideos.forEach((v) => { if (v.id) before[v.id] = v; });
  topVideos = topVideos.filter((v) => v.source !== "tiktok").concat(
    stats.videos.map((v) => ({
      ...(before[v.id] ? { screen: before[v.id].screen, theme: before[v.id].theme, read: before[v.id].read, readVersion: before[v.id].readVersion, fixed: before[v.id].fixed } : {}),
      id: v.id,
      title: v.title || v.video_description || "Untitled",
      views: v.view_count,
      likes: v.like_count,          // likes, comments and shares: how people reacted
      comments: v.comment_count,
      shares: v.share_count,
      source: "tiktok",
      cover: v.cover_image_url,   // the video's thumbnail picture
      embed: v.embed_link,        // TikTok's player for this video
      link: v.share_url,          // the normal TikTok link, as a backup
      // create_time is in seconds since 1970; turn it into a date like "2026-12-14"
      date: v.create_time ? new Date(v.create_time * 1000).toISOString().slice(0, 10) : null,
      postedAt: v.create_time ? v.create_time * 1000 : null, // the exact moment you posted (for "best time to post")
    }))
  );
  saveVideos();

  tiktokAuth.name = stats.user.display_name;
  localStorage.setItem("tiktokAuth", JSON.stringify(tiktokAuth));
  renderGrowth();
  renderVideos();
  showTikTokStatus("Connected as " + stats.user.display_name + " \u00B7 synced just now");
  await readNewCovers();
}

// One button: Connect when you're not connected, Disconnect when you are
tiktokButton.addEventListener("click", () => {
  if (tiktokAuth) {
    tiktokAuth = null;
    localStorage.removeItem("tiktokAuth");
    showTikTokStatus("Disconnected.");
  } else {
    connectTikTok().catch(offline);
  }
});

// ===================== Start =====================
renderPins();
renderComments();
renderGrowth();
renderVideos();
renderSubstacks();
// Coming back from TikTok's login page? Finish logging in. Otherwise, if you're connected, refresh your numbers.
const offline = () => showTikTokStatus("Couldn't reach the TikTok server.");
if (new URLSearchParams(window.location.search).has("code")) finishTikTokLogin().catch(offline);
else syncTikTok().catch(offline);
