"""Records real calls to `orders`, and checks what was saved: nobody is in it, and it's the recording that the tests replay."""
import pathlib, socket, subprocess, sys, tempfile, time, urllib.error, urllib.request

APP, HOME = sys.argv[1], "http://127.0.0.1:8096"
TESTS = pathlib.Path(__file__).parent.parent / "examples/orders/recordings_tests.blood"


def listening():
    try: socket.create_connection(("127.0.0.1", 8096), 1).close(); return True
    except OSError: return False


def cancel(order, token):
    request = urllib.request.Request(f"{HOME}/orders/{order}/cancel", b"", {"Content-Type": "application/json"} | ({"Authorization": f"Bearer {token}"} if token else {}))
    try: return urllib.request.urlopen(request, timeout=5).status
    except urllib.error.HTTPError as error: return error.code


with tempfile.TemporaryDirectory() as folder:
    server = subprocess.Popen([APP], env={"RECORD_TO": folder}, stderr=subprocess.PIPE, text=True)
    try:
        for _ in range(100):
            if listening(): break
            time.sleep(0.05)
        # The same story twice, and two callers who never got as far as the workflow.
        asked = [(1, "bob"), (1, "bob"), (1, "ada"), (2, "ada"), (1, ""), (1, "eve")]
        assert [cancel(*each) for each in asked] == [403, 403, 200, 409, 401, 401]
    finally:
        server.terminate()
        said = server.communicate(timeout=5)[1]
    saved = {path.name.split("-")[1]: path.read_text() for path in pathlib.Path(folder).iterdir()}

assert sorted(saved) == ["AlreadyShipped", "Answered", "NotYours"], saved
# Ada is customer 7 and Bob is 8. Neither may be in a file, nor a token.
for text in saved.values(): assert not any(real in text for real in ("7", "8", "ada", "bob")), text
assert not any(real in said for real in ("ada", "bob")) and said.count("Left as they were:") == 3, said
assert saved["NotYours"] in TESTS.read_text(), "examples/orders/recordings_tests.blood holds another recording:\n" + saved["NotYours"]
print("Recordings: ok, nobody is in them")
