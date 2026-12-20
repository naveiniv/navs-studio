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

// The columns of the idea board, in order
const stages = ["Idea", "Scripting", "Filming", "Editing", "Posted"];
const COVER_COUNT = 5; // how many cover colours exist in style.css (.cover-0 to .cover-4)

// Fill in anything older ideas are missing
ideas.forEach((idea, index) => {
  if (!idea.stage) idea.stage = "Idea";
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

// Make a new idea in a stage and open it straight away
function newIdea(stage) {
  const idea = {
    text: "",
    platform: "Both",
    stage: stage,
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
  board.innerHTML = ""; // clear the old board first

  // Update the stats in the top right
  document.getElementById("stat-total").textContent = ideas.length;
  document.getElementById("stat-scripted").textContent = ideas.filter((idea) => countWords(idea) > 0).length;
  document.getElementById("stat-posted").textContent = ideas.filter((idea) => idea.stage === "Posted").length;

  stages.forEach((stage, stageNumber) => {
    const column = make("div", "column");
    const ideasHere = ideas.filter((idea) => idea.stage === stage && matches(idea));

    // Column heading like "01 IDEA 3"
    const head = make("h3", "column-head");
    head.append(make("i", "", "0" + (stageNumber + 1)), stage, make("span", "", ideasHere.length));
    column.appendChild(head);

    ideasHere.forEach((idea) => column.appendChild(makeCard(idea)));
    column.appendChild(makeButton("+ Add idea", () => newIdea(stage), "add-idea"));
    board.appendChild(column);
  });
}

// One idea card: a coloured cover with the platform and hook, then the title and word count
function makeCard(idea) {
  const card = make("div", idea.stage === "Posted" ? "idea posted" : "idea");
  card.addEventListener("click", () => openScript(idea));

  const cover = make("div", "cover cover-" + idea.cover);
  cover.appendChild(make("span", "tag", platformName(idea.platform)));
  if (idea.script.hook) cover.appendChild(make("p", "cover-hook", "\u201C" + idea.script.hook + "\u201D"));

  const words = countWords(idea);
  let meta = "Not started";
  if (idea.stage === "Posted") meta = "Posted";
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
document.getElementById("new-idea-btn").addEventListener("click", () => newIdea("Idea"));

// ===================== Script page =====================

const boardView = document.getElementById("board-view");
const scriptEditor = document.getElementById("script-editor");
const coverBand = document.getElementById("cover-band");
const scriptTitle = document.getElementById("script-title");
const scriptPlatform = document.getElementById("script-platform");
const scriptStage = document.getElementById("script-stage");
const scriptHook = document.getElementById("script-hook");
const scriptBody = document.getElementById("script-body");
const scriptCta = document.getElementById("script-cta");
const nextStageBtn = document.getElementById("next-stage");

// Fill the stage dropdown with the board's columns
stages.forEach((stage) => scriptStage.appendChild(make("option", "", stage)));

// Remembers which idea is open right now (null means none)
let currentIdea = null;

// Make the title box grow to fit long titles
function fitTitle() {
  scriptTitle.style.height = "auto";
  scriptTitle.style.height = scriptTitle.scrollHeight + "px";
}

// Update everything on the page that depends on the idea's details
function refreshScriptInfo() {
  const stageNumber = stages.indexOf(currentIdea.stage);
  const words = countWords(currentIdea);
  coverBand.className = "cover-band cover-" + currentIdea.cover;
  document.getElementById("crumb-stage").textContent = " / 0" + (stageNumber + 1) + " " + currentIdea.stage;
  document.getElementById("script-eyebrow").textContent = "Idea · " + platformName(currentIdea.platform);
  document.getElementById("stat-words").textContent = words + " words";
  document.getElementById("stat-seconds").textContent = "about " + secondsFor(words) + " sec";
  const next = stages[stageNumber + 1];
  nextStageBtn.hidden = !next; // no "Move on" button once it's Posted
  if (next) nextStageBtn.textContent = "Move to " + next + " →";
}

// Swap the board for the script page and fill in this idea's details
function openScript(idea) {
  currentIdea = idea;
  scriptTitle.value = idea.text;
  scriptPlatform.value = idea.platform;
  scriptStage.value = idea.stage;
  scriptHook.value = idea.script.hook;
  scriptBody.value = idea.script.body;
  scriptCta.value = idea.script.cta;
  document.getElementById("saved-label").textContent = "Saved";
  refreshScriptInfo();
  renderHookPicker();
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
  currentIdea.stage = scriptStage.value;
  currentIdea.script = { hook: scriptHook.value, body: scriptBody.value, cta: scriptCta.value };
  saveIdeas();
  refreshScriptInfo();
  document.getElementById("saved-label").textContent = "Saved just now";
}

// "input" fires on every keystroke; "change" fires when a dropdown changes
[scriptTitle, scriptHook, scriptBody, scriptCta].forEach((box) => box.addEventListener("input", saveScript));
[scriptPlatform, scriptStage].forEach((box) => box.addEventListener("change", saveScript));
scriptTitle.addEventListener("input", fitTitle);

document.getElementById("script-close").addEventListener("click", closeScript);

// Move the idea to the next column
nextStageBtn.addEventListener("click", () => {
  const stageNumber = stages.indexOf(currentIdea.stage);
  scriptStage.value = stages[stageNumber + 1];
  saveScript();
});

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

// ===================== Hook bank =====================

// Start with a few example hooks the very first time (when nothing is saved yet)
const exampleHooks = [
  { text: "Nobody talks about this, but...", style: "Shock" },
  { text: "Would you rather...?", style: "Question" },
  { text: "Here's how I went from 0 to...", style: "Story" },
  { text: "Stop doing this if you want to...", style: "Tip" },
  { text: "POV: it's your first day at the gym", style: "POV" },
];
let hooks = JSON.parse(localStorage.getItem("hooks")) || exampleHooks;

function saveHooks() {
  localStorage.setItem("hooks", JSON.stringify(hooks));
}

// The hook cards on the right of the script page. Click one to use it.
function renderHookPicker() {
  const picker = document.getElementById("hook-picker");
  picker.innerHTML = "";
  hooks.forEach((hook, index) => {
    const card = make("button", "hook-card tint-" + (index % 5));
    card.type = "button";
    card.append(make("small", "", hook.style), make("span", "", "\u201C" + hook.text + "\u201D"));
    card.addEventListener("click", () => {
      scriptHook.value = hook.text;
      saveScript(); // setting .value in code doesn't fire "input", so save by hand
      scriptHook.focus();
    });
    picker.appendChild(card);
  });
  if (hooks.length === 0) picker.appendChild(make("p", "hint", "No hooks yet. Add some in Tools."));
}

// The hook list inside the Tools drawer, where you add and delete hooks
function renderHooks() {
  const list = document.getElementById("hook-list");
  list.innerHTML = "";
  hooks.forEach((hook) => {
    const li = make("li");
    li.append(
      make("span", "tag", hook.style),
      make("p", "", hook.text),
      makeButton("Delete", () => {
        hooks = hooks.filter((other) => other !== hook);
        saveHooks();
        renderHooks();
      })
    );
    list.appendChild(li);
  });
  if (currentIdea) renderHookPicker();
}

document.getElementById("hook-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.getElementById("hook-input");
  hooks.unshift({ text: input.value.trim(), style: document.getElementById("hook-style").value });
  saveHooks();
  renderHooks();
  input.value = "";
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
      ideas.unshift({ text: prompt, platform: "Both", stage: "Idea", cover: index % COVER_COUNT, script: { hook: "", body: "", cta: "" } });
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
        ideas.unshift({ text: "Reply to comment: \u201C" + comment.text + "\u201D", platform: "Both", stage: "Idea", cover: ideas.length % COVER_COUNT, script: { hook: "", body: "", cta: "" } });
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

// ===================== Start =====================
renderIdeas();
renderHooks();
renderComments();
