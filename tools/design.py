"""Checks that the code keeps to docs/language.md and docs/context-map.md, by reading the tables in them."""
import re, subprocess, sys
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
def framework(): return sorted(p for p in SOURCE.glob("*.blood") if p.name != "package.blood")
def blood_files(): return sorted(p for top in ("packages", "examples", "conformance") for p in (ROOT / top).rglob("*.blood") if p.is_file() and p.name != "package.blood")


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
    # Blood's names are public unless they say `priv`.
    public = r"^(?:@\w+(?:\([^\n]*?\))?[ ]+)*(?:pub )?(?:linear |shareable )*(?:struct|enum|trait|service|layer|type) ([A-Z]\w*)"
    for path in framework():
        # The TypeScript in `fetch.blood` has types too, but they're the client's.
        code = re.sub(r'""".*?"""', '""', path.read_text(), flags=re.S)
        for name in re.findall(public, code, re.M): declared[name] = path.name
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

CAPS = "caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler]"  # What Blood's `http` asks for.
ASKS = {"http": ", " + CAPS, "tls": ", caps: [.Fs]"}


def check_layers():
    """Builds each layer as a package of its own, so Blood checks both what it uses and what it keeps private."""
    rows = {name: (ticked(files), [] if uses == "nothing" else uses.split(", "), ticked(packages)) for name, files, uses, packages in table(MAP, "Layer")}
    wrong, home = [], {}
    for name, (files, uses, _) in rows.items():
        for file in files:
            if file in home: wrong.append(f"{file} is in two layers: {home[file]} and {name}")
            if not (SOURCE / file).is_file(): wrong.append(f"docs/context-map.md: {file} doesn't exist")
            home[file] = name
        for other in uses:
            if other not in rows: wrong.append(f"docs/context-map.md: {name} may use {other}, which isn't a layer")
    for path in framework():
        if path.name not in home: wrong.append(f"{path.name} is in no layer. Add it to docs/context-map.md")
    if wrong: return wrong, ""

    def reach(name, above=()):
        if name in above: sys.exit(f"docs/context-map.md: {' > '.join([*above, name])} goes round in a circle.")
        return {name}.union(*(reach(other, (*above, name)) for other in rows[name][1]))

    packages = {}
    for name, (files, _, outside) in rows.items():
        deps = [f'Dep {{ name: "layer.{other.lower()}"{next((ASKS[each] for each in ASKS if each in rows[other][2]), "")} }}' for other in sorted(reach(name) - {name})]
        deps += [f'Dep {{ name: "{each}", source: .Blood{ASKS.get(each, "")} }}' for each in outside]
        closed = "" if outside else ", caps: []"
        manifest = f'Package {{ name: "layer.{name.lower()}", src: ".", deps: [{", ".join(deps)}]{closed} }}\n'
        packages[name] = {"package.blood": manifest} | {file: (SOURCE / file).read_text() for file in files}
    return sealed("layers", {name: reach(name) for name in rows}, packages)


def check_accounts():
    """The example's packages. JSON and the host are in Blood's standard library, so we look for those in the domain ourselves."""
    home = ROOT / "examples/accounts"
    packages = {name: {p.name: p.read_text() for p in (home / name).glob("*.blood")} for name in ("domain", "storage", "database")}
    wrong, summary = sealed("accounts packages", {"domain": {"domain"}, "storage": {"domain", "storage"}, "database": {"domain", "database"}}, packages)
    wrong += [f"examples/accounts/domain/{file}:{number}: the domain knows neither JSON nor the host. Put this in the wire or in a storage"
        for file, text in packages["domain"].items() for number, line in enumerate(text.splitlines(), 1) if file != "package.blood" and re.search(r"\b[Jj]son|\bstd\.sys\b", line)]
    return wrong, summary


def sealed(kind, reach, packages):
    """Checks each package in a workspace that holds only what it may use.

    One workspace for all of them isn't enough: there, Blood lets a package use any other, declared or not."""
    def check(name):
        stage = ROOT / "build/sealed" / name.lower()
        members = sorted(reach[name])
        wanted = {f"{each.lower()}/{file}": text for each in members for file, text in packages[each].items()}
        wanted["workspace.blood"] = re.sub(r"members: \[.*?\]", "members: [" + ", ".join(f'"{each.lower()}"' for each in members) + "]", (ROOT / "workspace.blood").read_text())
        # Blood wants exactly the grants that are needed: none without `http`, and `tls` only where nobody lists it as a dependency.
        manifests = "".join(packages[each]["package.blood"] for each in members)
        grants = r"(\n +Grant \{ via: \[\"http\", )(\"schedule\".*)"
        if 'name: "http"' not in manifests: wanted["workspace.blood"] = re.sub(r"\n +Grant \{ via: \[\"http\".*", "", wanted["workspace.blood"])
        elif 'name: "tls"' not in manifests: wanted["workspace.blood"] = re.sub(grants, r'\1\2\1"tls"], source: .Blood, caps: [.Fs] }', wanted["workspace.blood"])
        if fill(stage, wanted): blood("pkg", "lock", at=stage)
        made = blood("check", ".", "--all-errors", at=stage)
        return [] if made.returncode == 0 else [f"{name} uses something it may not, or a name another package keeps private:\n{(made.stdout + made.stderr).strip()}"]

    with ThreadPoolExecutor(2) as pool: wrong = sum(pool.map(check, packages), [])
    return wrong, f"{len(packages)} {kind}, each sealed off from what it may not use"


def blood(*words, at): return subprocess.run(["blood", *words], cwd=at, capture_output=True, text=True)


def fill(folder, files):
    """Makes the folder hold exactly these, and says whether a manifest changed. What hasn't changed isn't touched, so Blood needn't check it again."""
    manifests = False
    for path in [p for p in folder.rglob("*.blood") if p.is_file() and ".blood" not in p.relative_to(folder).parts]:
        if str(path.relative_to(folder)) not in files: path.unlink()
    for name, text in files.items():
        path = folder / name
        if path.is_file() and path.read_text() == text: continue
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        manifests = manifests or path.name in ("package.blood", "workspace.blood")
    return manifests


failed = False
for check in (check_language, check_layers, check_accounts):
    wrong, summary = check()
    print("\n".join(wrong) or summary)
    failed = failed or bool(wrong)
sys.exit(failed)
