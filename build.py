from pathlib import Path

root = Path(__file__).resolve().parent
src = root / "src"
template = (src / "index.template.html").read_text(encoding="utf-8")
css = (src / "style.css").read_text(encoding="utf-8")
js = (src / "game.js").read_text(encoding="utf-8")

if "/*__CSS__*/" not in template or "/*__JS__*/" not in template:
    raise SystemExit("template markers missing")

out = template.replace("/*__CSS__*/", css).replace("/*__JS__*/", js)
target = root / "index.html"
target.write_text(out, encoding="utf-8")
print(f"built {target} ({len(out):,} chars)")
