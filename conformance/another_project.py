"""Uses Akimbo as somebody else's project does: fetched from a Git repository, with the package.blood that the README gives.

Blood lets a package that was fetched do less than one in the same workspace. It may not call `dbg`, for one, or choose where output goes. Nothing else we run would notice.

There are two projects. `store` is what the README's steps lead to, and is left built for ./check to start and ask. `apps` holds every app we have, without the framework.

The README's steps name our last release and the Blood it's for, also when we use a newer Blood ourselves. What we try here is the framework as it is now, under that name."""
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


def with_every_app(akimbo):
    """Our own workspace, except that each app fetches Akimbo as the README says instead of finding it next door."""
    apps = empty("apps")
    for folder in ("examples", "conformance/rooms"): shutil.copytree(ROOT / folder, apps / folder)
    (apps / "workspace.blood").write_text(WORKSPACE.replace('"packages/*", ', ""))
    for each in apps.rglob("package.blood"): each.write_text(re.sub(r'Dep \{ name: "akimbo", [^}]*\}', lambda _: akimbo, each.read_text()))
    (apps / "examples/orders/gap_tests.blood").write_text(GAP)
    return apps


manifest = only("a package.blood", r"```\w*\n(Package \{.*?)```", README)
address, tag = only("Akimbo's address and a tag", r'url: "(https://github.com/opsydyn/akimbo.git)", tag: "([^"]+)"', manifest)
app, change = only("a line that fetches our smallest app", r"raw\.githubusercontent\.com/opsydyn/akimbo/[^/]+/(\S+) \| sed '([^']+)' > main\.blood", README)
version, its_blood = re.search(r"^## (\S+), for Blood (\S+)$", CHANGELOG, re.M).groups()
our_blood = re.search(r'toolchain: "([^"]*)"', WORKSPACE)[1]
tags = {tag, "v" + re.search(r'version: "([^"]*)"', OURS)[1], *re.findall(r"opsydyn/akimbo/(?:blob/)?([^/]+)/", README)}
if tags != {f"v{version}"} or f'toolchain: "{its_blood}"' not in manifest:
    sys.exit(f"The newest version in CHANGELOG.md is {version}, for Blood {its_blood}. The README's steps and links, and packages/akimbo/package.blood, should say the same.")
if "--release" in sys.argv and its_blood != our_blood: sys.exit(f"CHANGELOG.md says that {version} is for Blood {its_blood}, but this is Blood {our_blood}.")

HERE.mkdir(parents=True, exist_ok=True)
manifest = manifest.replace(address, publish(tag)).replace(f'toolchain: "{its_blood}"', f'toolchain: "{our_blood}"')
store = as_the_readme_says(manifest, app, change)
apps = with_every_app(only("Akimbo as a dependency", r'Dep \{ name: "akimbo", source: \.Git \{[^}]*\}[^}]*\}', manifest))
# One after the other, because they share a cache.
for each in (store, apps): blood(each, "pkg", "lock")
with ThreadPoolExecutor() as both:
    for each in [both.submit(blood, store, "build", "-o", "store"), both.submit(blood, apps, "check", ".")]: each.result()
said = blood(apps, "test", "examples/orders/gap_tests.blood", fails=True)
if WHY not in said or "refused=0" not in said: sys.exit(f"A gap in a recording should say:\n{WHY}\nIt says:\n{said}")
print("Another project: ok")
