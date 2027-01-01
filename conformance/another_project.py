"""Uses Akimbo as somebody else's project does: fetched from a Git repository, with the package.blood that the README gives.

Blood lets a package that was fetched do less than one in the same workspace. It may not call `dbg`, for one, or choose where output goes. Nothing else we run would notice.

There are three projects. `store` is what the README's steps lead to, and is left built for ./check to start and ask. `apps` holds every app we have, without the framework. That one also hears every lie in conformance/lies, and has to refuse them all. `awslc` is our app for the sign-in tests, changed over to AWS-LC and given a log as the README says, and is left built too. Only there may C code run: our own workspace doesn't allow it.

The README's steps name our last release and the Blood it's for, also when we use a newer Blood ourselves. What we try here is the framework as it is now, under that name.

--awslc makes only the last one. What it needs comes from the internet the first time.

--published does what somebody does who starts today: it types the README's commands, with the Blood that's installed here and our release from GitHub. Only `store` is made then, and it has to answer."""
import os, pathlib, re, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
HERE = ROOT / "build/another_project"
README, WORKSPACE, CHANGELOG, OURS = [(ROOT / name).read_text() for name in ("README.md", "workspace.blood", "CHANGELOG.md", "packages/akimbo/package.blood")]

# A recording without the answer that the workflow asks for.
GAP = '''namespace orders

const NO_ORDER: str = """
{"operation":"cancel_order","ended":"NotYours","kept":[],"arguments":{"id":2},"asker":{"Known":{"subject":"4","scopes":[]}},"heard":[]}
"""

test "a gap" {
    provide { std.sys.SystemStdio, akimbo.Player(NO_ORDER) } { provide { LoadOrder.Replayed } { provide { Orders } { let _ = akimbo.replay(CancelOrder.operation()) } } }
}
'''
WHY = "akimbo: LoadOrder.by_id was asked [2], and the recording has no answer to that"


def only(what, pattern, text):
    found = re.findall(pattern, text, re.S)
    if len(found) != 1: sys.exit(f"The README should have {what} once, not {len(found)} times. This check follows it to the letter.")
    return found[0]


def blood(project, *args, fails=False):
    """Runs Blood in a project. What it builds stays beside the project, so the next time is quicker."""
    keeps = [] if args[0] == "pkg" else ["--db", str(HERE / f"{project.name}.store")]
    ran = subprocess.run(["blood", *keeps, *args], cwd=project, capture_output=True, text=True)
    if (ran.returncode != 0) != fails: sys.exit(f"In a project of its own, `blood {' '.join(args)}` {'should fail' if fails else 'fails'}:\n{ran.stdout}{ran.stderr}")
    return ran.stdout + ran.stderr


def part(heading):
    return README.partition(f"## {heading}\n")[2].partition("\n## ")[0]


def publish(tag):
    """Puts the framework as it is now in a Git repository, under the tag that the README asks for."""
    at = HERE / "akimbo"
    shutil.rmtree(at, ignore_errors=True)
    shutil.copytree(ROOT / "packages/akimbo", at / "packages/akimbo")
    # Always the same names and dates, so the same files make the same commit.
    us = {f"GIT_{who}_{what}": value for who in ("AUTHOR", "COMMITTER") for what, value in (("NAME", "check"), ("EMAIL", "check@example.com"), ("DATE", "2026-01-01T00:00:00Z"))}
    for args in (["init", "-q", "-b", "checked"], ["add", "-A"], ["-c", "commit.gpgsign=false", "commit", "-q", "-m", "Akimbo, as it is now"], ["-c", "tag.gpgsign=false", "tag", tag]):
        subprocess.run(["git", *args], cwd=at, env={**os.environ, **us}, check=True)
    return at.as_uri()


def empty(name):
    """An empty project. Its lock starts as ours, without Akimbo, so nothing has to come from the internet."""
    at = HERE / name
    shutil.rmtree(at, ignore_errors=True); at.mkdir()
    shutil.copy(ROOT / "package.lock", at)
    return at


def as_the_readme_says(manifest, app, change):
    store = empty("store")
    (store / "package.blood").write_text(manifest)
    (store / "main.blood").write_text(subprocess.run(["sed", change, ROOT / app], capture_output=True, text=True, check=True).stdout)
    return store


def as_somebody_who_starts_today():
    """Types the README's commands in one terminal until the app would start, and asks it what the README asks."""
    typed, store = [], HERE / "store"
    for kind, text in re.findall(r"```(\w+)\n(.*?)```", part("Start an app of your own"), re.S):
        typed += text.splitlines() if kind == "sh" else [f"cat > package.blood <<'END'\n{text}END"]
    *before, ask = typed
    if before.pop() != "blood run" or not ask.startswith("curl http"): sys.exit("The README's steps should end with `blood run`, and then a question with curl.")
    shutil.rmtree(store, ignore_errors=True)
    # A new terminal doesn't know which Blood to use, whatever ours knows.
    os.environ.pop("BLOOD_TOOLCHAIN", None)
    # One command on each line, because `set -e` overlooks the first of two with && between them.
    script = "\n".join([*before, "blood --db ../store.store build -o store"]).replace(" && ", "\n")
    if subprocess.run(["bash", "-euo", "pipefail", "-c", script], cwd=HERE).returncode: sys.exit("Somebody who follows the README today gets no further than this.")
    server = subprocess.Popen([store / "store"])
    try: subprocess.run(ask.replace("curl", "curl -sf --retry 9 --retry-connrefused", 1) + " && echo", shell=True, check=True)
    finally: server.kill(); server.wait()


def with_every_app(akimbo):
    """Our own workspace, except that each app fetches Akimbo as the README says instead of finding it next door."""
    apps = empty("apps")
    for folder in ("examples", "conformance/rooms"): shutil.copytree(ROOT / folder, apps / folder)
    (apps / "workspace.blood").write_text(WORKSPACE.replace('"packages/*", ', ""))
    for each in apps.rglob("package.blood"): each.write_text(re.sub(r'Dep \{ name: "akimbo", [^}]*\}', lambda _: akimbo, each.read_text()))
    (apps / "examples/orders/gap_tests.blood").write_text(GAP)
    return apps


def with_awslc(akimbo):
    """`rooms` in a project of its own, with the lines and the names that the README gives for AWS-LC, and for a log."""
    # Our lock knows neither. So what Blood wrote down about them last time comes along, or it would ask GitHub every time.
    last = HERE / "awslc/package.lock"
    known = re.findall(r'    LockedDep \{\n      name: "(?:\w+\.awslc|log)"\n.*?\n    \}\n', last.read_text(), re.S) if last.exists() else []
    awslc = empty("awslc")
    (awslc / "package.lock").write_text((awslc / "package.lock").read_text().replace("  deps: [\n", "  deps: [\n" + "".join(known), 1))
    rooms = awslc / "conformance/rooms"
    shutil.copytree(ROOT / "conformance/rooms", rooms)
    (awslc / "workspace.blood").write_text(re.sub(r"members: \[.*?\]", 'members: ["conformance/rooms"]', WORKSPACE))
    allowed = only("the lines that allow AWS-LC", r'```rust\n((?:Dep \{ name: "\w+\.awslc"[^\n]*\n)+)```', README)
    allowed += only("the line that allows Blood's log", r'```rust\n(Dep \{ name: "log"[^\n]*\n)```', README)
    with_log = only("what an app with a log provides", r"\n( +provide \{ std\.sys\.Host, log\.[^\n]*\n)", README)
    its_log = re.search(r"log\.\w+\(.*?\), ", with_log)[0]
    if with_log.replace(its_log, "") not in (ROOT / "examples/small/main.blood").read_text(): sys.exit(f"Without its log, this should be what examples/small provides:\n{with_log}")
    shown = only("what an app provides with Blood's own cryptography", r"\n(provide \{ akimbo\.Unaudited[^\n]*)\n", README)
    manifest, main = rooms / "package.blood", rooms / "main.blood"
    if only("the line for Blood's own TLS", r'```rust\n(Dep \{ name: "tls"[^\n]*)\n```', README) not in manifest.read_text(): sys.exit("The README and conformance/rooms list `tls` differently.")
    manifest.write_text(re.sub(r'Dep \{ name: "akimbo", [^}]*\}', lambda _: f"{akimbo}\n{allowed}", manifest.read_text()))
    app = main.read_text()
    for ours, theirs in re.findall(r"^\| [^|]+ \| `(\w+\.Unaudited)` \| `([^`]+)` \|$", README, re.M):
        if ours not in app: sys.exit(f"The README says what to provide instead of {ours}, but conformance/rooms doesn't have that.")
        app, shown = app.replace(ours, theirs), shown.replace(ours, theirs)
    if "Unaudited" in app: sys.exit("The README doesn't say what to provide instead of everything Unaudited in conformance/rooms.")
    if f"\n{shown}\n" not in README: sys.exit(f"The README should also show the app with AWS-LC:\n{shown}")
    signs_in = "provide { std.sys.Host, Rooms, Badges,"
    if app.count(signs_in) != 1: sys.exit(f"conformance/rooms should have `{signs_in}` once, for the README's log to go in.")
    main.write_text(app.replace(signs_in, f"provide {{ std.sys.Host, {its_log}Rooms, Badges,"))
    return awslc


def refuses(apps, lies, folder):
    """Puts a file of lies into this folder. Blood has to refuse every line under a `// Refused:`, in the words that it says there, and nothing else."""
    lines, told = (ROOT / f"conformance/lies/{lies}.blood").read_text().splitlines(), apps / folder / "lies.blood"
    wanted = {f"{folder}/lies.blood:{number}:": line.removeprefix("// Refused: ") for number, line in enumerate(lines, 2) if line.startswith("// Refused: ")}
    told.write_text("\n".join(lines) + "\n")
    said = [line for line in blood(apps, "check", ".", "--all-errors", fails=True).splitlines() if "] rejected " in line]
    told.unlink()
    for at, words in wanted.items():
        if not any(at in line and words in line for line in said): sys.exit(f"Blood should refuse {at} {words}\nIt says:\n" + "\n".join(said))
    if len(said) != len(wanted): sys.exit(f"Blood should refuse {len(wanted)} lies, and nothing else. It says:\n" + "\n".join(said))


manifest = only("a package.blood", r"```\w*\n(Package \{.*?)```", README)
address, tag = only("Akimbo's address and a tag", r'url: "(https://github.com/opsydyn/akimbo.git)", tag: "([^"]+)"', manifest)
app, change = only("a line that fetches our smallest app", r"raw\.githubusercontent\.com/opsydyn/akimbo/[^/]+/(\S+) \| sed '([^']+)' > main\.blood", README)
version, its_blood = re.search(r"^## (\S+), for Blood (\S+)$", CHANGELOG, re.M).groups()
our_blood = re.search(r'toolchain: "([^"]*)"', WORKSPACE)[1]
tags = {tag, "v" + re.search(r'version: "([^"]*)"', OURS)[1], *re.findall(r"opsydyn/akimbo/(?:blob/)?([^/]+)/", README)}
if tags != {f"v{version}"} or f'toolchain: "{its_blood}"' not in manifest:
    sys.exit(f"The newest version in CHANGELOG.md is {version}, for Blood {its_blood}. The README's steps and links, and packages/akimbo/package.blood, should say the same.")
if "--release" in sys.argv and its_blood != our_blood: sys.exit(f"CHANGELOG.md says that {version} is for Blood {its_blood}, but this is Blood {our_blood}.")
# Blood refuses an app for an older version of itself, so each terminal has to hear which one to use. The examples come with what's on main.
for heading, its in (("Start an app of your own", its_blood), ("Try the examples", our_blood)):
    lines = f"blood toolchain install {its}\nexport BLOOD_TOOLCHAIN={its}\n"
    if lines not in part(heading): sys.exit(f"In the README, \"{heading}\" should have people use Blood {its}:\n{lines}")

# One Blood can't open what another one built, and only says that it's corrupt. So a new version starts from nothing.
built_with, blood_now = HERE / "blood", its_blood if "--published" in sys.argv else our_blood
if not built_with.exists() or built_with.read_text() != blood_now: shutil.rmtree(HERE, ignore_errors=True)
HERE.mkdir(parents=True, exist_ok=True); built_with.write_text(blood_now)
if "--published" in sys.argv: as_somebody_who_starts_today(); sys.exit(print("Another project, with our release: ok"))
manifest = manifest.replace(address, publish(tag)).replace(f'toolchain: "{its_blood}"', f'toolchain: "{our_blood}"')
akimbo = only("Akimbo as a dependency", r'Dep \{ name: "akimbo", source: \.Git \{[^}]*\}[^}]*\}', manifest)
awslc, builds = with_awslc(akimbo), ("build", "rooms.main", "-o", "rooms")
if "--awslc" in sys.argv: blood(awslc, "pkg", "lock"); blood(awslc, *builds); sys.exit(print("Another project, with AWS-LC and a log: built"))
store, apps = as_the_readme_says(manifest, app, change), with_every_app(akimbo)
# One after the other, because they share a cache.
for each in (store, apps, awslc): blood(each, "pkg", "lock")
with ThreadPoolExecutor() as all_at_once:
    for each in [all_at_once.submit(blood, *what) for what in ((store, "build", "-o", "store"), (apps, "check", "."), (awslc, *builds))]: each.result()
said = blood(apps, "test", "examples/orders/gap_tests.blood", fails=True)
if WHY not in said or "refused=0" not in said: sys.exit(f"A gap in a recording should say:\n{WHY}\nIt says:\n{said}")
for lies, folder in (("helpers", "examples/orders"), ("unions", "examples/orders"), ("orders", "examples/orders"), ("storage", "examples/accounts/storage")): refuses(apps, lies, folder)
print("Another project: ok")
