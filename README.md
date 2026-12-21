# HIIT Timer

Installable PWA interval timer. Static files only — serve the folder over HTTPS or localhost
(e.g. `python3 -m http.server 8000`) and open it; use "Install" / "Add to Home Screen".

- Work / rest seconds, work periods per round, rounds, separate rest between rounds
- Colour-coded phases (red work, green rest, blue round rest) with distinct bell sounds
- Per-period labels, or "Apply to all"
- Save, load, and delete named timer setups on the current device (browser storage)
- Countdown cues for the last three seconds of each phase; enable sound and turn up device volume
- Keep-screen-awake toggle (Wake Lock API); works offline
