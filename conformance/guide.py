"""Follows docs/guide.md to the letter, as a newcomer would: adds its code, runs its commands, and compares what comes back with what it says.

It starts from the project that conformance/another_project.py has just made from the README, because both begin the same way. What it ends with is examples/store.

After another_project.py --published, give this --published too. It then uses the Blood that the guide asks for, and fetches Effect from npm.

--update writes that example anew. --pictures takes the pictures anew, for when our page looks different."""
import json, os, pathlib, re, shutil, socket, subprocess, sys, time

ROOT = pathlib.Path(__file__).resolve().parent.parent
GUIDE, README = [(ROOT / name).read_text() for name in ("docs/guide.md", "README.md")]
STORE, EXAMPLE, PICTURES, PORT = ROOT / "build/another_project/store", ROOT / "examples/store", ROOT / "docs/pictures", 8096
# Where the guide puts what calls the store with Effect.
CALLER = STORE.parent / "caller"
PUBLISHED = "--published" in sys.argv
# another_project.py has done all but the last. That one needs a real agent, so an_agent_rents() stands in for it.
LEFT_OUT = r"blood toolchain install .*|export BLOOD_TOOLCHAIN=.*|blood new store && cd store|blood pkg lock|claude mcp add .*"
ABOVE = "@derive(akimbo.Routes)\n"
# This check opens it anew by itself, so only this notices when a reader isn't told to.
NOT_TOLD = "Somebody who follows the guide has old code running here, because it doesn't say to open the store again after a change: {}"

files, asked, server, stale = {}, {}, None, False


def blood(*args, fails=False):
    ran = subprocess.run(["blood", "--db", f"{STORE}.store", *args], cwd=STORE, capture_output=True, text=True)
    if (ran.returncode != 0) != fails: sys.exit(f"Following the guide, `blood {' '.join(args)}` {'should fail' if fails else 'fails'}:\n{ran.stdout}{ran.stderr}")
    return ran.stdout + ran.stderr


def wait(for_open):
    for _ in range(200):
        with socket.socket() as probe:
            if (probe.connect_ex(("127.0.0.1", PORT)) == 0) == for_open: return
        time.sleep(0.02)
    sys.exit(f"Port {PORT} should be {'open' if for_open else 'free'} by now.")


def close():
    global server
    if server: server.kill(); server.wait(); server = None
    wait(for_open=False)


def build():
    """Builds the store as the guide has it so far, unless nothing is new."""
    global stale
    if not stale: return False
    for name, text in files.items(): (STORE / name).write_text(text)
    blood("build", "-o", "store")
    stale = False
    return True


def serve():
    """Opens the store as it is by now. It remembers what was rented until there's new code."""
    global server
    if build() or not server:
        close()
        server = subprocess.Popen([STORE / "store"])
        wait(for_open=True)


def change(code, lines):
    """Lines with a + are new, and those with a - go. What's around them has to be there, once."""
    for part in lines.split("\n\n"):
        old, new = ["\n".join(line[1:] for line in part.splitlines() if line[0] in kept) for kept in (" -", " +")]
        if code.count(old) != 1: sys.exit(f"The guide changes these lines, but the code has them {code.count(old)} times:\n{old}")
        code = code.replace(old, new)
    return code


def install(command):
    """Stands in for npm, which would fetch Effect from the internet. ./setup has done that for clients/effect."""
    ours = ROOT / "clients/effect"
    version = json.loads((ours / "package.json").read_text())["dependencies"]["effect"]
    wanted, named = f"npm install --prefix ../caller effect@{version}", f"[Effect](https://effect.website) {version.rpartition('.')[0]} "
    if command != wanted or named not in GUIDE: sys.exit(f"The guide should name the Effect that we test with, \"{named}\", and have people install it:\n{wanted}\nIt says:\n{command}")
    shutil.rmtree(CALLER, ignore_errors=True); CALLER.mkdir()
    (CALLER / "node_modules").symlink_to(ours / "node_modules")
    # Like npm's, it doesn't say which type of module this is.
    (CALLER / "package.json").write_text('{ "dependencies": {} }')


def run(command):
    if command == "blood run": return serve()
    if command == "blood test": build(); return blood("test")
    if command.startswith("npm install ") and not PUBLISHED: return install(command)
    if command.startswith("PRINT_"): build()
    elif command.startswith(("curl ", "node ")): serve()
    elif not command.startswith("npm "): sys.exit(f"The guide says `{command}`, and this check doesn't know how to follow that.")
    ran = subprocess.run(command.replace("blood run", "./store"), shell=True, cwd=STORE, capture_output=True, text=True)
    if ran.returncode: sys.exit(f"Following the guide, `{command}` fails:\n{ran.stdout}{ran.stderr}")
    # Node still runs what it finds odd, but the reader sees its warning first.
    if command.startswith("node ") and ran.stderr: sys.exit(f"Following the guide, `{command}` also says:\n{ran.stderr}")
    if command.startswith("curl http"): asked[command] = ran.stdout
    return ran.stdout


def compare(command, said, expected):
    # The guide spreads long JSON over several lines, and leaves out the first part of what `blood test` counts.
    if "\n" in expected: right = json.loads(said) == json.loads(expected)
    elif command == "blood test": right = expected in said
    else: right = said.strip() == expected
    if not right: sys.exit(f"After `{command}` the guide promises:\n{expected}\nIt was:\n{said}")


def an_agent_rents():
    """What an agent sends that got the guide's token."""
    ask = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "rent_film", "arguments": {"id": 1}, "_meta": {"io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {}}}}
    heads = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream", "MCP-Protocol-Version": "2026-07-28", "Mcp-Method": "tools/call", "Mcp-Name": "rent_film", "Authorization": "Bearer ada"}
    said = subprocess.run(["curl", "-s", *[each for name, value in heads.items() for each in ("-H", f"{name}: {value}")], "-d", json.dumps(ask), f"http://127.0.0.1:{PORT}/mcp"], capture_output=True, text=True).stdout
    if '"status":"Rented"' not in said: sys.exit(f"With the token from the guide, an agent can't rent a film: {said}")


def take(step):
    """Takes the pictures in this step anew, of the store as it is by now."""
    names = re.findall(r"\(pictures/(\S+)\.png\)", step)
    if "--pictures" not in sys.argv or not names: return
    serve()
    PICTURES.mkdir(exist_ok=True)
    subprocess.run(["node", "pictures.mjs", PICTURES, *names], cwd=ROOT / "conformance/browser", check=True)


def follow(step):
    global stale
    questions, told, at = 0, True, 0
    for block in re.finditer(r"([^\n]*)\n+```(\w+)\n(.*?)\n```$", step, re.S | re.M):
        words, kind, text = block.groups()
        told, at = told or "pen the store" in step[at:block.start(2)], block.end()
        file = re.search(r"`((?:\.\./caller/)?\w+\.(?:blood|ts))`[^`]*:$", words)
        if file and file[1] == "package.blood": continue
        if kind == "sh":
            for command in text.splitlines():
                told = told or command == "blood run"
                if not told and command.startswith(("curl ", "node ", "claude ")): sys.exit(NOT_TOLD.format(command))
                if not re.fullmatch(LEFT_OUT, command): said, questions = run(command), questions + 1
        elif kind in ("json", "text"): compare(command, said, text)
        else:
            stale, told = True, False
            if file: files[file[1]] = text + "\n"
            elif kind == "diff": files["main.blood"] = change(files["main.blood"], text)
            else: files["main.blood"] = files["main.blood"].replace(ABOVE, f"{text}\n\n{ABOVE}")
    if not told and not questions and "pen the store" not in step[at:]: sys.exit(NOT_TOLD.format(step.splitlines()[0]))
    if stale and not questions:
        # The step doesn't ask anything itself, so all that was asked before should still get the same answer.
        serve()
        for command, before in asked.items():
            now = subprocess.run(command, shell=True, capture_output=True, text=True).stdout
            if now != before: sys.exit(f"After \"{step.splitlines()[0]}\", `{command}` gives another answer:\n{now}")


def typescript(client, folder, code):
    """What an editor would say about rent.ts if this were in it. Nothing means that it's fine."""
    (folder / "rent.ts").write_text(code)
    ran = subprocess.run(["npx", "--no-install", "tsc", *"--ignoreConfig --noEmit --strict --skipLibCheck --target esnext --module preserve --allowImportingTsExtensions".split(), folder / "rent.ts"], cwd=ROOT / "clients" / client, capture_output=True, text=True)
    return ran.stdout + ran.stderr if ran.returncode else ""


def still_in_the_type():
    """Two lines for rent.ts that only fit if its type holds the failures that the guide says, no more and no fewer."""
    says = re.findall(r"`(\w+)`", re.search(r"^The type of `rent` holds .*", GUIDE, re.M)[0])[1:]
    return f"""
type Left = typeof rent extends Effect.Effect<string, infer E, never> ? E extends {{ readonly _tag: infer Tag extends string }} ? Tag : "no tag" : never
const left: Record<Left, true> = {{ {", ".join(f"{each}: true" for each in says)} }}
"""


def advice():
    """What the guide advises for a table that's wrong has to say what's wrong with it."""
    test, says = re.search(r"^  ```rust\n(.*?)\n  ```", GUIDE, re.S | re.M)[1], "PathFieldMissing { operation: OperationName { raw: find_film, type_: store.FindFilm }, field: number }"
    at = STORE / re.search(r"`(\w+_tests\.blood)`, with your own", GUIDE)[1]
    at.write_text(re.sub("^  ", "", test, flags=re.M) + "\n")
    heard = blood("test", at.name, fails=True)
    at.unlink()
    if says not in heard: sys.exit(f"The guide's test for a wrong table should say {says}. It says:\n{heard}")
    # The reason why Effect goes elsewhere.
    linked, says = STORE / "node_modules", re.search(r"`(is a symbolic link.*?)`", GUIDE)[1]
    linked.mkdir(); (linked / "effect").symlink_to(CALLER / "node_modules/effect")
    heard = blood("build", "-o", "store", fails=True)
    shutil.rmtree(linked)
    if says not in heard: sys.exit(f"With a link in its folder, Blood should say `{says}`. It says:\n{heard}")
    if not PUBLISHED: return
    # A terminal without that `export`. A Blood that still takes our version has nothing to say about it.
    ran, says = subprocess.run(["blood", "pkg", "fetch"], cwd=STORE, env={name: value for name, value in os.environ.items() if name != "BLOOD_TOOLCHAIN"}, capture_output=True, text=True), re.search(r"`(older than .*?)`", GUIDE)[1]
    if ran.returncode and says not in ran.stderr: sys.exit(f"Without the line with `export`, Blood should say `{says}`. It says:\n{ran.stderr}")


for what, begins in (("The package.blood", r"Package \{"), ("Which Blood to use", "blood toolchain install ")):
    if re.search(rf"```\w*\n{begins}.*?```", README, re.S)[0] not in GUIDE: sys.exit(f"{what} in docs/guide.md should be the same as in the README.")
for command in (line for page in (GUIDE, README) for block in re.findall(r"```sh\n(.*?)```", page, re.S) for line in block.splitlines()):
    if re.search(r"\s#", command): sys.exit(f"A Mac's Terminal passes a comment on to the command. Say it in words above this one instead: {command}")
if PUBLISHED: os.environ["BLOOD_TOOLCHAIN"] = re.search(r"^export BLOOD_TOOLCHAIN=(.*)$", GUIDE, re.M)[1]; shutil.rmtree(CALLER, ignore_errors=True)
if not (STORE / "package.lock").exists(): sys.exit("Run conformance/another_project.py first. It makes the project that this starts from.")
opening, *steps = re.split(r"^(?=## )", GUIDE, flags=re.M)
try:
    for step in steps:
        follow(step)
        take(step)
        if step.startswith("## 6"): an_agent_rents()
    # The guide opens with a picture of where it ends.
    take(opening)
finally:
    close()
for client, folder, code in (("fetch", STORE, files["rent.ts"]), ("effect", CALLER, files["../caller/rent.ts"] + still_in_the_type())):
    without, whole = typescript(client, folder, re.sub(r" *AlreadyRented: .*\n", "", code)), typescript(client, folder, code)
    if whole or "'AlreadyRented' is missing" not in without: sys.exit(f"TypeScript should accept the guide's rent.ts for {client} and what it says about its type, and miss the line with AlreadyRented once that's gone. It says:\n{whole or without or 'nothing'}")
advice()

for name in ("main.blood", "main_tests.blood"):
    if "--update" in sys.argv: (EXAMPLE / name).write_text(files[name])
    elif (EXAMPLE / name).read_text() != files[name]: sys.exit(f"examples/store/{name} isn't what docs/guide.md leads to. Change the guide, then run ./check --update.")
shown, kept = set(re.findall(r"pictures/([\w-]+\.png)", GUIDE + README)), {each.name for each in PICTURES.glob("*")}
if shown != kept: sys.exit(f"docs/pictures should have the pictures that the guide and the README show, and no others. Missing: {sorted(shown - kept)}. Not used: {sorted(kept - shown)}.")
print("The guide: ok")
