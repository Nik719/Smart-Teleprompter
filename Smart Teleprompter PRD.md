# Smart Teleprompter PRD

Updated Dec 8, 2026 · @Nikhil · Status: v1, M3 and v2 built for Windows; real-call checks still open

## Overview

Smart Teleprompter is a Windows desktop app that keeps your meeting notes in a small window that screen share cannot capture, and ticks off each point as you say it.

**Problem.** In client calls and presentations, people lose their place in their notes, forget a question, or have to switch windows to check notes while sharing their screen. Notes on paper or a second device break eye contact; notes on the shared screen are visible to the client.

**Solution.** A floating window covering about 25% of the screen shows your agenda or questions. It is hidden from screen share and screenshots, and from the taskbar and Alt+Tab. It listens only to your microphone, marks each point as covered when you say it, moves the next point to the top, and flags any point you skipped.

**Scope.** Windows 10 (version 2004) and later, English, notes typed, pasted or imported into the app. Speech-to-text runs in the cloud (Deepgram), with an on-device fallback in the Full edition.

## Status at a glance

| Area | Status |
| --- | --- |
| v1 (all P0 and P1 requirements) | Built |
| M3 Release (tuning, scripted mock calls, latency report, installer, release checklist) | Built; real-speech checks still open |
| v2 (meaning matching, offline speech, macOS build setup) | Built on Windows; macOS not yet built or tested |
| Two editions: Full and Lite | Built, on the `full` and `lite` branches |
| Hidden from the taskbar and Alt+Tab, with a tray icon | Built on both editions |
| Code signing, real Zoom/Teams/Meet checks, Mac build | Open (see Open items) |

## Goals and non-goals

**Goals**

1. You never forget a planned question or point during a live call.
2. Your notes stay visible to you and invisible to everyone you share your screen with.
3. The app needs no clicks during the call: voice and hotkeys only.
4. You know before the call ends which points you skipped.

**Non-goals**

- Writing answers or suggestions with AI during the call
- Transcribing or recording the other person
- Saving full call transcripts or recordings
- Linux or mobile versions
- Joining meetings as a bot or integrating with Zoom, Teams or Meet APIs
- Languages other than English

## Editions

The app ships in two editions from the same code. Each has its own branch, installer and app name, so both can be installed side by side.

| | Full | Lite |
| --- | --- | --- |
| Branch | `full` | `lite` |
| Version | 0.2.0 | 0.2.0-lite |
| Installer | `release\Smart Teleprompter Setup 0.2.0.exe`, 223 MB | `release\lite\Smart Teleprompter Lite Setup 0.2.0-lite.exe`, 117 MB |
| Speech-to-text | Deepgram, falls back to on-device Whisper when offline | Deepgram only |
| Matching | Keywords plus matching by meaning (on-device model) | Keywords only |
| Works with no internet | Yes, slower (about 2 s per tick) | Manual ticks and hotkeys only |
| On-device models | Downloaded on first run to `%APPDATA%\Smart Teleprompter\models` | None |

## Success metrics and results

Targets were set before the build. Results so far come from scripted mock calls and from spoken checks that play the mock calls through Windows text-to-speech in real time. Mock calls with a real person speaking are still to be done (see Open items).

| Metric | Target | Result so far (Medium sensitivity) |
| --- | --- | --- |
| Correct ticks | At least 90% of points covered in speech are ticked | 95.7% (45 of 47) in 10 scripted calls; same with spoken Deepgram and spoken Whisper checks |
| False ticks | Fewer than 1 per call | 0.1 per call |
| Skip detection | 100% of skipped points flagged by the end of the call | 100% (4 of 4) |
| Tick speed | Under 2 seconds after you finish the sentence | Deepgram: 570 ms at the 90th percentile. Offline Whisper: 1.9 s |
| Invisibility | 0 appearances in captures | Window reports `WDA_EXCLUDEFROMCAPTURE` and is absent from a screen capture on the dev PC (Windows 11). Zoom, Teams and Meet checks open |
| Hands-free use | 0 mouse clicks needed during a call | Every call action has a hotkey; to be confirmed in real calls |
| Paraphrased points (v2) | Ticks points said in other words | 54% of paraphrased points ticked (0% with keywords alone), with no false ticks |

## Target users

| User | Situation | Main need |
| --- | --- | --- |
| Freelancer or consultant | Client discovery and status calls, often while sharing a screen | Ask every planned question without reading from a visible document |
| Sales or customer success rep | Discovery calls with a fixed set of qualifying questions | Cover all questions in order and see what is missing |
| Presenter or trainer | Screen-shared demos and talks | Talking points beside the slides, not on them |
| Job seeker practising | Mock interviews and rehearsals | Track which prepared stories and points were used |

## User stories

| ID | As a... | I want to... | So that... | Status |
| --- | --- | --- | --- | --- |
| US1 | Meeting host | type or paste my 6 questions before the call | I have them ready in order | Done |
| US2 | Meeting host | see my notes while I share my screen | the client sees only what I mean to show | Done |
| US3 | Meeting host | have the list move on as I ask each question | I don't need to scroll or click | Done |
| US4 | Meeting host | see a warning when I skip a question | I can come back to it before the call ends | Done |
| US5 | Meeting host | tick, untick or jump to a point with a hotkey | I can correct the app without the mouse | Done |
| US6 | Meeting host | hide the window with one key | I can clear my screen instantly | Done |
| US7 | Meeting host | reuse a saved session | I don't retype recurring agendas | Done |
| US8 | Meeting host | pause listening | side conversations don't tick points | Done |
| US9 | Meeting host | see a short list of covered and missed points after the call | I can follow up by email | Done |
| US10 | Meeting host | keep the app out of the taskbar and Alt+Tab | a full-screen share shows no trace of it | Done |
| US11 | Meeting host | keep working when my internet drops | a bad connection doesn't stop the app | Done (Full edition) |

## Requirements

P0 items were required for v1, P1 items shipped in v1, P2 items were the v2 list.

| ID | Requirement | Priority | Status | Acceptance criteria |
| --- | --- | --- | --- | --- |
| R1 | Floating window, always on top, movable and resizable, default about 25% of the screen | P0 | Done | Stays above other windows, including full screen; position and size remembered. Default: 33% wide by 75% tall, docked on the right |
| R2 | Hidden from screen share and screenshots | P0 | Done; meeting-app checks open | Window absent (not a black box) in Zoom, Teams, Meet whole-screen share and Snipping Tool on Windows 10 2004+ and Windows 11 |
| R3 | Session editor: title plus ordered points, one per line | P0 | Done | Paste 6 lines and get 6 points; reorder by drag; edit before and during the call |
| R4 | Keywords per point | P0 | Done | 2 to 5 keywords suggested automatically from each point; user can edit them |
| R5 | Save and load sessions locally | P0 | Done | Sessions survive app restart; nothing uploaded; duplicate and delete in the library |
| R6 | Live speech-to-text from the selected microphone only | P0 | Done | Mic picker in settings; text arrives within 1 second; system audio never captured |
| R7 | Mark a point covered when speech matches it | P0 | Done | Meets the success metrics above |
| R8 | Auto-scroll to the next open point | P0 | Done | Next open point moves to the top within 300 ms of a tick, with a smooth animation |
| R9 | Skip detection | P0 | Done | Covering point N+1 or N+2 while N is open turns N amber and pins it above the current point |
| R10 | Hotkeys: show/hide, listen on/off, next, previous, tick current, untick last | P0 | Done | Work while another app has focus; configurable in settings |
| R11 | Listening indicator | P0 | Done | Dot for listening, listening offline, connecting, offline, error and off |
| R12 | Offline fallback | P0 | Done | If the connection drops, a banner shows, manual controls keep working, and the app reconnects with backoff. Full edition switches to on-device speech meanwhile |
| R13 | End-of-call summary | P1 | Done | Lists covered, skipped and untouched points; copy as text |
| R14 | Opacity and font size controls | P1 | Done | Opacity 40% to 100%; font 12 to 24 px, in the hover footer |
| R15 | Import from .txt, .md or .docx | P1 | Done | Each line or bullet becomes a point |
| R16 | Matching by meaning (embeddings) | P2 | Done (Full edition) | Ticks paraphrased points that share no keywords; checks only the current point and skipped points to avoid false ticks |
| R17 | Offline speech-to-text | P2 | Done (Full edition) | Works with no internet at under 3 seconds latency (measured 1.9 s at the 90th percentile) |
| R18 | macOS build | P2 | Set up, not built | Works, with the documented limit that some Mac screen-share apps can still capture it. Needs a Mac to build and test |
| R19 | Hidden from the taskbar and Alt+Tab, reachable from the tray | New | Done | No taskbar button or Alt+Tab entry; tray icon sits in "Show hidden icons"; click shows or hides the window; right-click menu has show/hide, listening on/off and quit; the tray icon can be turned off in Settings |
| R20 | Lite edition | New | Done | Deepgram only, no on-device models, installer under 120 MB, can be installed beside the Full edition |

## Point lifecycle

Every point is in one of 4 states: upcoming, current, covered or skipped. Only the current point and the next 2 are checked against speech. A later point can be ticked early only when you clearly say it (look-ahead points need one more keyword hit than the current point), and ticking it marks the open points before it as skipped. Matching by meaning only targets the current point and skipped points.

## UX

The window shows one list of points with the current point largest, and everything works from hotkeys.

**Overlay layout (top to bottom)**

1. Thin header: session title, listening dot, progress such as "3 of 6", hide button.
2. Banner when offline, listening on-device, or in error.
3. Pinned skipped points, in amber, if any.
4. Current point: largest text, accent border, "Now" label.
5. The next 4 points in normal text, with "+N more".
6. Covered points: collapsed below a "Done (3)" line, struck through, marked by voice, meaning or hand.
7. A one-line strip of what the app heard recently (not saved).
8. Footer, only while hovering: opacity, font size, untick, edit, settings, end call.

**Point states**

| State | Look | Meaning |
| --- | --- | --- |
| Upcoming | Normal text | Not reached yet |
| Current | Large text, accent border | The next point to cover |
| Covered | Struck through, dimmed, collapsed | Said, or ticked by hand |
| Skipped | Amber background, pinned at top | A later point was covered first |

**Default hotkeys**

| Action | Keys |
| --- | --- |
| Show or hide window | Ctrl + Shift + H |
| Listening on or off | Ctrl + Shift + L |
| Tick current point | Ctrl + Shift + Enter |
| Untick last point | Ctrl + Shift + Z |
| Next or previous point | Ctrl + Shift + Down / Up |

**Settings screen:** microphone, speech engine (Auto, Deepgram only, or on-device only; Full edition), Deepgram API key, matching sensitivity (low, medium, high), matching by meaning (Full edition), hotkeys, always-on-top level, opacity and font size, hide from screen share, tray icon, start with Windows, debug log, a test box to try matching, and quit.

## Technical approach

One Electron app with a React interface. Speech-to-text runs in the cloud, with an on-device fallback in the Full edition; everything else runs locally.

| Part | Choice | Reason |
| --- | --- | --- |
| Desktop shell | Electron 45.6.1 (pinned) | `setContentProtection(true)` hides the window from capture on Windows; `skipTaskbar` plus a tool window keeps it out of the taskbar and Alt+Tab |
| Interface | React 19 + Tailwind 4, built with Vite | Existing skills; fast to build |
| Speech-to-text | Deepgram Nova-3 streaming over WebSocket, with session keywords sent as key terms | Under 1 second latency; about $0.29 to $0.46 per hour |
| Offline speech (Full) | Whisper base.en via Transformers.js, with a simple voice-activity detector | Runs on the CPU with no extra install; 1.9 s per tick |
| Matching | Keywords with fuzzy matching and stemming over the last 12 seconds, keywords within 6 words of each other, look-ahead of 2 points | Simple, explainable, tunable |
| Matching by meaning (Full) | all-MiniLM-L6-v2 sentence embeddings, on-device | Catches paraphrases with no shared keywords |
| API key | `.env` file (`DEEPGRAM_API_KEY`) next to the app, or saved in Settings encrypted with the Windows account | `.env` is never committed or packaged |
| Storage | Local JSON files in the app data folder | No server needed |
| Packaging | electron-builder, one-click NSIS installer | One-click install |

**Dependencies:** Deepgram account and API key; Windows 10 version 2004 or later; a headset or headphones so the other person's voice does not reach the mic.

**Quality tools in the repo:** unit tests (`npm test`), 10 scripted mock calls (`npm run eval`), spoken end-to-end checks through Windows text-to-speech (`npm run speech-check`), a paraphrase set for matching by meaning, a tick-latency report from the debug log (`npm run latency`), and a manual release checklist in `docs/release-checklist.md`.

## Release history

| Milestone | Included | Result |
| --- | --- | --- |
| M1 Demo | R1, R2, R3, R6, basic R7 and R8 | Done |
| M2 Feature-complete v1 | All P0 items | Done |
| M3 Release | Tuning, 10 scripted mock calls, latency report, installer, README, P1 items, release checklist | Done; real-speech mock calls and meeting-app checks open |
| v2 | R16, R17, R18 setup | Done on Windows (0.2.0) |
| Editions | Full and Lite branches and installers | Done |
| Taskbar hiding | R19 on both editions | Done |

## Risks, assumptions and decisions

**Risks**

| Risk | Mitigation |
| --- | --- |
| The other person's voice through speakers ticks points | Headphones required; mic-only capture |
| Paraphrased points are missed | Editable keywords, manual tick hotkey, matching by meaning (Full edition) |
| False ticks from casual talk | Keywords must appear close together; look-ahead points need an extra keyword; meaning matching limited to the current and skipped points |
| An Electron update breaks capture hiding | Version pinned; screen-share check before every release |
| Unsigned installer triggers a SmartScreen warning | Documented in the README; code signing open |
| Use in interviews where notes are banned | Position the product for meetings and presentations; state fair use in the README |

**Assumptions**

- Users speak English and plan 3 to 15 points per call.
- Users are on Windows 10 version 2004 or later, usually with a stable internet connection.
- Users accept sending their own mic audio to a speech-to-text service.

**Decisions on the earlier open questions**

- Keyword hits needed: set by sensitivity. Medium (the default) needs 2 hits, or 1 for a point with a single keyword; High needs 1; Low needs most of them.
- End-of-call summary: copied as text, not saved.

## Open items

- [ ] 10 mock calls with real speech, using `docs/release-checklist.md` and `npm run latency`
- [ ] Screen-share checks in Zoom, Teams and Google Meet on Windows 10 and Windows 11
- [ ] Real internet-drop test during a call (Full edition switching to on-device speech and back)
- [ ] Install test on a second PC
- [ ] Code signing for the installer
- [ ] Build and test the macOS version on a Mac
- [ ] Product name
