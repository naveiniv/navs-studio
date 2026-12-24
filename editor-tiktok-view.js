// ===================== Video editor: TikTok view =====================
// Shows where TikTok puts its buttons and your caption, so your words don't end up underneath them.
// The buttons are a drawing that sits on top of the canvas (in index.html), so they're never in your saved video.

const edViewBtn = document.getElementById("ed-view");

function edShowView(on) {
  document.getElementById("ed-phone").classList.toggle("tiktok-view", on);
  edViewBtn.setAttribute("aria-pressed", on);
  localStorage.setItem("tiktokView", on ? "on" : "off");
}
edViewBtn.addEventListener("click", () => edShowView(edViewBtn.getAttribute("aria-pressed") !== "true"));
edShowView(localStorage.getItem("tiktokView") === "on"); // the way you left it

// The parts TikTok covers, in canvas pixels (1080 wide, 1920 tall).
// TikTok only shares exact numbers for ads, so these are close estimates for normal posts.
const ED_COVERED = [
  { left: 0, right: 1080, top: 0, bottom: 150 },      // Following / For You
  { left: 0, right: 1080, top: 1575, bottom: 1920 },  // your name, caption and sound
  { left: 925, right: 1080, top: 890, bottom: 1750 }, // like, comment, save, share
];

// Would a box this big, with its middle at x and y, be under any of them?
function edIsCovered(x, y, width, height) {
  return ED_COVERED.some((part) =>
    x + width / 2 > part.left && x - width / 2 < part.right &&
    y + height / 2 > part.top && y - height / 2 < part.bottom);
}

// The title you're editing, or the caption on screen, as a box
function edWordsBox() {
  if (edPicked && !edPicked.picture && edPicked.layout) {
    return { kind: "title", x: edPicked.x * ED_WIDTH, y: edPicked.y * ED_HEIGHT, width: edPicked.layout.width * edPicked.size, height: edPicked.layout.height * edPicked.size };
  }
  // Captions are always in the middle, so only how high they are matters (width 0)
  if (!edPicked && edCaptionLook.show && edCaptionHeight) return { kind: "caption", x: ED_WIDTH / 2, y: edCaptionLook.y * ED_HEIGHT, width: 0, height: edCaptionHeight };
  return null;
}

// The closest height where it isn't covered, or null if it's too big to fit anywhere
function edFreeHeight({ x, y, width, height }) {
  for (let step = 0; step < ED_HEIGHT; step += 10) {
    for (const tryY of [y - step, y + step]) {
      if (tryY > 0 && tryY < ED_HEIGHT && !edIsCovered(x, tryY, width, height)) return tryY;
    }
  }
  return null;
}

// editor.js calls this every time it draws
function edCheckCovered() {
  if (edPlaying || edSaving) return;
  const box = edWordsBox();
  const covered = box && edIsCovered(box.x, box.y, box.width, box.height);
  document.getElementById("ed-title-covered").hidden = !(covered && box.kind === "title");
  document.getElementById("ed-caption-covered").hidden = !(covered && box.kind === "caption");
}

function edMoveClear() {
  const box = edWordsBox();
  const y = box && edFreeHeight(box);
  if (!box) return;
  if (box.kind === "caption") {
    if (y === null) return;
    edCaptionLook.y = y / ED_HEIGHT;
    edSaveCaptionLook();
    edDraw();
  } else {
    edRemember();
    // Too wide to fit beside the buttons? Then put it in the middle, above them
    edChange(y === null ? { x: 0.5, y: 0.25 } : { y: y / ED_HEIGHT });
  }
}
document.querySelectorAll(".ed-covered button").forEach((button) => button.addEventListener("click", edMoveClear));
