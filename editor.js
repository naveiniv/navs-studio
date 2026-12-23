// ===================== Video editor =====================
// Add clips from your laptop, trim and cut them, and play them one after another.
//
// How it works:
// - Each clip gets its own invisible <video> element, which does the hard work of reading the file.
// - What you SEE is the canvas. Many times a second we copy the current video frame onto it.
//   Later, titles, captions and pictures get drawn on top of that same canvas.
// - The files never leave your laptop. If you refresh the page, you need to add them again.

const edCanvas = document.getElementById("ed-canvas");
const edPen = edCanvas.getContext("2d"); // the "pen" that draws on the canvas
const edStrip = document.getElementById("ed-strip");
const edList = document.getElementById("ed-list");
const edPlayBtn = document.getElementById("ed-play");
const edTime = document.getElementById("ed-time");
const edFiles = document.getElementById("ed-files");
const edEmpty = document.getElementById("ed-empty");
const edMessage = document.getElementById("ed-message");

// The line that moves along the strip while the video plays
const edPlayhead = make("div", "ed-playhead");

let edClips = [];       // every clip, in the order they play
let edCurrent = 0;      // which clip we are watching (0 is the first one)
let edPlaying = false;

// 75 seconds -> "1:15"
function edFormat(seconds) {
  const whole = Math.floor(seconds);
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

// How long one clip lasts, after trimming
function edLength(clip) {
  return clip.end - clip.start;
}

// ---------- Adding clips ----------

// Wait until a video fires an event such as "loadeddata", or fail if the file can't be read
function edWaitFor(video, eventName) {
  return new Promise((resolve, reject) => {
    video.addEventListener(eventName, resolve, { once: true });
    video.addEventListener("error", reject, { once: true });
  });
}

// Open a video and wait until its first frame is ready
async function edOpenVideo(address) {
  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";
  const loaded = edWaitFor(video, "loadeddata");
  video.src = address;
  await loaded;
  return video;
}

// Jump to a moment in a video and wait until it gets there
async function edJump(video, seconds) {
  const arrived = edWaitFor(video, "seeked");
  video.currentTime = seconds;
  await arrived;
}

// A clip is a video plus two numbers: play from "start" until "end".
// Trimming only changes those numbers. The real file is never touched.
function edNewClip(name, video, start, end, picture) {
  const clip = { name, video, start, end, picture };
  // When we jump around while paused, draw the new frame as soon as it's ready
  video.addEventListener("seeked", () => { if (edClips[edCurrent] === clip) edDraw(); });
  return clip;
}

// Turn one file into a clip
async function edMakeClip(file) {
  // An "object URL" is a temporary address that points at a file on your own laptop
  const address = URL.createObjectURL(file);
  try {
    const video = await edOpenVideo(address);
    if (!Number.isFinite(video.duration) || !video.videoWidth) throw new Error("not a normal video");

    // Jump a little way in and take a small picture for the strip
    await edJump(video, Math.min(0.5, video.duration / 2));
    const small = document.createElement("canvas");
    small.height = 152;
    small.width = Math.round((152 * video.videoWidth) / video.videoHeight);
    small.getContext("2d").drawImage(video, 0, 0, small.width, small.height);

    // Go back to the beginning, ready to play
    await edJump(video, 0);
    return edNewClip(file.name, video, 0, video.duration, small.toDataURL("image/jpeg", 0.8));
  } catch (error) {
    URL.revokeObjectURL(address); // let the browser forget a file it couldn't open
    throw error;
  }
}

async function edAddFiles(files) {
  const failed = [];
  edMessage.textContent = "Opening your clips...";
  for (const file of files) {
    try {
      const clip = await edMakeClip(file);
      edRemember();
      edClips.push(clip);
      edRender();
      if (edClips.length === 1) edDraw();
    } catch {
      failed.push(file.name);
    }
  }
  edMessage.textContent = failed.length
    ? "This browser couldn't open " + failed.join(", ") + ". Try saving it as an MP4 first."
    : "";
}

document.getElementById("ed-add").addEventListener("click", () => edFiles.click());
edEmpty.addEventListener("click", () => edFiles.click());
edFiles.addEventListener("change", () => {
  const files = [...edFiles.files];
  edFiles.value = ""; // so you can pick the same file again later
  if (files.length) edAddFiles(files);
});

// ---------- Drawing ----------

function edDraw() {
  const clip = edClips[edCurrent];
  if (!clip) {
    edPen.clearRect(0, 0, edCanvas.width, edCanvas.height);
  } else if (clip.video.readyState >= 2) { // 2 means "this frame is ready"
    // Fill the whole phone shape: scale the video up until there are no gaps, then centre it.
    // Anything that sticks out past the edges is cropped.
    const { videoWidth, videoHeight } = clip.video;
    const scale = Math.max(edCanvas.width / videoWidth, edCanvas.height / videoHeight);
    const width = videoWidth * scale;
    const height = videoHeight * scale;
    edPen.drawImage(clip.video, (edCanvas.width - width) / 2, (edCanvas.height - height) / 2, width, height);
  }
  edMovePlayhead();
}

function edMovePlayhead() {
  let before = 0; // seconds in all the clips before this one
  let total = 0;
  edClips.forEach((clip, i) => {
    if (i < edCurrent) before += edLength(clip);
    total += edLength(clip);
  });
  const clip = edClips[edCurrent];
  const inside = clip ? Math.min(Math.max(clip.video.currentTime - clip.start, 0), edLength(clip)) : 0;
  edTime.textContent = edFormat(before + inside) + " / " + edFormat(total);

  edPlayhead.hidden = !clip;
  const box = edStrip.children[edCurrent];
  if (clip) edPlayhead.style.left = box.offsetLeft + (inside / edLength(clip)) * box.offsetWidth + "px";
}

// ---------- Playing ----------

// Jump to a moment: which clip, and how many seconds into it
function edGoTo(index, seconds) {
  const wasPlaying = edPlaying;
  edPause();
  edCutMessage.textContent = "";
  edCurrent = index;
  edClips[index].video.currentTime = edClips[index].start + seconds;
  edRender();
  if (wasPlaying) edPlay();
}

function edPlay() {
  if (!edClips.length) return;
  // If we're at the very end, start again from the beginning
  const last = edClips.length - 1;
  if (edCurrent === last && edClips[last].video.currentTime >= edClips[last].end - 0.05) {
    edCurrent = 0;
    edClips[0].video.currentTime = edClips[0].start;
    edRender();
  }
  edPlaying = true;
  edShowPlayButton();
  edStartVideo();
  requestAnimationFrame(edTick);
}

// Start the current clip's video, and get the next one ready so there's no gap between them
function edStartVideo() {
  edClips[edCurrent].video.play().catch((error) => {
    // "AbortError" only means we paused before it got going, which is fine
    if (error.name !== "AbortError") edPause();
  });
  const next = edClips[edCurrent + 1];
  if (next) next.video.currentTime = next.start;
}

function edPause() {
  edPlaying = false;
  edClips.forEach((clip) => clip.video.pause());
  edShowPlayButton();
}

// Runs once per screen refresh (about 60 times a second) while playing
function edTick() {
  if (!edPlaying) return;
  const clip = edClips[edCurrent];
  if (clip.video.ended || clip.video.currentTime >= clip.end) {
    if (edCurrent === edClips.length - 1) {
      edPause();
    } else {
      clip.video.pause();
      edCurrent++;
      // Usually it's waiting at its start already, unless you just changed the order
      const next = edClips[edCurrent];
      if (Math.abs(next.video.currentTime - next.start) > 0.1) next.video.currentTime = next.start;
      edRender();
      edStartVideo();
    }
  }
  edDraw();
  requestAnimationFrame(edTick);
}

function edShowPlayButton() {
  edPlayBtn.disabled = edClips.length === 0;
  edPlayBtn.classList.toggle("playing", edPlaying);
  edPlayBtn.setAttribute("aria-label", edPlaying ? "Pause" : "Play");
}

edPlayBtn.addEventListener("click", () => (edPlaying ? edPause() : edPlay()));

// Stop the sound when you switch to Ideas or Growth
tabs.forEach((tab) => tab.addEventListener("click", () => { if (tab.dataset.tab !== "editor") edPause(); }));

// ---------- Changing the order, removing ----------

function edMove(index, step) {
  edRemember();
  const watching = edClips[edCurrent];
  const [clip] = edClips.splice(index, 1); // take it out...
  edClips.splice(index + step, 0, clip);   // ...and put it back one place over
  edCurrent = edClips.indexOf(watching);   // keep watching the same clip
  edRender();
}

function edRemove(index) {
  edPause();
  edRemember();
  edClips.splice(index, 1);
  if (index < edCurrent) edCurrent--;
  edCurrent = Math.max(0, Math.min(edCurrent, edClips.length - 1));
  edRender();
  edDraw();
}

// ---------- Undo ----------

const edHistory = []; // a pile of "how it looked before", newest on top

// Call this just BEFORE changing anything
function edRemember() {
  edHistory.push(edClips.map((clip) => ({ clip, start: clip.start, end: clip.end })));
}

function edUndo() {
  const before = edHistory.pop();
  if (!before) return;
  edPause();
  const watching = edClips[edCurrent];
  edClips = before.map(({ clip, start, end }) => Object.assign(clip, { start, end }));
  // Keep watching the same clip if it's still there
  edCurrent = Math.max(0, edClips.indexOf(watching));
  if (edClips.length) edGoTo(edCurrent, 0);
  else edRender();
  edDraw();
}

document.getElementById("ed-undo").addEventListener("click", edUndo);
document.addEventListener("keydown", (event) => {
  const typing = event.target.closest("input, textarea");
  const editorOpen = document.getElementById("editor").classList.contains("active");
  if (editorOpen && !typing && !event.shiftKey && (event.metaKey || event.ctrlKey) && event.key === "z") {
    event.preventDefault();
    edUndo();
  }
});

// ---------- Trimming: drag the ends of a clip ----------

const ED_SHORTEST = 0.2; // a clip can't get shorter than this many seconds

function edMakeHandle(clip, box, side) {
  const handle = make("div", "ed-handle " + side);
  handle.addEventListener("click", (event) => event.stopPropagation()); // letting go isn't a click on the clip
  handle.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    edPause();
    handle.setPointerCapture(event.pointerId); // keep following the mouse, even off the handle
    edRemember();

    const mouseStart = event.clientX;
    const { start, end } = clip;
    const pixelsPerSecond = box.offsetWidth / edLength(clip);
    // Freeze every box at its size, so the strip doesn't slide around under your mouse
    const boxes = [...edStrip.querySelectorAll(".ed-clip")];
    const widths = boxes.map((b) => b.offsetWidth);
    boxes.forEach((b, i) => { b.style.flex = "0 0 " + widths[i] + "px"; });
    box.classList.add("trimming");

    const drag = (move) => {
      const seconds = (move.clientX - mouseStart) / pixelsPerSecond; // turn pixels into seconds
      if (side === "left") {
        clip.start = Math.min(Math.max(start + seconds, 0), end - ED_SHORTEST);
        box.style.marginLeft = (clip.start - start) * pixelsPerSecond + "px";
      } else {
        clip.end = Math.max(Math.min(end + seconds, clip.video.duration), start + ED_SHORTEST);
        box.style.marginRight = (end - clip.end) * pixelsPerSecond + "px";
      }
      box.style.flexBasis = edLength(clip) * pixelsPerSecond + "px";
      // Show the exact frame where the clip will start or stop
      if (!clip.video.seeking) showEdge();
      edMovePlayhead();
      edShowCutInfo();
    };
    const showEdge = () => { clip.video.currentTime = side === "left" ? clip.start : clip.end - 0.05; };
    const drop = () => {
      handle.removeEventListener("pointermove", drag);
      if (clip.start === start && clip.end === end) edHistory.pop(); // nothing changed, nothing to undo
      else showEdge();
      edRender();
    };
    handle.addEventListener("pointermove", drag);
    handle.addEventListener("lostpointercapture", drop, { once: true });
  });
  return handle;
}

// ---------- Cutting ----------

const edCutMessage = document.getElementById("ed-cut-message");
let edSplitting = false;

// Cut the clip in two at the white line. Both halves use the same file:
// the first one now ends at the line, and the second one starts there.
async function edSplit() {
  const clip = edClips[edCurrent];
  if (!clip || edSplitting) return;
  edPause();
  const moment = clip.video.currentTime;
  if (moment - clip.start < ED_SHORTEST || clip.end - moment < ED_SHORTEST) {
    edCutMessage.textContent = "Click the strip to put the white line in the middle of a clip first.";
    return;
  }
  edSplitting = true;
  edShowCutInfo();
  try {
    const video = await edOpenVideo(clip.video.src);
    await edJump(video, moment);
    const index = edClips.indexOf(clip);
    // Stop if the clip was removed or trimmed past this moment while we were waiting
    if (index === -1 || moment <= clip.start || moment >= clip.end) return;
    edRemember();
    const secondHalf = edNewClip(clip.name, video, moment, clip.end, clip.picture);
    clip.end = moment;
    edClips.splice(index + 1, 0, secondHalf);
    edCurrent = index + 1;
    edCutMessage.textContent = "";
    edDraw();
  } catch {
    edCutMessage.textContent = "That cut didn't work. Try again.";
  } finally {
    edSplitting = false;
    edRender();
  }
}

document.getElementById("ed-split").addEventListener("click", edSplit);
document.getElementById("ed-delete").addEventListener("click", () => edRemove(edCurrent));
document.getElementById("ed-whole").addEventListener("click", () => {
  const clip = edClips[edCurrent];
  edRemember();
  clip.start = 0;
  clip.end = clip.video.duration;
  edGoTo(edCurrent, 0);
});

// The words and buttons in the Cut panel
function edShowCutInfo() {
  const clip = edClips[edCurrent];
  const whole = clip && clip.start === 0 && clip.end === clip.video.duration;
  document.getElementById("ed-cut-info").textContent = clip
    ? "Clip " + (edCurrent + 1) + " plays " + edLength(clip).toFixed(1) + " of its " + clip.video.duration.toFixed(1) +
      " seconds. Drag its ends in the strip to trim it."
    : "Add a clip first, then you can trim and cut it here.";
  document.getElementById("ed-split").disabled = !clip || edSplitting;
  document.getElementById("ed-delete").disabled = !clip;
  document.getElementById("ed-whole").disabled = !clip || whole;
  document.getElementById("ed-undo").disabled = edHistory.length === 0;
}

// ---------- The picture buttons: show one panel at a time ----------

const edTools = document.querySelectorAll(".ed-tool[data-panel]");
edTools.forEach((tool) => tool.addEventListener("click", () => {
  edTools.forEach((other) => {
    other.classList.toggle("active", other === tool);
    document.getElementById("ed-panel-" + other.dataset.panel).hidden = other !== tool;
  });
}));

// ---------- Showing the strip and the list ----------

function edRender() {
  // The strip: a longer clip gets a wider box
  edStrip.replaceChildren(...edClips.map((clip, i) => {
    const box = make("div", "ed-clip" + (i === edCurrent ? " selected" : ""));
    box.title = clip.name;
    box.style.flex = edLength(clip) + " 1 0";
    box.style.backgroundImage = `url(${clip.picture})`;
    box.addEventListener("click", (event) => {
      // How far along the box did you click? 0 is the left edge, 1 is the right edge.
      edGoTo(i, Math.min(Math.max(event.offsetX / box.offsetWidth, 0), 1) * edLength(clip));
    });
    if (i === edCurrent) box.append(edMakeHandle(clip, box, "left"), edMakeHandle(clip, box, "right"));
    return box;
  }), edPlayhead);

  // The list on the right
  edList.replaceChildren(...edClips.map((clip, i) => {
    const row = make("li", i === edCurrent ? "selected" : "");
    const picture = make("div", "ed-thumb");
    picture.style.backgroundImage = `url(${clip.picture})`;
    const info = make("div", "ed-clip-info");
    info.append(make("b", "", clip.name), make("span", "", edFormat(edLength(clip))));
    const up = makeButton("\u2191", () => edMove(i, -1), "ed-small-btn");
    const down = makeButton("\u2193", () => edMove(i, 1), "ed-small-btn");
    const remove = makeButton("\u00d7", () => edRemove(i), "ed-small-btn");
    up.disabled = i === 0;
    down.disabled = i === edClips.length - 1;
    up.setAttribute("aria-label", "Play " + clip.name + " earlier");
    down.setAttribute("aria-label", "Play " + clip.name + " later");
    remove.setAttribute("aria-label", "Remove " + clip.name);
    row.append(picture, info, up, down, remove);
    // Clicking the row (but not its buttons) jumps to the start of that clip
    row.addEventListener("click", (event) => { if (!event.target.closest("button")) edGoTo(i, 0); });
    return row;
  }));

  edEmpty.hidden = edClips.length > 0;
  edShowPlayButton();
  edShowCutInfo();
  edMovePlayhead();
}

window.addEventListener("resize", edMovePlayhead);
edRender();
