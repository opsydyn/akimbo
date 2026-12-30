"""Starts an app, then every app once more on the same port. Each has to say that it's taken, because Blood only names a failure that leaves `main`."""
import socket, subprocess, sys, time

APPS = sys.argv[1:]


def listening():
    try: socket.create_connection(("127.0.0.1", 8096), 1).close(); return True
    except OSError: return False


def wait_until(ready, why):
    for _ in range(100):
        if ready(): return
        time.sleep(0.05)
    sys.exit(why)


# Linux keeps a dead server's port open for about 10 ms, because Blood's server uses io_uring.
wait_until(lambda: not listening(), "Port 8096 is in use.")
first = subprocess.Popen([APPS[0]])
try:
    wait_until(lambda: first.poll() is not None or listening(), "The server didn't start.")
    for app in APPS:
        late = subprocess.run([app], capture_output=True, text=True, timeout=5)
        assert (late.returncode, late.stderr) == (1, "akimbo: 127.0.0.1:8096: Address already in use\nblood failure: std.sys.IoError\n"), late
finally:
    first.kill(); first.wait()
print("Taken port: ok")
