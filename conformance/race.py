"""Eight people fight over the same emails, on several workers at once. Then the program is killed, and everyone who was told yes had better still be there. In a file, or in a database if ACCOUNTS_DB is set."""
import contextlib, http.client, json, os, random, socket, sqlite3, subprocess, sys, tempfile, threading, time

APP = sys.argv[1]
KEPT_IN = "ACCOUNTS_DB" if os.environ.get("ACCOUNTS_DB") else "ACCOUNTS_FILE"
FILE = os.path.join(tempfile.mkdtemp(), "accounts")


def listening():
    try: socket.create_connection(("127.0.0.1", 8096), 1).close(); return True
    except OSError: return False


def wait_until(ready, why):
    for _ in range(100):
        if ready(): return
        time.sleep(0.05)
    sys.exit(why)


def start():
    wait_until(lambda: not listening(), "Port 8096 is in use.")
    server = subprocess.Popen([APP], env={**os.environ, KEPT_IN: FILE})
    wait_until(lambda: server.poll() is not None or listening(), "The server didn't start.")
    assert server.poll() is None, "The server refused its own file."
    return server


def ask(method, path, body=None):
    # Each question on a connection of its own, as eight programs would ask.
    connection = http.client.HTTPConnection("127.0.0.1", 8096, timeout=5)
    try:
        connection.request(method, path, body and json.dumps(body), {"Content-Type": "application/json"})
        answer = connection.getresponse()
        return answer.status, json.loads(answer.read())
    finally: connection.close()


told, taken, wrong, lock = {}, 0, [], threading.Lock()


def person(name):
    global taken
    turn = 0
    while True:
        turn += 1
        email = f"{random.randrange(turn, turn + 6)}@x.io"
        try:
            status, said = ask("POST", "/accounts", {"name": name, "email": email})
            if status == 201:
                with lock:
                    if email in told: wrong.append(f"{email} has two accounts")
                    told[email] = said["id"]
                found = ask("GET", f"/accounts/{said['id']}")
                if found != (200, {"id": said["id"], "name": name, "email": email}): wrong.append(f"told {said}, but then found {found}")
            elif status == 409:
                with lock: taken += 1
            else: wrong.append(f"{status}: {said}")
        except (OSError, http.client.HTTPException): return  # The program is gone.


server = start()
try:
    # Linux lets programs share a port if both want to. Ours must not, or half the callers would get another file.
    other = subprocess.run([APP], env={**os.environ, KEPT_IN: FILE + ".other"}, capture_output=True, text=True, timeout=5)
    assert other.returncode == 1 and "in use" in other.stderr, other
    people = [threading.Thread(target=person, args=(f"Person {n}",)) for n in range(8)]
    for each in people: each.start()
    time.sleep(3)
    server.kill()
    for each in people: each.join()
    server.wait()
    server = start()
    for email, id in told.items():
        found = ask("GET", f"/accounts/{id}")
        if found[1].get("email") != email: wrong.append(f"{email} was told {id}, and is gone")
finally:
    server.kill(); server.wait()
if KEPT_IN == "ACCOUNTS_DB":
    # Python brings the well-known SQLite. Blood's is another, so let the one check the other's work.
    with contextlib.closing(sqlite3.connect(FILE)) as db:
        if (said := db.execute("PRAGMA integrity_check").fetchall()) != [("ok",)]: wrong.append(f"SQLite finds the database damaged: {said}")
assert not wrong, wrong[:5]
assert len(told) > 20 and taken > 20, f"Not much of a race: {len(told)} told yes, {taken} told no."
print(f"Race: ok. {len(told)} told yes, {taken} told it's taken, and nobody lost or doubled")
