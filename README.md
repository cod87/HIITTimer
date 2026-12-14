# HIIT Timer

Installable PWA interval timer. Static files only — serve the folder over HTTPS or localhost
(e.g. `python3 -m http.server 8000`) and open it; use "Install" / "Add to Home Screen".

- Work / rest seconds, work periods per round, rounds, separate rest between rounds
- Colour-coded phases (red work, green rest, blue round rest) with distinct bell sounds
- Per-period labels, or "Apply to all"
- Keep-screen-awake toggle (Wake Lock API); works offline
