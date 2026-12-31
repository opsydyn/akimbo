"""Registers an account, kills the server without warning, and looks for the account afterwards. In a file, or in the database that ACCOUNTS_DB names."""
import json, os, socket, subprocess, sys, time, urllib.request

APP, HOME = sys.argv[1], "http://127.0.0.1:8096"


def listening():
    try: socket.create_connection(("127.0.0.1", 8096), 1).close(); return True
    except OSError: return False


def wait_until(ready, why):
    for _ in range(100):
        if ready(): return
        time.sleep(0.05)
    sys.exit(why)


def start():
    # Linux keeps a dead server's port open for about 10 ms, because Blood's server uses io_uring.
    wait_until(lambda: not listening(), "Port 8096 is in use.")
    server = subprocess.Popen([APP])
    wait_until(lambda: server.poll() is not None or listening(), "The server didn't start.")
    return server


def ask(path, body=None):
    request = urllib.request.Request(HOME + path, json.dumps(body).encode() if body else None, {"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(request, timeout=5))


server = start()
try:
    made = ask("/accounts", {"name": "Grace", "email": "grace@x.io"})["id"]
    # Only one program may have the file. Several may share a database, but not the port.
    second = subprocess.run([APP], capture_output=True, text=True, timeout=5)
    assert second.returncode == 1 and ("in use" if os.environ.get("ACCOUNTS_DB") else "another server") in second.stderr, second
    server.kill(); server.wait()
    server = start()
    assert ask(f"/accounts/{made}") == {"id": made, "name": "Grace", "email": "grace@x.io"}
finally:
    server.kill(); server.wait()
print("Crash: ok")
