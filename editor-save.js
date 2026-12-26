// ===================== Video editor: saving your video =====================
// Turns everything you see and hear in the editor into one real video file.
//
// How it works:
// - The canvas already shows the finished picture: your clips with the titles and captions on top.
// - The browser has a built-in recorder. We play your video once from start to end,
//   and record the canvas (the picture) together with the sound of your clips.
// - That's why recording takes as long as the video itself. It all happens on your laptop.
// - So first we try a faster way, in editor-fast-save.js. This file does the recording if that one can't.

const edSaveBtn = document.getElementById("ed-save");
const edSaveBox = document.getElementById("ed-save-box");
const edSaveTitle = document.getElementById("ed-save-title");
const edSaveText = document.getElementById("ed-save-text");
const edSaveBar = document.getElementById("ed-save-bar");
const edSaveLink = document.getElementById("ed-save-link");
const edSendBtn = document.getElementById("ed-send"); // "Send to TikTok", see editor-tiktok.js
const edSaveClose = document.getElementById("ed-save-close");

// The kinds of file we'd like, best first. TikTok likes MP4 the most.
const ED_FILE_TYPES = [
  "video/mp4;codecs=avc1.640028,mp4a.40.2", // the usual MP4, plays everywhere
  "video/mp4;codecs=avc1.640028,opus",
  "video/mp4",
  "video/webm;codecs=vp9,opus",             // for browsers that can't make MP4s
  "video/webm",
];

// ---------- Sound ----------

// The sound of every clip goes through a little "mixer", which has two outputs:
// your speakers (for watching) and the recorder (for saving).
let edMixer = null;

function edPlugIn(video) {
  if (video.pluggedIn) return; // the browser only lets you plug a video in once
  video.pluggedIn = true;
  edMixer.context.createMediaElementSource(video).connect(edMixer.input);
}

function edGetMixer() {
  if (!edMixer) {
    const context = new AudioContext();
    edMixer = { context, input: context.createGain(), speakers: context.createGain(), recorder: context.createMediaStreamDestination() };
    edMixer.input.connect(edMixer.recorder);
    edMixer.input.connect(edMixer.speakers);
    edMixer.speakers.connect(context.destination);
  }
  return edMixer;
}

function edSetUpMixer() {
  edGetMixer();
  edClips.forEach((clip) => edPlugIn(clip.video));
  return edMixer.context.resume(); // browsers keep sound asleep until you click something
}

// ---------- Saving ----------

async function edSave() {
  if (!edClips.length || edSaving) return;
  edPause();
  edPick(null); // so the dashed box you see while editing isn't in your video
  edSaving = { recorder: null, cancelled: false, problem: "" };
  const saving = edSaving;
  edShowSaving("Getting ready...", "");
  edSaveBar.value = 0;
  edSaveBox.showModal(); // while this box is open, nothing behind it can be clicked

  try {
    await document.fonts.ready;
    edShowSaving("Saving your video", "Keep this tab open.");
    try {
      const file = await edFastSave(saving);
      if (file) edGiveFile(file);
      return;
    } catch (error) {
      if (saving.cancelled || error.name === "SecurityError") throw error;
      console.warn("Recording it instead:", error);
      edSaveBar.value = 0;
    }

    await edSetUpMixer();
    // Go to the very beginning, and wait until that first frame is really there
    edCurrent = 0;
    edRender();
    await edJump(edClips[0].video, edClips[0].start);
    if (saving.cancelled) return;
    edDraw();

    const type = ED_FILE_TYPES.find((name) => MediaRecorder.isTypeSupported(name));
    const picture = edCanvas.captureStream(30); // 30 pictures a second
    const both = new MediaStream([...picture.getVideoTracks(), ...edMixer.recorder.stream.getAudioTracks()]);
    const recorder = new MediaRecorder(both, { mimeType: type, videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 });
    saving.recorder = recorder;

    // The recorder hands us the file in pieces. We keep them all, and glue them together at the end.
    const pieces = [];
    recorder.addEventListener("dataavailable", (event) => { if (event.data.size) pieces.push(event.data); });
    const stopped = new Promise((resolve) => {
      recorder.addEventListener("stop", resolve, { once: true });
      recorder.addEventListener("error", () => { saving.problem ||= "The recorder stopped."; resolve(); }, { once: true });
    });

    edMixer.speakers.gain.value = 0; // save quietly. The recorder still hears everything.
    edShowSaving("Saving your video", "Keep this tab open. It takes as long as your video does.");
    recorder.start(1000);
    if (document.hidden) edSaveTabChanged(); else edPlay();

    await stopped;
    picture.getTracks().forEach((track) => track.stop());
    if (saving.problem) throw new Error(saving.problem);
    if (!saving.cancelled) edGiveFile(new Blob(pieces, { type: type.split(";")[0] }));
  } catch (error) {
    if (!saving.cancelled) edShowSaving("That didn't work", edExplainSave(error), "Close");
  } finally {
    edPause();
    if (saving.recorder && saving.recorder.state !== "inactive") saving.recorder.stop();
    if (edMixer) edMixer.speakers.gain.value = 1;
    edSaving = null;
  }
}

// The player calls this on every frame while saving
function edSaveProgress() {
  edSaveBar.value = edNow() / edTotal();
}

// The player calls this when the last clip ends, or when a clip refuses to play
function edSaveStop(problem = "") {
  edSaving.problem = problem;
  if (edSaving.recorder.state !== "inactive") edSaving.recorder.stop();
}

// Browsers stop drawing when you look at another tab. So pause the recorder too, and carry on when you're back.
function edSaveTabChanged() {
  if (!edSaving || edSaving.recorder?.state === "inactive" || !edSaving.recorder) return;
  if (document.hidden) {
    edPause();
    edSaving.recorder.pause();
  } else {
    if (edSaving.recorder.state === "paused") edSaving.recorder.resume();
    if (!edPlaying) edPlay();
  }
}
document.addEventListener("visibilitychange", edSaveTabChanged);

// ---------- The box that shows how it's going ----------

let edSavedFile = null; // the last video you saved, ready to send to TikTok

function edShowSaving(title, text, button = "Cancel") {
  edSaveTitle.textContent = title;
  edSaveText.textContent = text;
  edSaveClose.textContent = button;
  edSaveBar.hidden = button !== "Cancel";
  edSaveLink.hidden = true;
  edSendBtn.hidden = true;
}

function edGiveFile(file) {
  edSavedFile = file;
  const now = new Date();
  const two = (number) => String(number).padStart(2, "0");
  const day = [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join("-");
  const isMp4 = file.type === "video/mp4";

  if (edSaveLink.href) URL.revokeObjectURL(edSaveLink.href); // forget the last video we saved
  edSaveLink.href = URL.createObjectURL(file);
  edSaveLink.download = `my-video-${day}-${two(now.getHours())}${two(now.getMinutes())}.${isMp4 ? "mp4" : "webm"}`;
  const size = (file.size / 1e6).toFixed(1) + " MB";
  edShowSaving("Your video is saved", "It's in your Downloads folder (" + size + ")." +
    (isMp4 ? "" : " This browser can only make WebM files. Use Chrome or Safari to get an MP4."), "Done");
  edSaveLink.hidden = false;
  edSendBtn.hidden = false;
  edSaveLink.click(); // starts the download
}

function edExplainSave(error) {
  // A page opened as a file isn't allowed to record pictures it loaded, such as the bouquet
  if (error.name === "SecurityError") return "The Bouquet title can only be saved on your live website, not when you open the file.";
  return "Nothing was saved, and your clips haven't changed. " + error.message;
}

function edCloseSaving() {
  if (edSaving) {
    edSaving.cancelled = true;
    if (edSaving.recorder) edSaveStop();
  }
  edStopSending();
  edSaveBox.close();
}
edSaveBtn.addEventListener("click", edSave);
edSaveClose.addEventListener("click", edCloseSaving);
// Pressing Esc does the same as the button
edSaveBox.addEventListener("cancel", (event) => { event.preventDefault(); edCloseSaving(); });
