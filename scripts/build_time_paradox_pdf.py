#!/usr/bin/env python3
from pathlib import Path
import re, sys
import markdown
from weasyprint import HTML
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
BOOK = ROOT / "books" / "time-paradox"
OUT = ROOT / "dist"
OUT.mkdir(exist_ok=True)
parts = []
missing = []
for n in range(1, 51):
    p = BOOK / f"BATCH_{n:03d}.md"
    if not p.exists():
        missing.append(p.name)
        continue
    raw = p.read_text(encoding="utf-8")
    # Keep chapter content, remove per-batch repository metadata and continuity appendix.
    raw = re.sub(r"(?ms)^## CONTINUITY NOTES\\s*.*$", "", raw)
    raw = re.sub(r"(?m)^# TIME PARADOX\\s*$", "", raw)
    raw = re.sub(r"(?m)^## (?:BATCH \\d+.*)$", "", raw)
    raw = re.sub(r"(?m)^### (?:မူကြမ်း.*|.*Continuity.*)$", "", raw)
    raw = re.sub(r"(?m)^\\*မူကြမ်း.*\\*$", "", raw)
    raw = raw.strip()
    if raw:
        parts.append(f'<section class="batch batch-{n:03d}">{markdown.markdown(raw, extensions=["extra", "sane_lists"])}</section>')
if missing:
    raise SystemExit("Missing batch files: " + ", ".join(missing))
if len(parts) != 50:
    raise SystemExit(f"Expected 50 batches, found {len(parts)}")
body = "\\n".join(parts)
html = f"""<!doctype html><html lang="my"><head><meta charset="utf-8">
<style>
@font-face {{ font-family: NotoMyanmar; src: local("Noto Sans Myanmar"), local("NotoSansMyanmar-Regular"); }}
@page {{ size: A4; margin: 20mm 19mm 21mm 21mm;
 @top-center {{ content: "TIME PARADOX"; font-family: NotoMyanmar, sans-serif; font-size: 8pt; color: #777; }}
 @bottom-center {{ content: "— " counter(page) " —"; font-family: NotoMyanmar, sans-serif; font-size: 9pt; color: #777; }}
}}
html, body {{ font-family: NotoMyanmar, "Noto Sans Myanmar", sans-serif; color:#191919; }}
body {{ font-size: 10.5pt; line-height: 1.72; text-align: justify; }}
h1 {{ font-size: 21pt; text-align:center; margin: 20mm 0 12mm; }}
h2 {{ font-size: 15pt; margin: 12mm 0 6mm; page-break-after: avoid; }}
h3 {{ font-size: 12pt; }}
p {{ margin: 0 0 0.8em; orphans: 3; widows: 3; }}
strong {{ font-weight: bold; }}
hr {{ border:0; border-top: 0.5pt solid #aaa; margin: 8mm 0; }}
blockquote {{ margin: 4mm 8mm; color:#444; }}
.batch {{ page-break-before: auto; }}
.batch:first-child h2:first-of-type {{ margin-top: 0; }}
</style></head><body>
<h1>TIME PARADOX</h1>
<p style="text-align:center">အခန်း ၁ မှ ၂၅၀ အထိ</p>
<hr>
{body}
</body></html>"""
out = OUT / "TIME_PARADOX_Complete_250_Chapters.pdf"
HTML(string=html, base_url=str(ROOT)).write_pdf(out)
reader = PdfReader(str(out))
pages = len(reader.pages)
if pages < 1:
    raise SystemExit("PDF has no pages")
print(f"PDF={out}")
print(f"PAGES={pages}")
print(f"BATCHES={len(parts)}")
print(f"CHAPTER_HEADINGS={sum(len(re.findall(r'<h[12][^>]*>.*?အခန်း\\s*\\d+', x, re.S)) for x in parts)}")
print(f"BYTES={out.stat().st_size}")
