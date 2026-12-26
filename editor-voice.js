// ===================== Video editor: voiceover and volume =====================
// Record your voice while your video plays, and choose how loud everything is.
//
// How it works:
// - Your video plays without its sound while the microphone records you.
// - A voiceover sits in the same list as your titles and pictures (edExtras), so it gets a bar under
//   the strip that you can drag, and Undo works on it too.
// - "start" and "end" say when you hear it in your video. "from" says how far into the recording it begins,
//   so trimming never throws any of your recording away.

const edVoiceBtn = document.getElementById("ed-voice-record");
const edVoiceMessage = document.getElementById("ed-voice-message");
const edVoiceForm = document.getElementById("ed-voice-form");
const edVoiceVolume = document.getElementById("ed-voice-volume");
const edCount = document.getElementById("ed-count");
const edMicLevel = document.getElementById("ed-mic-level");

const ED_VOICE_RATE = 48000; // sound samples per second, the same as in your saved video
const edVoices = () => edExtras.filter((extra) => extra.voice);

// Turn a sound file into something we can play and mix
async function edOpenSound(file) {
  return new OfflineAudioContext(1, 1, ED_VOICE_RATE).decodeAudioData(await file.arrayBuffer());
}

// ---------- Recording ----------

let edRecording = null; // filled in while you're recording (or while it counts down)

async function edRecord() {
  edPause();
  edPick(null);
  if (edTotal() - edNow() < 0.5) edGoTo(0, 0); // at the very end there's nothing left to talk over
  const recording = (edRecording = { stopped: false, stop: () => { recording.stopped = true; } });
  let microphone = null;
  edVoiceMessage.textContent = "";
  edVoiceBtn.textContent = "Stop";
  edShowCutInfo();
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error("This browser can't record. Try Chrome or Safari.");
    microphone = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    edGetMixer().context.resume();

    edCount.hidden = false;
    for (let number = 3; number > 0 && !recording.stopped; number--) {
      edCount.textContent = number;
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
    if (recording.stopped) return;

    // Start the recorder first and the video right after, so your first word can't get cut off
    const recorder = new MediaRecorder(microphone);
    const pieces = [];
    recorder.addEventListener("dataavailable", (event) => { if (event.data.size) pieces.push(event.data); });
    const done = new Promise((resolve) => recorder.addEventListener("stop", resolve, { once: true }));
    const begun = new Promise((resolve, reject) => {
      recorder.addEventListener("start", resolve, { once: true });
      setTimeout(() => reject(new Error("Your microphone didn't answer. Unplug it and plug it back in, or pick another one in Chrome.")), 4000);
    });
    recorder.start();
    await begun;
    recording.startedAt = performance.now();
    recording.from = edNow(); // where the white line was
    recording.stop = () => { recording.stopped = true; if (recorder.state !== "inactive") recorder.stop(); };
    if (recording.stopped) recording.stop();
    else {
      edCount.textContent = "Recording";
      edCount.classList.add("live");
      edVoiceBtn.textContent = "Stop recording";
      edShowMicLevel(microphone, recording);
      edPlay();
    }

    await done; // you pressed Stop, or your video ended
    const file = new Blob(pieces, { type: recorder.mimeType });
    await edKeepVoice(await edOpenSound(file), recording);
  } catch (error) {
    edVoiceMessage.textContent = edExplainVoice(error);
  } finally {
    microphone?.getTracks().forEach((track) => track.stop()); // turns the microphone off
    edRecording = null;
    edPause();
    edCount.hidden = true;
    edCount.classList.remove("live");
    edVoiceBtn.textContent = "Record";
    edMicLevel.style.width = 0;
    edShowCutInfo();
  }
}

// Every time the video moves while recording, editor.js calls this.
// The first time tells us how long the video took to get going, so your voice lines up with it.
function edRecordingTick() {
  const moved = edNow() - edRecording.from;
  if (edRecording.late === undefined && moved > 0.01) edRecording.late = (performance.now() - edRecording.startedAt) / 1000 - moved;
}

async function edKeepVoice(sound, recording) {
  const from = Math.min(Math.max(recording.late || 0, 0), sound.duration);
  const start = recording.from;
  const end = Math.min(start + sound.duration - from, edTotal());
  if (recording.late === undefined || end - start < 0.5) {
    edVoiceMessage.textContent = "That was too short to keep. Try again.";
    return;
  }
  if (!sound.getChannelData(0).some((sample) => Math.abs(sample) > 0.005)) {
    edVoiceMessage.textContent = "I couldn't hear anything. Check that Chrome is using the right microphone (the camera or microphone icon in the address bar), then try again.";
    return;
  }
  // Keep it as a .wav file. It's bigger, but every browser can open it again after a refresh.
  const file = edMakeWav(sound.getChannelData(0), ED_VOICE_RATE);
  const voice = { id: crypto.randomUUID(), voice: true, file, sound, from, start, end, volume: 1 };
  edRemember();
  edExtras.push(voice);
  edBuildCaptions();
  edPick(voice);
}

// The little bar that moves when you talk, so you know the microphone hears you
function edShowMicLevel(microphone, recording) {
  const { context } = edMixer;
  const input = context.createMediaStreamSource(microphone);
  const meter = context.createAnalyser();
  const numbers = new Float32Array(meter.fftSize);
  input.connect(meter);
  const show = () => {
    if (recording.stopped) return input.disconnect();
    meter.getFloatTimeDomainData(numbers);
    edMicLevel.style.width = Math.min(100, Math.max(...numbers.map(Math.abs)) * 200) + "%";
    requestAnimationFrame(show);
  };
  show();
}

function edExplainVoice(error) {
  if (error.name === "NotAllowedError" && /system/i.test(error.message)) {
    return "Your Mac is blocking the microphone. Open System Settings, Privacy & Security, Microphone, turn on Chrome, then restart Chrome.";
  }
  if (error.name === "NotAllowedError") return "Allow the microphone for this site, then press Record again.";
  if (error.name === "NotFoundError") return "I can't find a microphone. Plug one in, then press Record again.";
  return "That didn't record. " + error.message;
}

edVoiceBtn.addEventListener("click", () => (edRecording ? edPause() : edRecord())); // edPause also stops the recording
document.addEventListener("visibilitychange", () => { if (document.hidden && edRecording) edPause(); });

// ---------- Playing voiceovers along with your video ----------

const edTalking = new Map(); // the voiceovers you can hear right now

function edHush(voice) {
  edTalking.get(voice)?.player.stop();
  edTalking.delete(voice);
}
function edHushAll() {
  [...edTalking.keys()].forEach(edHush);
}

// editor.js calls this many times a second while your video plays.
// It starts each voiceover at the right moment and keeps it in step with the picture.
function edPlayVoices() {
  if (edRecording) return; // or the microphone would hear them
  const now = edNow();
  const total = edTotal();
  for (const voice of edVoices()) {
    const { start, end } = edTimes(voice, total);
    if (now < start || now >= end - 0.02) { edHush(voice); continue; }
    const { context, input } = edGetMixer();
    const spot = voice.from + now - start; // where in the recording we should be
    const playing = edTalking.get(voice);
    if (playing && Math.abs(playing.spot + context.currentTime - playing.since - spot) < 0.2) {
      playing.loudness.gain.value = voice.volume;
      continue;
    }
    edHush(voice);
    if (spot >= voice.sound.duration) continue;
    const player = new AudioBufferSourceNode(context, { buffer: voice.sound });
    const loudness = new GainNode(context, { gain: voice.volume });
    player.connect(loudness).connect(input);
    player.start(0, spot, end - now);
    edTalking.set(voice, { player, loudness, spot, since: context.currentTime });
  }
}

// ---------- The controls for the voiceover you picked ----------

function edShowVoiceForm() {
  const voice = edPicked?.voice ? edPicked : null;
  edVoiceForm.hidden = !voice;
  document.getElementById("ed-voice-start").hidden = Boolean(voice);
  edShowVolumes();
}

document.getElementById("ed-voice-listen").addEventListener("click", () => {
  edPause();
  edGoToTime(edTimes(edPicked, edTotal()).start);
  edPlay();
});
document.getElementById("ed-voice-done").addEventListener("click", () => edPick(null));
document.getElementById("ed-voice-delete").addEventListener("click", () => {
  edPause();
  edRemember();
  edExtras = edExtras.filter((extra) => extra !== edPicked);
  edBuildCaptions();
  edPick(null);
});

// ---------- How loud everything is ----------
// Your voice and the original sound of your clips each have a slider, in the Volume panel
// and also beside the voiceover you picked.

const edVoiceClipsVolume = document.getElementById("ed-voice-clips-volume"); // Voiceover panel: every clip
const edClipVolume = document.getElementById("ed-clip-volume");              // Volume panel: the clip you picked
const edVoicesVolume = document.getElementById("ed-voices-volume");          // Volume panel: every voiceover
const edAllVolume = document.getElementById("ed-all-volume");

// Move a slider, and write its number beside it
function edShowLoudness(slider, volume) {
  slider.value = volume;
  slider.nextElementSibling.textContent = Math.round(volume * 100) + "%";
}

function edShowVolumes() {
  const clip = edClips[edCurrent];
  const voices = edVoices();
  document.getElementById("ed-volume-info").textContent = clip
    ? "Clip " + (edCurrent + 1) + " of " + edClips.length + ". Click another clip in the strip to change that one."
    : "Add a clip first, then you can change how loud it is.";
  document.getElementById("ed-voices-info").textContent = voices.length
    ? "Your voice can go up to 200% if it sounds too quiet."
    : "Record a voiceover first, then you can change how loud it is.";
  edClipVolume.disabled = !clip;
  edAllVolume.disabled = edClips.length < 2;
  edVoicesVolume.disabled = !voices.length;
  edShowLoudness(edClipVolume, clip ? clip.volume : 1);
  edShowLoudness(edVoiceClipsVolume, clip ? clip.volume : 1);
  edShowLoudness(edVoicesVolume, voices.length ? voices[0].volume : 1);
  edShowLoudness(edVoiceVolume, edPicked?.voice ? edPicked.volume : 1);
}

// Connect a slider to the things it makes louder or quieter
function edConnectVolume(slider, findThings) {
  let changing = false;
  slider.addEventListener("input", () => {
    const volume = Number(slider.value);
    if (!changing) edRemember(); // once for each drag, so one Undo takes it all back
    changing = true;
    edSetVolume(findThings(), volume);
  });
  slider.addEventListener("change", () => {
    changing = false;
    edBuildCaptions(); // a silent clip or voiceover has no captions
    edDraw();
  });
}
function edSetVolume(things, volume) {
  things.forEach((thing) => {
    thing.volume = volume;
    if (thing.video) thing.video.volume = volume; // clips have a video. Voiceovers get theirs in edPlayVoices.
  });
  edShowVolumes();
}

edConnectVolume(edClipVolume, () => [edClips[edCurrent]]);
edConnectVolume(edVoiceClipsVolume, () => edClips);
edConnectVolume(edVoicesVolume, edVoices);
edConnectVolume(edVoiceVolume, () => [edPicked]);
edAllVolume.addEventListener("click", () => {
  const { volume } = edClips[edCurrent];
  edRemember();
  edSetVolume(edClips, volume);
  edBuildCaptions();
  edDraw();
  edAllVolume.textContent = "Done. Every clip is at " + Math.round(volume * 100) + "%";
  setTimeout(() => { edAllVolume.textContent = "Use this for every clip"; }, 2000);
});
