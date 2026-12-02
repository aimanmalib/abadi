# Demo film

- [`skrip.json`](skrip.json): the eight narration lines, as captioned (`sari`) and how terms are spoken (`sebut`).
- [`tangkap/tangkap.mjs`](tangkap/tangkap.mjs): the capture. It pressed the demo path once on the live site on
  2 December 2026 (UTC); [`tangkap/log.json`](tangkap/log.json) holds what each press returned. The two QoreX scenes are
  the screenshots of the real QoreX 0.4.6 run in [`../evidence/qorex/`](../evidence/qorex/).
- [`tangkap/tmpl.py`](tangkap/tmpl.py) writes `index.tmpl`: every scene is a screenshot of the live site or of that
  QoreX run, with a slow zoom.
- Rendered on 2 December 2026 at 16:01 UTC from the sources in this folder (85.1 s, −16.5 LUFS, peak −3.1 dBTP). The
  site gained the seventh attack ("Steal a
  trustee's classical key") and the three first-screen buttons in the same commit, after the capture; the film shows
  the six attacks it names, and nothing it shows has changed since.
- The narration is an AI clone of my own voice (ElevenLabs), labelled on the end card.
- Hosted at <https://abadi.sasateguh.com/video/abadi.mp4> (720p); the 1080p master is kept outside the repository.
