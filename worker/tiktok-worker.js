// =====================================================================
// Nav's Studio · TikTok helper server (runs on Cloudflare Workers)
// =====================================================================
// Why does this exist?
// Your website (GitHub Pages) is public: anyone can read its code.
// TikTok needs a SECRET (the "client secret") to hand out login tokens,
// so the secret can't live in app.js. It lives here instead, on a tiny
// server that only you control. The website asks this server, and this
// server asks TikTok.
//
// IMPORTANT: there are no secrets written in this file. Cloudflare keeps
// them for us in "env" (set in the Cloudflare dashboard, Settings >
// Variables and Secrets):
//   env.TIKTOK_CLIENT_KEY      your app's client key
//   env.TIKTOK_CLIENT_SECRET   your app's client secret (type: Secret)
// =====================================================================

// Only your website is allowed to talk to this server
const ALLOWED_ORIGIN = "https://naveiniv.github.io";
// Must be exactly the same Redirect URL you typed into TikTok's Login Kit settings
const REDIRECT_URI = "https://naveiniv.github.io/navs-studio/";

// "CORS" headers: the browser's permission slip. Without them, the
// browser blocks your site from reading this server's answers.
const CORS = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// Send an answer back as JSON (data the website can read)
function reply(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

// Ask TikTok for tokens. Used for both the first login and for refreshing.
async function getTokens(env, extra) {
  const form = new URLSearchParams({
    client_key: env.TIKTOK_CLIENT_KEY,
    client_secret: env.TIKTOK_CLIENT_SECRET, // the secret only ever travels from here to TikTok
    ...extra,
  });
  const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
  });
  return response.json();
}

// Ask TikTok for your stats using your access token (your "visitor pass")
async function getStats(accessToken) {
  const auth = { Authorization: "Bearer " + accessToken };

  // 1) Profile numbers: followers, likes, video count
  const userFields = "display_name,avatar_url,follower_count,following_count,likes_count,video_count";
  const user = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=" + userFields, { headers: auth }).then((r) => r.json());

  // 2) Your latest videos with their views (up to 20)
  const videoFields = "id,title,video_description,view_count,like_count,comment_count,share_count,cover_image_url,embed_link,share_url,create_time";
  const videos = await fetch("https://open.tiktokapis.com/v2/video/list/?fields=" + videoFields, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ max_count: 20 }),
  }).then((r) => r.json());

  return { user: user.data && user.data.user, videos: (videos.data && videos.data.videos) || [], error: user.error };
}

// ---------------------------------------------------------------------
// Reading the text on a video's cover with AI
// ---------------------------------------------------------------------
// Cloudflare has free AI models ("Workers AI"). This one can look at a
// picture and describe it. Turn it on in the Cloudflare dashboard:
// Settings > Bindings > Add > Workers AI, variable name: AI
const VISION_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";
const THEMES = ["Parents & family", "Hot takes", "Uni life", "Day in my life", "Other"];
// If the AI can't tell, it says "Unknown" and the app leaves that video out of the averages

// The AI's answer can come back two ways: as text like '{"text": "hi"}',
// or already turned into a real object/list (when the answer is perfect JSON).
// This handles both, and gives back the object/list, or null if it can't find one.
function readAnswer(answer, opening, closing) {
  if (answer && typeof answer === "object") return answer; // already an object or list
  const text = String(answer || "");
  const start = text.indexOf(opening);
  const end = text.lastIndexOf(closing);
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch (error) {
    return null;
  }
}

// Turn a picture's raw bytes into text ("base64"), so we can hand it to the AI
function toBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

async function readCover(env, imageUrl, caption) {
  const picture = await fetch(imageUrl);
  if (!picture.ok) return { error: "Couldn't download the cover" };
  const bytes = new Uint8Array(await picture.arrayBuffer());
  const image = "data:image/jpeg;base64," + toBase64(bytes);

  const messages = [
    { role: "system", content: "You read TikTok video covers. Answer with JSON only." },
    { role: "user", content:
        "This is the cover of a TikTok video. 1) Copy the main on-screen text exactly (empty string if there is none). " +
        "2) Pick the theme that fits best from this list: " + THEMES.join(", ") + ". " +
        "Use the on-screen text, what you see in the picture, and the caption: " + JSON.stringify(caption || "") + ". " +
        'If you really can\'t tell, use "Unknown". ' +
        'Answer only like this: {"text": "...", "theme": "..."}' },
  ];
  const ask = () => env.AI.run(VISION_MODEL, { messages, image, max_tokens: 120 });

  let result;
  try {
    result = await ask();
  } catch (error) {
    // The very first time, Meta (who made the model) asks us to agree to their license
    if (!String(error).toLowerCase().includes("agree")) throw error;
    await env.AI.run(VISION_MODEL, { prompt: "agree" });
    result = await ask();
  }

  // The AI answers in words; find the {...} part and read it
  const found = readAnswer(result.response, "{", "}");
  if (!found || Array.isArray(found)) return { error: "The AI's answer wasn't readable: " + JSON.stringify(result.response).slice(0, 120) };
  return { text: String(found.text || "").trim(), theme: THEMES.includes(found.theme) ? found.theme : "Unknown" };
}

// ---------------------------------------------------------------------
// New video ideas in your style
// ---------------------------------------------------------------------
// This uses a text-only AI model (it writes words, it doesn't look at pictures).
const IDEA_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

async function writeIdeas(env, theme, examples) {
  const messages = [
    { role: "system", content:
        "You write TikTok hooks for a university student creator in Ontario. Their style: one punchy sentence of " +
        "on-screen text, a perspective-based hot take, said to camera with their face in frame. Short, casual, confident, " +
        "a little funny, never mean. Answer with JSON only." },
    { role: "user", content:
        "Their best theme right now is: " + theme + ". These hooks did well for them: " + JSON.stringify(examples) + ". " +
        "Write 5 NEW hooks for that theme in the same style. Don't copy the examples. Each one under 15 words. " +
        'Answer only like this: ["hook 1", "hook 2", "hook 3", "hook 4", "hook 5"]' },
  ];
  const result = await env.AI.run(IDEA_MODEL, { messages, max_tokens: 400 });
  // The AI answers in words; find the [...] list and read it
  let found = readAnswer(result.response, "[", "]");
  if (found && !Array.isArray(found)) found = found.ideas || found.hooks || Object.values(found)[0]; // e.g. {"ideas": [...]}
  if (!Array.isArray(found) || found.length === 0) return { error: "The AI's answer wasn't readable: " + JSON.stringify(result.response).slice(0, 120) };
  return { ideas: found.map(String).slice(0, 5) };
}

// ---------------------------------------------------------------------
// Ideas from the Substacks you read
// ---------------------------------------------------------------------
// Every Substack has a public "RSS feed" at /feed: a plain list of its newest posts.
// For safety, this server ONLY opens https addresses that end in /feed, so nobody
// can use it to open any other website.
function isFeedAddress(address) {
  try {
    const url = new URL(address);
    return url.protocol === "https:" && url.pathname === "/feed" && !url.search;
  } catch (error) {
    return false;
  }
}

// RSS is written in XML (tags like <title>...</title>). Grab the text inside one tag.
function tagText(xml, tag) {
  const match = xml.match(new RegExp("<" + tag + "[^>]*>([\\s\\S]*?)</" + tag + ">"));
  if (!match) return "";
  return match[1]
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1") // CDATA = "this part is raw text"
    .replace(/<[^>]+>/g, " ")                        // remove HTML tags
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

// Find a picture's web address: the post's main image ("enclosure"),
// or else the first picture inside the post. Only https pictures.
function pictureOf(xml) {
  const enclosure = xml.match(/<enclosure[^>]*url="([^"]+)"[^>]*>/);
  const inPost = xml.match(/<img[^>]*src="([^"]+)"/);
  const url = (enclosure && enclosure[1]) || (inPost && inPost[1]) || "";
  return url.startsWith("https://") ? url.replace(/&amp;/g, "&") : "";
}

// Download one feed and return its 3 newest posts
async function readFeed(address) {
  const response = await fetch(address, { headers: { "User-Agent": "NavsStudio/1.0 (personal RSS reader)" } });
  if (!response.ok) throw new Error("Substack answered " + response.status + " " + response.statusText);
  const xml = await response.text();
  const top = xml.split("<item")[0];          // the part before the posts: the newsletter's own info
  const source = tagText(top, "title");
  const logo = (top.match(/<image>[\s\S]*?<url>([^<]+)<\/url>/) || [])[1] || ""; // the newsletter's picture
  const items = xml.split("<item").slice(1, 4);
  if (items.length === 0) throw new Error("No posts found in this feed");
  return items.map((item) => ({
    source,
    title: tagText(item, "title"),
    link: tagText(item, "link"),
    summary: tagText(item, "description").slice(0, 400),
    picture: pictureOf(item),
    logo: logo.startsWith("https://") ? logo : "",
  }));
}

async function substackIdeas(env, feeds) {
  const posts = [];
  const errors = [];
  for (const address of feeds.slice(0, 5)) {   // at most 5 Substacks at a time
    if (!isFeedAddress(address)) {
      errors.push({ feed: address, error: "Not a feed address (it must start with https:// and end in /feed)" });
      continue;
    }
    try {
      posts.push(...(await readFeed(address)));
    } catch (error) {
      errors.push({ feed: address, error: String(error.message || error) });
    }
  }
  if (posts.length === 0) return { ideas: [], errors };

  const messages = [
    { role: "system", content:
        "You turn newsletter posts into TikTok hooks for a university student creator in Ontario. Their style: one punchy " +
        "sentence of on-screen text, a perspective-based hot take, said to camera. The hook must be the CREATOR'S OWN " +
        "opinion inspired by the post's topic. Never copy the writer's sentences. Each hook under 15 words. Answer with JSON only." },
    { role: "user", content:
        "Write exactly one hook for each of these posts, in the same order: " + JSON.stringify(posts.map((p) => p.title + ": " + p.summary)) + ". " +
        'Answer only like this: ["hook for post 1", "hook for post 2", ...]' },
  ];
  const result = await env.AI.run(IDEA_MODEL, { messages, max_tokens: 600 });
  let hooks = readAnswer(result.response, "[", "]");
  if (hooks && !Array.isArray(hooks)) hooks = hooks.hooks || hooks.ideas || Object.values(hooks)[0];
  if (!Array.isArray(hooks)) return { ideas: [], errors: errors.concat({ feed: "AI", error: "The AI's answer wasn't readable" }) };
  const ideas = posts.map((post, i) => ({ idea: String(hooks[i] || ""), title: post.title, link: post.link, source: post.source, picture: post.picture, logo: post.logo }))
                     .filter((idea) => idea.idea);
  return { ideas, errors };
}

// ---------------------------------------------------------------------
// Ideas from ONE Substack article you paste in
// ---------------------------------------------------------------------
// We only accept Substack article links (they look like https://name.substack.com/p/some-title,
// or a share link like https://open.substack.com/pub/name/p/some-title), and we only ever
// open two addresses on that site: its post data (/api/v1/posts/...) and its feed (/feed).
function articleAddress(link) {
  let url;
  try {
    url = new URL(link);
  } catch (error) {
    return null;
  }
  if (url.protocol !== "https:") return null;
  let host = url.hostname;
  let path = url.pathname;
  const share = path.match(/^\/pub\/([\w-]+)(\/p\/[\w-]+)\/?$/);    // open.substack.com/pub/name/p/title
  if (host === "open.substack.com" && share) {
    host = share[1] + ".substack.com";
    path = share[2];
  }
  const slug = (path.match(/^\/p\/([\w-]+)\/?$/) || [])[1];
  if (!slug) return null;
  return { host, slug, link: "https://" + host + "/p/" + slug };
}

async function readArticle(article) {
  // First try Substack's post data (works for older posts too)
  const response = await fetch("https://" + article.host + "/api/v1/posts/" + article.slug, {
    headers: { "User-Agent": "NavsStudio/1.0 (personal reader)", Accept: "application/json" },
  });
  if (response.ok) {
    const post = await response.json().catch(() => null);
    if (post && post.title) {
      const body = tagText("<b>" + (post.body_html || post.truncated_body_text || "") + "</b>", "b");
      return {
        title: post.title,
        summary: [post.subtitle || post.description || "", body].join(" ").slice(0, 1500),
        picture: String(post.cover_image || "").startsWith("https://") ? post.cover_image : "",
        source: (post.publishedBylines && post.publishedBylines[0] && post.publishedBylines[0].name) || article.host.split(".")[0],
      };
    }
  }
  // Otherwise look for it in the feed (only has the newest posts)
  const posts = await readFeed("https://" + article.host + "/feed");
  const found = posts.find((p) => p.link.includes("/p/" + article.slug));
  if (!found) throw new Error("Substack answered " + response.status + " and the post isn't in the feed");
  return found;
}

async function articleIdeas(env, link) {
  const article = articleAddress(link);
  if (!article) return { error: "That isn't a Substack article link. It should look like https://name.substack.com/p/title" };
  let post;
  try {
    post = await readArticle(article);
  } catch (error) {
    return { error: "Couldn't read the article: " + String(error.message || error) };
  }
  const messages = [
    { role: "system", content:
        "You turn newsletter posts into TikTok hooks for a university student creator in Ontario. Their style: one punchy " +
        "sentence of on-screen text, a perspective-based hot take, said to camera. Each hook is the CREATOR'S OWN opinion " +
        "inspired by the post's topic. Never copy the writer's sentences. Each hook under 15 words. Answer with JSON only." },
    { role: "user", content:
        "Write 3 different hooks (3 different angles) inspired by this post: " + JSON.stringify(post.title + ": " + post.summary) + ". " +
        'Answer only like this: ["hook 1", "hook 2", "hook 3"]' },
  ];
  const result = await env.AI.run(IDEA_MODEL, { messages, max_tokens: 300 });
  let hooks = readAnswer(result.response, "[", "]");
  if (hooks && !Array.isArray(hooks)) hooks = hooks.hooks || hooks.ideas || Object.values(hooks)[0];
  if (!Array.isArray(hooks) || hooks.length === 0) return { error: "The AI's answer wasn't readable" };
  return {
    ideas: hooks.slice(0, 3).map((hook) => ({
      idea: String(hook), title: post.title, link: article.link, source: post.source, picture: post.picture, logo: post.logo || "",
    })),
  };
}

// ---------------------------------------------------------------------
// Growth coach: answers questions using ONLY your real numbers
// ---------------------------------------------------------------------
// The website does all the maths (averages, rankings) and sends the results here as "facts".
// AI models are bad at maths, so the AI only explains numbers it's given, it never calculates.
async function coachAnswer(env, question, facts, history) {
  const messages = [
    { role: "system", content:
        "You are a friendly, direct growth coach for a university student TikTok creator in Ontario. " +
        "Answer ONLY from the FACTS below, which were calculated from their real TikTok data. Rules: " +
        "1) Never invent numbers, reasons, or data that aren't in the facts. " +
        "2) Don't do new maths; use the numbers as given. " +
        "3) If the facts can't answer the question (for example watch time, saves, or audience details, which the app doesn't have), say so plainly and suggest what they could check in TikTok itself. " +
        "4) When a group has few videos, say the result is only a hint. " +
        "5) Keep it under 120 words, casual, and end with one concrete next step. Address them as \"you\". " +
        "FACTS: " + JSON.stringify(facts) },
  ];
  // The last few messages, so follow-up questions make sense
  (Array.isArray(history) ? history.slice(-6) : []).forEach((m) => {
    if ((m.role === "user" || m.role === "assistant") && typeof m.text === "string") messages.push({ role: m.role, content: m.text.slice(0, 1000) });
  });
  messages.push({ role: "user", content: String(question).slice(0, 500) });
  const result = await env.AI.run(IDEA_MODEL, { messages, max_tokens: 350 });
  const answer = typeof result.response === "string" ? result.response : JSON.stringify(result.response);
  return { answer: answer.trim() };
}

// ---------------------------------------------------------------------
// Video editor: write down what you say, then pick the best order
// ---------------------------------------------------------------------
// "Whisper" is an AI model that turns speech into words, with the time of each word.
const LISTEN_MODEL = "@cf/openai/whisper-large-v3-turbo";

// "audio" is a short piece of sound (under 30 seconds) written as base64 text.
// vad_filter skips the parts without a voice, so the AI doesn't make up words for silence.
async function writeDown(env, audio) {
  const result = await env.AI.run(LISTEN_MODEL, { audio, language: "en", vad_filter: true });
  const words = (result.segments || []).flatMap((segment) => segment.words || []);
  return { words: words.map((w) => ({ word: String(w.word).trim(), start: Number(w.start), end: Number(w.end) })) };
}

// "lines" is a list like [{ line: 1, seconds: 2.4, text: "Okay so hear me out." }, ...]
// The AI only answers with line NUMBERS. It can move or drop your sentences, but never change your words.
async function arrangeLines(env, lines) {
  const messages = [
    { role: "system", content:
        "You are a video editor for a TikTok creator who makes short, perspective-based hot takes said to camera. " +
        "You get the numbered lines they said, in the order they filmed them. Put them in the order that makes the best video. Rules: " +
        "1) Open with the strongest hook: the line that would make a stranger stop scrolling. " +
        "2) After that, the lines must make sense one after another when heard out loud. Keep a line that depends on the one before it " +
        "(starting with things like \"and\", \"because\", \"that's why\") right after the line it belongs to. " +
        "3) If they said the same thing more than once, keep only the clearest, most complete take and drop the others. " +
        "4) Drop false starts and notes to self, like \"wait, let me start again\". Never drop anything else. " +
        "5) If the original order is already the best, keep it. " +
        "6) Every line number must appear exactly once, either in order or in dropped. Answer with JSON only." },
    { role: "user", content:
        "The lines: " + JSON.stringify(lines) + ". Answer only like this: " +
        '{"order": [3, 1, 2], "dropped": [{"line": 4, "reason": "same as line 2"}], "why": "one short sentence, talking to the creator as you"}' },
  ];
  const result = await env.AI.run(IDEA_MODEL, { messages, max_tokens: 1200 });
  const found = readAnswer(result.response, "{", "}");
  if (!found || !Array.isArray(found.order) || !found.order.length) {
    return { error: "The AI's answer wasn't readable: " + JSON.stringify(result.response).slice(0, 120) };
  }
  return {
    order: found.order.map(Number),
    dropped: (Array.isArray(found.dropped) ? found.dropped : []).map((d) => ({ line: Number(d?.line ?? d), reason: String(d?.reason || "") })),
    why: String(found.why || ""),
  };
}

// ---------------------------------------------------------------------
// Sending a finished video to TikTok as a draft
// ---------------------------------------------------------------------
// It goes in three steps:
//   1. startDraft: tell TikTok how big the video is. It answers with an address to send it to.
//   2. sendPart:   pass the video along, one part at a time.
//   3. draftStatus: ask if TikTok has finished putting it in your inbox.
// Nothing gets posted from here. You finish and post it in the TikTok app.
const PART_SIZE = 10000000; // 10 MB. TikTok wants parts between 5 and 64 MB.

async function askTikTok(address, accessToken, data) {
  const response = await fetch("https://open.tiktokapis.com" + address, {
    method: "POST",
    headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify(data),
  });
  const answer = await response.json();
  // TikTok always sends an "error" part, even when all is well. Then its code is "ok".
  if (answer.error && answer.error.code !== "ok") return { error: answer.error.code, message: answer.error.message };
  return answer.data;
}

async function startDraft(accessToken, size) {
  // Whatever is left over goes into the last part, so we round down
  const parts = Math.max(1, Math.floor(size / PART_SIZE));
  const partSize = parts === 1 ? size : PART_SIZE;
  const answer = await askTikTok("/v2/post/publish/inbox/video/init/", accessToken, {
    source_info: { source: "FILE_UPLOAD", video_size: size, chunk_size: partSize, total_chunk_count: parts },
  });
  return { ...answer, parts, part_size: partSize };
}

async function sendPart(request, params) {
  const address = new URL(params.get("to"));
  // Only ever pass videos on to TikTok, never to some other website
  if (address.protocol !== "https:" || !address.hostname.endsWith(".tiktokapis.com")) return reply({ error: "That isn't a TikTok address" }, 400);
  const part = await request.arrayBuffer();
  const first = Number(params.get("first"));
  const response = await fetch(address, {
    method: "PUT",
    headers: {
      "Content-Type": request.headers.get("Content-Type"),
      "Content-Range": `bytes ${first}-${first + part.byteLength - 1}/${Number(params.get("size"))}`, // which piece of the video this is
    },
    body: part,
  });
  if (!response.ok) return reply({ error: "upload", message: "TikTok answered " + response.status }, 502);
  return reply({ ok: true });
}

export default {
  // Cloudflare runs this function every time someone visits the server's address
  async fetch(request, env) {
    // The browser first sends a quick "OPTIONS" check to ask permission. Say yes.
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (request.method !== "POST") return reply({ error: "Use POST" }, 405);

    const { pathname: path, searchParams } = new URL(request.url); // e.g. "/token"

    // Video editor: one part of a video. This one is a piece of video instead of JSON, so it goes first.
    if (path === "/draft-part") {
      try {
        return await sendPart(request, searchParams);
      } catch (error) {
        return reply({ error: "upload", message: String(error).slice(0, 200) }, 500);
      }
    }

    const body = await request.json().catch(() => ({}));

    // Step 1 of logging in: build the address of TikTok's login page.
    // "state" is a random word your site makes up; TikTok sends it back so we know the login is really ours.
    if (path === "/login-url") {
      const params = new URLSearchParams({
        client_key: env.TIKTOK_CLIENT_KEY,
        response_type: "code",
        // "video.upload" lets us send drafts. We only ask for it when you use Send to TikTok.
        scope: "user.info.basic,user.info.stats,video.list" + (body.drafts ? ",video.upload" : ""),
        redirect_uri: REDIRECT_URI,
        state: body.state,
      });
      return reply({ url: "https://www.tiktok.com/v2/auth/authorize/?" + params });
    }

    // After you log in on TikTok, your site sends the one-time code here.
    // We swap it for tokens.
    if (path === "/token") {
      return reply(await getTokens(env, { code: body.code, grant_type: "authorization_code", redirect_uri: REDIRECT_URI }));
    }

    // Access tokens only last 24 hours. This gets a fresh one without logging in again.
    if (path === "/refresh") {
      return reply(await getTokens(env, { refresh_token: body.refresh_token, grant_type: "refresh_token" }));
    }

    // Fetch your follower count and video stats
    if (path === "/stats") {
      return reply(await getStats(body.access_token));
    }

    // Video editor: start sending a draft, and check on it afterwards
    if (path === "/draft-start") {
      if (!Number.isInteger(body.size) || body.size < 1) return reply({ error: "Send the size of the video" }, 400);
      return reply(await startDraft(body.access_token, body.size));
    }
    if (path === "/draft-status") {
      return reply(await askTikTok("/v2/post/publish/status/fetch/", body.access_token, { publish_id: body.publish_id }));
    }

    // Read the on-screen text of one video cover
    if (path === "/read") {
      if (!env.AI) return reply({ error: "no-ai" }, 500);
      try {
        return reply(await readCover(env, body.image_url, body.caption));
      } catch (error) {
        return reply({ error: "AI error: " + String(error).slice(0, 200) }, 500);
      }
    }

    // Video editor: turn a short piece of sound into words
    if (path === "/transcribe") {
      if (!env.AI) return reply({ error: "no-ai" }, 500);
      if (typeof body.audio !== "string" || !body.audio || body.audio.length > 2000000) return reply({ error: "Send up to 30 seconds of sound" }, 400);
      try {
        return reply(await writeDown(env, body.audio));
      } catch (error) {
        return reply({ error: "AI error: " + String(error).slice(0, 200) }, 500);
      }
    }

    // Video editor: pick the best order for the lines you said
    if (path === "/arrange") {
      if (!env.AI) return reply({ error: "no-ai" }, 500);
      if (!Array.isArray(body.lines) || body.lines.length < 2 || body.lines.length > 80) return reply({ error: "Send between 2 and 80 lines" }, 400);
      try {
        const lines = body.lines.map((l) => ({ line: Number(l.line), seconds: Number(l.seconds), text: String(l.text).slice(0, 400) }));
        return reply(await arrangeLines(env, lines));
      } catch (error) {
        return reply({ error: "AI error: " + String(error).slice(0, 200) }, 500);
      }
    }

    // Write 5 new hook ideas for your best theme
    // Turn the newest posts from your Substacks into hook ideas
    // Growth coach
    if (path === "/coach") {
      if (!env.AI) return reply({ error: "no-ai" }, 500);
      if (!body.question) return reply({ error: "No question" }, 400);
      try {
        return reply(await coachAnswer(env, body.question, body.facts || {}, body.history));
      } catch (error) {
        return reply({ error: "AI error: " + String(error).slice(0, 200) }, 500);
      }
    }

    // Ideas from one article link
    if (path === "/article") {
      if (!env.AI) return reply({ error: "no-ai" }, 500);
      try {
        return reply(await articleIdeas(env, String(body.link || "")));
      } catch (error) {
        return reply({ error: "AI error: " + String(error).slice(0, 200) }, 500);
      }
    }

    if (path === "/substack") {
      if (!env.AI) return reply({ error: "no-ai" }, 500);
      try {
        return reply(await substackIdeas(env, Array.isArray(body.feeds) ? body.feeds : []));
      } catch (error) {
        return reply({ error: "AI error: " + String(error).slice(0, 200) }, 500);
      }
    }

    if (path === "/ideas") {
      if (!env.AI) return reply({ error: "no-ai" }, 500);
      try {
        return reply(await writeIdeas(env, body.theme, body.examples || []));
      } catch (error) {
        return reply({ error: "AI error: " + String(error).slice(0, 200) }, 500);
      }
    }

    return reply({ error: "Not found" }, 404);
  },
};
