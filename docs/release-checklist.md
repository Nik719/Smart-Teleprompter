# v1 release checklist (M3)

Run this before each release and after any Electron upgrade. Electron is pinned at 45.6.1 in `package.json`.

## 1. Automated checks

```powershell
npm test
npm run eval
```

- `npm test`: matcher and session tests all pass.
- `npm run eval`: 10 scripted mock calls; every metric shows PASS.

Last run (8 Dec 2026, Medium sensitivity): 95.7% correct ticks (45/47), 0.1 false ticks per call, 100% of skips flagged.
The scripts were written by the developer, so real speech will score lower. The real-speech mock calls below are the release gate.

## 2. Hidden from capture (R2)

Start a call with the window open over the shared area. Pass means the window is **absent** in the capture, not a black box.

| Check | Windows 10 (2004+) | Windows 11 |
| --- | --- | --- |
| Zoom: share entire screen, check the other participant's view | ☐ | ☐ |
| Microsoft Teams: share entire screen | ☐ | ☐ |
| Google Meet (Chrome): present entire screen | ☐ | ☐ |
| Snipping Tool: full-screen snip | ☐ | ☐ |
| Print Screen key | ☐ | ☐ |
| Zoom / Teams / Meet in full screen: overlay stays on top (R1) | ☐ | ☐ |

Already checked on the dev PC (Windows 11): the window reports `WDA_EXCLUDEFROMCAPTURE` (0x11) and is absent from a GDI screen capture.

## 3. Mock calls with real speech (success metrics)

Do 10 calls of 5 to 8 points each, with headphones on. In at least 3 calls, skip a point on purpose. Use only hotkeys during the call.

1. Turn on **Settings > Write a debug log**.
2. Run each call, correcting the app with hotkeys only: Ctrl+Shift+Enter for a missed point, Ctrl+Shift+Z for a false tick.
3. Run `npm run latency` and fill in the table.

| Metric | Target | Result |
| --- | --- | --- |
| Correct ticks: voice ticks ÷ points said | ≥ 90% | |
| False ticks: unticks right after a voice tick | < 1 per call | |
| Skip detection: skipped points shown amber and in the summary | 100% | |
| Tick delay, 90th percentile (`npm run latency`) | < 2000 ms | |
| Mouse clicks during the call | 0 | |

## 4. Installer

```powershell
npm run dist
```

- Installs from `release\Smart Teleprompter Setup <version>.exe` on a second PC.
- Windows SmartScreen will warn because the installer isn't code-signed; choose **More info > Run anyway**.
- After install: sessions survive a restart; Settings > Start with Windows works.
