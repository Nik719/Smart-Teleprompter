# Smart Teleprompter

A small always-on-top Windows window for your meeting notes. Screen share and screenshots can't see it, and it ticks off each point as you say it.

## Run it

```powershell
npm install
npm start
```

`npm start` builds the interface and opens the app. For development with hot reload, use `npm run dev`. To make a Windows installer in `release/`, use `npm run dist`.

## Checking quality

- `npm test` runs the unit tests.
- `npm run eval` plays 10 scripted mock calls through the matcher and scores them against the PRD success metrics.
- `npm run speech-check` speaks the mock calls with Windows text-to-speech and streams them to Deepgram in real time, scoring ticks end to end (uses a little Deepgram credit). Add `-- --engine=whisper` to test offline speech instead.
- `npm run eval -- --set=paraphrase --meaning` scores matching by meaning on paraphrased calls.
- `npm run latency` reads the debug log after real calls and reports how fast points ticked after you finished speaking.
- [docs/release-checklist.md](docs/release-checklist.md) lists the manual screen-share and mock-call checks before a release.

## First call in 1 minute

1. Add a [Deepgram](https://console.deepgram.com/signup) API key (new accounts get free credit): put `DEEPGRAM_API_KEY=...` in a `.env` file in the project folder (see `.env.example`), or paste it in **Settings**, where it is stored encrypted with your Windows account. A key saved in Settings takes priority. For the installed app, put the `.env` file next to `Smart Teleprompter.exe`. Then pick your microphone in Settings.
2. Open a session, or click **+ New** and paste your questions, one per line. Each point gets 2 to 5 keywords; edit them if you like.
3. Click **Start call**, then press **Ctrl + Shift + L** to start listening.
4. As you say each point, it ticks, and the next one moves to the top. Say a later point first and the earlier one turns amber and stays pinned at the top until you cover it.
5. Hover the window and click **End call** for a summary you can copy into a follow-up email.

Wear headphones so the other person's voice does not reach your microphone. Only your microphone is captured, never system audio.

## Hotkeys (change them in Settings)

| Action | Keys |
| --- | --- |
| Show or hide window | Ctrl + Shift + H |
| Listening on or off | Ctrl + Shift + L |
| Tick current point | Ctrl + Shift + Enter |
| Untick last point | Ctrl + Shift + Z |
| Next or previous point | Ctrl + Shift + Down / Up |

## How ticking works

The app listens to the last ~12 seconds of your speech and checks it against the current point and the next 2 (plus any skipped points). A point ticks when enough of its keywords are heard close together, allowing for plurals and small speech-to-text errors. Points ahead of the current one need one extra keyword, because ticking them marks earlier points as skipped. How many keywords count depends on the sensitivity setting:

- **High:** 1 keyword
- **Medium (default):** 2 keywords
- **Low:** most keywords

Settings has a **Test matching** box: during a call, type what you would say and it is matched exactly like live speech.

## v2 features

- **Match by meaning:** when keywords don't match, a finished sentence that means the same as the current point still ticks it ("How much money have you set aside?" ticks "What is your budget?"). It runs on your PC with a small model (all-MiniLM-L6-v2, about 23 MB, downloaded once). It never jumps ahead to later points, so it can't mark points as skipped by mistake. Turn it off in Settings.
- **Offline speech-to-text:** Settings > Speech-to-text has three options. **Auto** (default) uses Deepgram and switches to Whisper on your PC if the internet or Deepgram drops, then switches back. **Whisper (offline)** needs no internet or API key, but ticks take 1 to 2 seconds longer. The Whisper base model is about 80 MB and downloads once.
- **macOS:** `npm run dist:mac` builds a .dmg for Apple Silicon and Intel Macs. It must be run on a Mac. **Known limit:** macOS hides the window from older capture methods, but some newer Mac screen-share apps (those using ScreenCaptureKit) can still capture it. Check your meeting app before relying on it.

Both models download from Hugging Face the first time they are used and are stored in `%APPDATA%\Smart Teleprompter\models`. After that they work with no internet.

## Privacy

- Sessions and settings are saved as JSON in `%APPDATA%\Smart Teleprompter`. Nothing is uploaded except your microphone audio, which streams to Deepgram while listening is on. With Whisper (offline), audio never leaves your PC.
- No transcripts or recordings are saved. The optional debug log (`debug.log` in the same folder) records only tick times, matched keywords and latency.

## Fair use

Smart Teleprompter is made for meetings, sales calls and presentations. Don't use it where notes are not allowed, such as exams or interviews with a no-notes rule.

## Project layout

- `electron/` main process: window, capture hiding, global hotkeys, Deepgram stream, local storage, file import
- `src/lib/matcher.js` keyword suggestion and fuzzy matching
- `src/lib/session.js` point states, skip detection, undo, summary
- `src/lib/meaning.js` + `electron/embedder.js` matching by meaning
- `electron/whisper.js` + `electron/speech-router.js` offline speech and the Auto switch
- `src/components/` live overlay, editor, sessions, settings, summary
- `npm test` runs the matcher and session tests
