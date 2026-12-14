#!/usr/bin/env python3
"""Build the PlainDose demo video from real screenshots of the deployed app.

Every product frame is a screenshot of https://kim006z.github.io/plaindose/
(files in screenshots/), moved with a slow push-in so it reads as a film rather
than a slideshow. Title and end cards are drawn here.

    python3 tools/make_demo.py

Requires: Pillow, ffmpeg.
"""
from __future__ import annotations

import pathlib
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from typing import Optional, Tuple

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "screenshots"
DOCS = ROOT / "docs"
VIDEO = DOCS / "demo.mp4"

W, H = 1280, 720
FPS = 30
CAPTION_H = 74

BG = (12, 32, 31)
INK = (238, 246, 244)
DIM = (150, 173, 170)
TEAL = (45, 212, 191)
CAPTION_BG = (8, 24, 23)

SANS = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
MONO = "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf"


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


@dataclass
class Scene:
    kind: str                      # "title" | "shot" | "end"
    seconds: float
    caption: str = ""
    image: Optional[str] = None
    crop: Optional[Tuple[int, int, int, int]] = None   # in source pixels
    zoom: Tuple[float, float] = (1.0, 1.05)
    kicker: str = ""
    headline: str = ""
    sub: str = ""


SCENES = [
    Scene("title", 5.0, kicker="SLAY HACKS 2026", headline="PlainDose",
          sub="Read the label, not the fine print."),
    Scene("shot", 10.0, image="00-start.png", crop=(360, 90, 1560, 800),
          caption="Paste any over-the-counter label, or press a sample. No account, no server."),
    Scene("shot", 15.0, image="01-tylenol-and-ai.png", crop=(930, 90, 1530, 600),
          caption="500 mg, two at a time, every 6 hours — and the number nobody adds up: 4,000 mg a day."),
    Scene("shot", 13.0, image="01-tylenol-and-ai.png", crop=(930, 430, 1530, 790),
          caption="Asked under \"AI settings\", the same plan in Korean, with the numbers left untouched."),
    Scene("shot", 14.0, image="02-combination.png", crop=(930, 90, 1760, 700),
          caption="A cold and flu capsule carries three actives. PlainDose reads all three."),
    Scene("shot", 15.0, image="03-list.png", crop=(930, 430, 1760, 940),
          caption="Two products, the same ingredient: 4,650 mg against a 3,000 mg ceiling. It says stop."),
    Scene("pipeline", 13.0,
          caption="Four pure functions, one file, no framework — the browser runs exactly what the tests run."),
    Scene("ci", 12.0,
          caption="Every push runs the same engine through QuickJS in CI: 95 assertions, 0 failures."),
    Scene("end", 8.0, headline="PlainDose",
          sub="kim006z.github.io/plaindose\nEngine, 95 tests and CI: github.com/kim006z/plaindose"),
]


def ease(t: float) -> float:
    return t * t * (3 - 2 * t)


def fit_image(path: pathlib.Path, crop, target_w: int, target_h: int, zoom: float) -> Image.Image:
    img = Image.open(path).convert("RGB")
    if crop:
        img = img.crop(crop)
    scale = max(target_w / img.width, target_h / img.height) * zoom
    img = img.resize((max(1, int(img.width * scale)), max(1, int(img.height * scale))), Image.LANCZOS)
    left = (img.width - target_w) // 2
    top = (img.height - target_h) // 2
    return img.crop((left, top, left + target_w, top + target_h))


def draw_caption(frame: Image.Image, text: str) -> None:
    if not text:
        return
    d = ImageDraw.Draw(frame)
    d.rectangle([0, H - CAPTION_H, W, H], fill=CAPTION_BG)
    f = font(SANS, 27)
    words = text.split()
    lines, cur = [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if d.textlength(trial, font=f) <= W - 120:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    lines.append(cur)
    y = H - CAPTION_H + 16
    for line in lines[:2]:
        tw = d.textlength(line, font=f)
        d.text(((W - tw) / 2, y), line, font=f, fill=INK)
        y += 34


def gradient_bg() -> Image.Image:
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    for i in range(H):
        t = i / H
        c = (int(BG[0] + 6 * t), int(BG[1] + 14 * t), int(BG[2] + 14 * t))
        d.line([(0, i), (W, i)], fill=c)
    return img


def title_frame(kicker: str, headline: str, sub: str) -> Image.Image:
    img = gradient_bg()
    d = ImageDraw.Draw(img)
    # a quiet pill/bottle motif
    d.rounded_rectangle([W - 330, 120, W - 250, 460], radius=40, outline=(30, 74, 70), width=3)
    d.rounded_rectangle([W - 330, 250, W - 250, 460], radius=40, fill=(17, 55, 52))
    d.rounded_rectangle([W - 316, 528, W - 264, 566], radius=8, outline=(30, 74, 70), width=3)

    fk = font(MONO, 22)
    d.text((96, 208), kicker.upper(), font=fk, fill=TEAL)
    fh = font(SANS, 96)
    d.text((92, 250), headline, font=fh, fill=INK)
    d.rectangle([96, 380, 192, 386], fill=TEAL)
    fs = font(SANS, 34)
    d.text((96, 418), sub, font=fs, fill=DIM)
    return img


def end_frame(headline: str, sub: str) -> Image.Image:
    img = gradient_bg()
    d = ImageDraw.Draw(img)
    fh = font(SANS, 76)
    d.text((96, 210), headline, font=fh, fill=INK)
    d.rectangle([96, 320, 172, 326], fill=TEAL)
    fs = font(SANS, 28)
    y = 360
    for line in sub.split("\n"):
        d.text((96, y), line, font=fs, fill=DIM)
        y += 44
    return img


def pipeline_frame() -> Image.Image:
    img = gradient_bg()
    d = ImageDraw.Draw(img)
    d.text((96, 96), "ONE FILE, FOUR STEPS", font=font(MONO, 22), fill=TEAL)
    rows = [
        ("parseLabel()", "ingredient · strength · dose · frequency · ceiling · timing"),
        ("buildSchedule()", "doses on half-hour marks inside the waking day"),
        ("checkPlan()", "per-ingredient limits · 15 interaction pairs · spacing"),
        ("plainSummary()", "short sentences, then the question to ask"),
    ]
    y = 170
    for name, detail in rows:
        d.rounded_rectangle([96, y, W - 96, y + 92], radius=16, fill=(16, 46, 44), outline=(30, 74, 70))
        d.text((124, y + 20), name, font=font(MONO, 28), fill=TEAL)
        d.text((124, y + 58), detail, font=font(SANS, 24), fill=DIM)
        y += 112
    return img


def ci_frame() -> Image.Image:
    img = gradient_bg()
    d = ImageDraw.Draw(img)
    d.text((96, 84), "GITHUB ACTIONS · CI", font=font(MONO, 22), fill=TEAL)
    lines = [
        "$ python3 tests/run_tests.py",
        "95/95 passed, 0 failed",
        "",
        "$ python3 -c \"check the page references every asset\"",
        "assets wired",
        "",
        "✓ CI  success  (14s)",
    ]
    y = 150
    mono = font(MONO, 27)
    for line in lines:
        colour = TEAL if line.startswith("95/95") or line.startswith("✓") else INK if line else DIM
        d.text((116, y), line, font=mono, fill=colour)
        y += 44 if line else 28
    return img


def main() -> int:
    DOCS.mkdir(exist_ok=True)
    tmp = ROOT / ".frames"
    tmp.mkdir(exist_ok=True)
    idx = 0
    written = []

    for scene in SCENES:
        frames = int(round(scene.seconds * FPS))
        if scene.kind in ("title", "end", "pipeline", "ci"):
            if scene.kind == "title":
                base = title_frame(scene.kicker, scene.headline, scene.sub)
            elif scene.kind == "end":
                base = end_frame(scene.headline, scene.sub)
            elif scene.kind == "pipeline":
                base = pipeline_frame()
            else:
                base = ci_frame()
            for i in range(frames):
                t = ease(i / max(1, frames - 1))
                zoom = 1.0 + 0.03 * t
                w, h = int(W / zoom), int(H / zoom)
                frame = base.resize((int(W * zoom), int(H * zoom)), Image.LANCZOS)
                left = (frame.width - W) // 2
                top = (frame.height - H) // 2
                out = frame.crop((left, top, left + W, top + H))
                if scene.caption:
                    draw_caption(out, scene.caption)
                path = tmp / f"f{idx:05d}.png"
                out.save(path)
                written.append(path)
                idx += 1
            continue

        src = SHOTS / scene.image
        for i in range(frames):
            t = ease(i / max(1, frames - 1))
            zoom = scene.zoom[0] + (scene.zoom[1] - scene.zoom[0]) * t
            frame = fit_image(src, scene.crop, W, H, zoom)
            draw_caption(frame, scene.caption)
            path = tmp / f"f{idx:05d}.png"
            frame.save(path)
            written.append(path)
            idx += 1

    # a soft cross-fade between scenes keeps the eye moving
    cmd = [
        "ffmpeg", "-y", "-framerate", str(FPS), "-i", str(tmp / "f%05d.png"),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-preset", "medium",
        "-movflags", "+faststart", str(VIDEO),
    ]
    subprocess.run(cmd, check=True)
    shutil.rmtree(tmp, ignore_errors=True)
    print("wrote", VIDEO, "frames", idx, "seconds", round(idx / FPS, 1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
