// ===================== Video editor: remembering your work =====================
// Keeps your video project and your picture shelf, so they're still here after a refresh.
//
// How it works:
// - They live in "IndexedDB", a storage space inside your browser that's big enough for videos.
//   It stays on this laptop, in this browser. Nothing is uploaded.
// - Think of it as a cupboard with three drawers:
//     pictures: your picture shelf
//     files:    the video files you're using
//     project:  how you put them together (order, trims, titles, captions, pictures)
// - Every 2 seconds we check if something changed. If it did, we save it again.

// Open the cupboard (the first time, this also builds the drawers)
const edCupboard = new Promise((resolve, reject) => {
  const request = indexedDB.open("navs-studio", 2);
  request.onupgradeneeded = () => {
    const cupboard = request.result;
    if (!cupboard.objectStoreNames.contains("pictures")) cupboard.createObjectStore("pictures", { keyPath: "id", autoIncrement: true });
    cupboard.createObjectStore("files", { keyPath: "id" });
    cupboard.createObjectStore("project");
  };
  request.onsuccess = () => {
    // If another tab needs to rebuild the cupboard, let go of it
    request.result.onversionchange = () => request.result.close();
    resolve(request.result);
  };
  request.onerror = () => reject(request.error);
});

// Do one thing with one drawer. For example: edStore("pictures", "getAll")
async function edStore(drawer, action, ...details) {
  const cupboard = await edCupboard;
  return new Promise((resolve, reject) => {
    const work = cupboard.transaction(drawer, "readwrite");
    const request = work.objectStore(drawer)[action](...details);
    work.oncomplete = () => resolve(request.result); // only say yes once it's really saved
    work.onerror = work.onabort = () => reject(work.error);
  });
}

// ---------- Saving your project ----------

let edLastSaved = "";   // what the project looked like the last time we saved it
let edSavingWork = true; // busy with the cupboard (starts as true, until we've looked for an old project)

// Everything about your project, except the big files themselves
function edDescribe() {
  return {
    sources: [...new Set(edClips.map((clip) => clip.source))].map((source) => ({ id: source.id ||= crypto.randomUUID(), words: source.words })),
    clips: edClips.map(({ source, start, end, volume }) => ({ source: source.id, start, end, volume })),
    // "picture", "sound" and "layout" can be worked out again, so they don't need saving
    extras: edExtras.map(({ picture, sound, layout, ...rest }) => rest),
  };
}

async function edSaveWork() {
  if (edSavingWork || edSaving) return;
  const project = edDescribe();
  const looksLike = JSON.stringify(project);
  if (looksLike === edLastSaved) return;
  edSavingWork = true;
  const note = document.getElementById("ed-kept");
  try {
    navigator.storage?.persist?.(); // ask the browser not to clear this out when it's low on space
    // Put new video files in first, so the project never points at a file that isn't there
    for (const source of new Set(edClips.map((clip) => clip.source))) {
      if (source.kept) continue;
      await edStore("files", "put", { id: source.id, name: source.name, file: source.file });
      source.kept = true;
    }
    await edStore("project", "put", project, "current");
    note.textContent = edClips.length ? "Saved in this browser. You can close the tab and come back." : "";
  } catch {
    note.textContent = "There wasn't room to remember this video, so don't refresh until you've saved it.";
  }
  edLastSaved = looksLike; // even if it failed, so we only try again after the next change
  edSavingWork = false;
}

// ---------- Bringing it back ----------

async function edBringBack() {
  try {
    const project = await edStore("project", "get", "current");
    const used = new Set(project?.sources.map((source) => source.id));
    // Throw out videos that the project doesn't use any more, so they don't fill up your laptop
    for (const id of await edStore("files", "getAllKeys")) if (!used.has(id)) await edStore("files", "delete", id);
    if (!project?.clips.length) return;

    edMessage.textContent = "Opening your last video...";
    const sources = new Map();
    for (const { id, words } of project.sources) {
      const { name, file } = await edStore("files", "get", id);
      sources.set(id, Object.assign(await edMakeSource(file), { id, name, words, kept: true }));
    }
    const extras = [];
    for (const extra of project.extras) {
      if (extra.voice) extras.push({ ...extra, sound: await edOpenSound(extra.file) });
      else extras.push(extra.file ? { ...extra, picture: await createImageBitmap(extra.file) } : extra);
    }

    // Did you already add something new while this was loading? Then put the old clips after it.
    edClips.push(...project.clips.map(({ source, start, end, volume }) => edNewClip(sources.get(source), start, end, volume)));
    edExtras.push(...extras);
    edRender();
    edGoTo(0, 0);
    edMessage.textContent = "Welcome back. Your last video is still here.";
    edLastSaved = JSON.stringify(edDescribe());
  } catch {
    if (edMessage.textContent.startsWith("Opening")) edMessage.textContent = "I couldn't open your last video. You'll need to add the clips again.";
    edLastSaved = JSON.stringify(edDescribe()); // don't save over it until you change something
  } finally {
    edSavingWork = false;
  }
}

window.addEventListener("load", async () => {
  await edBringBack();
  setInterval(edSaveWork, 2000);
  document.addEventListener("visibilitychange", edSaveWork); // also save right when you leave the tab
});

// ---------- Starting over ----------

document.getElementById("ed-new").addEventListener("click", () => {
  edPause();
  edRemember(); // so Undo can bring everything back
  edPick(null);
  edClips = [];
  edExtras = [];
  edCurrent = 0;
  edRender();
  edDraw();
  edMessage.textContent = "Ready for a new video. Changed your mind? Press Cmd + Z.";
});
