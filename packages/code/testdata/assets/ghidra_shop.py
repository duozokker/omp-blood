"""Stands in for the two addresses Ghidra and its Java come from. Usage: ghidra_shop.py DIR

Writes `DIR/shop.json` with its address and the checksum of its Ghidra once it listens, and every path it is asked for to
`DIR/asked`. The first request for Ghidra is answered with 503, and the Java has moved. `/bad/…` names a checksum for the Java that is wrong.
"""
import hashlib, io, json, os, sys, tarfile, zipfile
from http.server import BaseHTTPRequestHandler, HTTPServer

base = sys.argv[1]


def java():
    out = io.BytesIO()
    with tarfile.open(fileobj=out, mode="w:gz") as t:
        for name, mode, text in [("jdk-25.0.1+8/release", 0o644, 'JAVA_VERSION="25.0.1"\n'), ("jdk-25.0.1+8/bin/java", 0o755, "#!/bin/sh\n")]:
            i = tarfile.TarInfo(name)
            i.mode, i.size = mode, len(text)
            t.addfile(i, io.BytesIO(text.encode()))
    return out.getvalue()


def ghidra():
    out, top = io.BytesIO(), "ghidra_12.2_PUBLIC/"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        def add(name, mode, text):
            i = zipfile.ZipInfo(top + name)
            i.create_system, i.external_attr = 3, mode << 16
            z.writestr(i, text)
        add("Ghidra/application.properties", 0o100644, "application.name=Ghidra\napplication.version=12.2\n")
        add("Ghidra/Features/PyGhidra/lib/PyGhidra.jar", 0o100644, "jar")
        add("Ghidra/Features/PyGhidra/pypkg/dist/pyghidra-3.1.0-py3-none-any.whl", 0o100644, "wheel")
        # Brings no decompiler for any processor, so that it has to be built.
        add("support/gradle/gradlew", 0o100755, '#!/bin/sh\necho "$@ $JAVA_HOME" > "$HOME/built"\n')
    return out.getvalue()


JAVA, GHIDRA = java(), ghidra()
tries = []


class Shop(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_GET(self):
        path = self.path.split("?")[0]
        with open(os.path.join(base, "asked"), "a") as f: f.write(path + "\n")
        code, body = 200, b""
        if path.endswith("/jdk"):
            good = hashlib.sha256(JAVA).hexdigest()
            body = json.dumps([{"release_name": "jdk-25.0.1+8", "binary": {"package": {"name": "jdk25.tar.gz", "link": address + "/moved/jdk25.tar.gz", "checksum": "0" * 64 if path.startswith("/bad/") else good}}}]).encode()
        elif path == "/jdk25.tar.gz": body = JAVA
        elif path == "/ghidra_12.2_PUBLIC_20261016.zip":
            tries.append(1)
            code, body = (503, b"later") if len(tries) == 1 else (200, GHIDRA)
        elif path == "/moved/jdk25.tar.gz": code = 302
        else: code = 404
        self.send_response(code)
        if code == 302: self.send_header("Location", path[len("/moved"):])
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


server = HTTPServer(("127.0.0.1", 0), Shop)
address = "http://127.0.0.1:%d" % server.server_port
with open(os.path.join(base, "shop.tmp"), "w") as f: json.dump({"address": address, "sum": hashlib.sha256(GHIDRA).hexdigest()}, f)
os.rename(os.path.join(base, "shop.tmp"), os.path.join(base, "shop.json"))
server.serve_forever()
