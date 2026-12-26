// ===================== Video editor: saving faster =====================
// The normal way to save (editor-save.js) plays your video and records it, so 1 minute of video takes 1 minute.
// This way doesn't play anything. It makes the file one picture at a time, as fast as your laptop can go:
//   1. open a picture from your clip   2. draw the titles and captions on it   3. add it to the new file
// The opening and packing is done by Mediabunny, a free library saved in libraries/mediabunny.min.js.
// If your browser can't do it this way, editor-save.js records it the normal way instead.

const ED_PICTURES_A_SECOND = 30;
const ED_SOUND_RATE = 48000; // sound is a list of numbers, and this is how many there are per second

// The library is big, so only load it the first time you save
let edLibrary = null;
function edLoadLibrary() {
  return (edLibrary ||= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "libraries/mediabunny.min.js";
    script.onload = () => resolve(window.Mediabunny);
    script.onerror = () => { edLibrary = null; reject(new Error("The fast saver didn't load.")); };
    document.head.appendChild(script);
  }));
}

// Open one of your files and find its pictures and its sound
async function edOpenSource(source) {
  const { Input, BlobSource, MP4, QTFF, WEBM, MATROSKA, CanvasSink } = Mediabunny;
  const input = new Input({ source: new BlobSource(source.file), formats: [MP4, QTFF, WEBM, MATROSKA] });
  const picture = await input.getPrimaryVideoTrack();
  const sound = await input.getPrimaryAudioTrack();
  if (!picture || !(await picture.canDecode()) || (sound && !(await sound.canDecode()))) throw new Error("This clip can't be saved the fast way.");
  return {
    input,
    sound,
    firstPicture: await picture.getFirstTimestamp(),
    // "cover" fills the whole phone shape and crops the rest, the same as edDraw does
    pictures: new CanvasSink(picture, { width: ED_WIDTH, height: ED_HEIGHT, fit: "cover", poolSize: 3 }),
  };
}

// ---------- Sound ----------

// Get the sound of one clip as one long piece
async function edClipSound(clip, sound) {
  const pieces = [];
  for await (const piece of new Mediabunny.AudioBufferSink(sound).buffers(clip.start, clip.end)) pieces.push(piece);
  if (!pieces.length) return null;
  const { sampleRate, numberOfChannels } = pieces[0].buffer;
  const whole = new AudioBuffer({ length: Math.max(1, Math.round(edLength(clip) * sampleRate)), sampleRate, numberOfChannels });
  for (const { buffer, timestamp } of pieces) {
    const at = Math.round((timestamp - clip.start) * sampleRate); // below 0 means it starts just before the clip does
    for (let channel = 0; channel < numberOfChannels; channel++) {
      const numbers = buffer.getChannelData(Math.min(channel, buffer.numberOfChannels - 1)).subarray(Math.max(0, -at));
      if (at < whole.length) whole.copyToChannel(numbers, channel, Math.max(0, at));
    }
  }
  return whole;
}

// Line up the sound of every clip, one after another, then lay your voiceovers on top
async function edMixSound(opened) {
  const mixer = new OfflineAudioContext(2, Math.ceil(edTotal() * ED_SOUND_RATE), ED_SOUND_RATE);
  const play = (buffer, volume, ...when) => {
    const player = new AudioBufferSourceNode(mixer, { buffer });
    player.connect(new GainNode(mixer, { gain: volume })).connect(mixer.destination);
    player.start(...when);
  };
  let startsAt = 0;
  for (const clip of edClips) {
    const { sound } = opened.get(clip.source);
    const whole = sound && (await edClipSound(clip, sound));
    if (whole) play(whole, clip.volume, startsAt);
    startsAt += edLength(clip);
  }
  for (const voice of edVoices()) {
    const { start, end } = edTimes(voice, edTotal());
    play(voice.sound, voice.volume, start, voice.from, end - start);
  }
  return mixer.startRendering();
}

// ---------- Making the file ----------

// Gives back the finished video, or null if you pressed Cancel
async function edFastSave(saving) {
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource, getFirstEncodableAudioCodec, canEncodeVideo } = await edLoadLibrary();
  const look = { bitrate: 10_000_000, fullCodecString: "avc1.640028", keyFrameInterval: 2 }; // the same quality as the normal way
  const soundType = await getFirstEncodableAudioCodec(["aac", "opus"], { numberOfChannels: 2, sampleRate: ED_SOUND_RATE, bitrate: 192_000 });
  if (!soundType || !(await canEncodeVideo("avc", { width: ED_WIDTH, height: ED_HEIGHT, ...look }))) throw new Error("This browser can't save the fast way.");

  const opened = new Map(); // each file, opened once, even if you cut it into lots of clips
  let output = null;
  try {
    for (const { source } of edClips) if (!opened.has(source)) opened.set(source, await edOpenSource(source));
    const sound = await edMixSound(opened);
    if (saving.cancelled) return null;

    output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
    const pictureTrack = new CanvasSource(edCanvas, { codec: "avc", ...look });
    const soundTrack = new AudioBufferSource({ codec: soundType, bitrate: 192_000 });
    output.addVideoTrack(pictureTrack, { frameRate: ED_PICTURES_A_SECOND });
    output.addAudioTrack(soundTrack);
    await output.start();
    const soundDone = soundTrack.add(sound);
    soundDone.catch(() => {}); // if it goes wrong, "await soundDone" below reports it

    const total = edTotal();
    const count = Math.max(1, Math.round(total * ED_PICTURES_A_SECOND));
    let number = 0;   // which picture of the new video we're making
    let startsAt = 0; // when this clip starts in the new video
    for (const [i, clip] of edClips.entries()) {
      const { pictures, firstPicture } = opened.get(clip.source);
      const endsAt = startsAt + edLength(clip);
      const last = i === edClips.length - 1;

      // The moments of your clip that we need, 30 for every second
      const moments = [];
      for (let n = number; n < count && (last || n / ED_PICTURES_A_SECOND < endsAt - 0.0001); n++) {
        moments.push(clip.start + Math.max(0, n / ED_PICTURES_A_SECOND - startsAt));
      }
      let m = 0;
      for await (const frame of pictures.canvasesAtTimestamps(moments.map((moment) => Math.max(moment, firstPicture)))) {
        if (saving.cancelled) return null;
        const time = number / ED_PICTURES_A_SECOND;
        if (frame) edPen.drawImage(frame.canvas, 0, 0);
        edDrawText(time, clip, moments[m++]);
        await pictureTrack.add(time, 1 / ED_PICTURES_A_SECOND);
        number++;
        edSaveBar.value = number / count;
      }
      startsAt = endsAt;
    }
    await soundDone;
    await output.finalize();
    return saving.cancelled ? null : new Blob([output.target.buffer], { type: "video/mp4" });
  } finally {
    // Tidy up. If the file isn't finished, throw the half-made one away.
    if (output && output.state !== "finalized") await output.cancel().catch(() => {});
    opened.forEach(({ input }) => input.dispose());
  }
}
