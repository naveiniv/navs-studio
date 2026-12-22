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
  const videoFields = "id,title,video_description,view_count,like_count,cover_image_url,embed_link,share_url,create_time";
  const videos = await fetch("https://open.tiktokapis.com/v2/video/list/?fields=" + videoFields, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ max_count: 20 }),
  }).then((r) => r.json());

  return { user: user.data && user.data.user, videos: (videos.data && videos.data.videos) || [], error: user.error };
}

export default {
  // Cloudflare runs this function every time someone visits the server's address
  async fetch(request, env) {
    // The browser first sends a quick "OPTIONS" check to ask permission. Say yes.
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (request.method !== "POST") return reply({ error: "Use POST" }, 405);

    const path = new URL(request.url).pathname; // e.g. "/token"
    const body = await request.json().catch(() => ({}));

    // Step 1 of logging in: build the address of TikTok's login page.
    // "state" is a random word your site makes up; TikTok sends it back so we know the login is really ours.
    if (path === "/login-url") {
      const params = new URLSearchParams({
        client_key: env.TIKTOK_CLIENT_KEY,
        response_type: "code",
        scope: "user.info.basic,user.info.stats,video.list",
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

    return reply({ error: "Not found" }, 404);
  },
};
