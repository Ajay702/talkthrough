# talkthrough

**Talk it through once, get a narrated demo video of your app.**

[![npm](https://img.shields.io/npm/v/talkthrough)](https://www.npmjs.com/package/talkthrough) [![ci](https://github.com/Ajay702/talkthrough/actions/workflows/ci.yml/badge.svg)](https://github.com/Ajay702/talkthrough/actions/workflows/ci.yml) ![license: MIT](https://img.shields.io/badge/license-MIT-blue) ![platforms](https://img.shields.io/badge/platforms-macOS%20%7C%20Linux%20%7C%20Windows-lightgrey)

<p align="center">
  <a href="https://github.com/Ajay702/talkthrough/blob/main/docs/demo.mp4"><img src="https://raw.githubusercontent.com/Ajay702/talkthrough/main/docs/demo.gif" alt="talkthrough setting itself up: init, doctor, draft, make, and the finished video" width="820"></a><br>
  <sub>▶ <a href="https://github.com/Ajay702/talkthrough/blob/main/docs/demo.mp4"><b>Watch the 1-minute video with sound</b></a>. I made it with talkthrough itself (back when it was called voice-first-demo), in my cloned voice.</sub>
</p>

Hiring assignments, launches, client handoffs and PR reviews all ask for "a short video walking through it". Recording one usually means five takes, because you stumble over a word or the page loads slowly halfway through a sentence.

talkthrough flips it around. You record your voice first, at your own pace. Then it drives your app in a real browser and fits the screen recording to what you said. If you'd rather not record at all, it can clone your voice from one take, and every click lands on the exact word that mentions it.

```bash
npx talkthrough init                       # adds a demo/ folder
npx talkthrough draft --about "invoicing app for freelancers: create and send an invoice"
npx talkthrough studio                     # read the script aloud once
npx talkthrough make                       # → demo/final/demo.mp4
```

Everything stays in `demo/` on your machine (git-ignored). Only the AI calls you turn on leave it.

## How it works

```
your app ──► talkthrough draft ──► script.md + scenes.mjs
                                        │
          talkthrough studio (Voice studio) ──► your voice, part by part
                                        │
            ┌───────────────────────────┴────────────────────────────┐
            ▼ provider: 'own'                                         ▼ provider: 'eleven' / 'openai'
   Recorder paces each scene to your take          a voice reads each line, with the time of every word;
   Render puts your voice over it                  Recorder fires each action on its word, Render re-times
            └───────────────────────────┬────────────────────────────┘
                                        ▼
                               demo/final/demo.mp4
```

- **Voice studio** (`talkthrough studio`) is a small teleprompter at http://localhost:8766. It shows one section at a time and what will be on screen. Press <kbd>Space</kbd> to move on, and listen back or redo any part.
- **Recorder** (`talkthrough record`) drives a headless browser (Brave if you have it, otherwise Chromium) and records it at a steady 25 fps. The cursor glides on a curve, scrolls ease in and out, and typing has human gaps.
- **Render** (`talkthrough render`) adds the narration and joins the parts. With a generated voice it speeds up or holds frames so each action starts on its word.

## Two ways to voice it

| | Your own recording (`provider: 'own'`) | Your cloned voice (`provider: 'eleven'`) |
|---|---|---|
| Keys | none | `ELEVENLABS_API_KEY` (a plan with instant voice cloning) |
| Sync | per scene, within a second or two | word-exact: `h.at('Send')` clicks on "Send" |
| Fixing a line | read that part again | edit `spoken-lines.json`, run `make` again |

The cloned voice is always yours. It's made from what *you* record in the studio, in *your* ElevenLabs account. Only clone your own voice, or one you have permission to use. `provider: 'openai'` uses an OpenAI stock voice instead.

## Install

You need Node 20+ and ffmpeg (`brew install ffmpeg`, `apt install ffmpeg`, or `winget install ffmpeg`). Without Brave, run `npx playwright install chromium` once.

```bash
npx talkthrough init
npx talkthrough doctor      # checks ffmpeg, the browser, keys, and that script and scenes match
```

If you'll use it often, `npm i -D talkthrough` adds it to your project, and `npx vfd` works as a short alias.

Keys go in `demo/.env`, which is git-ignored. `npx talkthrough key ELEVENLABS_API_KEY` asks for one with hidden input and saves it there. You only need keys for the features you use:

| Key | Used for |
|---|---|
| `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` | `draft` writes your script and scenes |
| `ELEVENLABS_API_KEY` | cloning your voice (permissions: Text to Speech, Voices write) |
| `OPENAI_API_KEY` | the `openai` voice, and word timings if ElevenLabs can't give them |

## Usage

1. **`init`** adds `demo/` with a config, a script, scenes and a `.gitignore`. The starter video walks through this README, so `make` works straight away.
2. **Point it at your app** by setting `appUrl` in `demo/demo.config.mjs`. For pages behind a login, run `talkthrough session admin`, log in in the window that opens, press Enter, and map parts to it: `sessions: { part1: 'admin' }`.
3. **`draft --about "..."`** looks at your pages and writes the script, the spoken lines and the scenes, plus `DRAFT-NOTES.md` with things to double-check. Options: `--pages /dashboard,/account@customer`, `--minutes 3`, `--session admin`.
4. **`studio`** to record your voice. Even with a cloned voice you record once, because that's what gets cloned.
5. **`make`** → `demo/final/demo.mp4`. Or step by step: `voice`, `record`, `render`.

## Making it yours

`script.md` has `## Part` headings. Each section starts with a bold on-screen cue, then what you say:

```md
## Part 1: Sending an invoice
**[Invoice list, click New invoice]**
Let me create one. I'll pick a client, add two lines, and hit Send.
```

`scenes.mjs` has one scene per section, written as normal Playwright code with a few helpers (`h`):

```js
export default (h) => ({
  part1: [
    async (page) => {
      await h.clickEl(page, page.getByRole('button', { name: 'New invoice' }))   // slow actions first
      await h.at('client'); await h.hoverText(page, 'Acme Ltd')                    // on the word "client"
      await h.at('Send');   await h.clickEl(page, page.getByRole('button', { name: 'Send' }))
    },
  ],
})
```

| Helper | What it does |
|---|---|
| `at('word')` | wait until that word is spoken in this section (generated voice; no-op with your own recording) |
| `hold(s)` | a pause that stretches to your pace |
| `moveTo(page, x, y)`, `moveToEl(page, loc)` | glide the cursor like a hand |
| `clickEl(page, loc)`, `typeHuman(page, loc, text)` | move, then click; type with human gaps |
| `scrollSmooth(page, y)`, `scrollToText(page, text)` | eased scrolling |
| `hoverText(page, text)`, `hoverBadge(page, label)` | point at text; `hoverBadge` picks the right-most match (status badges) |
| `waitText(page, /re/, s)`, `caption(page, text)` | wait for something to appear; show a caption at the top |

`export const open = { part2: async (page, h) => ... }` sets where a part starts (default: `appUrl`).

## Things I learned the hard way

- Speech is faster than a UI. Typing or loading a page takes longer than saying "I'll open it", so start slow actions at the top of a scene.
- Logging out of your app ends a saved session. Record before the logout scene, or run `session` again.
- For a closer accent match, record a minute of natural talk (not reading) before cloning. Delete `demo/tts/eleven_voice_id.txt` to clone again.
- Check product names in `demo/tts/<part>.words.json` and spell them the way they sound in `spoken-lines.json` ("N-eight-N").
- Every `make` runs your scenes for real. If the demo sends emails or changes data, point it at a test account.
- Reset state between scenes by reloading the page. A lot of "Clear filters" buttons leave the inputs filled.

## Limits

- **It's mostly been used on macOS.** CI records a real scene on Windows, macOS and Linux on every push, but cloning, `draft` and `render` have seen far less use on Windows. If something breaks, run `npx talkthrough doctor` and [open an issue](https://github.com/Ajay702/talkthrough/issues) with the output.
- **Voice cloning needs a paid ElevenLabs plan.** Your own recording needs no keys at all.
- **`draft` is a first draft.** It guesses selectors from what it can see, so read `DRAFT-NOTES.md` before recording.

## Contributing

Issues and PRs are welcome, especially new scene helpers, more voice providers and Windows fixes.

```bash
git clone https://github.com/Ajay702/talkthrough && cd talkthrough
npm install && npm test
node bin/talkthrough.mjs doctor
```

MIT licensed. I built it with a lot of help from Claude Code.
