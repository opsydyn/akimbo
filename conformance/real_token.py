"""Tries a token from a real sign-in service: GitHub's, which vouches for CI runs. `rooms` fetches GitHub's keys and says who is asking, to a person and to an agent.

Only a CI job with `id-token: write` can ask for such a token. So this isn't part of ./check, but a job of its own in .github/workflows/ci.yml."""
import base64, json, os, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

APP, HOME, GITHUB = sys.argv[1], "http://127.0.0.1:8096", "https://token.actions.githubusercontent.com"


def token_for(address):
    """A new token that says which run this is, good at one address only. Never print it."""
    where = os.environ.get("ACTIONS_ID_TOKEN_REQUEST_URL") or sys.exit("Only a CI job with `id-token: write` can ask GitHub for a token.")
    ask = urllib.request.Request(f"{where}&audience={urllib.parse.quote(address, safe='')}", headers={"Authorization": "Bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]})
    with urllib.request.urlopen(ask, timeout=20) as answer: return json.load(answer)["value"]


def ask(path, shown, body=None, more={}):
    """The status, what WWW-Authenticate says, and the answer."""
    headers = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json", **more}
    if shown: headers["Authorization"] = "Bearer " + shown
    try: said = urllib.request.urlopen(urllib.request.Request(HOME + path, body, headers), timeout=5)
    except urllib.error.HTTPError as refusal: said = refusal
    with said: return said.status, said.headers.get("WWW-Authenticate"), json.load(said)


def a_person(shown): return ask("/me", shown)


def an_agent(shown):
    meta = {"protocolVersion": "2026-07-28", "clientInfo": {"name": "check", "version": "1"}, "clientCapabilities": {}}
    call = {"name": "who_am_i", "arguments": {}, "_meta": {f"io.modelcontextprotocol/{name}": value for name, value in meta.items()}}
    status, wants, said = ask("/mcp", shown, json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": call}).encode(), {"MCP-Protocol-Version": "2026-07-28", "Mcp-Method": "tools/call", "Mcp-Name": "who_am_i"})
    return status, wants, said.get("result", {}).get("structuredContent")


def until_it_has_keys(shown):
    """It starts without GitHub's keys, and fetches them in the background. Until then it answers 500."""
    for _ in range(250):
        if server.poll() is not None: sys.exit("The server stopped.")
        try:
            if a_person(shown)[0] != 500: return
        except OSError: pass
        time.sleep(0.1)
    sys.exit("The server has no keys from GitHub after 25 seconds.")


ours, elsewhere = token_for(HOME), token_for("https://api.example.com")
head, body, signature = ours.split(".")
claims = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
forged = base64.urlsafe_b64encode(json.dumps({**claims, "sub": "repo:somebody@1/else@2:pull_request"}).encode()).decode().rstrip("=")
# If we read it wrongly ourselves, comparing below would say nothing.
assert claims["repository_id"] == os.environ["GITHUB_REPOSITORY_ID"], "GitHub's token is about another repository"

server = subprocess.Popen([APP], env={**os.environ, "ROOMS_FOLLOWS": GITHUB}, stderr=subprocess.PIPE, text=True)
try:
    until_it_has_keys(ours)
    for caller in (a_person, an_agent):
        status, _, you = caller(ours)
        assert (status, you) == (200, {"subject": claims["sub"], "scopes": []}), (caller.__name__, status, you)
        for why, shown in {
            "made for another address": elsewhere,
            "somebody else's name under GitHub's signature": f"{head}.{forged}.{signature}",
            "another token's signature": f"{head}.{body}.{elsewhere.split('.')[2]}",
        }.items():
            status, wants, _ = caller(shown)
            assert status == 401 and 'error="invalid_token"' in wants, (caller.__name__, why, status, wants)
        status, wants, _ = caller(None)
        assert status == 401 and "error=" not in wants, (caller.__name__, "no token", status, wants)
finally:
    server.kill()
    said = server.communicate()[1]
    if any(part in said for token in (ours, elsewhere) for part in token.split(".")): sys.exit("The server printed a token.")
    print(said, end="", file=sys.stderr)
print(f"Real token: ok, a person and an agent both heard that they are {claims['sub']}")
