"""Breaks something at both doors of `rooms`, and reads what whoever runs it gets to hear: on standard error, and from the log that the README gives it. It has to be just what the README shows. The callers may hear none of it."""
import json, pathlib, re, socket, subprocess, sys, time, urllib.error, urllib.request

PRINTS, LOGS = sys.argv[1:]
README = (pathlib.Path(__file__).resolve().parent.parent / "README.md").read_text()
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


def breaks(path, body, more={}):
    """Nobody can check this token: see `Badges` in conformance/rooms/main.blood."""
    headers = {"Authorization": "Bearer unlucky", "Content-Type": "application/json", "Accept": "application/json, text/event-stream", **more}
    try: urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:8096" + path, json.dumps(body).encode(), headers), timeout=5)
    except urllib.error.HTTPError as answer:
        heard = answer.read().decode()
        assert answer.code == 500 and "Internal Server Error" in heard and "fire" not in heard, (path, answer.code, heard)
        return
    sys.exit(f"{path} should have broken.")


def said_by(app):
    """What it says while a person and then an agent ask it to close a room."""
    # Linux keeps a dead server's port open for about 10 ms, because Blood's server uses io_uring.
    wait_until(lambda: not listening(), "Port 8096 is in use.")
    server = subprocess.Popen([app], stderr=subprocess.PIPE, text=True)
    try:
        wait_until(listening, "The server didn't start.")
        breaks("/rooms/blue/close", {"why": "a leak"})
        call = {"name": "close_room", "arguments": {"room": "blue", "why": "a leak"}, "_meta": META}
        breaks("/mcp", {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": call}, {"MCP-Protocol-Version": "2026-07-28", "Mcp-Method": "tools/call", "Mcp-Name": "close_room"})
    finally:
        server.kill()
        said = server.communicate()[1]
    return said


def timeless(lines): return re.sub(r'"ts":"\d{4}-\d\d-\d\dT[\d:.]+Z"', '"ts":"then"', lines)


def shown(kind):
    found = re.findall(rf"```{kind}\n(.*?)```", SHOWN, re.S)
    if len(found) != 1: sys.exit(f"The README should show one piece of {kind} under \"When something breaks\", not {len(found)}. This check follows it to the letter.")
    return timeless(found[0])


printed, logged = shown("text"), shown("json")
for app, wanted in ((PRINTS, printed * 2), (LOGS, logged + logged.replace("akimbo.http", "akimbo.mcp"))):
    said = timeless(said_by(app))
    if said != wanted: sys.exit(f"{app} should say, as the README shows:\n{wanted}It says:\n{said}")
print("What went wrong: ok, we hear why and nobody else does")
