"""Asks the smallest app for all it can do, as a person and as an agent, in every way it can end."""
import http.client, json

TODAY = "2026-07-28"
ABOUT_US = {"io.modelcontextprotocol/protocolVersion": TODAY, "io.modelcontextprotocol/clientCapabilities": {}}

def ask(name, method, path, body=None, headers={}):
    c = http.client.HTTPConnection("127.0.0.1", 8096, timeout=5)
    if body: c.request(method, path, json.dumps(body), {"Content-Type": "application/json", **headers})
    else: c.request(method, path)
    r = c.getresponse()
    kept = [f"{k}: {v}" for k, v in r.getheaders() if k != "Date"]
    print("##", name, "\n", r.status, r.reason, "|", " | ".join(kept), "\n", r.read().decode())
    c.close()

def as_agent(name, method, params={}):
    headers = {"Accept": "application/json, text/event-stream", "MCP-Protocol-Version": TODAY, "Mcp-Method": method}
    if "name" in params: headers["Mcp-Name"] = params["name"]
    ask(name, "POST", "/mcp", {"jsonrpc": "2.0", "id": 1, "method": method, "params": {**params, "_meta": ABOUT_US}}, headers)

ask("an account", "GET", "/accounts/1")
ask("no such account", "GET", "/accounts/9")
ask("not an id", "GET", "/accounts/ada")
ask("registering", "POST", "/accounts", {"name": "Bob", "email": "bob@x.io"})
ask("a taken email", "POST", "/accounts", {"name": "Bob", "email": "ada@x.io"})
ask("no email", "POST", "/accounts", {"name": "Bob"})

as_agent("what agents can do", "tools/list")
as_agent("an agent finds an account", "tools/call", {"name": "find_account", "arguments": {"id": 1}})
as_agent("an agent finds nothing", "tools/call", {"name": "find_account", "arguments": {"id": 9}})
as_agent("registering isn't for agents", "tools/call", {"name": "register_account", "arguments": {"name": "Bob", "email": "bob@x.io"}})
