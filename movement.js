// ===================== Movement =====================
// Everything that moves in the app (except the Video editor, which stays still so you can focus).
// It uses GSAP, a free animation library, saved in libraries/gsap.min.js.
// The main idea: gsap.to(thing, { x: 100, duration: 1 }) means "slide this thing 100 pixels, taking 1 second".
// "ease" is the feel of a movement: "power2.in" speeds up like something falling, "elastic.out" wobbles to a stop.

// Some people get dizzy from movement and turn it off on their computer. Then none of this runs.
const canMove = window.gsap && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// For things that should only happen once per visit. True the first time, false after that.
function firstTimeThisVisit(name) {
  if (sessionStorage.getItem(name)) return false;
  sessionStorage.setItem(name, "yes"); // forgotten when you close the tab
  return true;
}

// ---------- 1. Falling into place ----------
// Every note and sticker starts above the board, drops, and wobbles until it settles
function dropBoard() {
  const items = gsap.utils.shuffle([...boardItems.children]);
  const gap = Math.min(0.12, 1.4 / items.length); // a full board shouldn't take longer than a small one
  items.forEach((item, i) => {
    const tilt = item.pin.rot;
    const push = i % 2 ? 8 : -8;
    gsap.timeline({ delay: 0.45 + i * gap })
      .from(item, { y: -(item.offsetTop + item.offsetHeight + 40), rotation: tilt + push * 3, duration: 0.7, ease: "power2.in" })
      .to(item, { rotation: tilt + push, duration: 0.12, ease: "power1.out" })
      .to(item, { rotation: tilt, duration: 1.3, ease: "elastic.out(1.1, 0.28)" });
  });
}

// ---------- 2. Swinging notes ----------
// While you drag a note, the bottom of it trails behind your mouse. The faster you go, the more it leans.
let lastX = 0, lastTime = 0;

function holdItem(event) {
  const item = event.target.closest(".board-item");
  if (!item) return;
  lastX = event.clientX;
  lastTime = event.timeStamp;
  // Caught it while it was still falling or swinging? Stop that and hang straight.
  gsap.killTweensOf(item);
  gsap.set(item, { y: 0 });
  gsap.to(item, { rotation: item.pin.rot, duration: 0.3 });
}

function swingNote(event) {
  const note = event.target.closest(".note.dragging");
  const time = event.timeStamp - lastTime;
  if (!note || time <= 0) return;
  const speed = (event.clientX - lastX) / time; // pixels per millisecond
  lastX = event.clientX;
  lastTime = event.timeStamp;

  const lean = gsap.utils.clamp(-28, 28, speed * 16);
  // Lean now, then swing back and forth to rest. The next mouse move cancels both and starts again.
  gsap.killTweensOf(note);
  gsap.to(note, { rotation: note.pin.rot + lean, duration: 0.25, ease: "power2.out" });
  gsap.to(note, { rotation: note.pin.rot, duration: 1.9, delay: 0.25, ease: "elastic.out(1.2, 0.2)", overwrite: false });
}

// ---------- 3. Butterflies ----------
// Click one and it flutters to a new spot. Dragging one still moves it like any other sticker.
const isButterfly = (item) => item.pin.type === "sticker" && /butterfly|moth|dragonfly/.test(item.pin.src);
let pressedAt = null;

// Find somewhere far enough away that isn't on top of a note or photo
function landingSpot(item) {
  const board = boardItems.getBoundingClientRect();
  const taken = [...boardItems.children].filter((other) => other.pin.type !== "sticker");
  let spot, crowded;
  for (let tries = 0; tries < 200; tries++) {
    spot = { x: gsap.utils.random(3, 82), y: gsap.utils.random(3, 72) };
    const left = (spot.x / 100) * board.width, top = (spot.y / 100) * board.height;
    const far = Math.hypot(left - item.offsetLeft, top - item.offsetTop) > board.width * 0.22;
    const covers = taken.some((other) =>
      left < other.offsetLeft + other.offsetWidth && left + item.offsetWidth > other.offsetLeft &&
      top < other.offsetTop + other.offsetHeight && top + item.offsetHeight > other.offsetTop);
    if (far && !covers) return spot;
    if (far) crowded = spot; // good distance, but on top of something
  }
  return crowded || spot; // the board is full, so land on something
}

function flyAway(item) {
  const wings = item.querySelector("img");
  const fromX = item.offsetLeft, fromY = item.offsetTop;
  Object.assign(item.pin, landingSpot(item));
  savePins(); // so it's still there after a refresh
  item.style.left = item.pin.x + "%";
  item.style.top = item.pin.y + "%";

  // It already belongs to the new spot, so start it back at the old one and let it fly over
  item.classList.add("flying"); // can't be grabbed in the air
  gsap.from(item, { x: fromX - item.offsetLeft, y: fromY - item.offsetTop, duration: 2, ease: "sine.inOut",
    onComplete: () => item.classList.remove("flying") });
  gsap.to(wings, { y: -90, duration: 1, ease: "sine.out", yoyo: true, repeat: 1 });         // up and back down
  gsap.to(wings, { scaleX: 0.3, duration: 0.1, ease: "sine.inOut", yoyo: true, repeat: 19 }); // flapping
}

// ---------- 4. Petals ----------
// Petals blow across the screen and the new page fades in behind them
const PETAL_COLORS = ["#F0CFCF", "#E3B1B4", "#FBF1E2", "#C99A9E", "#F6E2A8", "#EBC7CF"];

function blowPetals() {
  const random = gsap.utils.random;
  const wide = window.innerWidth, tall = window.innerHeight;
  const breeze = make("div", "petals");
  document.body.appendChild(breeze);
  for (let i = 0; i < 110; i++) {
    const petal = make("i");
    const size = random(34, 115);
    petal.style.width = size + "px";
    petal.style.height = size * 0.72 + "px";
    petal.style.backgroundColor = random(PETAL_COLORS);
    breeze.appendChild(petal);
    const y = random(-80, tall);
    gsap.fromTo(petal,
      { x: -200, y: y, rotation: random(0, 360) },
      { x: wide + 200, y: y + random(-160, 200), rotation: "+=" + random(200, 540), rotationX: random(180, 540),
        duration: random(1.2, 1.7), delay: random(0, 0.7), ease: "sine.inOut" });
  }
  gsap.delayedCall(2.5, () => breeze.remove());
  gsap.from("main", { opacity: 0, duration: 0.8, delay: 0.5, clearProps: "opacity" });
}

// ---------- 5. Growing numbers ----------
let growthShow = null;

function showGrowth() {
  if (growthShow) growthShow.progress(1); // still playing from last time? Jump to its end first
  const number = document.getElementById("total-followers");
  const total = Number(number.textContent.replace(/\D/g, "")); // "8,283" becomes 8283
  const count = { now: 0 };
  let shown = number.textContent;

  const done = { clearProps: "transform,opacity" }; // tidy up after, so style.css is back in charge
  growthShow = gsap.timeline()
    .from("#growth .mag-hero-text > *", { y: 18, opacity: 0, duration: 0.6, stagger: 0.15, ...done }, 0.4)
    .from("#theme-bars i", { width: 0, duration: 1.1, stagger: 0.16, ease: "power3.out" }, 0.5)
    .from("#top-videos li:nth-child(-n+8)", { x: 50, opacity: 0, duration: 0.6, stagger: 0.1, ...done }, 0.5)
    .from("#growth .mag-sticker", { scale: 0, rotation: -160, duration: 1.1, ease: "back.out(2)", ...done }, 0.9);

  if (total > 0) {
    number.style.minWidth = number.offsetWidth + "px"; // keep its space, so the words beside it don't slide around
    growthShow.to(count, { now: total, duration: 1.9, ease: "power3.out", onUpdate: () => {
      if (number.textContent !== shown) return; // TikTok just sent a newer number, so leave that one alone
      shown = nice(Math.round(count.now));
      number.textContent = shown;
    }, onComplete: () => { number.style.minWidth = ""; } }, 0);
  }
}

// ---------- 6. The garden follows you ----------
// Only two numbers move here: how far your mouse is from the middle, from -1 to 1.
// opening.css uses them to shift every flower. Flowers with a bigger --near shift more, so they feel closer.
let chasers = [];

function followMouse(event) {
  if (!opening.classList.contains("ready") || opening.classList.contains("open")) return;
  const x = event.clientX, y = event.clientY;
  gsap.to(opening, {
    "--look-x": (x / window.innerWidth) * 2 - 1,
    "--look-y": (y / window.innerHeight) * 2 - 1,
    duration: 1.5, ease: "power2.out", overwrite: true
  });

  if (chasers.length === 0) chasers = ["pink", "lilac"].map(addChaser);
  chasers.forEach((butterfly, i) => {
    const goX = x + (i ? 45 : -120), goY = y + (i ? -85 : 15); // one on each side of your mouse
    const turn = gsap.utils.clamp(-25, 25, (goX - gsap.getProperty(butterfly, "x")) / 12); // lean into the flight
    gsap.to(butterfly, { x: goX, y: goY, rotation: turn, duration: 1.2 + i * 0.35, ease: "power2.out", overwrite: "auto" });
    gsap.to(butterfly, { rotation: i ? 12 : -12, duration: 1, delay: 0.7, overwrite: false });
  });
}

function addChaser(color, i) {
  const butterfly = make("img", "chaser");
  butterfly.src = "assets/stickers/pile-" + color + "-butterfly.webp";
  butterfly.alt = "";
  opening.appendChild(butterfly);
  gsap.set(butterfly, { x: i ? window.innerWidth + 100 : -200, y: window.innerHeight * 0.3 }); // they fly in from the sides
  gsap.to(butterfly, { scaleX: 0.35, duration: 0.14 + i * 0.03, ease: "sine.inOut", yoyo: true, repeat: -1 }); // -1 = flap forever
  return butterfly;
}

function sendChasersOff() {
  chasers.forEach((butterfly, i) => {
    gsap.killTweensOf(butterfly, "x,y,rotation");
    gsap.to(butterfly, { x: i ? "+=500" : "-=500", y: -200, duration: 1.2, ease: "power1.in", onComplete: () => gsap.killTweensOf(butterfly) });
  });
}

// ---------- When each one happens ----------
if (canMove) {
  if (opening.isConnected) {
    opening.addEventListener("pointermove", followMouse);
    document.addEventListener("camein", () => { dropBoard(); sendChasersOff(); }); // opening.js announces this
  }

  boardItems.addEventListener("pointerdown", (event) => { pressedAt = [event.clientX, event.clientY]; holdItem(event); });
  boardItems.addEventListener("pointermove", swingNote);
  boardItems.addEventListener("pointerup", (event) => {
    const item = event.target.closest(".board-item");
    if (!item || !pressedAt || event.target.closest("button") || !isButterfly(item)) return;
    const moved = Math.hypot(event.clientX - pressedAt[0], event.clientY - pressedAt[1]);
    if (moved < 5) flyAway(item); // moved more than that? Then it was a drag
  });

  let page = "ideas"; // the page you're on, so clicking the same one again does nothing
  tabs.forEach((tab) => tab.addEventListener("click", (event) => {
    if (tab.dataset.tab === page) return;
    page = tab.dataset.tab;
    // isTrusted = a real click from you, not the app switching pages after a TikTok login
    if (event.isTrusted && firstTimeThisVisit("petalsBlew")) blowPetals();
    if (page === "growth") showGrowth();
  }));
}
