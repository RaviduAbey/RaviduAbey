# A&Jay truck stickers (A4 print sheets)

- `AJ-truck-stickers-A4.pdf` – page 1: 20 × tail lift stickers (40 × 54 mm), page 2: 21 × truck guide stickers (62 × 37 mm, 3 across). Tail lift ones are sized for the control box, guide ones for the dashboard. Change `TAIL_W`/`GUIDE_W` in build.py to resize.
- `AJ-taillift-stickers-A4.pdf`, `AJ-truck-guide-stickers-A4.pdf` – one sheet type each

Print at **100% / Actual size** (not "Fit to page"), colour, on A4 sticker paper. Cut along the dashed lines.

QR links:
- Tail lift: https://aj-truck-guide.aandjayvehicleinspection.workers.dev/#taillift
- Truck guide: https://aj-truck-guide.aandjayvehicleinspection.workers.dev/

Rebuild: `pip install qrcode pillow && python3 build.py && node render.js` (needs Playwright).
