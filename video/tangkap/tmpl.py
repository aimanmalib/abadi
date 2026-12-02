"""Writes video/index.tmpl from the capture log: one scene per narration line, each a real screenshot of the live site
(or of the real QoreX run) with a slow zoom. Timings come from video/filem.json `suara`. Adapted from Tirai
(video/tangkap/tmpl.py, Apache-2.0, same author)."""
import base64, json, pathlib

R = pathlib.Path(__file__).resolve().parents[2]
filem = json.loads((R / "video/filem.json").read_text())
mula = {s["id"]: s["mula"] for s in filem["suara"]}
T = filem["tempoh"]

def font(name, f):
    return base64.b64encode((R / "web/node_modules/@fontsource" / name / "files" / f).read_bytes()).decode()
ser = font("spectral", "spectral-latin-700-normal.woff2")
san = font("public-sans", "public-sans-latin-400-normal.woff2")

order = ["hook", "idea", "give", "release", "qorex", "attack", "ledger", "close"]
bounds = {k: (0 if i == 0 else mula[k] - 0.3, (mula[order[i + 1]] - 0.3) if i + 1 < len(order) else T) for i, k in enumerate(order)}
# (image, share of the line's time at which it appears, zoom, zoom centre x, y)
shots = {
    "hook": [("hero", 0, 1.15, 1300, 400)],
    "idea": [("rules", 0, 1.12, 700, 600)],
    "give": [("give-popup", 0, 1.35, 960, 420), ("give-booked", 0.55, 1.25, 1400, 700)],
    "release": [("release", 0, 1.25, 700, 750)],
    "qorex": [("qorex-popup", 0, 1.35, 960, 330), ("qorex-released", 0.5, 1.15, 700, 500)],
    "attack": [("attack", 0, 1.15, 700, 600)],
    "ledger": [("ledger", 0, 1.12, 960, 500), ("hero-ms", 0.6, 1.1, 960, 400)],
}
scenes, js = [], []
for k in order[:-1]:
    a, b = bounds[k]
    imgs = shots[k]
    for i, (name, share, sc, cx, cy) in enumerate(imgs):
        s0 = a + share * (b - a)
        s1 = b if i + 1 == len(imgs) else a + imgs[i + 1][1] * (b - a)
        scenes.append(f'<div id="s-{name}" class="clip scene shot" data-start="{s0:.2f}" data-duration="{s1 - s0:.2f}" data-track-index="1" data-track-kind="graphics">'
                      f'<img id="i-{name}" src="assets/{name}.png" alt="" /></div>')
        js.append(f'tl.fromTo("#i-{name}", {{ scale: 1 }}, {{ scale: {sc}, transformOrigin: "{cx}px {cy}px", duration: {max(1.2, s1 - s0 - 0.4):.2f}, ease: "power1.inOut" }}, {s0 + 0.2:.2f});')
a, b = bounds["close"]
tmpl = (R / "video/tangkap/index.tmpl.in").read_text()
out = (tmpl.replace("@SER@", ser).replace("@SAN@", san).replace("@SCENES@", "\n      ".join(scenes))
       .replace("@JS@", "\n      ".join(js)).replace("@CLOSE0@", f"{a:.2f}").replace("@CLOSED@", f"{b - a:.2f}")
       .replace("@CLOSEJS@", f"{a + 0.2:.2f}"))
(R / "video/index.tmpl").write_text(out)
print("video/index.tmpl", len(out), "bytes;", len(scenes), "picture scenes")
