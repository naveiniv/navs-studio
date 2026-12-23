// ===================== Video editor: pictures =====================
// Paste a picture (from Pinterest or anywhere else) and it goes on top of your video.
//
// How it works:
// - When you copy a picture, your laptop keeps a copy on its "clipboard". Pasting hands us that copy,
//   so we never need to connect to Pinterest.
// - Every picture also goes on your shelf, so you can use it again in your next video.
//   The shelf lives in "IndexedDB", a storage space inside your browser that's big enough for pictures.
//   It stays on this laptop, in this browser.

const edPictureMessage = document.getElementById("ed-picture-message");
const edPictureFiles = document.getElementById("ed-picture-files");
const edPictureTilt = document.getElementById("ed-picture-tilt");
const edFrameButtons = document.querySelectorAll("#ed-picture-frame button");
let edLastFrame = "polaroid"; // new photos get the frame you picked last

// ---------- The shelf ----------

let edShelf = []; // [{ id, file, seeThrough }], newest first

// Open the storage space (the first time, this also creates it)
const edShelfReady = new Promise((resolve, reject) => {
  const request = indexedDB.open("navs-studio", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("pictures", { keyPath: "id", autoIncrement: true });
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

// Do one thing with the shelf: "add", "delete" or "getAll"
async function edShelfDo(action, ...details) {
  const storage = await edShelfReady;
  return new Promise((resolve, reject) => {
    const work = storage.transaction("pictures", "readwrite");
    const request = work.objectStore("pictures")[action](...details);
    work.oncomplete = () => resolve(request.result); // only say yes once it's really saved
    work.onerror = work.onabort = () => reject(work.error);
  });
}

function edRenderShelf() {
  document.getElementById("ed-shelf-label").hidden = !edShelf.length;
  document.getElementById("ed-shelf").replaceChildren(...edShelf.map((item) => {
    const box = make("div", "ed-shelf-item");
    const image = document.createElement("img");
    image.alt = "";
    image.className = item.seeThrough ? "see-through" : "";
    item.address ||= URL.createObjectURL(item.file);
    image.src = item.address;
    const use = makeButton("", () => edPutOnVideo(item));
    use.setAttribute("aria-label", "Put this picture on my video");
    use.append(image);
    const remove = makeButton("\u00d7", () => edOffShelf(item), "ed-small-btn");
    remove.setAttribute("aria-label", "Remove this picture from my shelf");
    box.append(use, remove);
    return box;
  }));
}

async function edOffShelf(item) {
  edShelf = edShelf.filter((other) => other !== item);
  edRenderShelf();
  URL.revokeObjectURL(item.address);
  if (item.id) await edShelfDo("delete", item.id).catch(() => {});
}

// When the page opens, bring back the pictures from before
edShelfDo("getAll").then((saved) => {
  edShelf.push(...saved.reverse());
  edRenderShelf();
}).catch(() => {}); // no storage here (like a private window), so the shelf just starts empty

// ---------- Adding pictures ----------

// Make a picture a sensible size, and check if it has see-through parts like a sticker
async function edTidyPicture(file) {
  const big = await createImageBitmap(file);
  const shrink = Math.min(1, 1400 / Math.max(big.width, big.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(big.width * shrink));
  canvas.height = Math.max(1, Math.round(big.height * shrink));
  const pen = canvas.getContext("2d");
  pen.drawImage(big, 0, 0, canvas.width, canvas.height);
  // Every dot is four numbers: red, green, blue, and how solid it is (255 is completely solid)
  const dots = pen.getImageData(0, 0, canvas.width, canvas.height).data;
  let seeThrough = false;
  for (let i = 3; i < dots.length && !seeThrough; i += 4) seeThrough = dots[i] < 200;
  // PNG keeps see-through parts. JPEG doesn't, but it's much smaller for photos.
  const small = await new Promise((resolve) => canvas.toBlob(resolve, seeThrough ? "image/png" : "image/jpeg", 0.9));
  return { file: small, seeThrough };
}

async function edAddPictures(files) {
  edShowPanel("pictures");
  if (edPicked) edPick(null);
  edPictureMessage.textContent = "";
  for (const file of files) {
    let item;
    try {
      item = await edTidyPicture(file);
    } catch {
      edPictureMessage.textContent = "I couldn't open that picture. Try a JPG or PNG.";
      continue;
    }
    try {
      item.id = await edShelfDo("add", item);
    } catch {
      edPictureMessage.textContent = "This picture works now, but there wasn't room to keep it for next time.";
    }
    edShelf.unshift(item);
    edRenderShelf();
    if (edClips.length) await edPutOnVideo(item);
    else edPictureMessage.textContent = "It's on your shelf. Add a clip, then click the picture to put it on your video.";
  }
}

async function edPutOnVideo(item) {
  if (!edClips.length) {
    edPictureMessage.textContent = "Add a clip first, so your picture has something to sit on.";
    return;
  }
  const picture = await createImageBitmap(item.file);
  edPictureMessage.textContent = "";
  edPause();
  edRemember();
  const start = Math.max(0, Math.min(edNow(), edTotal() - 1)); // at the white line
  const extra = { picture, frame: item.seeThrough ? "none" : edLastFrame, x: 0.5, y: 0.35, size: 1, tilt: 0, start, end: start + 3 };
  edExtras.push(extra);
  edPick(extra);
}

document.getElementById("ed-picture-add").addEventListener("click", () => edPictureFiles.click());
edPictureFiles.addEventListener("change", () => {
  const files = [...edPictureFiles.files];
  edPictureFiles.value = "";
  edAddPictures(files);
});

const edIsOpen = () => document.getElementById("editor").classList.contains("active") && !edSaving;

document.addEventListener("paste", (event) => {
  if (!edIsOpen()) return;
  const pictures = [...event.clipboardData.files].filter((file) => file.type.startsWith("image/"));
  if (pictures.length) {
    event.preventDefault();
    edAddPictures(pictures);
  } else if (!event.target.closest?.("input, textarea")) {
    edShowPanel("pictures");
    if (edPicked) edPick(null);
    edPictureMessage.textContent = "That isn't a picture. On Pinterest, open the pin, right-click the picture and choose Copy Image.";
  }
});

// You can also drag files from Finder onto the editor.
// Without this, dropping a file would make the browser leave the page, and you'd lose your clips.
document.addEventListener("dragover", (event) => {
  if (!edIsOpen()) return;
  event.preventDefault();
  document.getElementById("editor").classList.add("dropping");
});
document.addEventListener("dragleave", (event) => {
  if (!event.relatedTarget) document.getElementById("editor").classList.remove("dropping");
});
document.addEventListener("drop", (event) => {
  if (!edIsOpen()) return;
  event.preventDefault();
  document.getElementById("editor").classList.remove("dropping");
  const files = [...event.dataTransfer.files];
  const pictures = files.filter((file) => file.type.startsWith("image/"));
  const videos = files.filter((file) => file.type.startsWith("video/"));
  if (videos.length) edAddFiles(videos);
  if (pictures.length) edAddPictures(pictures);
});

// ---------- Drawing ----------

// How big the picture is before you resize it, including its frame
function edLayPicture({ picture, frame }) {
  const fit = Math.min(560 / picture.width, 720 / picture.height);
  const width = picture.width * fit;
  const height = picture.height * fit;
  const border = frame === "polaroid" ? { side: 30, bottom: 104 } : { side: 0, bottom: 0 };
  return { photo: { width, height }, border, width: width + border.side * 2, height: height + border.side + border.bottom };
}

function edDrawPicture(pen, extra) {
  const { photo, border, width, height } = extra.layout || (extra.layout = edLayPicture(extra));
  pen.save();
  pen.translate(extra.x * ED_WIDTH, extra.y * ED_HEIGHT);
  pen.rotate((extra.tilt * Math.PI) / 180);
  pen.scale(extra.size, extra.size);
  edShadow(pen, 26, "rgba(0, 0, 0, 0.45)");
  if (extra.frame === "polaroid") {
    pen.fillStyle = "#FFFDF9";
    pen.fillRect(-width / 2, -height / 2, width, height);
    edShadow(pen, 0, "transparent");
    pen.fillStyle = "#EFE1DB"; // shows behind see-through pictures
    pen.fillRect(-photo.width / 2, -height / 2 + border.side, photo.width, photo.height);
  }
  pen.drawImage(extra.picture, -photo.width / 2, -height / 2 + border.side, photo.width, photo.height);
  if (extra.frame === "tape") {
    // A strip of rosy tape across the top edge
    edShadow(pen, 8, "rgba(0, 0, 0, 0.25)");
    pen.translate(0, -height / 2);
    pen.rotate(-0.05);
    pen.fillStyle = "rgba(236, 196, 195, 0.88)";
    pen.fillRect(-105, -30, 210, 60);
  }
  pen.restore();
}

// ---------- The controls for the picture you picked ----------

function edShowPictureForm() {
  const extra = edPicked?.picture ? edPicked : null;
  document.getElementById("ed-picture-list").hidden = Boolean(extra);
  document.getElementById("ed-picture-form").hidden = !extra;
  if (!extra) return;
  document.getElementById("ed-picture-size").value = extra.size;
  edPictureTilt.value = extra.tilt;
  edFrameButtons.forEach((button) => button.classList.toggle("active", button.dataset.frame === extra.frame));
}

edPictureTilt.addEventListener("pointerdown", () => edRemember());
edPictureTilt.addEventListener("input", () => edChange({ tilt: Number(edPictureTilt.value) }));
edFrameButtons.forEach((button) => button.addEventListener("click", () => {
  edRemember();
  edLastFrame = button.dataset.frame;
  edChange({ frame: edLastFrame });
  edShowPictureForm();
}));
