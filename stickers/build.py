"""Build A4 print sheets of the A&Jay truck stickers.

Usage:  python3 build.py   (then: node render.js)
Writes sheets.html, which render.js turns into PDF.
"""
import base64
import pathlib

import qrcode
from qrcode.constants import ERROR_CORRECT_Q

HERE = pathlib.Path(__file__).parent
BASE_URL = "https://aj-truck-guide.aandjayvehicleinspection.workers.dev/"
TAILLIFT_URL = BASE_URL + "#taillift"

NAVY = "#24237e"
NAVY_DEEP = "#17165a"
INK = "#121433"
SKY = "#1a9cef"
SKY_INK = "#0b6fb3"  # darker brand blue: keeps QR corner eyes high-contrast
MUTED = "#4a5070"


def b64(path):
    return base64.b64encode((HERE / path).read_bytes()).decode()


EMBLEM = b64("assets/aj-emblem.png")
LOGO = b64("assets/aj-logo.png")


def qr_svg(url):
    qr = qrcode.QRCode(error_correction=ERROR_CORRECT_Q, border=0)
    qr.add_data(url)
    qr.make(fit=True)
    m = qr.get_matrix()
    n = len(m)
    q = 1  # quiet zone (sticker background is white, border adds more)
    size = n + 2 * q

    def in_finder(r, c):
        return (r < 7 and c < 7) or (r < 7 and c >= n - 7) or (r >= n - 7 and c < 7)

    # clear a circle in the middle for the emblem (Q level corrects ~25%; fewer, bigger modules at small sizes)
    cx = cy = n / 2
    rad = n * 0.135

    def in_logo(r, c):
        return (r + 0.5 - cy) ** 2 + (c + 0.5 - cx) ** 2 <= (rad + 0.6) ** 2

    parts = []
    for r in range(n):
        for c in range(n):
            if m[r][c] and not in_finder(r, c) and not in_logo(r, c):
                parts.append(
                    f'<rect x="{c + q + 0.04:.2f}" y="{r + q + 0.04:.2f}" width="0.92" '
                    f'height="0.92" rx="0.2"/>'
                )
    eyes = []
    for (r, c) in [(0, 0), (0, n - 7), (n - 7, 0)]:
        x, y = c + q, r + q
        eyes.append(
            f'<rect x="{x + 0.5}" y="{y + 0.5}" width="6" height="6" rx="1.2" '
            f'fill="none" stroke="{SKY_INK}" stroke-width="1"/>'
            f'<rect x="{x + 2}" y="{y + 2}" width="3" height="3" rx="0.6" fill="{NAVY}"/>'
        )
    lr = rad * 0.92
    logo = (
        f'<circle cx="{cx + q}" cy="{cy + q}" r="{rad}" fill="#fff"/>'
        f'<image href="data:image/png;base64,{EMBLEM}" x="{cx + q - lr}" y="{cy + q - lr}" '
        f'width="{2 * lr}" height="{2 * lr}" preserveAspectRatio="xMidYMid meet"/>'
    )
    return (
        f'<svg class="qr" viewBox="0 0 {size} {size}" xmlns="http://www.w3.org/2000/svg" '
        f'shape-rendering="geometricPrecision"><rect width="{size}" height="{size}" fill="#fff"/>'
        f'<g fill="{NAVY}">{"".join(parts)}</g>{"".join(eyes)}{logo}</svg>'
    )


QR_TAIL = qr_svg(TAILLIFT_URL)
QR_GUIDE = qr_svg(BASE_URL)
LOGO_IMG = f'<img class="logo" src="data:image/png;base64,{LOGO}" alt="A&amp;Jay Car &amp; Truck Rentals">'

TAIL_STICKER = f"""
<div class="sticker tail"><div class="frame">
  <div class="band">SCAN ME</div>
  <div class="body">
    {QR_TAIL}
    <div class="title">How to use<br>the tail lift</div>
    <div class="sub">Step-by-step video · 6 languages</div>
    {LOGO_IMG}
  </div>
</div></div>"""

GUIDE_STICKER = f"""
<div class="sticker guide"><div class="frame">
  <div class="top">
    {QR_GUIDE}
    <div class="info">
      <div class="pill">SCAN ME</div>
      <div class="title">Your truck guide</div>
      <div class="sub">Fuel · Tail lift · Jack · Breakdown</div>
      {LOGO_IMG}
    </div>
  </div>
  <div class="foot">DIESEL ONLY <span class="dot">•</span> HEIGHT 3.2 m</div>
</div></div>"""

# Sticker sizes in mm: tail lift is small for the control box, guide is for the dashboard.
TAIL_W, TAIL_H = 40, 54      # 20 per A4 sheet
GUIDE_W, GUIDE_H = 88, 52    # 10 per A4 sheet (dashboard)


def mm(v):
    return f"{v:.2f}mm"


t = TAIL_W / 62    # design was drawn at 62 mm wide; scale everything from that
g = GUIDE_W / 88   # design was drawn at 88 mm wide

CSS = f"""
@import url('https://fonts.googleapis.com/css2?family=Barlow:wght@500;600;700;800&display=swap');
@page {{ size: A4; margin: 0; }}
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
html, body {{ background: #fff; font-family: 'Barlow', Arial, sans-serif; color: {INK};
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
.page {{ width: 210mm; height: 297mm; display: grid; align-content: center; justify-content: center;
  page-break-after: always; break-after: page; overflow: hidden; }}
.page:last-child {{ page-break-after: auto; break-after: auto; }}
.page.tail {{ grid-template-columns: repeat(4, {TAIL_W}mm); grid-auto-rows: {TAIL_H}mm; gap: 2.5mm 4mm; }}
.page.guide {{ grid-template-columns: repeat(2, {GUIDE_W}mm); grid-auto-rows: {GUIDE_H}mm; gap: 3.5mm 6mm; }}

/* the dashed line is the cut line */
.sticker {{ position: relative; padding: 1mm; outline: 0.2mm dashed #b9bfcc; outline-offset: -0.1mm;
  border-radius: 0.8mm; }}
.frame {{ width: 100%; height: 100%; border: 0.4mm solid {NAVY}; border-radius: 2mm; overflow: hidden;
  display: flex; flex-direction: column; background: #fff; }}
.qr {{ display: block; }}
.logo {{ display: block; height: auto; }}

/* tail lift sticker */
.tail .band {{ background: {NAVY}; color: #fff; font-weight: 800; font-size: {mm(9.4 * t)}; letter-spacing: 0.1mm;
  text-align: center; line-height: 1; padding: {mm(2.4 * t)} 0 {mm(2.1 * t)}; }}
.tail .body {{ flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  padding: {mm(1.8 * t)} 1mm {mm(2 * t)}; text-align: center; }}
.tail .qr {{ width: 25mm; height: 25mm; }}
.tail .title {{ color: {NAVY}; font-weight: 800; font-size: {mm(5.6 * t)}; line-height: 1.02; }}
.tail .sub {{ color: {MUTED}; font-weight: 600; font-size: 1.85mm; white-space: nowrap; }}
.tail .logo {{ width: {mm(22 * t)}; }}

/* truck guide sticker (dashboard size: thicker frame and margin) */
.sticker.guide {{ padding: 1.6mm; }}
.guide .frame {{ border-width: 0.55mm; border-radius: 3mm; }}
.guide .top {{ flex: 1; display: flex; align-items: center; gap: {mm(3 * g)}; padding: 2mm 2.4mm 2mm 2.6mm; }}
.guide .qr {{ width: 30mm; height: 30mm; flex: none; }}
.guide .info {{ display: flex; flex-direction: column; align-items: flex-start; gap: {mm(1.3 * g)}; min-width: 0; }}
.guide .pill {{ background: {NAVY}; color: #fff; font-weight: 800; font-size: {mm(3.6 * g)}; line-height: 1;
  padding: {mm(1.1 * g)} {mm(2.6 * g)} {mm(1 * g)}; border-radius: 10mm; letter-spacing: 0.05mm; }}
.guide .title {{ color: {NAVY}; font-weight: 800; font-size: {mm(5.3 * g)}; line-height: 1; white-space: nowrap; }}
.guide .sub {{ color: {MUTED}; font-weight: 500; font-size: 2.45mm; line-height: 1.25; }}
.guide .logo {{ width: {mm(19 * g)}; margin-top: {mm(0.4 * g)}; }}
.guide .foot {{ background: {INK}; color: #fff; font-weight: 800; font-size: {mm(4.3 * g)}; letter-spacing: 0.15mm;
  text-align: center; line-height: 1; padding: {mm(2.4 * g)} 0 {mm(2.3 * g)}; white-space: nowrap; }}
.guide .dot {{ color: {SKY}; margin: 0 {mm(1.6 * g)}; }}
"""


def page(kind, sticker, count):
    return f'<section class="page {kind}">' + sticker * count + "</section>"


def doc(*pages):
    return (
        '<!DOCTYPE html><html><head><meta charset="utf-8"><title>A&amp;Jay truck stickers</title>'
        f"<style>{CSS}</style></head><body>{''.join(pages)}</body></html>"
    )


TAIL_PAGE = page("tail", TAIL_STICKER, 20)
GUIDE_PAGE = page("guide", GUIDE_STICKER, 10)

(HERE / "sheets.html").write_text(doc(TAIL_PAGE, GUIDE_PAGE))
(HERE / "taillift-sheet.html").write_text(doc(TAIL_PAGE))
(HERE / "truck-guide-sheet.html").write_text(doc(GUIDE_PAGE))
print("ok")
