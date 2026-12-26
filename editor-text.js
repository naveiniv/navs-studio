// ===================== Video editor: titles and captions =====================
// Everything here is words drawn on top of your video.
// editor.js draws the video frame first, then calls edDrawText() to add these on top.
//
// All positions are for a canvas that is 1080 wide and 1920 tall.

const ED_WIDTH = 1080;
const ED_HEIGHT = 1920;
const ED_PINK = "#F6CBD1";

// ---------- Your nine titles ----------
// Each style is a recipe:
//   fields: the words you can type, with an example
//   blocks: how to draw them, from top to bottom
//           [which field, font, size, colour, extra settings]
const ED_STYLES = {
  finish: {
    name: "Big finish",
    fields: { "Small line": "life isn't boring without a man,", "Big line": "you're just boring" },
    blocks: [["Small line", 'italic 500 {} "Cormorant Garamond"', 72, "#fff"],
             ["Big line", '700 {} "Playfair Display"', 128, "#fff"]],
  },
  script: {
    name: "Script + block",
    fields: { "Script line": "things i wish", "Block line": "I knew before uni" },
    blocks: [["Script line", '400 {} "Pinyon Script"', 184, ED_PINK, { line: 0.72 }],
             ["Block line", "400 {} Anton", 128, "#fff", { caps: true, line: 1.15 }]],
  },
  bouquet: {
    name: "Bouquet",
    fields: { "Your words": "taking my parents to eat Italian" },
    blocks: [["Your words", '400 {} "Abril Fatface"', 128, "#F9E4DF", { width: 700 }]],
    sticker: { src: "assets/stickers/cute-bouquet.webp", width: 220, tilt: 14 },
  },
  swap: {
    name: "Swap",
    fields: { "Line 1": "are you", "Pink word 1": "busy", "Line 2": "or just", "Pink word 2": "loud?" },
    pairs: { font: '400 {} "Instrument Serif"', pinkFont: 'italic 400 {} "Instrument Serif"', size: 134, rows: [["Line 1", "Pink word 1"], ["Line 2", "Pink word 2"]] },
  },
  giant: {
    name: "Giant word",
    fields: { "Small line": "nobody is ready to hear this about", "Giant word": "campus" },
    blocks: [["Small line", 'italic 500 {} "Cormorant Garamond"', 66, "#fff"],
             ["Giant word", "400 {} Anton", 300, "#F9E4DF", { caps: true, fit: true, line: 1.12, gap: 34 }]],
  },
  letter: {
    name: "Love letter",
    fields: { "Greeting": "dear first years,", "Message": "nobody cares what you got in high school" },
    blocks: [["Greeting", '400 {} "Pinyon Script"', 164, "#fff", { line: 0.95 }],
             ["Message", '500 {} "DM Sans"', 56, "#fff", { line: 1.25, width: 720, gap: 44 }]],
  },
  versus: {
    name: "Side by side",
    fields: { "Left": "rich uni", "Middle": "vs", "Right": "broke uni" },
    sides: { font: '900 {} "Playfair Display"', size: 122, middleFont: '400 {} "Pinyon Script"', middleSize: 152 },
  },
  definition: {
    name: "Definition",
    fields: { "Word": "girl dad", "Kind": "noun", "Meaning": "a man who now has opinions about matcha" },
    left: true,
    blocks: [["Word", '400 {} "Instrument Serif"', 146, "#fff"],
             ["Kind", 'italic 400 {} "Instrument Serif"', 58, ED_PINK, { gap: 8 }],
             ["Meaning", '500 {} "DM Sans"', 50, "#fff", { line: 1.3, gap: 26, width: 760 }]],
  },
  signoff: {
    name: "Sign off",
    fields: { "Hot take": "your degree is not your personality", "Signature": "love, Nav" },
    blocks: [["Hot take", '900 {} "Playfair Display"', 108, "#fff"],
             ["Signature", '400 {} "Pinyon Script"', 122, ED_PINK, { gap: 26, shift: 180 }]],
  },
};

// ---------- Your eight caption fonts ----------
const ED_CAPTION_FONTS = {
  classic: { name: "Classic", font: "600 {} Inter", size: 78 },
  soft: { name: "Soft", font: '500 {} "DM Sans"', size: 84 },
  rounded: { name: "Rounded", font: "500 {} Poppins", size: 76 },
  airy: { name: "Airy", font: "400 {} Jost", size: 89 },
  book: { name: "Book", font: '400 {} "EB Garamond"', size: 97 },
  instrument: { name: "Thin serif", font: '400 {} "Instrument Serif"', size: 103 },
  italic: { name: "Quiet italic", font: 'italic 500 {} "Cormorant Garamond"', size: 103 },
  tiny: { name: "Tiny", font: '500 {} "DM Sans"', size: 62 },
};

const ED_EARLY = 0.05; // each word shows up this many seconds before you say it, which looks more in time

let edExtras = [];   // the titles and pictures on this video (a picture has a "picture", a title has a "style"),
                     // and your voiceovers (see editor-voice.js)
let edPicked = null; // the one you're editing
// Pictures go underneath and titles on top, so your words never get covered
const edInLayers = () => [...edExtras.filter((extra) => extra.picture), ...edExtras.filter((extra) => extra.style)];
// Which panel has the controls for this?
const edPanelFor = (extra) => (extra.voice ? "voice" : extra.picture ? "pictures" : "titles");
// Your caption look. It's remembered for your next video.
// appear: "words" (they come in as you say them), "one" (one word at a time) or "line" (the whole line at once)
let edCaptionLook = { font: "soft", size: 1, y: 0.7, show: true, appear: "words", color: "#FFFFFF", spokenColor: "#FFFFFF", ...JSON.parse(localStorage.getItem("captionLook") || "{}") };
if (!ED_CAPTION_FONTS[edCaptionLook.font]) Object.assign(edCaptionLook, { font: "soft", spokenColor: "#FFFFFF" }); // a font we don't have any more

// "400 {} Anton" with size 128 becomes "400 128px Anton", which is how a canvas wants it
const edFont = (font, size) => font.replace("{}", size + "px");

// ---------- Working out where the words go ----------

// How wide would these words be?
function edWidth(text, font) {
  edPen.font = font;
  return edPen.measureText(text).width;
}

// Break words onto lines that fit, and keep the lines about the same length so it looks tidy
function edWrap(text, font, maxWidth) {
  const words = text.trim().split(/\s+/);
  const fill = (limit) => {
    const lines = [words[0]];
    for (const word of words.slice(1)) {
      const longer = lines.at(-1) + " " + word;
      if (edWidth(longer, font) <= limit) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    return lines;
  };
  // Start with the fewest lines possible, then squeeze the width until it would need one more line
  let best = fill(maxWidth);
  const fewest = best.length;
  for (let limit = maxWidth - 20; limit > 200 && fewest > 1; limit -= 20) {
    const lines = fill(limit);
    if (lines.length > fewest || lines.some((line) => edWidth(line, font) > limit)) break;
    best = lines;
  }
  return best;
}

// Turn a title into a list of words with exact spots, measured from the title's centre
function edLayTitle(title) {
  const style = ED_STYLES[title.style];
  const words = (field) => (title.words[field] || "").trim();
  const items = []; // { text, font, color, x, y }  x is the left edge, y is the middle of the line
  let y = 0;

  if (style.blocks) {
    for (const [field, font, normalSize, color, extra = {}] of style.blocks) {
      const text = extra.caps ? words(field).toUpperCase() : words(field);
      if (!text) continue;
      const maxWidth = extra.width || 900;
      let size = normalSize;
      if (extra.fit) size = Math.min(size, (size * maxWidth) / edWidth(text, edFont(font, size))); // shrink until it fits on one line
      // A single very long word also has to fit
      const widest = Math.max(...text.split(/\s+/).map((word) => edWidth(word, edFont(font, size))));
      if (widest > maxWidth) size = (size * maxWidth) / widest;
      const ready = edFont(font, size);
      const lineHeight = size * (extra.line || 1);
      if (items.length) y += extra.gap || 0;
      for (const line of extra.fit ? [text] : edWrap(text, ready, maxWidth)) {
        const width = edWidth(line, ready);
        items.push({ text: line, font: ready, color, width, x: (style.left ? 0 : -width / 2) + (extra.shift || 0), y: y + lineHeight / 2 });
        y += lineHeight;
      }
    }
  } else if (style.pairs) {
    // Two rows, each with white words and then a pink word
    const { font, pinkFont, rows } = style.pairs;
    let size = style.pairs.size;
    const rowWidth = ([white, pink]) => edWidth(words(white) + " ", edFont(font, size)) + edWidth(words(pink), edFont(pinkFont, size));
    const widest = Math.max(...rows.map(rowWidth));
    if (widest > 900) size *= 900 / widest;
    for (const row of rows) {
      if (!words(row[0]) && !words(row[1])) continue;
      let x = -rowWidth(row) / 2;
      for (const [field, f, color] of [[row[0], font, "#fff"], [row[1], pinkFont, ED_PINK]]) {
        const ready = edFont(f, size);
        const width = edWidth(words(field), ready);
        items.push({ text: words(field), font: ready, color, width, x, y: y + size / 2 });
        x += edWidth(words(field) + " ", edFont(font, size));
      }
      y += size;
    }
  } else {
    // Left and right, with a script word between them. Each side stacks its words.
    const { font, size, middleFont, middleSize } = style.sides;
    const left = words("Left").split(/\s+/);
    const right = words("Right").split(/\s+/);
    const longest = (list, s) => Math.max(...list.map((word) => edWidth(word, edFont(font, s))));
    const middle = edWidth(words("Middle"), edFont(middleFont, middleSize)) + 80;
    const shrink = Math.min(1, (900 - middle) / (longest(left, size) + longest(right, size)));
    const s = size * shrink;
    const ready = edFont(font, s);
    const total = longest(left, s) + middle + longest(right, s);
    const height = Math.max(left.length, right.length) * s;
    const leftEdge = -total / 2 + longest(left, s);
    const stack = (list, place) => list.forEach((word, i) => {
      const width = edWidth(word, ready);
      items.push({ text: word, font: ready, color: "#fff", width, x: place(width), y: height / 2 + (i - (list.length - 1) / 2) * s });
    });
    stack(left, (width) => leftEdge - width);
    stack(right, () => leftEdge + middle);
    items.push({ text: words("Middle"), font: edFont(middleFont, middleSize), color: ED_PINK, width: middle - 80, x: leftEdge + 40, y: height / 2 });
    y = height;
  }

  // Centre everything around (0, 0), so moving and resizing the title is easy
  const lefts = items.map((item) => item.x);
  const rights = items.map((item) => item.x + item.width);
  const width = items.length ? Math.max(...rights) - Math.min(...lefts) : 0;
  const nudge = style.left ? -width / 2 : 0;
  items.forEach((item) => { item.x += nudge; item.y -= y / 2; });
  // How far the words reach on each side (used for the box you grab)
  const reach = Math.max(0, ...lefts.map((x) => Math.abs(x + nudge)), ...rights.map((x) => Math.abs(x + nudge)));
  return { items, width: Math.max(reach * 2, 120), height: Math.max(y, 120) };
}

// ---------- Drawing ----------

const edStickers = {}; // pictures used by titles, loaded once
Object.values(ED_STYLES).forEach(({ sticker }) => {
  if (!sticker) return;
  const picture = new Image();
  picture.src = sticker.src;
  // While the page is still opening, the drawing happens at the end anyway (see edFontsReady)
  picture.addEventListener("load", () => { if (document.readyState === "complete") edFontsReady(); });
  edStickers[sticker.src] = picture;
});

function edShadow(pen, blur, color) {
  pen.shadowBlur = blur;
  pen.shadowColor = color;
  pen.shadowOffsetY = blur ? 4 : 0;
}

function edDrawTitle(pen, title) {
  const layout = title.layout || (title.layout = edLayTitle(title));
  pen.save();
  pen.translate(title.x * ED_WIDTH, title.y * ED_HEIGHT);
  pen.scale(title.size, title.size);
  pen.textAlign = "left";
  pen.textBaseline = "middle";
  edShadow(pen, 22, "rgba(0, 0, 0, 0.6)");
  for (const item of layout.items) {
    pen.font = item.font;
    pen.fillStyle = item.color;
    pen.fillText(item.text, item.x, item.y);
  }
  const { sticker } = ED_STYLES[title.style];
  const picture = sticker && edStickers[sticker.src];
  if (picture?.complete && picture.naturalWidth) {
    const height = (sticker.width * picture.naturalHeight) / picture.naturalWidth;
    pen.translate(layout.width / 2 + sticker.width * 0.32, layout.height / 2 - height * 0.3);
    pen.rotate((sticker.tilt * Math.PI) / 180);
    pen.drawImage(picture, -sticker.width / 2, -height / 2, sticker.width, height);
  }
  pen.restore();
}

// Is this colour dark? Then it needs a light glow behind it instead of a dark shadow.
function edIsDark(color) {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  return red * 0.3 + green * 0.59 + blue * 0.11 < 120; // our eyes see green as the brightest
}

// Draw one caption. "now" is the moment in the file, so we know which words you've said so far.
function edDrawCaption(pen, caption, now) {
  const look = ED_CAPTION_FONTS[edCaptionLook.font];
  // While you're fixing a line in the list, show all of it
  const appear = document.activeElement?.caption ? "line" : edCaptionLook.appear;
  const spoken = caption.words.findLast((w) => now >= w.start - ED_EARLY) || caption.words[0];
  const shown = appear === "one" ? { words: [spoken] } : caption;
  let size = look.size * edCaptionLook.size * (appear === "one" ? 1.3 : 1);
  const text = shown.words.map((w) => w.word).join(" ");
  const widest = Math.max(...text.split(/\s+/).map((word) => edWidth(word, edFont(look.font, size))));
  if (widest > 900) size *= 900 / widest; // a very long word still has to fit
  const font = edFont(look.font, size);
  const space = edWidth(" ", font);
  const lines = edWrap(text, font, 860);

  pen.save();
  pen.font = font;
  pen.textAlign = "left";
  pen.textBaseline = "middle";
  let wordNumber = 0;
  lines.forEach((line, row) => {
    let x = (ED_WIDTH - edWidth(line, font)) / 2;
    const y = edCaptionLook.y * ED_HEIGHT + (row - (lines.length - 1) / 2) * size * 1.25;
    for (const word of line.split(" ")) {
      // One caption word can hold a space if you typed one, so count along by its pieces
      const said = edWordAt(shown, wordNumber++);
      const color = said === spoken ? edCaptionLook.spokenColor : edCaptionLook.color;
      // 0 means you haven't said this word yet, 1 means it has fully arrived
      const arrived = appear === "line" ? 1 : Math.min(Math.max((now - said.start + ED_EARLY) / 0.14, 0), 1);
      pen.globalAlpha = arrived; // it fades in
      edShadow(pen, 24, edIsDark(color) ? "rgba(255, 253, 249, 0.95)" : "rgba(0, 0, 0, 0.65)");
      pen.fillStyle = color;
      pen.fillText(word, x, y);
      x += edWidth(word, font) + space;
    }
  });
  pen.restore();
  return lines.length * size * 1.25;
}

// The caption word that the nth written word belongs to
function edWordAt(caption, n) {
  for (const w of caption.words) {
    n -= w.word.split(/\s+/).length;
    if (n < 0) return w;
  }
}

// editor.js calls this right after drawing the video frame.
// "time" is seconds into the whole video, "clip" is the clip playing now.
// time: how far into the whole video. now: how far into the clip's own file.
function edDrawText(time, clip, now = clip.video.currentTime) {
  const total = edTotal();
  for (const extra of edInLayers()) {
    const { start, end } = edTimes(extra, total);
    const showing = time >= start && (time < end || end >= total);
    // While you're editing something, always show it so you can see what you're doing
    const editing = extra === edPicked && !edPlaying;
    if (!showing && !editing) continue;
    if (!showing) edPen.globalAlpha = 0.45;
    if (extra.picture) edDrawPicture(edPen, extra); // see editor-pictures.js
    else edDrawTitle(edPen, extra);
    edPen.globalAlpha = 1;
    if (editing) {
      const { width, height } = extra.layout;
      const w = width * extra.size + 50;
      const h = height * extra.size + 50;
      edPen.save();
      edPen.translate(extra.x * ED_WIDTH, extra.y * ED_HEIGHT);
      edPen.rotate(((extra.tilt || 0) * Math.PI) / 180);
      edPen.strokeStyle = ED_PINK;
      edPen.lineWidth = 4;
      edPen.setLineDash([16, 12]);
      edPen.strokeRect(-w / 2, -h / 2, w, h);
      edPen.restore();
    }
  }
  if (edCaptionLook.show) {
    // A voiceover's captions count from the start of the recording, a clip's from the start of its file
    const spot = (c) => (c.voice ? c.voice.from + time - edTimes(c.voice, total).start : now);
    const caption = edCaptions.find((c) => (c.voice || c.clip === clip) && spot(c) >= c.start && spot(c) < c.end);
    edCaptionHeight = caption ? edDrawCaption(edPen, caption, spot(caption)) : 0;
    edMarkCaption(caption);
  }
}

// ---------- When titles and pictures show ----------

const edTotal = () => edClips.reduce((sum, clip) => sum + edLength(clip), 0);

// If you cut your video shorter, keep every title and picture inside it
function edTimes(extra, total) {
  const start = Math.min(extra.start, Math.max(0, total - 0.5));
  return { start, end: Math.min(Math.max(extra.end, start + 0.5), total) };
}

// Where is this moment on the strip, in pixels? And the other way around.
function edTimeToX(time) {
  let before = 0;
  const boxes = edStrip.querySelectorAll(".ed-clip");
  for (const [i, clip] of edClips.entries()) {
    const length = edLength(clip);
    if (time <= before + length || i === edClips.length - 1) {
      return boxes[i].offsetLeft + Math.min(1, (time - before) / length) * boxes[i].offsetWidth;
    }
    before += length;
  }
  return 0;
}
function edXToTime(x) {
  let before = 0;
  const boxes = edStrip.querySelectorAll(".ed-clip");
  for (const [i, clip] of edClips.entries()) {
    if (x <= boxes[i].offsetLeft + boxes[i].offsetWidth) {
      return before + Math.max(0, (x - boxes[i].offsetLeft) / boxes[i].offsetWidth) * edLength(clip);
    }
    before += edLength(clip);
  }
  return before;
}

// The bars under the strip: plum for titles, blue for pictures, green for voiceovers.
// Two bars at the same moment go on separate rows, so they don't cover each other.
const edLane = document.getElementById("ed-lane");
function edRenderLane() {
  const total = edTotal();
  edLane.hidden = !edExtras.length || !edClips.length;
  if (edLane.hidden) return edLane.replaceChildren();
  const rows = []; // when each row is free again
  edLane.replaceChildren(...[...edInLayers().reverse(), ...edVoices()].sort((a, b) => a.start - b.start).map((extra) => {
    const { start, end } = edTimes(extra, total);
    let row = rows.findIndex((free) => free <= start + 0.01);
    if (row === -1) row = rows.length;
    rows[row] = end;
    const bar = make("div", "ed-bar-item" + (extra.voice ? " voice" : extra.picture ? " picture" : "") + (extra === edPicked ? " selected" : ""));
    bar.append(make("span", "", extra.voice ? "Voiceover" : extra.picture ? "Picture" : Object.values(extra.words).join(" ")));
    bar.style.top = Math.min(row, 2) * 28 + "px"; // three rows at most, so your video doesn't shrink too much
    bar.style.left = edTimeToX(start) + "px";
    bar.style.width = edTimeToX(end) - edTimeToX(start) + "px";
    // Drag the middle to move it, or an end to change when it starts or stops
    for (const part of ["left", "right"]) bar.append(make("i", part));
    bar.addEventListener("pointerdown", (event) => edDragBar(event, extra, bar));
    return bar;
  }));
  edLane.style.height = Math.min(rows.length, 3) * 28 - 2 + "px";
}

function edDragBar(event, title, bar) {
  event.preventDefault();
  edPause();
  const part = event.target.className; // "left", "right", or something else for the middle
  const total = edTotal();
  const { start, end } = edTimes(title, total);
  const { from } = title; // only voiceovers have this
  const grabbedAt = edXToTime(event.clientX - edLane.getBoundingClientRect().left);
  let moved = false;
  bar.setPointerCapture(event.pointerId);
  const drag = (move) => {
    if (!moved && Math.abs(move.clientX - event.clientX) < 3) return; // just a click so far
    if (!moved) edRemember();
    moved = true;
    const shift = edXToTime(move.clientX - edLane.getBoundingClientRect().left) - grabbedAt;
    // A voiceover can't get longer than what you recorded
    const earliest = title.voice ? Math.max(0, start - from) : 0;
    const latest = title.voice ? Math.min(total, start + title.sound.duration - from) : total;
    if (part === "left") {
      title.start = Math.min(Math.max(earliest, start + shift), end - 0.5);
      if (title.voice) title.from = from + title.start - start; // skip that much of the recording
    } else if (part === "right") title.end = Math.max(Math.min(latest, end + shift), start + 0.5);
    else {
      const slide = Math.min(Math.max(shift, -start), total - end);
      title.start = start + slide;
      title.end = end + slide;
    }
    const now = edTimes(title, total);
    bar.style.left = edTimeToX(now.start) + "px";
    bar.style.width = edTimeToX(now.end) - edTimeToX(now.start) + "px";
    edDraw();
  };
  bar.addEventListener("pointermove", drag);
  bar.addEventListener("lostpointercapture", () => {
    bar.removeEventListener("pointermove", drag);
    if (title.voice) edBuildCaptions(); // its captions move with it
    edPick(title);
  }, { once: true });
}

// ---------- Titles: the panel ----------

const edTitlePanel = document.getElementById("ed-panel-titles");
const edStyleGrid = document.getElementById("ed-styles");
const edTitleForm = document.getElementById("ed-title-form");

const edNewTitle = (style) => ({ style, words: { ...ED_STYLES[style].fields }, x: 0.5, y: 0.25, size: 1, start: 0, end: 3 });

// Draw each style on its own little canvas, using the same code that draws on your video
function edRenderStyles() {
  edStyleGrid.replaceChildren(...Object.entries(ED_STYLES).map(([key, style]) => {
    const picture = document.createElement("canvas");
    picture.width = 480;
    picture.height = 270;
    const pen = picture.getContext("2d");
    pen.scale(480 / ED_WIDTH, 480 / ED_WIDTH);
    edDrawTitle(pen, { ...edNewTitle(key), y: 304 / ED_HEIGHT, size: 0.95 });
    const button = makeButton("", () => edAddTitle(key), "ed-style");
    button.append(picture, make("span", "", style.name));
    return button;
  }));
}

function edAddTitle(style) {
  if (!edClips.length) {
    document.getElementById("ed-title-message").textContent = "Add a clip first, so your title has something to sit on.";
    return;
  }
  document.getElementById("ed-title-message").textContent = "";
  edPause();
  edRemember();
  const title = edNewTitle(style);
  // Start at the white line and stay for 3 seconds
  title.start = Math.max(0, Math.min(edNow(), edTotal() - 1));
  title.end = title.start + 3;
  edExtras.push(title);
  edPick(title);
}

// Choose a title or picture to edit, or null when you're done
function edPick(extra) {
  edPicked = extra;
  if (extra) edShowPanel(edPanelFor(extra));
  edShowForms();
  edRenderLane();
  edDraw();
}

function edChange(change) {
  Object.assign(edPicked, change);
  edPicked.layout = null; // something changed, so work out the spots again
  edRenderLane();
  edDraw();
}

// Show the right boxes for whatever you picked
function edShowForms() {
  edShowPictureForm();
  edShowVoiceForm();
  const title = edPicked?.style ? edPicked : null;
  edStyleGrid.hidden = Boolean(title);
  edTitleForm.hidden = !title;
  if (!title) return;
  document.getElementById("ed-title-name").textContent = ED_STYLES[title.style].name;

  document.getElementById("ed-title-words").replaceChildren(...Object.keys(ED_STYLES[title.style].fields).map((field) => {
    const label = make("label", "ed-field", field);
    const input = document.createElement("input");
    input.value = title.words[field];
    input.maxLength = 120;
    let remembered = false; // one undo step for each time you type in a box, not one for every letter
    input.addEventListener("focus", () => { remembered = false; });
    input.addEventListener("input", () => {
      if (!remembered) edRemember();
      remembered = true;
      edChange({ words: { ...title.words, [field]: input.value } });
    });
    label.append(input);
    return label;
  }));

  // Your sticky notes from the Ideas page
  const ideas = pins.filter((pin) => pin.type === "note" && pin.text?.trim());
  const picker = document.getElementById("ed-title-idea");
  picker.parentElement.hidden = !ideas.length;
  picker.replaceChildren(new Option("Pick a sticky note...", ""), ...ideas.map((pin, i) => new Option(pin.text.trim().slice(0, 60), i)));
  picker.onchange = () => {
    if (picker.value === "") return;
    edRemember();
    edChange({ words: edSplitIdea(ideas[picker.value].text, Object.keys(title.words)) });
    edShowForms();
  };
  document.getElementById("ed-title-size").value = title.size;
}

// Share an idea out between a title's boxes: first at a comma or full stop, otherwise evenly
function edSplitIdea(idea, fields) {
  const words = idea.trim().split(/\s+/);
  const pieces = [];
  for (let left = fields.length; left > 0; left--) {
    if (left === 1) { pieces.push(words.splice(0).join(" ")); break; }
    const pause = words.findIndex((word, i) => /[,.:;?!]$/.test(word) && i < words.length - 1);
    pieces.push(words.splice(0, left === 2 && pause !== -1 ? pause + 1 : Math.ceil(words.length / left)).join(" "));
  }
  return Object.fromEntries(fields.map((field, i) => [field, pieces[i]]));
}

// The Titles and Pictures panels have the same controls at the bottom
for (const kind of ["title", "picture"]) {
  const control = (name) => document.getElementById("ed-" + kind + "-" + name);
  control("size").addEventListener("pointerdown", () => edRemember());
  control("size").addEventListener("input", (event) => edChange({ size: Number(event.target.value) }));
  control("short").addEventListener("click", () => {
    edRemember();
    edChange({ end: edPicked.start + 3 });
  });
  control("whole").addEventListener("click", () => {
    edRemember();
    edChange({ start: 0, end: Infinity });
  });
  control("done").addEventListener("click", () => edPick(null));
  control("delete").addEventListener("click", () => {
    edRemember();
    edExtras = edExtras.filter((extra) => extra !== edPicked);
    edPick(null);
  });
}

// ---------- Moving things by dragging them on the video ----------

const edVideoBox = document.getElementById("ed-canvas");
let edCaptionHeight = 0; // how tall the caption on screen is right now (0 means there isn't one)

edVideoBox.addEventListener("pointerdown", (event) => {
  if (!edClips.length) return;
  // Your screen shows the canvas smaller than it is, so scale the mouse position up to match
  const box = edVideoBox.getBoundingClientRect();
  const place = (e) => ({ x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height });
  const from = place(event);

  // Which title or picture is under the mouse? Check the top one first.
  const time = edNow();
  const total = edTotal();
  const title = edInLayers().reverse().find((t) => {
    const { start, end } = edTimes(t, total);
    if (!t.layout || ((time < start || time > end) && t !== edPicked)) return false;
    // Turn the mouse position by the tilt, so a tilted picture still has a neat box to grab
    const turn = (-(t.tilt || 0) * Math.PI) / 180;
    const right = (from.x - t.x) * ED_WIDTH;
    const down = (from.y - t.y) * ED_HEIGHT;
    return Math.abs(right * Math.cos(turn) - down * Math.sin(turn)) < (t.layout.width * t.size) / 2 + 25 &&
           Math.abs(right * Math.sin(turn) + down * Math.cos(turn)) < (t.layout.height * t.size) / 2 + 25;
  });
  const onCaption = !title && edCaptionHeight && Math.abs(from.y - edCaptionLook.y) * ED_HEIGHT < edCaptionHeight / 2 + 25;
  if (!title && !onCaption) {
    if (edPicked) edPick(null);
    return;
  }

  edPause();
  if (title) edPick(title);
  const startAt = title ? { x: title.x, y: title.y } : { y: edCaptionLook.y };
  let moved = false;
  edVideoBox.setPointerCapture(event.pointerId);
  const drag = (e) => {
    const to = place(e);
    if (!moved && Math.hypot(to.x - from.x, to.y - from.y) < 0.01) return;
    if (!moved && title) edRemember();
    moved = true;
    const y = Math.min(Math.max(startAt.y + to.y - from.y, 0.05), 0.95);
    if (title) {
      const x = Math.min(Math.max(startAt.x + to.x - from.x, 0.05), 0.95);
      title.x = Math.abs(x - 0.5) < 0.02 ? 0.5 : x; // snap to the middle when you're close
      title.y = y;
    } else {
      edCaptionLook.y = y;
    }
    edDraw();
  };
  edVideoBox.addEventListener("pointermove", drag);
  edVideoBox.addEventListener("lostpointercapture", () => {
    edVideoBox.removeEventListener("pointermove", drag);
    if (!title) edSaveCaptionLook();
  }, { once: true });
});

// ---------- Captions ----------
// We don't save captions as separate text. We build them from the words Whisper heard in each file.
// So when you trim, cut or rearrange clips, the captions always follow along.
// Voiceovers get captions the same way. While one is talking, its captions show instead of the clip's.

let edCaptions = []; // [{ clip or voice, start, end, words }]  times are seconds inside that file

function edBuildCaptions() {
  edCaptions = [];
  const total = edTotal();
  const talks = edVoices().filter((voice) => voice.words?.length).map((voice) => ({ voice, ...edTimes(voice, total) })).sort((a, b) => a.start - b.start);
  let open = null;
  // Make captions from the words between two moments. "whose" is { clip } or { voice }.
  const make = (words, from, until, whose, keep = () => true) => {
    open = null;
    const add = (w) => {
      const text = (open ? open.words.map((x) => x.word).join(" ") + " " : "") + w.word;
      const before = open?.words.at(-1);
      // Start a new caption after a sentence, after a pause, or when it's getting long
      if (!open || text.length > 26 || /[.?!]$/.test(before.word) || w.start - before.end > 0.5) {
        open = { ...whose, words: [], start: Math.max(from, w.start - 0.05) };
        edCaptions.push(open);
      }
      open.words.push(w);
      open.end = Math.min(until, w.end + 0.4); // stay up a moment after the last word...
    };
    const middle = (w) => (w.start + w.end) / 2;
    (words || []).filter((w) => middle(w) >= from && middle(w) < until && keep(middle(w))).forEach(add);
  };
  let before = 0;
  for (const clip of edClips) {
    const startsAt = before - clip.start;
    const quiet = (moment) => !talks.some((talk) => startsAt + moment >= talk.start && startsAt + moment < talk.end);
    if (clip.volume > 0) make(clip.source.words, clip.start, clip.end, { clip }, quiet); // no captions for words nobody can hear
    before += edLength(clip);
  }
  talks.forEach(({ voice, start, end }) => { if (voice.volume > 0) make(voice.words, voice.from, voice.from + end - start, { voice }); });
  edCaptions.forEach((caption, i) => { // ...but not once the next caption starts
    const next = edCaptions[i + 1];
    if (next && next.clip === caption.clip && next.voice === caption.voice) caption.end = Math.min(caption.end, next.start);
  });
  edRenderCaptionList();
}

const edCaptionList = document.getElementById("ed-cap-list");
let edListShows = ""; // what the list shows now, so we only rebuild it when something really changed

function edRenderCaptionList() {
  let before = 0;
  const starts = new Map(edClips.map((clip) => { const at = before; before += edLength(clip); return [clip, at]; }));
  const total = edTotal();
  const startOf = (c) => (c.voice ? edTimes(c.voice, total).start - c.voice.from : starts.get(c.clip) - c.clip.start) + c.start;
  edCaptions.sort((a, b) => startOf(a) - startOf(b));
  const rows = edCaptions.map((c) => ({ caption: c, at: startOf(c), text: c.words.map((w) => w.word).join(" ") }));
  const shows = JSON.stringify(rows.map((row) => [row.at, row.text]));
  if (shows === edListShows) return edCaptionList.querySelectorAll("input").forEach((input, i) => { input.caption = edCaptions[i]; });
  edListShows = shows;
  const typingIn = [...edCaptionList.querySelectorAll("input")].indexOf(document.activeElement);
  edCaptionList.replaceChildren(...rows.map((row) => {
    const line = make("label", "ed-cap-line");
    const input = document.createElement("input");
    input.value = row.text;
    input.caption = row.caption;
    input.addEventListener("focus", () => {
      edPause();
      edGoToTime(row.at + 0.06);
    });
    // The short wait lets the box you clicked next get picked first
    input.addEventListener("change", () => setTimeout(() => edFixCaption(input.caption, input.value)));
    input.addEventListener("keydown", (event) => { if (event.key === "Enter") input.blur(); });
    line.append(make("span", "", edFormat(row.at)), input);
    return line;
  }));
  // Rebuilding the list would kick you out of the box you're in, so put you back
  if (typingIn !== -1) edCaptionList.querySelectorAll("input")[typingIn]?.focus();
}

// Show which line in the list is on screen
function edMarkCaption(caption) {
  const now = edCaptions.indexOf(caption);
  [...edCaptionList.children].forEach((line, i) => line.classList.toggle("now", i === now));
}

// You typed a correction. Give the new words the times of the old ones.
function edFixCaption(caption, text) {
  const old = caption.words;
  const typed = text.trim().split(/\s+/).filter(Boolean);
  const start = old[0].start;
  const length = old.at(-1).end - start;
  const letters = typed.join("").length;
  let done = 0;
  const fixed = typed.map((word, i) => {
    if (typed.length === old.length) return { ...old[i], word }; // same number of words: keep each word's time
    const from = start + (done / letters) * length;              // otherwise longer words get more time
    done += word.length;
    return { word, start: from, end: start + (done / letters) * length };
  });
  const source = caption.voice || caption.clip.source;
  edRemember();
  const at = source.words.indexOf(old[0]);
  source.words = [...source.words.slice(0, at), ...fixed, ...source.words.slice(at + old.length)];
  edBuildCaptions();
  edDraw();
}

async function edWriteCaptions() {
  const say = (text) => { document.getElementById("ed-cap-message").textContent = text; };
  edPause();
  edListening = true;
  edShowCutInfo();
  try {
    const voices = edVoices().map((voice) => ({ voice, file: voice.file, words: voice.words }));
    // No need to listen to clips you've turned all the way down
    const sources = [...new Set(edClips.filter((clip) => clip.volume > 0).map((clip) => clip.source)), ...voices];
    for (const [i, source] of sources.entries()) {
      await edListen(source, (done) => say("Listening to what you say... " + Math.round(((i + done) / sources.length) * 100) + "%"));
    }
    voices.forEach(({ voice, words }) => { voice.words = words; });
    edCaptionLook.show = true;
    edShowCaptionLook();
    edBuildCaptions();
    say(edCaptions.length ? "Click a line to fix a word. Drag the captions on your video to move them." : "I couldn't hear anyone talking.");
  } catch (error) {
    say(edExplain(error));
  } finally {
    edListening = false;
    edShowCutInfo();
    edDraw();
  }
}
document.getElementById("ed-cap-write").addEventListener("click", edWriteCaptions);

// The font, size and on/off buttons
function edSaveCaptionLook() {
  localStorage.setItem("captionLook", JSON.stringify(edCaptionLook));
}
function edShowCaptionLook() {
  document.querySelectorAll("#ed-cap-fonts button").forEach((b) => b.classList.toggle("active", b.dataset.font === edCaptionLook.font));
  document.querySelectorAll("#ed-cap-size button").forEach((b) => b.classList.toggle("active", Number(b.dataset.size) === edCaptionLook.size));
  document.querySelectorAll("#ed-cap-appear button").forEach((b) => b.classList.toggle("active", b.dataset.appear === edCaptionLook.appear));
  document.querySelectorAll(".ed-colors").forEach((row) => {
    const color = edCaptionLook[row.dataset.look];
    let found = false;
    row.querySelectorAll("button").forEach((b) => {
      const same = b.dataset.color.toLowerCase() === color.toLowerCase();
      found ||= same;
      b.classList.toggle("active", same);
      b.setAttribute("aria-pressed", same);
    });
    row.querySelector("input").value = color;
    row.querySelector("label").classList.toggle("active", !found); // your own colour
  });
  document.getElementById("ed-cap-show").checked = edCaptionLook.show;
}
function edChangeCaptionLook(change) {
  Object.assign(edCaptionLook, change);
  edSaveCaptionLook();
  edShowCaptionLook();
  edDraw();
}
document.getElementById("ed-cap-fonts").append(...Object.entries(ED_CAPTION_FONTS).map(([key, look]) => {
  const button = makeButton(look.name, () => edChangeCaptionLook({ font: key }));
  button.dataset.font = key;
  button.style.font = edFont(look.font, 19);
  return button;
}));
document.querySelectorAll("#ed-cap-size button").forEach((button) =>
  button.addEventListener("click", () => edChangeCaptionLook({ size: Number(button.dataset.size) })));
document.querySelectorAll("#ed-cap-appear button").forEach((button) =>
  button.addEventListener("click", () => edChangeCaptionLook({ appear: button.dataset.appear })));

// Two rows of colours: one for your words, one for the word you're saying
const ED_COLORS = { White: "#FFFFFF", Cream: "#FBE9C6", Pink: ED_PINK, Rose: "#E58FA6", Butter: "#F7E08B", Sage: "#BFD3A4", "Powder blue": "#AFCBE3", Plum: "#6E4555" };
document.querySelectorAll(".ed-colors").forEach((row) => {
  const pick = (color) => {
    const same = edCaptionLook.color === edCaptionLook.spokenColor;
    // If all your words are one colour, changing it keeps them all the same
    edChangeCaptionLook(row.dataset.look === "color" && same ? { color, spokenColor: color } : { [row.dataset.look]: color });
  };
  row.prepend(...Object.entries(ED_COLORS).map(([name, color]) => {
    const button = makeButton("", () => pick(color));
    button.dataset.color = color;
    button.title = name;
    button.setAttribute("aria-label", name);
    button.style.background = color;
    return button;
  }));
  row.querySelector("input").addEventListener("input", (event) => pick(event.target.value));
});
document.getElementById("ed-cap-show").addEventListener("change", (event) => edChangeCaptionLook({ show: event.target.checked }));
edShowCaptionLook();

// ---------- Fonts ----------
// A canvas doesn't wait for fonts, it just uses a plain one. So load them all, then draw again.
function edFontsReady() {
  edExtras.forEach((title) => { title.layout = null; });
  edRenderStyles();
  edDraw();
}
const edAllFonts = new Set(Object.values(ED_CAPTION_FONTS).map((look) => look.font));
Object.values(ED_STYLES).forEach(({ blocks = [], pairs, sides }) => {
  blocks.forEach((block) => edAllFonts.add(block[1]));
  if (pairs) edAllFonts.add(pairs.font).add(pairs.pinkFont);
  if (sides) edAllFonts.add(sides.font).add(sides.middleFont);
});
window.addEventListener("load", () => {
  Promise.allSettled([...edAllFonts].map((font) => document.fonts.load(edFont(font, 40)))).then(edFontsReady);
});
