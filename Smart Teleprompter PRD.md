# Smart Teleprompter PRD

Dec 8, 2026 · @Nikhil

## Overview

Smart Teleprompter is a Windows desktop app that keeps your meeting notes in a small window that screen share cannot capture, and ticks off each point as you say it.

**Problem.** In client calls and presentations, people lose their place in their notes, forget a question, or have to switch windows to check notes while sharing their screen. Notes on paper or a second device break eye contact; notes on the shared screen are visible to the client.

**Solution.** A floating window covering about 25% of the screen shows your agenda or questions. It is hidden from screen share and screenshots. It listens only to your microphone, marks each point as covered when you say it, scrolls the next point to the top, and flags any point you skipped.

**Scope of v1.** Windows 10 (version 2004) and later, English, cloud speech-to-text, notes typed or pasted into the app. Research, difficulty and effort are in Doc.

## Goals and non-goals

**Goals**

1. You never forget a planned question or point during a live call.
2. Your notes stay visible to you and invisible to everyone you share your screen with.
3. The app needs no clicks during the call: voice and hotkeys only.
4. You know before the call ends which points you skipped.

**Non-goals for v1**

- Writing answers or suggestions with AI during the call
- Transcribing or recording the other person
- Saving full call transcripts or recordings
- macOS, Linux or mobile versions
- Joining meetings as a bot or integrating with Zoom, Teams or Meet APIs
- Languages other than English

## Success metrics

v1 succeeds if it ticks points correctly, fast, and stays invisible, measured in 10 mock calls before release.

| Metric | Target | How it is measured |
| --- | --- | --- |
| Correct ticks | At least 90% of points covered in speech are ticked | Scripted mock calls with known points |
| False ticks | Fewer than 1 per call | Points ticked before you said them |
| Skip detection | 100% of skipped points flagged by the end of the call | Mock calls that skip a point on purpose |
| Tick speed | Under 2 seconds after you finish the sentence | Timestamps in the debug log |
| Invisibility | 0 appearances in captures | Zoom, Teams, Google Meet and Snipping Tool on Windows 10 and 11 |
| Hands-free use | 0 mouse clicks needed during a call | Observed in mock calls |

## Target users

| User | Situation | Main need |
| --- | --- | --- |
| Freelancer or consultant | Client discovery and status calls, often while sharing a screen | Ask every planned question without reading from a visible document |
| Sales or customer success rep | Discovery calls with a fixed set of qualifying questions | Cover all questions in order and see what is missing |
| Presenter or trainer | Screen-shared demos and talks | Talking points beside the slides, not on them |
| Job seeker practising | Mock interviews and rehearsals | Track which prepared stories and points were used |

## User stories

| ID | As a... | I want to... | So that... |
| --- | --- | --- | --- |
| US1 | Meeting host | type or paste my 6 questions before the call | I have them ready in order |
| US2 | Meeting host | see my notes while I share my screen | the client sees only what I mean to show |
| US3 | Meeting host | have the list move on as I ask each question | I don't need to scroll or click |
| US4 | Meeting host | see a warning when I skip a question | I can come back to it before the call ends |
| US5 | Meeting host | tick, untick or jump to a point with a hotkey | I can correct the app without the mouse |
| US6 | Meeting host | hide the window with one key | I can clear my screen instantly |
| US7 | Meeting host | reuse a saved session | I don't retype recurring agendas |
| US8 | Meeting host | pause listening | side conversations don't tick points |
| US9 | Meeting host | see a short list of covered and missed points after the call | I can follow up by email |

## Requirements

P0 items are required for v1; P1 items ship in v1 if time allows; P2 items wait for v2.

| ID | Requirement | Priority | Acceptance criteria |
| --- | --- | --- | --- |
| R1 | Floating window, always on top, movable and resizable, default about 25% of the screen | P0 | Stays above Zoom, Teams, Meet and browser windows, including full screen; position and size remembered |
| R2 | Hidden from screen share and screenshots | P0 | Window absent (not a black box) in Zoom, Teams, Meet whole-screen share and Snipping Tool on Windows 10 2004+ and Windows 11 |
| R3 | Session editor: title plus ordered points, one per line | P0 | Paste 6 lines and get 6 points; reorder by drag; edit before and during the call |
| R4 | Keywords per point | P0 | 2 to 5 keywords suggested automatically from each point; user can edit them |
| R5 | Save and load sessions locally | P0 | Sessions survive app restart; nothing uploaded |
| R6 | Live speech-to-text from the selected microphone only | P0 | Mic picker in settings; text arrives within 1 second; system audio never captured |
| R7 | Mark a point covered when speech matches it | P0 | Meets the success metrics: 90% correct ticks, under 1 false tick per call, under 2 seconds |
| R8 | Auto-scroll to the next open point | P0 | Next open point moves to the top within 300 ms of a tick, with a smooth animation |
| R9 | Skip detection | P0 | Covering point N+1 or N+2 while N is open turns N amber and pins it above the current point |
| R10 | Hotkeys: show/hide, listen on/off, next, previous, tick current, untick last | P0 | Work while another app has focus; configurable in settings |
| R11 | Listening indicator | P0 | Clear on/off dot; muted state obvious at a glance |
| R12 | Offline fallback | P0 | If the connection drops, a banner shows and manual controls keep working; auto-reconnect |
| R13 | End-of-call summary | P1 | Lists covered, skipped and untouched points; copy as text |
| R14 | Opacity and font size controls | P1 | Opacity 40% to 100%; font 12 to 24 px |
| R15 | Import from .txt or .docx | P1 | Each line or bullet becomes a point |
| R16 | Matching by meaning (embeddings) | P2 | Ticks paraphrased points that share no keywords |
| R17 | Offline speech-to-text (whisper.cpp) | P2 | Works with no internet at under 3 seconds latency |
| R18 | macOS build | P2 | Works, with the documented limit that some Mac screen-share apps can still capture it |

## Point lifecycle

&#91;embedded content: point lifecycle · 4 states\]

Every point is in one of 4 states. Only the current point and the next 2 are checked against speech, so a later point can be ticked early only when you actually say it, which is what marks the open point before it as skipped.

## UX

The window shows one list of points with the current point largest, and everything works from hotkeys.

**Overlay layout (top to bottom)**

1. Thin header: session title, listening dot, progress such as "3 of 6", hide button.
2. Pinned skipped points, in amber, if any.
3. Current point: largest text, accent border.
4. The next 2 to 4 points in normal text.
5. Covered points: collapsed below a "Done (3)" line, struck through.
6. Footer, only while hovering: opacity, font size, settings.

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

**Settings screen:** microphone, speech-to-text API key, hotkeys, matching sensitivity (low, medium, high), always-on-top level, start with Windows.

## Technical approach

One Electron app with a React interface; speech-to-text runs in the cloud and everything else runs locally.

| Part | Choice | Reason |
| --- | --- | --- |
| Desktop shell | Electron (pinned version) | `setContentProtection(true)` hides the window from capture on Windows |
| Interface | React + Tailwind | Existing skills; fast to build |
| Speech-to-text | Deepgram streaming (Nova-3) over WebSocket | Under 1 second latency; about $0.29 to $0.46 per hour; $200 free credit |
| Matching | Keyword + fuzzy scoring over the last 10 to 15 seconds, look-ahead of 2 points | Simple, explainable, tunable |
| Storage | Local JSON file (or SQLite) in the app data folder | No server needed |
| Packaging | electron-builder, Windows installer | One-click install |

**Dependencies:** Deepgram account and API key; Windows 10 version 2004 or later; a headset or headphones so the other person's voice does not reach the mic.

## Release plan

v1 ships after 18 working days in 3 milestones; each ends with something that can be shown.

| Milestone | Includes | Working days | Exit criteria |
| --- | --- | --- | --- |
| M1 Demo | R1, R2, R3, R6, basic R7 and R8 | 6 | Hidden overlay scrolls as you ask questions in a Zoom call |
| M2 Feature-complete v1 | All P0 items | +7 (13 total) | Every P0 acceptance criterion passes |
| M3 Release | Tuning, 10 mock calls, installer, README, P1 items if time allows | +5 (18 total) | Success metrics met; installs on a second PC |
| v2 | P2 items | about +17 | Decided after v1 feedback |

## Risks, assumptions and open questions

**Risks**

| Risk | Mitigation |
| --- | --- |
| The other person's voice through speakers ticks points | Headphones required; mic-only capture |
| Paraphrased points are missed | Editable keywords, manual tick hotkey, meaning-based matching in v2 |
| An Electron update breaks capture hiding | Pin the version; screen-share check before every release |
| Use in interviews where notes are banned | Position the product for meetings and presentations; state fair use in the README |

**Assumptions**

- Users speak English and plan 3 to 15 points per call.
- Users are on Windows 10 version 2004 or later with a stable internet connection.
- Users accept sending their own mic audio to a speech-to-text service.

**Open questions**

- [ ] Should a point need 1 or 2 keyword hits to count as covered by default?
- [ ] Should the end-of-call summary be saved, or only copied?
- [ ] Name for the product
