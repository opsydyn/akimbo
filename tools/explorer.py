"""Packs explorer/ into packages/akimbo/explorer_files.blood, because Blood can't put a file in a program."""
import base64
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent / "explorer"


def data(name, kind): return f"data:{kind};base64," + base64.b64encode((HERE / "art" / name).read_bytes()).decode()
def blood(text): return '"' + text.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n").replace("$", "$$") + '"'


files = {
    "STYLE": (HERE / "page.css").read_text().replace("@JERSEY@", data("jersey.woff2", "font/woff2")),
    # One script, with the hall first because the page uses it
    "CODE": ((HERE / "crypt.js").read_text() + (HERE / "page.js").read_text()).replace("@GUN@", data("gun.png", "image/png")),
    "LOGO": data("word.png", "image/png"),
    "ICON": data("icon.png", "image/png"),
}
print("/// Generated from `explorer/` by `tools/explorer.py`. Do not edit.\nnamespace akimbo\n")
for name, text in files.items(): print(f"const EXPLORER_{name}: str = {blood(text)}")
