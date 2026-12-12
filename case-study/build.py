"""Regenerate case-study/index.html from docs/case-study.md.  Usage: python case-study/build.py (needs `pip install markdown`)."""
import re
import shutil
from pathlib import Path

import markdown

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "case-study"
IMAGES = ["assistant", "compare", "evaluation", "financials-dark", "landing", "overview-dark", "overview-light", "overview-mobile", "report-pdf"]
REPO = "https://github.com/Shibiriyani/aigraveyard/blob/main/docs/"

CSS = """
  :root { --page:#eef0ec; --panel:#fff; --ink:#171c20; --ink2:#4b545b; --ink3:#5b646b; --rule:#d9ddd7; --accent:#46651c; --soft:#e5ecd8; }
  @media (prefers-color-scheme: dark) { :root { --page:#111517; --panel:#191e21; --ink:#e6e9e6; --ink2:#aab2b7; --ink3:#8b949a; --rule:#2a3135; --accent:#a6c66e; --soft:#243015; } }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--page); color:var(--ink); font:17px/1.65 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 760px; margin: 0 auto; padding: 56px 22px 96px; }
  h1 { font-family: Georgia, "Times New Roman", serif; font-weight: 500; font-size: clamp(30px, 5vw, 44px); line-height: 1.12; letter-spacing: -0.01em; margin: 0 0 12px; }
  h2 { font-family: Georgia, "Times New Roman", serif; font-weight: 500; font-size: 26px; margin: 52px 0 12px; padding-top: 18px; border-top: 1px solid var(--rule); }
  p, li { color: var(--ink2); } strong { color: var(--ink); }
  a { color: var(--accent); text-underline-offset: 2px; }
  blockquote { margin: 22px 0; padding: 12px 16px; background: var(--soft); border-left: 3px solid var(--accent); border-radius: 4px; }
  blockquote p { margin: 0; color: var(--ink); font-size: 15px; }
  img { display:block; width: calc(100% + 120px); max-width: 100vw; margin: 26px -60px; border: 1px solid var(--rule); border-radius: 6px; height: auto; }
  @media (max-width: 900px) { img { width: 100%; margin: 22px 0; } }
  table { width: 100%; border-collapse: collapse; font-size: 14.5px; margin: 16px 0; display: block; overflow-x: auto; }
  th, td { text-align: left; vertical-align: top; padding: 8px 10px; border-bottom: 1px solid var(--rule); }
  th { color: var(--ink3); font-weight: 600; } td { color: var(--ink2); }
  pre { background: var(--panel); border: 1px solid var(--rule); border-radius: 6px; padding: 14px; overflow-x: auto; font-size: 13px; line-height: 1.5; }
  code { font-size: 0.9em; }
  main > p:first-of-type { color: var(--ink3); font-size: 15px; }
"""


def main() -> None:
    md = (ROOT / "docs" / "case-study.md").read_text().replace("(screenshots/", "(images/")
    md = re.sub(r"\]\(([a-z0-9-]+\.md)\)", lambda m: f"]({REPO}{m.group(1)})", md)
    body = markdown.markdown(md, extensions=["tables", "fenced_code"]).replace("<img ", '<img loading="lazy" ')
    (OUT / "images").mkdir(exist_ok=True)
    for name in IMAGES:
        shutil.copy(ROOT / "docs" / "screenshots" / f"{name}.png", OUT / "images" / f"{name}.png")
    (OUT / "index.html").write_text(f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AIgraveyard case study, Shivani Puram</title>
<meta name="description" content="Case study: AIgraveyard, an explainable AI investment evaluation platform built with Next.js, FastAPI and PostgreSQL. All sample data is fictional.">
<style>{CSS}</style>
</head>
<body>
<main>
{body}
</main>
</body>
</html>
""")
    print("Wrote", OUT / "index.html")


if __name__ == "__main__":
    main()
