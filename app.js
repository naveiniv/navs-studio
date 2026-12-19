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

// Grab the parts of the page we need
const ideaForm = document.getElementById("idea-form");
const ideaInput = document.getElementById("idea-input");
const ideaPlatform = document.getElementById("idea-platform");
const ideaList = document.getElementById("idea-list");
const emptyMessage = document.getElementById("empty-message");

// 2. Save the ideas list into the browser's storage
function saveIdeas() {
  localStorage.setItem("ideas", JSON.stringify(ideas));
}

// 3. Draw every idea on the page
function renderIdeas() {
  ideaList.innerHTML = ""; // clear the old list first
  emptyMessage.style.display = ideas.length === 0 ? "block" : "none";

  ideas.forEach((idea, index) => {
    const li = document.createElement("li");
    li.className = "idea";

    // The platform label
    const tag = document.createElement("span");
    tag.className = "tag " + idea.platform;
    tag.textContent = idea.platform === "Both" ? "TikTok + IG" : idea.platform;

    // The idea text
    const text = document.createElement("span");
    text.className = "idea-text";
    text.textContent = idea.text;

    // Edit button: first click turns the text into a box you can type in,
    // second click (now "Save") stores the new text
    const editBtn = document.createElement("button");
    editBtn.textContent = "Edit";
    const box = document.createElement("input");
    editBtn.addEventListener("click", () => {
      if (editBtn.textContent === "Edit") {
        box.value = idea.text;
        li.replaceChild(box, text);
        box.focus();
        editBtn.textContent = "Save";
      } else {
        if (box.value.trim() !== "") {
          ideas[index].text = box.value.trim();
          saveIdeas();
        }
        renderIdeas();
      }
    });

    // Delete button: removes this idea from the list
    const deleteBtn = document.createElement("button");
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", () => {
      ideas.splice(index, 1); // remove 1 item at this position
      saveIdeas();
      renderIdeas();
    });

    li.append(tag, text, editBtn, deleteBtn);
    ideaList.appendChild(li);
  });
}

// 4. When the form is submitted, add a new idea
ideaForm.addEventListener("submit", (event) => {
  event.preventDefault(); // stop the page from reloading
  ideas.unshift({ text: ideaInput.value.trim(), platform: ideaPlatform.value }); // newest first
  saveIdeas();
  renderIdeas();
  ideaInput.value = ""; // empty the box for the next idea
});

// Draw the ideas once when the page first loads
renderIdeas();
