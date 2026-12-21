from pathlib import Path
root = Path("out")
count = 0
for file in root.rglob("*.html"):
    if file.name == "404.html" or "_not-found" in file.parts or (file.parent == root and file.name.startswith("google") and file.name.endswith(".html")):
        continue
    s = file.read_text(encoding="utf8")
    if "</body>" not in s:
        raise SystemExit(f"Missing HTML body: {file}")
    s = s.replace("</body>", '<script src="/_ss/visit.js?v=3" defer></script></body>', 1)
    file.write_text(s, encoding="utf8")
    count += 1
print(f"Pageview script added to {count} public HTML pages")
