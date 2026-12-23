"""Original circular piercing marks, using the native non-elemental medallions as reference."""
from pathlib import Path

# The large filled silhouette identifies the stat. A small corner arrow
# identifies the piercing family without bisecting and obscuring the shape.
glyphs = {
    "def": '<path d="M11 5l6 2v5c0 3-2 5.3-6 7-4-1.7-6-4-6-7V7l6-2z"/>',
    "spr": '<path d="M11 4l5 7-5 8-5-8z"/><path d="M11 8l2.2 3.2-2.2 3.3-2.2-3.3z" fill="#141414"/>',
    "slash": '<path d="M6 17l2-4 6-8 2.5-.9-.6 3-6.1 8.7L6 17zM5.1 13.3l5 3.4-.9 1.4-5-3.4z"/>',
    "pierce": '<path d="M11 5l4.5 6-2.8-.6v8.3H9.3v-8.3l-2.8.6z"/>',
    "strike": '<path d="M5 12V9l2.4-2.3L9 8l1.6-1.5 1.6 1.4 1.7-.7 2.6 2.5-.5 4.6-3 4.2H8.6z"/><path d="M6.8 10h7.3" fill="none" stroke="#141414" stroke-width=".85"/>',
    "missile": '<path d="M4.5 7.5l1.6 1.2 9.1 2.9V9l4 4-4 4v-2.6l-9.3-2.9L4.5 13z"/><path d="M4.7 16.3l6.8 1.7" fill="none" stroke="#eee9dc" stroke-width="1.25"/>',
    "magic": '<path d="M11 5l1.6 4.3L17 11l-4.4 1.7L11 17l-1.7-4.3L5 11l4.3-1.7zM5.8 15l.8 1.5 1.5.7-1.5.7L5.8 19 5 17.9l-1.2-.7 1.2-.7z"/>',
    "physical-dr": '<path d="M4.7 8h12v3.1h-12zm0 4.1h5.5v3H4.7zm6.5 0h5.5v3h-5.5zm-6.5 4h12v2.5h-12z"/>',
    "magic-dr": '<path d="M5.5 14.3a5.7 5.7 0 0 1 11.4 0v2.3H5.5zM4.5 17.3h13.4V19H4.5zM11.2 5l1.3 2.8H9.9z"/><circle cx="11.2" cy="13.3" r="1.75" fill="#141414"/>',
    "unit": '<circle cx="10.7" cy="8.2" r="2.3"/><path d="M6.5 15.1a4.2 4.2 0 0 1 8.4 0v3H6.5z"/>',
    "area": '<path d="M5 7h4.7v4.7H5zm6.6 0h4.7v4.7h-4.7zM5 13.5h4.7v4.7H5zm6.6 0h4.7v4.7h-4.7z"/>',
}
ring = """<defs><linearGradient id="steel" x2="0" y2="1"><stop stop-color="#f4eee2"/><stop offset=".42" stop-color="#787570"/><stop offset="1" stop-color="#ded7ca"/></linearGradient><radialGradient id="face"><stop stop-color="#393632"/><stop offset="1" stop-color="#121211"/></radialGradient></defs><circle cx="12" cy="12" r="11.4" fill="#171614"/><circle cx="12" cy="12" r="10.65" fill="url(#face)" stroke="url(#steel)" stroke-width="1.15"/><circle cx="12" cy="12" r="9.1" fill="none" stroke="#d9d1c0" stroke-opacity=".30" stroke-width=".5"/>"""
notch = '<path d="M16 9l4-4m-3.1 0h3.1v3.1" fill="none" stroke="#151412" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 9l4-4m-3.1 0h3.1v3.1" fill="none" stroke="#f3e9d4" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>'
for kind, shape in glyphs.items():
    body = f'<g fill="#eee9dc">{shape}</g>{notch}'
    Path("worker/art",f"stat-{kind}-pen.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">{ring}{body}</svg>\n')
