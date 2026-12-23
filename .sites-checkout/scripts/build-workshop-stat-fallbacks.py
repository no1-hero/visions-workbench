"""Draw original stat fallbacks as compact, engraved gold-square emblems."""
from pathlib import Path

# Solid shapes and open negative space survive the actual 16 px rendering size.
glyphs = {
    "healing-power": "M10 5h4v5h5v4h-5v5h-4v-5H5v-4h5z",
    "man-eater": "M12 5a2.25 2.25 0 1 0 0 4.5A2.25 2.25 0 0 0 12 5zM8 15a4 4 0 0 1 8 0v3H8zM5 8l1.7 1.7-1.2 1.2L4 9.4zM19 8l1 1.4-1.5 1.5-1.2-1.2z",
    "range": "M4.5 15l4-4 1.15 1.15L7.8 14h8.4l-1.85-1.85L15.5 11l4 4-4 4-1.15-1.15L16.2 16H7.8l1.85 1.85L8.5 19zM11 5h2v6h-2z",
    "dmax": "M5 18V9h2.4v9zM9 18V12h2.4v6zM13 18v-7h-1.6L16.7 5l4.3 6H19v7z",
}
frame = """<defs><linearGradient id="rim" x2="0" y2="1"><stop stop-color="#f4e8b6"/><stop offset=".38" stop-color="#b8a063"/><stop offset="1" stop-color="#614722"/></linearGradient><linearGradient id="face" x2="0" y2="1"><stop stop-color="#fff2b6"/><stop offset=".49" stop-color="#e0ca83"/><stop offset="1" stop-color="#a0834b"/></linearGradient></defs><rect x=".9" y=".9" width="22.2" height="22.2" rx="3.1" fill="#21190e"/><rect x="2" y="2" width="20" height="20" rx="2.1" fill="url(#rim)"/><rect x="3" y="3" width="18" height="18" rx="1.5" fill="url(#face)"/><path d="M4.4 5.3V4.5h14.9" fill="none" stroke="#fff6c8" stroke-opacity=".78" stroke-width=".7"/><path d="M4.8 19.5h14.4" fill="none" stroke="#624527" stroke-opacity=".5" stroke-width=".7"/>"""
for name, glyph in glyphs.items():
    body = f'<path d="{glyph}" fill="#251b0d"/>'
    Path("worker/art", f"stat-{name}.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">{frame}{body}</svg>\n')
