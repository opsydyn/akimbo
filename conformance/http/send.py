import socket
def go(name,raw):
    s=socket.create_connection(("127.0.0.1",8096)); s.settimeout(3); s.sendall(raw); b=b""
    try:
        while True:
            d=s.recv(65536)
            if not d: break
            b+=d
    except Exception: pass
    h,_,body=b.partition(b"\r\n\r\n"); keep=[l for l in h.split(b"\r\n") if not l.lower().startswith(b"date")]
    print("##",name,"\n",b" | ".join(keep).decode("latin1"),"\n",body.decode("utf8","backslashreplace"))
def get(p,m="GET"): go(m+" "+p,f"{m} {p} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n".encode())
def post(n,b,p="/accounts",m="POST"): go(n,f"{m} {p} HTTP/1.1\r\nHost: x\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: {len(b)}\r\n\r\n".encode()+b)
for p in ["/accounts/1","/accounts/9","/accounts/abc","/accounts/-1","/accounts/007","/accounts/+1","/accounts/1.0","/accounts/","/accounts/1/","/accounts/18446744073709551615","/accounts/9223372036854775808","/accounts/99999999999999999999","/accounts/%31","/accounts/1%22,%22x","/accounts/%22","/accounts/%5C","/accounts/%00","/accounts/%ff","/accounts/%C3%A9","/accounts/1?id=9","/accounts/9?id=1","/accounts/1?x=2","/accounts/1?x=2&x=3","/accounts/1?%ff=1","/accounts/1?a=%22","/accounts/1?","/accounts/1?=","/accounts/1?id","/nope","/","/accounts"]: get(p)
get("/accounts/1","HEAD"); get("/accounts/1","DELETE"); get("/accounts","PUT"); get("/accounts/1","OPTIONS"); get("/mcp")
for n,b in {"ok":b'{"name":"Bob","email":"bob@x.io"}',"taken":b'{"name":"A","email":"ada@x.io"}',"both bad":b'{"name":" ","email":"nope"}',"one bad":b'{"name":"A","email":"nope"}',"empty":b"","brace":b"{","null":b"null","array":b"[]","number name":b'{"name":3,"email":"a@b.c"}',"missing":b'{"name":"A"}',"dup":b'{"name":"A","name":"B","email":"a@b.c"}',"extra":b'{"name":"A","email":"extra@b.c","z":[1]}',"trailing":b'{"name":"A","email":"a@b.c"} x',"spaces":b' { "name" : " A " , "email" : " ada@x.io " } ',"bad utf8":b'{"name":"\xff","email":"a@b.c"}',"utf8":'{"name":"Zoë","email":"zoë@x.io"}'.encode(),"quote":b'{"name":"A","email":"a\\"@b.c"}',"surrogate":b'{"name":"\\ud800","email":"a@b.c"}',"long":b'{"name":"'+b"n"*5000+b'","email":"'+b"e"*3000+b'@x.io"}',"long taken":b'{"name":"A","email":"        ada@x.io     "}'}.items(): post(n,b)
def typed(n,t,b=b'{"name":"T","email":"ada@x.io"}',m="POST",p="/accounts"): go("type "+n,(f"{m} {p} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n"+(f"Content-Type: {t}\r\n" if t is not None else "")+f"Content-Length: {len(b)}\r\n\r\n").encode()+b)
typed("missing",None); typed("missing, no body",None,b""); typed("empty",""); typed("text","text/plain"); typed("form","application/x-www-form-urlencoded",b"name=T&email=t@x.io"); typed("wrong charset","application/json; charset=latin1"); typed("two at once","application/json, text/plain"); typed("charset","Application/JSON; charset=UTF-8")
# The é sits where "charset=" would end. Cutting it in two once stopped the whole server.
typed("two-byte letter","application/json; aaaaaaaé")
