"""Record a real screen capture of the deployed PlainDose app in use.

Unlike tools/make_demo.py (screenshots + slow push-ins), this drives the live
site in Chromium with real mouse movement, clicks and typing, records the
viewport with Playwright's video recorder, and overlays a pointer, click rings
and short captions so the result reads as a screen recording of the app working.

    GOOGLE_API_KEY is read from the environment for the optional Gemini step.
    python3 tools/record_live_demo.py
"""

from __future__ import annotations

import json
import math
import os
import random
import shutil
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "media" / "v2"
VIDEO_DIR = OUT / "raw"
URL = "https://kim006z.github.io/plaindose/"

LIBS = "/workspace/.local/chromium-libs"
FONTS = "/workspace/.config/fontconfig/fonts.conf"
ZOOM = "1.2"

# Pointer + caption overlay, injected only into this recording context.
INIT = r"""
(() => {
  const apply = () => {
    if (!document.body || document.getElementById('pd-cursor')) return;
    document.documentElement.style.zoom = '1.2';
    const style = document.createElement('style');
    style.textContent = `
      #pd-cursor { position: fixed; left: 0; top: 0; width: 26px; height: 32px; pointer-events: none;
                   z-index: 2147483647; will-change: transform; filter: drop-shadow(0 2px 3px rgba(0,0,0,0.45)); }
      #pd-caption { position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%); width: max-content;
                    max-width: 1640px; box-sizing: border-box; background: rgba(8, 28, 27, 0.90);
                    border: 1px solid rgba(45, 212, 191, 0.38);
                    box-shadow: 0 10px 34px rgba(0,0,0,0.45); color: #eef6f4;
                    font-family: Inter, "Liberation Sans", sans-serif; font-weight: 500; font-size: 24px;
                    line-height: 1.34; letter-spacing: -0.005em; padding: 11px 28px; border-radius: 12px;
                    text-align: center; opacity: 0; transition: opacity 0.22s ease;
                    pointer-events: none; z-index: 2147483646; }
      .pd-ripple { position: fixed; width: 16px; height: 16px; margin-left: -8px; margin-top: -8px; border-radius: 50%;
                   border: 2px solid rgba(15, 118, 110, 0.95); background: rgba(15, 118, 110, 0.25);
                   pointer-events: none; z-index: 2147483646; animation: pd-rip 0.45s ease-out forwards; }
      @keyframes pd-rip { from { transform: scale(0.55); opacity: 0.95; } to { transform: scale(3.6); opacity: 0; } }
    `;
    document.head.appendChild(style);

    const cur = document.createElement('div');
    cur.id = 'pd-cursor';
    cur.innerHTML = '<svg width="26" height="32" viewBox="0 0 24 30" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M3 1.5 L3 24.5 L8.6 19.2 L12.2 27.4 L15.8 25.8 L12.3 17.8 L19.8 16.9 Z" ' +
      'fill="#ffffff" stroke="#0a101c" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(cur);

    const cap = document.createElement('div');
    cap.id = 'pd-caption';
    document.body.appendChild(cap);

    window.__pd = { x: 1260, y: 620 };
    // The page is shown at 1.2x zoom, which also scales this overlay; divide by the
    // zoom so the pointer and click rings land on the real mouse coordinates.
    const Z = 1.2;
    window.__pdSetPos = (x, y) => { window.__pd.x = x; window.__pd.y = y;
      cur.style.transform = `translate(${x / Z - 3}px, ${y / Z - 1.5}px)`; };
    window.__pdRipple = (x, y) => { const r = document.createElement('div'); r.className = 'pd-ripple';
      r.style.left = (x / Z) + 'px'; r.style.top = (y / Z) + 'px'; document.body.appendChild(r);
      setTimeout(() => r.remove(), 520); };
    window.__pdCaption = (text) => { cap.textContent = text || ''; cap.style.opacity = text ? '1' : '0'; };
    window.__pdSetPos(window.__pd.x, window.__pd.y);

    document.addEventListener('mousemove', e => window.__pdSetPos(e.clientX, e.clientY), true);
    document.addEventListener('mousedown', e => window.__pdRipple(e.clientX, e.clientY), true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else apply();
})();
"""


class Rec:
    def __init__(self, page, t0: float):
        self.page = page
        self.t0 = t0
        self.mx, self.my = 1260.0, 620.0
        self.events: list[dict] = []

    def now(self) -> float:
        return round(time.monotonic() - self.t0, 2)

    def mark(self, label: str) -> None:
        self.events.append({"t": self.now(), "label": label})
        print(f"[{self.now():6.1f}s] {label}", flush=True)

    def cap(self, text: str) -> None:
        self.page.evaluate("t => window.__pdCaption(t)", text)
        self.mark("caption: " + (text[:72] + ("..." if len(text) > 72 else "") if text else "(clear)"))

    def sleep(self, seconds: float) -> None:
        time.sleep(seconds)

    def glide(self, x: float, y: float, dur: float = 0.65, settle: float = 0.12) -> None:
        x0, y0 = self.mx, self.my
        dx, dy = x - x0, y - y0
        dist = math.hypot(dx, dy)
        if dist < 1.5:
            return
        bend = random.uniform(-0.07, 0.07) * min(dist, 700)
        cx = (x0 + x) / 2 - dy / dist * bend
        cy = (y0 + y) / 2 + dx / dist * bend
        steps = max(10, int(dur / 0.014))
        for i in range(1, steps + 1):
            t = i / steps
            e = t * t * (3 - 2 * t)
            bx = (1 - e) ** 2 * x0 + 2 * (1 - e) * e * cx + e * e * x
            by = (1 - e) ** 2 * y0 + 2 * (1 - e) * e * cy + e * e * y
            self.page.mouse.move(round(bx, 1), round(by, 1))
            time.sleep(dur / steps)
        self.mx, self.my = x, y
        if settle:
            time.sleep(settle)

    def press(self) -> None:
        self.page.mouse.down()
        time.sleep(0.075)
        self.page.mouse.up()

    def center(self, selector: str, scroll: bool = True) -> tuple[float, float]:
        loc = self.page.locator(selector).first
        if scroll:
            loc.scroll_into_view_if_needed()
            time.sleep(0.15)
        box = loc.bounding_box()
        if box is None:
            raise RuntimeError(f"no box for {selector}")
        return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2

    def click(self, selector: str, dur: float = 0.65, after: float = 0.35, scroll: bool = True) -> None:
        x, y = self.center(selector, scroll=scroll)
        self.glide(x, y, dur)
        self.press()
        time.sleep(after)

    def wheel(self, dy: float, steps: int = 6, dur: float = 0.55) -> None:
        for _ in range(steps):
            self.page.mouse.wheel(0, dy / steps)
            time.sleep(dur / steps)
        time.sleep(0.15)

    def bring(self, selector: str, anchor: float = 0.5, dur: float = 0.55) -> None:
        """Scroll so the centre of the element sits at `anchor` of the viewport."""
        target = self.page.evaluate(
            """([sel, anchor]) => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const r = el.getBoundingClientRect();
                const vh = window.innerHeight;
                const abs = window.scrollY + r.top + r.height / 2;
                const max = document.documentElement.scrollHeight - vh;
                return Math.max(0, Math.min(max, abs - vh * anchor));
            }""",
            [selector, anchor],
        )
        if target is None:
            raise RuntimeError(f"no element for {selector}")
        cur = self.page.evaluate("window.scrollY")
        delta = target - cur
        if abs(delta) > 2:
            steps = max(4, min(18, int(abs(delta) / 45)))
            self.wheel(delta, steps=steps, dur=max(0.35, min(0.85, abs(delta) / 900)))
            time.sleep(0.12)

    def hover_selector(self, selector: str, dur: float = 0.6, settle: float = 0.5) -> None:
        x, y = self.center(selector, scroll=False)
        self.glide(x, y, dur, settle=settle)

    def top(self, dur: float = 0.5) -> None:
        cur = self.page.evaluate("window.scrollY")
        if cur > 2:
            self.wheel(-cur, steps=max(4, min(14, int(cur / 45))), dur=dur)
            time.sleep(0.1)


def main() -> None:
    if VIDEO_DIR.exists():
        shutil.rmtree(VIDEO_DIR)
    VIDEO_DIR.mkdir(parents=True, exist_ok=True)
    random.seed(20261224)

    env = dict(os.environ)
    env["LD_LIBRARY_PATH"] = LIBS
    env["FONTCONFIG_FILE"] = FONTS
    api_key = os.environ.get("GOOGLE_API_KEY", "")

    t0 = time.monotonic()
    log: dict = {"url": URL, "t0_epoch": t0}
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--no-sandbox", "--disable-dev-shm-usage", "--force-color-profile=srgb"],
            env=env,
        )
        ctx = browser.new_context(
            viewport={"width": 1920, "height": 1080},
            device_scale_factor=1,
            record_video_dir=str(VIDEO_DIR),
            record_video_size={"width": 1920, "height": 1080},
        )
        ctx.add_init_script(INIT)
        page = ctx.new_page()
        rec = Rec(page, t0)

        page.goto(URL, wait_until="networkidle")
        page.wait_for_timeout(500)
        t_loaded = rec.now()
        log["t_loaded"] = t_loaded
        rec.mark(f"loaded (networkidle) at {t_loaded}s")

        tylenol = "#samples .chip:nth-child(1)"
        tums = "#samples .chip:nth-child(5)"
        levothyroxine = "#samples .chip:nth-child(6)"
        nyquil = "#samples .chip:nth-child(7)"

        # ── 1. Intro: what this is ──────────────────────────────────────────
        rec.cap("PlainDose reads an over-the-counter medicine label and turns it into a plan you can follow.")
        rec.sleep(4.2)
        rec.hover_selector(tylenol, dur=0.9, settle=0.5)

        rec.cap("Press a sample, or paste the directions and warnings from any box.")
        rec.sleep(1.6)
        rec.click(tylenol, dur=0.6, after=0.9)
        # ── 2. Tylenol: the 4,000 mg day behind a 3,000 mg limit ────────────
        rec.cap("Two caplets every six hours is four doses, and 4,000 mg of acetaminophen in a day.")
        rec.sleep(2.6)
        rec.hover_selector("#plain-list li:nth-child(3)", dur=0.8, settle=0.9)
        rec.sleep(1.2)

        rec.cap("The label's own daily limit is 3,000 mg. PlainDose does the arithmetic and says so plainly.")
        rec.sleep(0.9)
        rec.bring("#flags", anchor=0.56)
        rec.sleep(0.5)
        rec.hover_selector("#flags li", dur=0.8, settle=0.6)
        rec.sleep(3.0)

        rec.bring("#timeline-wrap", anchor=0.5)
        rec.sleep(0.4)
        rec.hover_selector("#timeline li:nth-child(2)", dur=0.7, settle=0.7)
        rec.sleep(1.4)

        # ── 3. Add Tylenol to the medicine list ─────────────────────────────
        rec.bring("#btn-add", anchor=0.78)
        rec.sleep(0.3)
        rec.click("#btn-add", dur=0.6, after=0.7)
        rec.bring("#list-panel", anchor=0.62)
        rec.sleep(1.0)

        # ── 4. NyQuil: a three-ingredient capsule ───────────────────────────
        rec.bring("#samples", anchor=0.5)
        rec.sleep(0.3)
        rec.cap("Add it to the list, then pick up a cold and flu capsule.")
        rec.sleep(0.9)
        rec.click(nyquil, dur=0.6, after=0.4)
        rec.top()
        rec.sleep(0.6)

        rec.cap("NyQuil is three active ingredients in one capsule. Each one is read with its own strength and ceiling.")
        rec.sleep(2.2)
        rec.hover_selector("#plain-list li:nth-child(2)", dur=0.8, settle=0.9)
        rec.sleep(1.5)
        rec.bring("#timeline-wrap", anchor=0.52)
        rec.sleep(0.4)
        rec.hover_selector("#timeline li", dur=0.7, settle=0.8)
        rec.sleep(1.6)

        rec.bring("#btn-add", anchor=0.78)
        rec.sleep(0.3)
        rec.click("#btn-add", dur=0.6, after=0.7)

        # ── 5. The hidden overlap: 4,650 mg against 3,000 mg ────────────────
        rec.bring("#list-summary", anchor=0.55)
        rec.sleep(0.5)
        rec.cap("Add it and the list catches the overlap: 4,650 mg a day against the same 3,000 mg limit.")
        rec.sleep(1.3)
        rec.hover_selector("#list-summary .status-banner", dur=0.8, settle=0.8)
        rec.sleep(1.6)
        rec.hover_selector("#list-summary .flags li", dur=0.7, settle=0.6)
        rec.sleep(2.6)

        # ── 6. Antacid + thyroid tablet: spacing ────────────────────────────
        rec.cap("")
        rec.bring("#samples", anchor=0.52)
        rec.sleep(0.3)
        rec.cap("Two more from the cabinet: an antacid and a thyroid tablet.")
        rec.sleep(0.9)
        rec.click(tums, dur=0.6, after=0.4)
        rec.top()
        rec.sleep(0.5)
        rec.bring("#btn-add", anchor=0.78)
        rec.sleep(0.25)
        rec.click("#btn-add", dur=0.55, after=0.5)

        rec.bring("#samples", anchor=0.52)
        rec.sleep(0.35)
        rec.click(levothyroxine, dur=0.6, after=0.4)
        rec.top()
        rec.sleep(0.5)
        rec.bring("#btn-add", anchor=0.78)
        rec.sleep(0.25)
        rec.click("#btn-add", dur=0.55, after=0.6)

        rec.bring("#list-summary", anchor=0.52)
        rec.sleep(0.5)
        rec.cap("Calcium blocks levothyroxine, so the list tells you to keep them four hours apart.")
        rec.sleep(1.2)
        rec.hover_selector("#list-summary .flags li:nth-child(3)", dur=0.8, settle=0.8)
        rec.sleep(3.0)

        rec.bring("#ask", anchor=0.5)
        rec.sleep(0.4)
        rec.cap("Every flag is also the sentence to say at the pharmacy counter.")
        rec.sleep(0.8)
        rec.hover_selector("#ask li", dur=0.7, settle=0.8)
        rec.sleep(2.8)

        # ── 7. The optional AI rewrite ──────────────────────────────────────
        rec.bring("#label-text", anchor=0.5)
        rec.sleep(0.3)
        rec.cap("The plain plan runs offline. Under AI settings, a free Google AI Studio key rewrites it in your own language.")
        rec.sleep(0.9)
        rec.click("#btn-settings", dur=0.6, after=0.7)
        rec.bring("#settings", anchor=0.62)
        rec.sleep(0.5)
        rec.hover_selector("#api-key", dur=0.7, settle=0.5)
        rec.click("#api-key", dur=0.3, after=0.25)
        if api_key:
            page.keyboard.type(api_key, delay=18)
            rec.sleep(0.35)
        rec.click("#btn-save-key", dur=0.55, after=0.5)
        rec.hover_selector("#lang", dur=0.6, settle=0.5)
        page.select_option("#lang", "Korean")
        rec.sleep(0.8)

        rec.cap("The parsed numbers go to Gemini as structured data, with one instruction: do not change them.")
        rec.sleep(0.8)
        rec.bring("#btn-ai", anchor=0.8)
        rec.sleep(0.35)
        rec.click("#btn-ai", dur=0.6, after=0.6)
        rec.mark("clicked Explain with AI")

        ai_text = ""
        deadline = time.time() + 90
        while time.time() < deadline:
            ai_text = page.inner_text("#ai-text").strip()
            if ai_text and not ai_text.startswith("Writing a plainer"):
                break
            time.sleep(0.4)
        rec.mark(f"ai result: {ai_text[:60]!r} ({len(ai_text)} chars)")
        log["ai_text"] = ai_text

        rec.bring("#ai-wrap", anchor=0.5)
        rec.sleep(0.6)
        if ai_text and not ai_text.startswith("Could not write"):
            rec.cap("The same plan in Korean, with the offline summary kept above it.")
            rec.sleep(0.8)
            rec.hover_selector("#ai-text", dur=0.8, settle=0.8)
            rec.sleep(4.2)
        else:
            rec.cap("The plain summary above still applies either way.")
            rec.sleep(2.5)

        # ── 8. Close ────────────────────────────────────────────────────────
        rec.cap("PlainDose, live at kim006z.github.io/plaindose. Source and 99 tests are on GitHub.")
        rec.sleep(4.0)
        rec.cap("")
        rec.sleep(0.9)

        t_end = rec.now()
        log["t_end"] = t_end
        log["events"] = rec.events

        video = page.video
        page.close()
        ctx.close()
        browser.close()
        saved = video.path() if video else None

    log["raw_video"] = str(saved)
    (OUT / "recording_log.json").write_text(json.dumps(log, ensure_ascii=False, indent=1))
    print("saved raw video:", saved)
    print("total:", round(time.monotonic() - t0, 1), "s")


if __name__ == "__main__":
    main()
