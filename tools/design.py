"""Checks that the code keeps to docs/language.md and docs/context-map.md, by reading the tables in them."""
import os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "packages/akimbo"
LANGUAGE, MAP = ROOT / "docs/language.md", ROOT / "docs/context-map.md"


def table(page, first):
    """The rows under the header that starts with `first`."""
    lines = page.read_text().splitlines()
    start = next((i for i, line in enumerate(lines) if line.startswith(f"| {first} |")), None)
    if start is None: sys.exit(f"{page.name} has no table that starts with '{first}'.")
    rows = []
    for line in lines[start + 2:]:
        if not line.startswith("|"): break
        rows.append([cell.strip() for cell in line.strip("|").split("|")])
    return rows


def ticked(cell): return re.findall(r"`([^`]+)`", cell)
def blood_files(): return sorted(p for p in SOURCE.rglob("*.blood") if p.name != "package.blood" and ".blood" not in p.relative_to(SOURCE).parts)


# The shared language

def spoken(text):
    """`RouteTable` and `route_table` are both said "route table"."""
    return re.sub(r"[_\-\s]+", " ", re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", text)).lower()


def check_language():
    wrong, owner = [], {}
    for term, _, code in table(LANGUAGE, "Term"):
        if code.startswith("`"):
            for name in ticked(code):
                if name in owner: wrong.append(f"`{name}` belongs to two terms: {owner[name]} and {term}")
                owner[name] = term

    declared = {}
    for path in SOURCE.glob("*.blood"):
        for name in re.findall(r"^pub (?:linear )?(?:struct|enum|trait|service|layer) ([A-Z]\w*)", path.read_text(), re.M): declared[name] = path.name
    for name in sorted(declared.keys() - owner.keys()): wrong.append(f"{declared[name]}: `{name}` belongs to no term in docs/language.md")
    for name in sorted(owner.keys() - declared.keys()): wrong.append(f"docs/language.md: `{name}` is not a public type any more")

    others = ticked(next(line for line in LANGUAGE.read_text().splitlines() if line.startswith("Names we have to spell")))
    pages = [p for p in [*ROOT.glob("*.md"), *ROOT.glob("docs/**/*.md")] if p != LANGUAGE]
    for path in [*blood_files(), *pages]:
        for number, line in enumerate(path.read_text().splitlines(), 1):
            for name in others: line = line.replace(name, "")
            for old, new, _ in table(LANGUAGE, "Don't say"):
                if re.search(rf"\b{old}s?\b", spoken(line)): wrong.append(f"{path.relative_to(ROOT)}:{number}: say {new}, not {old}")
    return wrong, f"{len(owner)} public types, each with one term"


# The layers

def check_layers():
    rows = {name: (ticked(files), [] if uses == "nothing" else uses.split(", "), ticked(packages)) for name, files, uses, packages in table(MAP, "Layer")}
    wrong, home = [], {}
    for name, (files, uses, _) in rows.items():
        for file in files:
            if file in home: wrong.append(f"{file} is in two layers: {home[file]} and {name}")
            if not (SOURCE / file).is_file(): wrong.append(f"docs/context-map.md: {file} doesn't exist")
            home[file] = name
        for other in uses:
            if other not in rows: wrong.append(f"docs/context-map.md: {name} may use {other}, which isn't a layer")
    for path in blood_files():
        if str(path.relative_to(SOURCE)) not in home: wrong.append(f"{path.relative_to(SOURCE)} is in no layer. Add it to docs/context-map.md")
    if wrong: return wrong, ""

    def reach(name, above=()):
        if name in above: sys.exit(f"docs/context-map.md: {' > '.join([*above, name])} goes round in a circle.")
        return {name}.union(*(reach(other, (*above, name)) for other in rows[name][1]))

    def alone(name):
        files, packages = [f for layer in reach(name) for f in rows[layer][0]], rows[name][2]
        if len(files) == len(home): return []  # The whole package, which `blood check` has already seen.
        stage = ROOT / "build/layers" / name.lower().replace(" ", "-")
        fill(stage, {file: (SOURCE / file).read_text() for file in files}
            | {"package.blood": manifest(packages)}
            | ({"package.lock": (SOURCE / "package.lock").read_text()} if packages else {}))
        made = subprocess.run(["blood", "check", "."], cwd=stage, capture_output=True, text=True)
        return [] if made.returncode == 0 else [f"{name} doesn't build with only what it may use:\n" + (made.stdout + made.stderr).strip()]

    with ThreadPoolExecutor(os.cpu_count()) as pool: wrong = [w for found in pool.map(alone, rows) for w in found]
    return wrong, f"{len(rows)} layers, each built with only what it may use"


def fill(folder, files):
    """Makes the folder hold exactly these. What hasn't changed isn't touched, so Blood needn't check it again."""
    for path in [p for p in folder.rglob("*") if p.is_file()]:
        if str(path.relative_to(folder)) not in files: path.unlink()
    for name, text in files.items():
        path = folder / name
        if path.is_file() and path.read_text() == text: continue
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)


def manifest(packages):
    """The package file, with no entry and only these dependencies."""
    text = re.sub(r"^ *entry:.*\n", "", (SOURCE / "package.blood").read_text(), flags=re.M)
    if not packages: return re.sub(r"^ *deps: \[.*?^    \]\n", "    caps: []\n", re.sub(r"^ *//.*\n *grants: \[.*?^    \]\n", "", text, flags=re.M | re.S), flags=re.M | re.S)
    return "".join(line for line in text.splitlines(True) if not (dep := re.search(r'Dep \{ name: "([^"]+)"', line)) or dep[1] in packages)


failed = False
for check in (check_language, check_layers):
    wrong, summary = check()
    print("\n".join(wrong) or summary)
    failed = failed or bool(wrong)
sys.exit(failed)
