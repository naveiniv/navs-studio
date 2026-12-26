// ===================== Video editor =====================
// Add clips from your laptop, trim and cut them, and play them one after another.
//
// How it works:
// - Every file you add becomes a "source", with an invisible <video> element that reads the file.
// - A "clip" is a piece of a source: play from this second until that second.
// - What you SEE is the canvas. Many times a second we copy the current video frame onto it.
//   Later, titles, captions and pictures get drawn on top of that same canvas.
// - The files never leave your laptop. editor-storage.js remembers them, so a refresh doesn't lose your work.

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
edPlayhead.title = "Drag to move through your video";

let edClips = [];       // every clip, in the order they play
let edCurrent = 0;      // which clip we are watching (0 is the first one)
let edPlaying = false;
let edOpened = null;    // the clip you clicked in the strip. It also shows the parts you trimmed off.
let edSaving = null;    // filled in while your video is being saved (see editor-save.js)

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

// Make an invisible video. When it lands on a new frame while we're watching it, draw that frame.
function edMakeVideo(address) {
  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";
  video.src = address;
  const drawIfWatching = () => { if (edClips[edCurrent]?.video === video) edDraw(); };
  video.addEventListener("seeked", drawIfWatching);
  video.addEventListener("loadeddata", drawIfWatching);
  return video;
}

// Jump to a moment in a video and wait until it gets there
async function edJump(video, seconds) {
  const arrived = edWaitFor(video, "seeked");
  video.currentTime = seconds;
  await arrived;
}

// A clip is a source plus two numbers: play from "start" until "end".
// Trimming only changes those numbers. The real file is never touched.
// volume goes from 0 (silent) to 1 (as loud as the file).
function edNewClip(source, start, end, volume = 1) {
  return { source, start, end, volume, video: source.videos[0] };
}

// Turn one file into a source
async function edMakeSource(file) {
  // An "object URL" is a temporary address that points at a file on your own laptop
  const address = URL.createObjectURL(file);
  try {
    const video = edMakeVideo(address);
    await edWaitFor(video, "loadeddata");
    if (!Number.isFinite(video.duration) || !video.videoWidth) throw new Error("not a normal video");

    // Jump a little way in and take a small picture for the strip
    await edJump(video, Math.min(0.5, video.duration / 2));
    const small = document.createElement("canvas");
    small.height = 152;
    small.width = Math.round((152 * video.videoWidth) / video.videoHeight);
    small.getContext("2d").drawImage(video, 0, 0, small.width, small.height);

    // Go back to the beginning, ready to play
    await edJump(video, 0);
    return { name: file.name, file, address, length: video.duration, picture: small.toDataURL("image/jpeg", 0.8), videos: [video] };
  } catch (error) {
    URL.revokeObjectURL(address); // let the browser forget a file it couldn't open
    throw error;
  }
}

// One file can be cut into lots of clips. They take turns using two videos:
// while one plays, the other waits at the start of the next clip. That keeps the cuts smooth.
function edShareVideos() {
  const watching = edClips[edCurrent];
  new Set(edClips.map((clip) => clip.source)).forEach((source) => {
    const pieces = edClips.filter((clip) => clip.source === source);
    if (pieces.length > 1 && source.videos.length === 1) source.videos.push(edMakeVideo(source.address));
    // The clip you're watching keeps the video it has. The others alternate, counting out from there.
    const middle = Math.max(0, pieces.indexOf(watching));
    const turn = source.videos.indexOf(pieces[middle].video);
    pieces.forEach((clip, i) => { clip.video = source.videos[(turn + Math.abs(i - middle)) % source.videos.length]; });
  });
}

async function edAddFiles(files) {
  const failed = [];
  edMessage.textContent = "Opening your clips...";
  for (const file of files) {
    try {
      const source = await edMakeSource(file);
      edRemember();
      edClips.push(edNewClip(source, 0, source.length));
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
    edDrawText(edNow(), clip); // titles and captions go on top (see editor-text.js)
  }
  edMovePlayhead();
  edCheckCovered(); // is TikTok going to cover your words? (see editor-tiktok-view.js)
}

// How many seconds into the clip we are
function edInside(clip) {
  return clip ? Math.min(Math.max(clip.video.currentTime - clip.start, 0), edLength(clip)) : 0;
}

// How many seconds into the whole video we are: every clip before this one, plus this one so far
function edNow() {
  const before = edClips.slice(0, edCurrent).reduce((sum, clip) => sum + edLength(clip), 0);
  return before + edInside(edClips[edCurrent]);
}

// The other way around: go to a moment in the whole video
function edGoToTime(time) {
  let index = 0;
  while (index < edClips.length - 1 && time >= edLength(edClips[index])) time -= edLength(edClips[index++]);
  edGoTo(index, Math.min(time, edLength(edClips[index]) - 0.03));
}

function edMovePlayhead() {
  if (edScrubbing) return; // your mouse is moving it right now
  const clip = edClips[edCurrent];
  const inside = edInside(clip);
  edTime.textContent = edFormat(edNow()) + " / " + edFormat(edTotal());

  edPlayhead.hidden = !clip;
  const box = edStrip.querySelectorAll(".ed-clip")[edCurrent];
  if (!clip) return;
  const along = (inside / edLength(clip)) * box.offsetWidth;
  edPlayhead.style.left = box.offsetLeft + along + "px";
  // Right on top of a handle, only the line's round knob can be grabbed, so you can still trim
  edPlayhead.classList.toggle("on-handle", Boolean(box.querySelector(".ed-handle")) && Math.min(along, box.offsetWidth - along) < 16);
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
  if (!edSaving && edCurrent === last && edClips[last].video.currentTime >= edClips[last].end - 0.05) {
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
  const { video, volume } = edClips[edCurrent];
  video.volume = edRecording ? 0 : volume; // quiet while you record, or the microphone would hear it
  video.play().catch((error) => {
    // "AbortError" only means we paused before it got going, which is fine
    if (error.name === "AbortError") return;
    edPause();
    if (edSaving) edSaveStop("One of your clips wouldn't play.");
  });
  const next = edClips[edCurrent + 1];
  if (next) next.video.currentTime = next.start;
}

function edPause() {
  edPlaying = false;
  edHushAll(); // stop the voiceovers too (see editor-voice.js)
  if (edRecording) edRecording.stop();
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
      if (edSaving) edSaveStop(); // that was the last clip, so the recording is done
    } else {
      clip.video.pause();
      edCurrent++;
      edOpened = null;
      // Usually it's waiting at its start already, unless you just changed the order
      const next = edClips[edCurrent];
      if (Math.abs(next.video.currentTime - next.start) > 0.1) next.video.currentTime = next.start;
      edRender();
      edStartVideo();
    }
  }
  edDraw();
  if (edPlaying) edPlayVoices();
  if (edRecording) edRecordingTick();
  if (edSaving) edSaveProgress();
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

// Space bar: play or pause
document.addEventListener("keydown", (event) => {
  if (event.key !== " " || event.repeat || edSaving || !document.getElementById("editor").classList.contains("active")) return;
  // Leave the space bar alone while you're typing, or when you got to a button with the Tab key
  if (event.target.closest("button, a, select, textarea, input:not([type='range'])")) return;
  event.preventDefault(); // otherwise it scrolls the page
  if (edPlaying) edPause(); else edPlay();
});
// A button you clicked with the mouse stays "picked", and then the space bar would press it again. So let go of it.
document.getElementById("editor").addEventListener("click", (event) => {
  if (event.detail > 0) event.target.closest("button, input[type='checkbox']")?.blur(); // detail is 0 when you used the keyboard
});

// ---------- Scrubbing: drag the white line ----------

let edScrubbing = false;

// Which clip is at this spot on the strip, and how many seconds into it?
function edSpot(x) {
  const boxes = [...edStrip.querySelectorAll(".ed-clip")];
  let index = boxes.findIndex((box) => x <= box.offsetLeft + box.offsetWidth);
  if (index === -1) index = boxes.length - 1; // past the end means the last clip
  const along = (x - boxes[index].offsetLeft) / boxes[index].offsetWidth; // 0 is its left edge, 1 is its right edge
  return { index, seconds: Math.min(Math.max(along, 0), 1) * edLength(edClips[index]) };
}

edPlayhead.addEventListener("click", (event) => event.stopPropagation());
edPlayhead.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  const wasPlaying = edPlaying;
  edPause();
  edScrubbing = true;
  let wanted = null; // where you want to be, while the video is still catching up

  const show = () => {
    const clip = edClips[edCurrent];
    // Videos need a moment to jump. Only ask for the next jump once the last one is done.
    if (wanted === null || clip.video.seeking) return;
    clip.video.currentTime = wanted;
    wanted = null;
    clip.video.addEventListener("seeked", show, { once: true });
  };
  const drag = (move) => {
    const strip = edStrip.getBoundingClientRect();
    const boxes = edStrip.querySelectorAll(".ed-clip");
    const end = boxes[boxes.length - 1].offsetLeft + boxes[boxes.length - 1].offsetWidth;
    const x = Math.min(Math.max(move.clientX - strip.left, 0), end);
    const { index, seconds } = edSpot(x);
    if (index !== edCurrent) {
      edCurrent = index;
      edOpened = null;
      edRender();
    }
    // Stop a tiny bit before the end, so you see the clip's last frame instead of the one after it
    wanted = edClips[index].start + Math.min(seconds, edLength(edClips[index]) - 0.03);
    edPlayhead.style.left = x + "px";
    const before = edClips.slice(0, index).reduce((sum, clip) => sum + edLength(clip), 0);
    edTime.textContent = edFormat(before + seconds) + " / " + edFormat(edTotal());
    show();
  };
  const drop = () => {
    document.removeEventListener("pointermove", drag);
    document.removeEventListener("pointerup", drop);
    document.removeEventListener("pointercancel", drop);
    edScrubbing = false;
    if (wanted !== null) edClips[edCurrent].video.currentTime = wanted; // the last jump, if it was still waiting
    wanted = null;
    edDraw();
    if (wasPlaying) edPlay();
  };
  document.addEventListener("pointermove", drag);
  document.addEventListener("pointerup", drop);
  document.addEventListener("pointercancel", drop);
});

// ---------- Changing the order, removing ----------

function edMove(index, step) {
  edRemember();
  const watching = edClips[edCurrent];
  const [clip] = edClips.splice(index, 1); // take it out...
  edClips.splice(index + step, 0, clip);   // ...and put it back somewhere else
  edCurrent = edClips.indexOf(watching);   // keep watching the same clip
  edRender();
}

// Drag a clip along the strip to move it. The others slide out of the way to show where it will land.
function edDragClip(event, index, box) {
  if (event.button !== 0 || edClips.length < 2) return;
  const boxes = [...edStrip.querySelectorAll(".ed-clip")];
  const places = boxes.map((b) => ({ left: b.offsetLeft, width: b.offsetWidth }));
  const gap = places[1].left - places[0].left - places[0].width;
  const middle = places[index].left + places[index].width / 2;
  let to = index;
  let moved = false;
  const drag = (move) => {
    const shift = move.clientX - event.clientX;
    if (!moved && Math.abs(shift) < 6) return; // just a click so far
    if (!moved) edPause();
    moved = true;
    edStrip.classList.add("sorting"); // hides the faded parts
    box.classList.add("moving");
    box.style.transform = `translateX(${shift}px)`;
    // It lands after every clip whose middle it has passed
    to = places.filter((place, i) => i !== index && place.left + place.width / 2 < middle + shift).length;
    boxes.forEach((other, i) => {
      if (i === index) return;
      const step = i > index && i <= to ? -1 : i < index && i >= to ? 1 : 0;
      other.style.transform = step ? `translateX(${step * (places[index].width + gap)}px)` : "";
    });
  };
  const drop = (up) => {
    document.removeEventListener("pointermove", drag);
    document.removeEventListener("pointerup", drop);
    document.removeEventListener("pointercancel", drop);
    if (!moved) return;
    edStrip.classList.remove("sorting");
    // Letting go also counts as a click. Ignore that one, so the video doesn't jump.
    const ignore = (click) => click.stopPropagation();
    document.addEventListener("click", ignore, { capture: true, once: true });
    setTimeout(() => document.removeEventListener("click", ignore, { capture: true }));
    if (to !== index && up.type === "pointerup") edMove(index, to - index);
    else edRender(); // put everything back
  };
  document.addEventListener("pointermove", drag);
  document.addEventListener("pointerup", drop);
  document.addEventListener("pointercancel", drop);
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
  edHistory.push({
    clips: edClips.map((clip) => ({ clip, start: clip.start, end: clip.end, volume: clip.volume, words: clip.source.words })),
    extras: edExtras.map((extra) => ({ ...extra })),
  });
  edShowCutInfo(); // wakes up the Undo buttons
}

function edUndo() {
  const before = edHistory.pop();
  if (!before) return;
  edPause();
  edMessage.textContent = "";
  const watching = edClips[edCurrent];
  edClips = before.clips.map(({ clip, start, end, volume, words }) => {
    if (words) clip.source.words = words; // undo caption fixes, but never forget what the AI heard
    return Object.assign(clip, { start, end, volume });
  });
  before.extras.forEach((extra) => { if (extra.voice) extra.words ||= edExtras.find((now) => now.id === extra.id)?.words; });
  edExtras = before.extras;
  edPicked = null;
  edShowForms();
  // Keep watching the same clip if it's still there
  edCurrent = Math.max(0, edClips.indexOf(watching));
  if (edClips.length) edGoTo(edCurrent, 0);
  else edRender();
  edDraw();
}

document.getElementById("ed-undo").addEventListener("click", edUndo);
document.getElementById("ed-auto-undo").addEventListener("click", () => {
  edAutoMessage.textContent = "";
  edOrder.replaceChildren();
  edUndo();
});
document.addEventListener("keydown", (event) => {
  const typing = event.target.closest("input, textarea");
  const editorOpen = document.getElementById("editor").classList.contains("active");
  if (editorOpen && !edSaving && !typing && !event.shiftKey && (event.metaKey || event.ctrlKey) && event.key === "z") {
    event.preventDefault();
    edUndo();
  }
});

// ---------- Trimming: drag the ends of a clip ----------
// Click a clip and the strip makes room for its whole file: the part you use is bright,
// and what you trimmed off is faded on each side. Drag an end into the faded part to bring it back.

const ED_SHORTEST = 0.2; // a clip can't get shorter than this many seconds

// The faded part: how many seconds of the file come before the clip starts, or after it ends
const edHidden = (clip, side) => (side === "left" ? clip.start : Math.max(0, clip.source.length - clip.end));
function edMakeRest(clip, side) {
  const rest = make("div", "ed-rest " + side);
  rest.style.flex = edHidden(clip, side) + " 1 0";
  rest.style.backgroundImage = `url(${clip.source.picture})`;
  rest.title = "You trimmed this part off. Drag the end of the clip over it to bring it back.";
  return rest;
}
// On a very short clip, the handles and the length sit outside it, on the side with more room
function edFitClip(clip, box) {
  box.classList.toggle("tiny", box.offsetWidth < 56);
  box.classList.toggle("room-left", edHidden(clip, "left") > edHidden(clip, "right"));
}
const edLengthWords = (clip) => edLength(clip).toFixed(1) + " of " + clip.source.length.toFixed(1) + " seconds";

function edMakeHandle(clip, box, side) {
  const handle = make("div", "ed-handle " + side);
  handle.addEventListener("click", (event) => event.stopPropagation()); // letting go isn't a click on the clip
  handle.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation(); // trim the clip, don't move it
    edPause();
    edOpened = clip;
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
    const rest = edStrip.querySelector(".ed-rest." + side);
    const other = edStrip.querySelector(".ed-rest." + (side === "left" ? "right" : "left"));
    other.style.flex = "0 0 " + other.offsetWidth + "px";

    const drag = (move) => {
      const seconds = (move.clientX - mouseStart) / pixelsPerSecond; // turn pixels into seconds
      if (side === "left") {
        clip.start = Math.min(Math.max(start + seconds, 0), end - ED_SHORTEST);
      } else {
        clip.end = Math.max(Math.min(end + seconds, clip.source.length), start + ED_SHORTEST);
      }
      // The clip grows by exactly as much as the faded part shrinks, so nothing else moves
      box.style.flexBasis = edLength(clip) * pixelsPerSecond + "px";
      rest.style.flex = "0 0 " + edHidden(clip, side) * pixelsPerSecond + "px";
      box.querySelector(".ed-length").textContent = edLengthWords(clip);
      edFitClip(clip, box);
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

// Cut the clip in two at the white line. Both halves use the same file:
// the first one now ends at the line, and the second one starts there.
function edSplit() {
  const clip = edClips[edCurrent];
  if (!clip) return;
  edPause();
  const moment = clip.video.currentTime;
  if (moment - clip.start < ED_SHORTEST || clip.end - moment < ED_SHORTEST) {
    edCutMessage.textContent = "Click the strip to put the white line in the middle of a clip first.";
    return;
  }
  edRemember();
  edOpened = null;
  const secondHalf = edNewClip(clip.source, moment, clip.end, clip.volume);
  clip.end = moment;
  edClips.splice(edCurrent + 1, 0, secondHalf);
  edRender();
  edGoTo(edCurrent + 1, 0);
}

document.getElementById("ed-split").addEventListener("click", edSplit);
document.getElementById("ed-delete").addEventListener("click", () => edRemove(edCurrent));
document.getElementById("ed-whole").addEventListener("click", () => {
  const clip = edClips[edCurrent];
  edRemember();
  clip.start = 0;
  clip.end = clip.source.length;
  edGoTo(edCurrent, 0);
});

// The words and buttons in the Cut panel
function edShowCutInfo() {
  const clip = edClips[edCurrent];
  const whole = clip && clip.start === 0 && clip.end === clip.source.length;
  document.getElementById("ed-cut-info").textContent = clip
    ? "Clip " + (edCurrent + 1) + " plays " + edLengthWords(clip) +
      ". Click it in the strip, then drag its ends. The faded parts are what you trimmed off."
    : "Add a clip first, then you can trim and cut it here.";
  document.getElementById("ed-split").disabled = !clip;
  document.getElementById("ed-delete").disabled = !clip;
  document.getElementById("ed-whole").disabled = !clip || whole;
  document.getElementById("ed-undo").disabled = edHistory.length === 0;
  document.getElementById("ed-auto-undo").disabled = edHistory.length === 0;
  document.getElementById("ed-silence").disabled = !clip || edListening;
  document.getElementById("ed-arrange").disabled = !clip || edListening;
  document.getElementById("ed-cap-write").disabled = !clip || edListening;
  document.getElementById("ed-save").disabled = !clip || edListening || Boolean(edRecording);
  edVoiceBtn.disabled = !clip || edListening;
  edShowVolumes();
}

// ---------- Auto edit: cutting out silence ----------

const edAutoMessage = document.getElementById("ed-auto-message");
const edOrder = document.getElementById("ed-order");
const ED_SLICE = 0.02; // we measure how loud you are in tiny slices of 0.02 seconds
let edListening = false;

const ED_RATE = 16000;  // sound samples per second, plenty for a voice

// Pull the sound out of a file, and measure how loud it is, slice by slice. This all happens on your laptop.
// The answer is in decibels: 0 is as loud as it gets, and -60 is close to silent.
async function edLoudness(source) {
  if (source.loudness) return source.loudness; // already measured this file
  const ears = new OfflineAudioContext(1, 1, ED_RATE);
  const sound = await ears.decodeAudioData(await source.file.arrayBuffer());
  const samples = sound.getChannelData(0);
  source.samples = samples; // the AI needs these later
  const size = ED_RATE * ED_SLICE;
  const loudness = [];
  for (let i = 0; i < samples.length; i += size) {
    let sum = 0;
    const slice = samples.subarray(i, i + size);
    for (const sample of slice) sum += sample * sample;
    loudness.push(10 * Math.log10(sum / slice.length + 1e-6)); // the 1e-6 stops total silence becoming "minus infinity"
  }
  source.loudness = loudness;
  return loudness;
}

// Find the parts of a clip where you're talking. Returns a list like [{ start: 0.4, end: 3.1 }, ...]
function edFindTalking(clip, loudness, longestGap) {
  const first = Math.floor(clip.start / ED_SLICE);
  const slices = loudness.slice(first, Math.ceil(clip.end / ED_SLICE));
  const sorted = [...slices].sort((a, b) => a - b);
  const quiet = sorted[Math.floor(sorted.length * 0.1)]; // your room when nobody is talking
  const loud = sorted[Math.floor(sorted.length * 0.95)]; // your voice
  // If the loud parts aren't much louder than the quiet parts, there are no clear pauses to cut
  if (!sorted.length || loud < -45 || loud - quiet < 12) return [{ start: clip.start, end: clip.end }];
  // The line between "quiet" and "talking" depends on your room, so a noisy cafe works too
  const line = quiet + (loud - quiet) * 0.35;

  const talking = [];
  slices.forEach((level, i) => {
    if (level < line) return;
    const time = (first + i) * ED_SLICE;
    const last = talking.at(-1);
    if (last && time - last.end <= longestGap) last.end = time + ED_SLICE; // short pause: same sentence
    else talking.push({ start: time, end: time + ED_SLICE });              // long pause: start a new piece
  });
  return talking
    .filter((part) => part.end - part.start > 0.12) // skip clicks and bumps
    .map((part) => ({                               // leave a little air so words don't get chopped
      start: Math.max(clip.start, part.start - 0.08),
      end: Math.min(clip.end, part.end + 0.12),
    }));
}

async function edCutSilence() {
  const gap = Number(document.querySelector("#ed-pace .active").dataset.gap);
  const picked = document.getElementById("ed-only-this").checked ? [edClips[edCurrent]] : [...edClips];
  edPause();
  edListening = true;
  edShowCutInfo();
  edOrder.replaceChildren();
  edAutoMessage.textContent = "Listening to your clips...";

  // First listen to everything, and only then change the clips
  const pieces = new Map(); // which clip -> its talking parts
  for (const clip of picked) {
    try {
      const talking = edFindTalking(clip, await edLoudness(clip.source), gap);
      if (talking.length) pieces.set(clip, talking);
    } catch {
      // This clip has no sound (or we can't read it), so leave it as it is
    }
  }
  edListening = false;

  const before = edClips.reduce((sum, clip) => sum + edLength(clip), 0);
  edRemember();
  edPause();
  edClips = edClips.flatMap((clip) => {
    const talking = pieces.get(clip);
    return talking ? talking.map((part) => edNewClip(clip.source, part.start, part.end, clip.volume)) : [clip];
  });
  const saved = before - edClips.reduce((sum, clip) => sum + edLength(clip), 0);
  if (saved < 0.1) {
    edUndo(); // nothing worth cutting, so put it back exactly how it was
    edAutoMessage.textContent = "I didn't find any pauses to cut" + (gap > 0.25 ? ". Fast finds shorter ones." : ".");
    return;
  }
  edCurrent = 0;
  edRender();
  edGoTo(0, 0);
  edAutoMessage.textContent = "Cut out " + saved.toFixed(1) + " seconds of silence. Press play to hear it.";
}

document.getElementById("ed-silence").addEventListener("click", edCutSilence);
document.querySelectorAll("#ed-pace button").forEach((button, i, all) => button.addEventListener("click", () => {
  all.forEach((other) => other.classList.toggle("active", other === button));
}));

// ---------- Auto edit: AI finds the best order ----------
// 1. Whisper (an AI on your Cloudflare server) writes down every word you say, with its time.
// 2. We group the words into lines, one sentence each.
// 3. A second AI reads the numbered lines and answers with the best order.
// 4. We move your clips to match. The AI never touches the video itself.

// The quietest moment between two times: the safest place to cut without chopping a word
function edQuietest(source, from, to) {
  let best = Math.max(0, Math.round(from / ED_SLICE));
  const last = Math.min(source.loudness.length - 1, Math.round(to / ED_SLICE));
  for (let i = best; i <= last; i++) if (source.loudness[i] < source.loudness[best]) best = i;
  return (best + 0.5) * ED_SLICE;
}

// Turn sound into a .wav file. rate is how many samples there are per second.
function edMakeWav(samples, rate) {
  const wav = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const label = (at, text) => [...text].forEach((letter, i) => wav.setUint8(at + i, letter.charCodeAt(0)));
  // The first 44 bytes describe the sound: one channel, how many samples a second, 2 bytes each
  label(0, "RIFF"); wav.setUint32(4, 36 + samples.length * 2, true); label(8, "WAVEfmt ");
  wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true);
  wav.setUint32(24, rate, true); wav.setUint32(28, rate * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true);
  label(36, "data"); wav.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => wav.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true));
  return new Blob([wav], { type: "audio/wav" });
}

// Write a piece of sound as text (base64), so we can send it to the AI
function edSoundToText(samples) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.readAsDataURL(edMakeWav(samples, ED_RATE));
  });
}

// Ask the AI to write down what you say in a file: [{ word: "Okay", start: 0.7, end: 1.1 }, ...]
async function edListen(source, showProgress) {
  if (source.words) return source.words; // already done, no need to ask twice
  try {
    await edLoudness(source);
  } catch {
    return (source.words = []); // no sound in this file
  }
  const length = source.samples.length / ED_RATE;
  const words = [];
  // Whisper listens to 30 seconds at a time, so we send pieces, always split at a quiet moment
  for (let from = 0; from < length; ) {
    const to = length - from <= 28 ? length : edQuietest(source, from + 20, from + 28);
    showProgress(from / length);
    const answer = await askServer("/transcribe", { audio: await edSoundToText(source.samples.slice(from * ED_RATE, to * ED_RATE)) });
    if (answer.error) throw new Error(answer.error);
    // Whisper counts from the start of the piece, so add where the piece began
    for (const w of answer.words) if (w.word) words.push({ word: w.word, start: w.start + from, end: w.end + from });
    from = to;
  }
  return (source.words = words);
}

// Group your clips into lines. A line is one sentence. It can be part of a clip, or run across a few clips.
// Clips without any talking become a line with no text.
function edMakeLines(clips) {
  const lines = [];
  let open = null; // the sentence we're in the middle of
  for (const { source, start, end, volume } of clips) {
    const words = source.words.filter((w) => (w.start + w.end) / 2 >= start && (w.start + w.end) / 2 < end);
    if (!words.length) {
      open = null;
      lines.push({ text: "", parts: [{ source, start, end, volume }] });
      continue;
    }
    // Only carry a sentence on from the clip before if it's the same file, and later in it
    const before = open?.parts.at(-1);
    if (before && (before.source !== source || start < before.end - 0.01)) open = null;

    let from = start;
    let text = [];
    words.forEach((w, i) => {
      text.push(w.word);
      const next = words[i + 1];
      const sentenceEnds = /[.?!]["')]?$/.test(w.word);
      if (next && !sentenceEnds) return;
      const to = next ? edQuietest(source, w.end - 0.1, next.start + 0.1) : end;
      if (next && (to - from < 0.4 || end - to < 0.4)) return; // too short to stand on its own
      if (!open) lines.push((open = { text: "", parts: [] }));
      open.text = (open.text + " " + text.join(" ")).trim();
      open.parts.push({ source, start: from, end: to, volume });
      if (sentenceEnds) open = null;
      from = to;
      text = [];
    });
  }
  return lines;
}

// Put the lines in the AI's order. The AI can make mistakes, so check its answer:
// skip numbers that don't exist or repeat, and never lose a line it forgot to mention.
function edPlaceLines(lines, answer) {
  const talking = (n) => Number.isInteger(n) && lines[n - 1]?.text;
  const order = [...new Set(answer.order)].filter(talking);
  const dropped = answer.dropped.filter((d) => talking(d.line) && !order.includes(d.line));
  if (!order.length) throw new Error("The AI's order didn't match your clips.");
  lines.forEach((line, i) => {
    const number = i + 1;
    if (order.includes(number) || dropped.some((d) => d.line === number)) return;
    // Forgotten lines and clips without talking stay right after whatever they came after
    let before = number - 1;
    while (before > 0 && !order.includes(before)) before--;
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, number);
  });
  return { order, dropped };
}

async function edArrange() {
  edPause();
  edListening = true;
  edShowCutInfo();
  edOrder.replaceChildren();
  const say = (text) => { edAutoMessage.textContent = text; };
  try {
    const sources = [...new Set(edClips.map((clip) => clip.source))];
    for (const [i, source] of sources.entries()) {
      await edListen(source, (done) => say("Listening to what you say... " + Math.round(((i + done) / sources.length) * 100) + "%"));
    }
    const lines = edMakeLines(edClips);
    const asSent = JSON.stringify(edClips.map((clip) => [clip.start, clip.end]));
    const spoken = lines.map((line, i) => ({
      line: i + 1, text: line.text,
      seconds: Number(line.parts.reduce((sum, part) => sum + part.end - part.start, 0).toFixed(1)),
    })).filter((line) => line.text);
    if (spoken.length < 2) return say("I need at least two spoken sentences to rearrange.");
    if (spoken.length > 80) return say("That's more than 80 sentences. Try it with fewer clips.");

    say("Finding the best order...");
    const answer = await askServer("/arrange", { lines: spoken });
    if (answer.error) throw new Error(answer.error);
    if (JSON.stringify(edClips.map((clip) => [clip.start, clip.end])) !== asSent) {
      return say("Your clips changed while I was thinking. Press the button again.");
    }
    const { order, dropped } = edPlaceLines(lines, answer);

    edPause();
    edRemember();
    const clips = [];
    for (const part of order.flatMap((number) => lines[number - 1].parts)) {
      const last = clips.at(-1);
      // Two parts that were already side by side go back together as one clip
      if (last && last.source === part.source && last.volume === part.volume && Math.abs(last.end - part.start) < 0.01) last.end = part.end;
      else clips.push(edNewClip(part.source, part.start, part.end, part.volume));
    }
    edClips = clips;
    edCurrent = 0;
    edRender();
    edGoTo(0, 0);
    say(answer.why || "Here's the new order.");
    edShowOrder(order.map((number) => lines[number - 1].text).filter(Boolean),
      dropped.map((d) => ({ text: lines[d.line - 1].text, reason: d.reason })));
  } catch (error) {
    say(edExplain(error));
  } finally {
    edListening = false;
    edShowCutInfo();
  }
}

// Turn an error into something that helps
function edExplain(error) {
  if (location.protocol === "file:") return "The AI only works on your live website, not when you open the file. Everything else works here.";
  if (error.message === "Not found") return "Your Cloudflare helper needs the newest code from worker/tiktok-worker.js.";
  if (error instanceof TypeError) return "Couldn't reach your Cloudflare helper. Check your internet and try again.";
  return "That didn't work, and your clips haven't changed. " + error.message;
}

function edShowOrder(kept, dropped) {
  const list = make("ol");
  list.append(...kept.map((text) => make("li", "", text)));
  edOrder.replaceChildren(list);
  if (!dropped.length) return;
  const out = make("ul");
  out.append(...dropped.map((d) => {
    const row = make("li", "", d.text);
    if (d.reason) row.append(make("small", "", d.reason));
    return row;
  }));
  edOrder.append(make("p", "", "Left out"), out);
}

document.getElementById("ed-arrange").addEventListener("click", edArrange);

// ---------- The picture buttons: show one panel at a time ----------

const edTools = document.querySelectorAll(".ed-tool[data-panel]");
function edShowPanel(name) {
  edTools.forEach((tool) => {
    tool.classList.toggle("active", tool.dataset.panel === name);
    document.getElementById("ed-panel-" + tool.dataset.panel).hidden = tool.dataset.panel !== name;
  });
}
edTools.forEach((tool) => tool.addEventListener("click", () => {
  edShowPanel(tool.dataset.panel);
  if (edPicked && tool.dataset.panel !== edPanelFor(edPicked)) edPick(null);
}));

// ---------- Showing the strip and the list ----------

function edRender() {
  edShareVideos();
  edStrip.classList.toggle("crowded", edClips.length > 12);
  // The strip: a longer clip gets a wider box
  edStrip.replaceChildren(...edClips.flatMap((clip, i) => {
    const box = make("div", "ed-clip" + (i === edCurrent ? " selected" : ""));
    box.title = clip.source.name;
    box.style.flex = edLength(clip) + " 1 0";
    box.style.backgroundImage = `url(${clip.source.picture})`;
    box.addEventListener("click", (event) => {
      const { index, seconds } = edSpot(event.clientX - edStrip.getBoundingClientRect().left);
      edOpened = clip;
      edGoTo(index, seconds);
    });
    box.addEventListener("pointerdown", (event) => edDragClip(event, i, box));
    if (i !== edCurrent) return [box];
    // The handles need the whole file in view, so a trimmed clip only gets them once you click it
    const trimmed = edHidden(clip, "left") + edHidden(clip, "right") > 0.01;
    if (trimmed && clip !== edOpened) return [box];
    box.append(edMakeHandle(clip, box, "left"), edMakeHandle(clip, box, "right"), make("span", "ed-length", edLengthWords(clip)));
    return [edMakeRest(clip, "left"), box, edMakeRest(clip, "right")];
  }), edPlayhead);

  // The list on the right
  edList.replaceChildren(...edClips.map((clip, i) => {
    const row = make("li", i === edCurrent ? "selected" : "");
    const picture = make("div", "ed-thumb");
    picture.style.backgroundImage = `url(${clip.source.picture})`;
    const info = make("div", "ed-clip-info");
    info.append(make("b", "", clip.source.name), make("span", "", edFormat(edLength(clip))));
    const up = makeButton("\u2191", () => edMove(i, -1), "ed-small-btn");
    const down = makeButton("\u2193", () => edMove(i, 1), "ed-small-btn");
    const remove = makeButton("\u00d7", () => edRemove(i), "ed-small-btn");
    up.disabled = i === 0;
    down.disabled = i === edClips.length - 1;
    up.setAttribute("aria-label", "Play " + clip.source.name + " earlier");
    down.setAttribute("aria-label", "Play " + clip.source.name + " later");
    remove.setAttribute("aria-label", "Remove " + clip.source.name);
    row.append(picture, info, up, down, remove);
    // Clicking the row (but not its buttons) jumps to the start of that clip
    row.addEventListener("click", (event) => { if (!event.target.closest("button")) edGoTo(i, 0); });
    return row;
  }));

  // Now that the strip is on the page, we can tell if the picked clip is too narrow for its handles
  const pickedBox = edStrip.querySelector(".selected");
  if (pickedBox) edFitClip(edClips[edCurrent], pickedBox);

  edBuildCaptions();
  edRenderLane();

  edEmpty.hidden = edClips.length > 0;
  document.getElementById("ed-new").hidden = edClips.length === 0;
  edShowPlayButton();
  edShowCutInfo();
  edMovePlayhead();
}

window.addEventListener("resize", () => { edMovePlayhead(); edRenderLane(); });
edRender();
