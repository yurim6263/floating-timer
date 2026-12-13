# Floating Timer

[한국어](README.md)

An LCD-style timer for Windows that floats above your other windows, showing the time left and one line about what you are doing.

![Floating Timer](docs/screenshot.png)

## Install
1. Download the file ending in `-setup.exe` from [Releases](../../releases/latest).
2. Run it. The installer is not code-signed, so if Windows warns you, choose "More info → Run anyway".

## Features
- Always on top; starts at the top center of the screen
- Drag to move; it always sticks to a screen edge
- × hides the timer to the tray (show, goals, settings, quit). Time keeps running while hidden, and the timer reappears when the countdown ends
- Countdown and stopwatch; blinks and counts overtime when done
- Today's goals: list several and start any with ▶, or start without one; rename and drag to reorder
- Daily focus log, stored only on your computer (no network)
- 5 colors plus custom, opacity, 3 sizes, 2 digit styles
- Korean / English

## Development
Requires Node.js 22+, Rust, Microsoft C++ Build Tools and WebView2. See the [Tauri prerequisites](https://tauri.app/start/prerequisites/).

```powershell
npm install
npm run tauri dev
npm run tauri build    # installer in src-tauri\target\release\bundle\nsis\
npm test
```

## Notes
The timer may be hidden by exclusive full-screen apps.

## License
MIT. The Jua and Fredoka fonts are under the SIL Open Font License.
