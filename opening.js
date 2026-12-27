// ===================== Opening scene =====================
// The flowers you see when you arrive. They play every time you open your app from a link,
// and refreshing the page skips them (index.html decides that).
// All the movement is in opening.css. This file only starts it and ends it.

const opening = document.getElementById("opening");
const behindOpening = document.querySelectorAll("body > *:not(#opening):not(script)");

function comeIn() {
  if (opening.classList.contains("open")) return; // already opening
  sessionStorage.setItem("cameIn", "yes"); // the browser forgets this when you close the tab
  opening.classList.add("ready", "open");
  behindOpening.forEach((part) => { part.inert = false; });
  document.removeEventListener("keydown", openingKeys, true);
  document.dispatchEvent(new Event("camein")); // tell movement.js, so your board drops into place
  setTimeout(() => opening.remove(), 1400); // the flowers are gone by now
}

// Enter, space or Esc also open it
function openingKeys(event) {
  if (!["Enter", " ", "Escape"].includes(event.key)) return;
  event.preventDefault();
  event.stopPropagation(); // so the page behind doesn't react too
  comeIn();
}

if (document.documentElement.classList.contains("came-in")) {
  opening.remove();
} else {
  // "inert" means you can't click or Tab to the page behind the flowers
  behindOpening.forEach((part) => { part.inert = true; });
  document.getElementById("come-in").addEventListener("click", comeIn);
  document.addEventListener("keydown", openingKeys, true);

  // Start growing when the flowers and fonts are here, but never wait longer than 3 seconds
  const loaded = Promise.all([opening.querySelector("img").decode(), document.fonts.load('100px "Pinyon Script"')]).catch(() => {});
  const longEnough = new Promise((resolve) => setTimeout(resolve, 3000));
  Promise.race([loaded, longEnough]).then(() => opening.classList.add("ready"));
}
