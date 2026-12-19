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
 