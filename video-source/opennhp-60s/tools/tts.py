"""Generate the narration with a Microsoft Edge online neural voice (edge-tts) and fit the
caption cues to it.

  pip install edge-tts
  python tools/tts.py            # writes audio/scene-N.mp3 and src/cues.json

Each scene is spoken as one take, so sentences flow into each other. Word timings reported
by the service place every caption line. The scene `start` values in src/narration.json say
where each take begins in the film. Sends the narration text to Microsoft's speech service.
"""
import asyncio, json, pathlib, re, sys
import edge_tts

root = pathlib.Path(__file__).resolve().parent.parent
conf = json.loads((root / "src" / "narration.json").read_text(encoding="utf-8"))
(root / "audio").mkdir(exist_ok=True)
norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())

async def speak(n, scene):
    lines = [l.replace(" / ", " ") for l in scene["lines"]]
    text = " ".join(lines)
    com = edge_tts.Communicate(text, conf["voice"], rate=conf["rate"], boundary="WordBoundary")
    words, audio = [], bytearray()
    async for ch in com.stream():
        if ch["type"] == "audio":
            audio += ch["data"]
        elif ch["type"] == "WordBoundary":
            words.append((ch["offset"] / 1e7, (ch["offset"] + ch["duration"]) / 1e7, ch["text"]))
    (root / "audio" / f"scene-{n}.mp3").write_bytes(audio)
    # map each spoken word to its caption line by walking the letters of the script
    bounds, total = [], 0
    for l in lines:
        total += len(norm(l)); bounds.append(total)
    spans, pos = [[None, None] for _ in lines], 0
    for a, b, w in words:
        k = len(norm(w))
        if k == 0: continue
        mid = pos + k / 2
        i = next(j for j, e in enumerate(bounds) if mid <= e)
        if spans[i][0] is None: spans[i][0] = a
        spans[i][1] = b
        pos += k
    if pos != total or any(s[0] is None for s in spans):
        sys.exit(f"scene {n}: word timings do not cover the script ({pos} of {total} letters)")
    return spans, words[-1][1]

async def main():
    cues, report = [], []
    for n, scene in enumerate(conf["scenes"], 1):
        spans, end = await speak(n, scene)
        t0 = scene["start"]
        report.append((n, t0, round(t0 + end, 2)))
        for (a, b), line in zip(spans, scene["lines"]):
            cues.append([round(t0 + a - 0.08, 2), round(t0 + b + 0.3, 2), line])
    for i in range(len(cues) - 1):          # a caption never outlasts the next one's start
        cues[i][1] = min(cues[i][1], round(cues[i + 1][0] - 0.05, 2))
    (root / "src" / "cues.json").write_text(json.dumps(cues, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    for n, a, b in report: print(f"scene {n}: speech {a:.2f} -> {b:.2f}")
    for c in cues: print(c)

asyncio.run(main())
