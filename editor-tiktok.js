// ===================== Video editor: Send to TikTok =====================
// Sends the video you just saved to your TikTok inbox, as a draft.
// You finish it in the TikTok app: add a sound, write your caption, and post.
//
// How it works:
// - TikTok only accepts videos from people who said yes on its login page. The first time,
//   a small TikTok window opens so you can agree. Your editor stays open, so you don't lose your clips.
// - Your video is too big to send in one go, so we cut the file into parts of about 10 MB.
//   Each part goes to your Cloudflare server, which passes it straight on to TikTok.

let edSending = null; // filled in while we're sending

const edMaySend = () => Boolean(tiktokAuth?.scope?.split(",").includes("video.upload"));
const edPauseFor = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

// Open TikTok's login page in a small window, and wait until you've said yes
async function edAskPermission(sending) {
  // Browsers only allow new windows right after a click, so open it first and fill in the address after
  const small = window.open("", "", "width=520,height=760");
  if (!small) throw new Error("Your browser blocked the TikTok window. Allow pop-ups for this site and try again.");
  try {
    const state = "draft" + crypto.randomUUID(); // a random word, so we know the login is really ours
    localStorage.setItem("tiktokDraftState", state);
    const answer = await askServer("/login-url", { state, drafts: true });
    if (!answer.url) throw new Error("The Cloudflare helper didn't answer.");
    small.location.href = answer.url;
  } catch (error) {
    small.close();
    throw error;
  }
  const before = tiktokAuth?.access_token;
  while (!edMaySend()) {
    // A new pass arrived, but without the "drafts" permission
    if (tiktokAuth && tiktokAuth.access_token !== before) throw { error: "scope_not_authorized" };
    await edPauseFor(0.5);
    if (sending.cancelled) return small.close();
  }
}

// When the small window saves a new TikTok pass, this window hears about it here
window.addEventListener("storage", (event) => {
  if (event.key === "tiktokAuth") tiktokAuth = JSON.parse(event.newValue);
});

async function edSend() {
  if (!edSavedFile || edSending) return;
  if (location.protocol === "file:") {
    edSaveTitle.textContent = "Only on your website";
    edSaveText.textContent = "Sending to TikTok works on your live website, not when you open the file.";
    return;
  }
  const file = edSavedFile;
  const sending = (edSending = { cancelled: false });
  try {
    if (!edMaySend()) {
      edShowSaving("Say yes on TikTok", "A small TikTok window opened. Log in there and allow Nav's Studio to send drafts.");
      edSaveBar.hidden = true;
      await edAskPermission(sending);
    }
    if (sending.cancelled) return;
    edShowSaving("Sending to TikTok", "Keep this tab open.");
    edSaveBar.value = 0;
    if (!(await freshenTikTokPass())) throw new Error("Your TikTok login ran out. Press Send to TikTok again to log in.");

    // 1. Ask TikTok where to send it
    const start = await askServer("/draft-start", { access_token: tiktokAuth.access_token, size: file.size });
    if (start.error) throw start;

    // 2. Send it part by part. The last part also takes whatever is left over.
    for (let i = 0; i < start.parts; i++) {
      if (sending.cancelled) return;
      const first = i * start.part_size;
      const last = i === start.parts - 1 ? file.size : first + start.part_size;
      const about = new URLSearchParams({ to: start.upload_url, first, size: file.size });
      const response = await fetch(TIKTOK_SERVER + "/draft-part?" + about, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file.slice(first, last),
      });
      const answer = await response.json();
      if (answer.error) throw answer;
      edSaveBar.value = last / file.size;
    }

    // 3. TikTok needs a moment to check the video. Ask how it's going, for about a minute.
    edSaveText.textContent = "TikTok has your video and is getting it ready.";
    let arrived = false;
    for (let tries = 0; tries < 15 && !arrived; tries++) {
      await edPauseFor(4);
      if (sending.cancelled) return;
      const check = await askServer("/draft-status", { access_token: tiktokAuth.access_token, publish_id: start.publish_id });
      if (check.status === "FAILED") throw { error: check.fail_reason };
      arrived = check.status === "SEND_TO_USER_INBOX" || check.status === "PUBLISH_COMPLETE";
    }
    edShowSaving(arrived ? "It's in your TikTok" : "Almost there",
      (arrived ? "" : "TikTok is still working on it. It should show up in a few minutes. ") +
      "Open TikTok on your phone, go to your inbox and tap the message about your video. Add your sound and caption there, then post it.", "Done");
  } catch (error) {
    if (sending.cancelled) return;
    edShowSaving("That didn't send", edExplainSend(error), "Close");
    edSendBtn.hidden = false; // so you can try again
    edSaveLink.hidden = false;
  } finally {
    if (edSending === sending) edSending = null;
  }
}

// Turn TikTok's error codes into something that helps
function edExplainSend(error) {
  const code = error.error || "";
  if (code === "Not found") return "Your Cloudflare helper needs the newest code from worker/tiktok-worker.js.";
  if (code === "scope_not_authorized") {
    if (tiktokAuth) tiktokAuth.scope = ""; // so the next try asks you again
    return "TikTok hasn't given permission to send drafts yet. Try again and say yes to everything on TikTok's page. If that doesn't help, check that Cloudflare has the newest worker code.";
  }
  if (code === "access_token_invalid") return "TikTok didn't recognise your login. Disconnect TikTok on the Growth page, then try again.";
  if (code === "spam_risk_too_many_pending_share") return "TikTok only allows 5 waiting drafts a day. Post or delete some in the TikTok app, then try again tomorrow.";
  if (code === "rate_limit_exceeded") return "TikTok says that was too fast. Wait a minute and try again.";
  if (error instanceof TypeError) return "Couldn't reach your Cloudflare helper. Check your internet and try again.";
  return "Your video is still in your Downloads. TikTok said: " + (error.message || code || "nothing useful") + (error.message && code ? " (" + code + ")" : "");
}

// The Cancel button calls this
function edStopSending() {
  if (edSending) edSending.cancelled = true;
  edSending = null;
}

edSendBtn.addEventListener("click", edSend);
