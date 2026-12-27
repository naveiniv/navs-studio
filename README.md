# Nav's Studio

**An all-in-one web app for making TikToks: plan your ideas, see what's working, and edit the video.**

[Open the app](https://naveiniv.github.io/navs-studio/) (made for a laptop, works best in Chrome)

![The opening screen: the name Nav's Studio surrounded by flowers](docs/opening.webp)

I post on TikTok, and I wanted one place for my ideas, my stats and my editing. I built this over winter break as a personal project.

## What it does

### Ideas

![A cork board with sticky notes and stickers](docs/ideas.webp)

- A cork board of sticky notes, photos and stickers that you can drag anywhere
- Say an idea out loud and it becomes a sticky note
- Turn new posts from your favourite Substacks into video ideas

### Growth

![The Growth page, showing followers, the best video themes and a list of videos](docs/growth.webp)

*The numbers and videos in this picture are made up.*

- Connect TikTok to bring in your followers, views, likes, comments and shares
- See which kinds of videos do best, and the best days and times to post
- AI reads the words on your video covers to work out what each video is about
- Get 5 new ideas based on your best kind of video
- Ask the growth coach questions about your own numbers

### Video editor

![The video editor, with a title, captions and a voiceover on a timeline](docs/video-editor.webp)

- Trim, cut, reorder and undo on a timeline
- Record a voiceover, and set how loud your voice and the original sound are
- Captions written from your voice, which can appear word by word as you talk
- Nine title styles, eight caption fonts, and pictures you can paste in
- Cut out silent parts automatically, or let AI suggest a better order for your clips
- See where TikTok's buttons will cover your video
- Save a 1080 x 1920 MP4

Sending a finished video straight to your TikTok drafts is still in progress.

## How it's built

| Part | What I used |
| --- | --- |
| The app | HTML, CSS and JavaScript, with no framework |
| Hosting | GitHub Pages |
| Server | A Cloudflare Worker |
| AI | Cloudflare Workers AI: Whisper for captions, Llama for ideas, coaching and reading covers |
| Video | Canvas, Web Audio and WebCodecs, with [Mediabunny](https://mediabunny.dev) |
| Movement | [GSAP](https://gsap.com) |
| Stats | TikTok API |

A few things I'm proud of:

- **Your videos are edited on your own laptop.** Trimming, titles and saving all happen in the browser. Only the sound is sent to the server, and only when you ask for captions or a new clip order.
- **Edits never change your files.** A clip is just a file, a start time and an end time, so you can always bring back what you trimmed.
- **The TikTok secret stays secret.** Anyone can read a website's code, so the key lives on the Cloudflare server and the app asks the server for help.
- **Your work survives a refresh.** Notes and stats are kept in `localStorage`, and video projects in IndexedDB.

## Where to find things

| File | What's in it |
| --- | --- |
| `index.html`, `style.css` | The pages and the look |
| `app.js` | Ideas and Growth |
| `editor*.js`, `editor.css` | The video editor, one file for each big feature |
| `opening.js`, `movement.js` | The opening flowers and the animations |
| `worker/tiktok-worker.js` | The Cloudflare server |

## Run it yourself

1. Download or clone this repo.
2. Open `index.html` in Chrome.

The board and most of the video editor work right away. TikTok and the AI features only work on the live site, because the server only answers requests from there. To use your own server, put `worker/tiktok-worker.js` on Cloudflare Workers, add a Workers AI binding called `AI` and your own `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET`, and change the web addresses in the code to yours.

## How I made it

I came up with the features, chose the design and tested each part. I built it with Claude, which wrote the code. I added features one at a time with Git branches and pull requests, which is how I practised Git.
