// Grab all the tab buttons and all the sections
const tabs = document.querySelectorAll(".tab");
const panels = document.querySelectorAll(".panel");
 
tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    // 1. Take "active" off every tab and section
    tabs.forEach((t) => t.classList.remove("active"));
    panels.forEach((p) => p.classList.remove("active"));
 
    // 2. Put "active" on the clicked tab...
    tab.classList.add("active");
    // ...and on the section whose id matches the tab's data-tab
    document.getElementById(tab.dataset.tab).classList.add("active");
  });
});
 
// ---------- Idea inbox ----------

// 1. Load saved ideas from the browser's storage (or start with an empty list)
let ideas = JSON.parse(localStorage.getItem("ideas")) || [];

// The columns of the idea board, in order
const stages = ["Idea", "Scripting", "Filming", "Editing", "Posted"];

// Ideas saved before the board existed have no stage yet, so put them in "Idea"
ideas.forEach((idea) => {
  if (!idea.stage) idea.stage = "Idea";
});

// Grab the parts of the page we need
const ideaForm = document.getElementById("idea-form");
const ideaInput = document.getElementById("idea-input");
const ideaPlatform = document.getElementById("idea-platform");
const board = document.getElementById("board");
const emptyMessage = document.getElementById("empty-message");

// 2. Save the ideas list into the browser's storage
function saveIdeas() {
  localStorage.setItem("ideas", JSON.stringify(ideas));
}

// 3. Draw the board: one column per stage, each idea in its column
function renderIdeas() {
  board.innerHTML = ""; // clear the old board first
  emptyMessage.style.display = ideas.length === 0 ? "block" : "none";

  stages.forEach((stage, stageNumber) => {
    // Make the column and its heading
    const column = document.createElement("div");
    column.className = "column";
    const ideasHere = ideas.filter((idea) => idea.stage === stage);
    const heading = document.createElement("h3");
    heading.textContent = stage + " (" + ideasHere.length + ")";
    column.appendChild(heading);

    // Add a card for every idea in this stage
    ideasHere.forEach((idea) => {
      column.appendChild(makeCard(idea, stageNumber));
    });

    board.appendChild(column);
  });
}

// Build one idea card. Clicking the card opens its script page.
function makeCard(idea, stageNumber) {
  const card = document.createElement("div");
  card.className = "idea";
  card.addEventListener("click", () => openScript(idea));

  // The platform label
  const tag = document.createElement("span");
  tag.className = "tag " + idea.platform;
  tag.textContent = idea.platform === "Both" ? "TikTok + IG" : idea.platform;

  // The idea title
  const text = document.createElement("p");
  text.className = "idea-text";
  text.textContent = idea.text;

  // A small status line: is the script written? is there a posting day?
  const status = document.createElement("p");
  status.className = "idea-date";
  status.textContent = (hasScript(idea) ? "✍️ Script written" : "No script yet") +
    (idea.date ? " · 📅 " + idea.date : "");

  // ← and → move the idea between columns
  const buttons = document.createElement("div");
  buttons.className = "card-buttons";
  if (stageNumber > 0) {
    buttons.appendChild(makeButton("←", (event) => {
      event.stopPropagation(); // don't ALSO count as a click on the card
      idea.stage = stages[stageNumber - 1];
      saveIdeas();
      renderIdeas();
    }));
  }
  if (stageNumber < stages.length - 1) {
    buttons.appendChild(makeButton("→", (event) => {
      event.stopPropagation();
      idea.stage = stages[stageNumber + 1];
      saveIdeas();
      renderIdeas();
    }));
  }

  card.append(tag, text, status, buttons);
  return card;
}

// True if any part of the script has been written
function hasScript(idea) {
  return Boolean(idea.script && (idea.script.hook || idea.script.body || idea.script.cta));
}

// Small helper so we don't repeat the same 3 lines for every button
function makeButton(label, onClick) {
  const button = document.createElement("button");
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

// 4. When the form is submitted, add a new idea
ideaForm.addEventListener("submit", (event) => {
  event.preventDefault(); // stop the page from reloading
  ideas.unshift({ text: ideaInput.value.trim(), platform: ideaPlatform.value, stage: "Idea" }); // newest first
  saveIdeas();
  renderIdeas();
  ideaInput.value = ""; // empty the box for the next idea
});

// Draw the ideas once when the page first loads
renderIdeas();

// ---------- Idea generator ----------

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

const generateBtn = document.getElementById("generate-btn");
const generatedIdea = document.getElementById("generated-idea");
const useIdeaBtn = document.getElementById("use-idea-btn");

// Pick a random prompt and show it
generateBtn.addEventListener("click", () => {
  const randomIndex = Math.floor(Math.random() * prompts.length);
  generatedIdea.textContent = prompts[randomIndex];
  useIdeaBtn.hidden = false; // show the "Add to inbox" button
});

// Put the shown prompt into the inbox
useIdeaBtn.addEventListener("click", () => {
  ideas.unshift({ text: generatedIdea.textContent, platform: "Both", stage: "Idea" });
  saveIdeas();
  renderIdeas();
  generatedIdea.textContent = "";
  useIdeaBtn.hidden = true;
});

// ---------- Reply-to-comment ideas ----------

// Same pattern as ideas: load from storage, save to storage, draw the list
let comments = JSON.parse(localStorage.getItem("comments")) || [];

const commentForm = document.getElementById("comment-form");
const commentInput = document.getElementById("comment-input");
const commentVideo = document.getElementById("comment-video");
const commentList = document.getElementById("comment-list");

function saveComments() {
  localStorage.setItem("comments", JSON.stringify(comments));
}

function renderComments() {
  commentList.innerHTML = "";

  comments.forEach((comment) => {
    const li = document.createElement("li");
    li.className = "comment";

    const text = document.createElement("p");
    text.className = "comment-text";
    text.textContent = "💬 \"" + comment.text + "\"";

    // Only show "from: ..." if you typed which video it came from
    const video = document.createElement("span");
    video.className = "comment-video";
    video.textContent = comment.video ? "from: " + comment.video : "";

    // Turn the comment into a new idea on the board, then remove it from this list
    const makeIdeaBtn = makeButton("Make it a video idea", () => {
      ideas.unshift({ text: "Reply to comment: \"" + comment.text + "\"", platform: "Both", stage: "Idea" });
      saveIdeas();
      renderIdeas();
      comments = comments.filter((other) => other !== comment);
      saveComments();
      renderComments();
    });

    const deleteBtn = makeButton("Delete", () => {
      comments = comments.filter((other) => other !== comment);
      saveComments();
      renderComments();
    });

    li.append(text, video, makeIdeaBtn, deleteBtn);
    commentList.appendChild(li);
  });
}

commentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  comments.unshift({ text: commentInput.value.trim(), video: commentVideo.value.trim() });
  saveComments();
  renderComments();
  commentInput.value = "";
  commentVideo.value = "";
});

renderComments();

// ---------- Script page ----------

const boardView = document.getElementById("board-view");
const scriptEditor = document.getElementById("script-editor");
const scriptTitle = document.getElementById("script-title");
const scriptPlatform = document.getElementById("script-platform");
const scriptStage = document.getElementById("script-stage");
const scriptDate = document.getElementById("script-date");
const scriptHook = document.getElementById("script-hook");
const scriptBody = document.getElementById("script-body");
const scriptCta = document.getElementById("script-cta");
const scriptStats = document.getElementById("script-stats");

// Fill the stage dropdown with the board's columns
stages.forEach((stage) => {
  const option = document.createElement("option");
  option.textContent = stage;
  scriptStage.appendChild(option);
});

// Remembers which idea is open right now (null means none)
let currentIdea = null;

// Swap the board for the script page and fill in this idea's details
function openScript(idea) {
  currentIdea = idea;
  const script = idea.script || { hook: "", body: "", cta: "" };
  scriptTitle.value = idea.text;
  scriptPlatform.value = idea.platform;
  scriptStage.value = idea.stage;
  scriptDate.value = idea.date || "";
  scriptHook.value = script.hook;
  scriptBody.value = script.body;
  scriptCta.value = script.cta;
  updateStats();
  boardView.hidden = true;
  scriptEditor.hidden = false;
  window.scrollTo(0, 0);
}

// Go back to the board
function closeScript() {
  currentIdea = null;
  scriptEditor.hidden = true;
  boardView.hidden = false;
  renderIdeas();
}

// Count the words and estimate how long the video will be.
// People speak about 150 words a minute, which is 2.5 words a second.
function updateStats() {
  const allText = scriptHook.value + " " + scriptBody.value + " " + scriptCta.value;
  const words = allText.split(/\s+/).filter((word) => word !== "").length;
  const seconds = Math.round(words / 2.5);
  scriptStats.textContent = words + " words · about " + seconds + " seconds · Saved ✓";
}

// AUTOSAVE: copy everything from the page onto the idea and save it.
// This runs on every keystroke, so there's no Save button to forget.
function saveScript() {
  if (currentIdea === null) return;
  currentIdea.text = scriptTitle.value.trim() || "Untitled idea";
  currentIdea.platform = scriptPlatform.value;
  currentIdea.stage = scriptStage.value;
  currentIdea.date = scriptDate.value;
  currentIdea.script = { hook: scriptHook.value, body: scriptBody.value, cta: scriptCta.value };
  saveIdeas();
  updateStats();
}

// "input" fires on every keystroke; "change" fires when a dropdown or date changes
[scriptTitle, scriptHook, scriptBody, scriptCta].forEach((box) => box.addEventListener("input", saveScript));
[scriptPlatform, scriptStage, scriptDate].forEach((box) => box.addEventListener("change", saveScript));

document.getElementById("script-close").addEventListener("click", closeScript);

document.getElementById("script-delete").addEventListener("click", () => {
  if (!confirm("Delete this idea and its script?")) return;
  ideas = ideas.filter((other) => other !== currentIdea);
  saveIdeas();
  closeScript();
});

// ---------- Hook bank ----------

// Start with a few example hooks the very first time (when nothing is saved yet)
const exampleHooks = [
  { text: "Nobody talks about this, but...", style: "Shock" },
  { text: "Would you rather...?", style: "Question" },
  { text: "Here's how I went from 0 to...", style: "Story" },
  { text: "Stop doing this if you want to...", style: "Tip" },
  { text: "POV: it's your first day at the gym", style: "POV" },
];
let hooks = JSON.parse(localStorage.getItem("hooks")) || exampleHooks;

const hookForm = document.getElementById("hook-form");
const hookInput = document.getElementById("hook-input");
const hookStyle = document.getElementById("hook-style");
const hookList = document.getElementById("hook-list");

function saveHooks() {
  localStorage.setItem("hooks", JSON.stringify(hooks));
}

function renderHooks() {
  hookList.innerHTML = "";

  hooks.forEach((hook) => {
    const li = document.createElement("li");
    li.className = "hook";

    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = hook.style;

    const text = document.createElement("p");
    text.className = "hook-text";
    text.textContent = hook.text;

    // Use: put this hook into the script that's open right now
    const useBtn = makeButton("Use", () => {
      if (currentIdea === null) {
        alert("Open an idea first, then click Use.");
        return;
      }
      scriptHook.value = hook.text;
      saveScript(); // setting .value in code doesn't fire "input", so save by hand
      scriptHook.focus();
    });

    const deleteBtn = makeButton("Delete", () => {
      hooks = hooks.filter((other) => other !== hook);
      saveHooks();
      renderHooks();
    });

    li.append(tag, text, useBtn, deleteBtn);
    hookList.appendChild(li);
  });
}

hookForm.addEventListener("submit", (event) => {
  event.preventDefault();
  hooks.unshift({ text: hookInput.value.trim(), style: hookStyle.value });
  saveHooks();
  renderHooks();
  hookInput.value = "";
});

renderHooks();

// ---------- Content calendar ----------

const monthLabel = document.getElementById("month-label");
const calendarGrid = document.getElementById("calendar-grid");
const monthNames = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

// Which month is showing. JavaScript counts months from 0 (January = 0, December = 11)
const today = new Date();
let shownYear = today.getFullYear();
let shownMonth = today.getMonth();

// Turn a year, month and day into text like "2027-01-05", the same format the date picker saves
function dateKey(year, month, day) {
  const mm = String(month + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return year + "-" + mm + "-" + dd;
}

function renderCalendar() {
  monthLabel.textContent = monthNames[shownMonth] + " " + shownYear;
  calendarGrid.innerHTML = "";

  // Weekday headings
  ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach((name) => {
    const heading = document.createElement("div");
    heading.className = "weekday";
    heading.textContent = name;
    calendarGrid.appendChild(heading);
  });

  // Empty boxes before day 1, so day 1 lands under the right weekday
  const firstWeekday = new Date(shownYear, shownMonth, 1).getDay(); // 0 = Sunday
  for (let i = 0; i < firstWeekday; i++) {
    calendarGrid.appendChild(document.createElement("div"));
  }

  // Day 0 of NEXT month is the last day of THIS month: a handy trick for "how many days?"
  const daysInMonth = new Date(shownYear, shownMonth + 1, 0).getDate();
  const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());

  for (let day = 1; day <= daysInMonth; day++) {
    const key = dateKey(shownYear, shownMonth, day);
    const cell = document.createElement("div");
    cell.className = key === todayKey ? "day today" : "day";

    const number = document.createElement("span");
    number.className = "day-number";
    number.textContent = day;
    cell.appendChild(number);

    // Every idea planned for this day becomes a small coloured chip
    ideas.filter((idea) => idea.date === key).forEach((idea) => {
      const chip = document.createElement("div");
      chip.className = "chip " + idea.platform;
      chip.textContent = idea.text;
      chip.title = idea.text + " (" + idea.stage + ")"; // full text when you hover
      cell.appendChild(chip);
    });

    calendarGrid.appendChild(cell);
  }
}

// Month buttons: going below January wraps to December of the year before, and the other way round
document.getElementById("prev-month").addEventListener("click", () => {
  shownMonth--;
  if (shownMonth < 0) { shownMonth = 11; shownYear--; }
  renderCalendar();
});
document.getElementById("next-month").addEventListener("click", () => {
  shownMonth++;
  if (shownMonth > 11) { shownMonth = 0; shownYear++; }
  renderCalendar();
});

// Redraw the calendar whenever you open a tab, so it always shows your latest ideas
tabs.forEach((tab) => tab.addEventListener("click", renderCalendar));

renderCalendar();
