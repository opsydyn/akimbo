"""Breaks things on real servers, and reads what whoever runs them gets to hear: on standard error, or from the log that the README gives an app. The callers may hear none of it.

The README shows what `accounts` says when the disk is full, and that has to be true. A disk is hard to fill, so here it gets a file that may not grow.

The rest is about `rooms`, once as it is and once with that log: it has a door that's stuck, and a token that nobody can check. There the README's lines only have to say something else."""
import json, os, pathlib, re, resource, socket, subprocess, sys, tempfile, time, urllib.error, urllib.request

ACCOUNTS, PRINTS, LOGS = sys.argv[1:]
ROOT = pathlib.Path(__file__).resolve().parent.parent
README = (ROOT / "README.md").read_text()
SHOWN = README.partition("## When something breaks\n")[2].partition("\n## ")[0]
META = {"io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": {"name": "check", "version": "1"}, "io.modelcontextprotocol/clientCapabilities": {}}


def listening():
    try: socket.create_connection(("127.0.0.1", 8096), 1).close(); return True
    except OSError: return False


def wait_until(ready, why):
    for _ in range(100):
        if ready(): return
        time.sleep(0.05)
    sys.exit(why)


def asks(path, body, more={}):
    """The status, and everything else that comes back."""
    request = urllib.request.Request("http://127.0.0.1:8096" + path, json.dumps(body).encode(), {"Content-Type": "application/json", "Accept": "application/json, text/event-stream", **more})
    try: answer = urllib.request.urlopen(request, timeout=5)
    except urllib.error.HTTPError as error: answer = error
    with answer: return answer.status, f"{answer.headers}{answer.read().decode()}"


def close(room, token):
    """A person and then an agent ask `rooms` to close a room."""
    who, call = {"Authorization": f"Bearer {token}"}, {"name": "close_room", "arguments": {"room": room, "why": "a leak"}, "_meta": META}
    yield asks(f"/rooms/{room}/close", {"why": "a leak"}, who)
    yield asks("/mcp", {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": call}, {**who, "MCP-Protocol-Version": "2026-07-28", "Mcp-Method": "tools/call", "Mcp-Name": "close_room"})


def said_by(app, ask, secret, statuses, **more):
    """What the app says while `ask` breaks things. Each caller has to hear that it's our fault, and nobody the secret."""
    # Linux keeps a dead server's port open for about 10 ms, because Blood's server uses io_uring.
    wait_until(lambda: not listening(), "Port 8096 is in use.")
    server = subprocess.Popen([app], stderr=subprocess.PIPE, text=True, **more)
    try:
        wait_until(listening, "The server didn't start.")
        heard = ask()
    finally:
        server.kill()
        said = server.communicate()[1]
    assert [status for status, _ in heard] == statuses, heard
    # An agent hears about a tool that broke in an ordinary answer, which has to say so.
    for status, told in heard: assert "Internal Server Error" in told and not re.search(secret, told) and (status == 500 or '"isError":true' in told), told
    return re.sub(r'"ts":"\d{4}-\d\d-\d\dT[\d:.]+Z"', '"ts":"then"', said)


def shown(kind):
    found = re.findall(rf"```{kind}\n(.*?)```", SHOWN, re.S)
    if len(found) != 1: sys.exit(f"The README should show one piece of {kind} under \"When something breaks\", not {len(found)}. This check follows it to the letter.")
    return re.sub(r'"ts":"[^"]*"', '"ts":"then"', found[0])


def same(app, said, wanted):
    if said != wanted: sys.exit(f"{app} should say, as the README shows:\n{wanted}It says:\n{said}")


printed, logged = shown("text"), shown("json")
with tempfile.NamedTemporaryFile() as full:
    sign_up = lambda: [asks("/accounts", {"name": "Ada", "email": "ada@x.io"})]
    # Python ignores the signal that comes with this limit. So does the app, as long as nobody restores it.
    limits = {"preexec_fn": lambda: resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0)), "restore_signals": False}
    said = said_by(ACCOUNTS, sign_up, "saved|large", [500], env={**os.environ, "ACCOUNTS_FILE": full.name, "ACCOUNTS_DB": ""}, **limits)
    same(ACCOUNTS, said.replace("File too large", "No space left on device"), printed)

why, what = re.search(r'"why":"([^"]*)"', logged)[1], "register_account is broken"
broken = lambda line: line.replace(why, "the door is stuck").replace("register_account", "close_room")
unsure = lambda line: line.replace(why, "the badge reader is on fire").replace(what, "couldn't tell who's asking").replace("register_account", "close_room")
both = lambda line: line + line.replace("akimbo.http", "akimbo.mcp")
for app, line in ((PRINTS, printed), (LOGS, logged)):
    same(app, said_by(app, lambda: [*close("cellar", "staff"), *close("blue", "unlucky")], "stuck|fire", [500, 200, 500, 500]), both(broken(line)) + both(unsure(line)))
print("What went wrong: ok, we hear why and nobody else does")
