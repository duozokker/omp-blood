"""Stands in for GitHub's list of releases. Usage: release_shop.py DIR

Reads `DIR/releases.json`, a list of [tag, prerelease, draft, program, flaw]: `program` is the text of the file, empty for a release
without one; `flaw` is "digest" for a wrong checksum and "bare" for none. Writes its address to `DIR/address` once it listens, and every
request with its User-Agent to `DIR/asked`. Files have moved once.
"""
import hashlib, json, os, platform, sys
from http.server import BaseHTTPRequestHandler, HTTPServer

base = sys.argv[1]
NAME = "omp-linux-" + {"x86_64": "x64", "aarch64": "arm64"}[platform.machine()]


def listed():
    out = []
    for n, (tag, pre, draft, program, flaw) in enumerate(json.load(open(os.path.join(base, "releases.json")))):
        data, files = program.encode(), []
        if data:
            f = {"name": NAME, "size": len(data), "browser_download_url": f"{address}/moved/{n}", "digest": "sha256:" + hashlib.sha256(data).hexdigest()}
            if flaw == "digest": f["digest"] = "sha256:" + "0" * 64
            if flaw == "bare": f["digest"] = None
            files.append(f)
        out.append(({"tag_name": tag, "prerelease": pre, "draft": draft, "assets": files}, data))
    return out


class Shop(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_GET(self):
        with open(os.path.join(base, "asked"), "a") as f: f.write(f"{self.path} {self.headers.get('User-Agent')}\n")
        all, code, body, to = listed(), 200, b"", None
        if self.path == "/releases/latest":
            normal = [r for r, _ in all if not r["prerelease"] and not r["draft"]]
            if normal: body = json.dumps(normal[0]).encode()
            else: code = 404
        elif self.path.startswith("/releases?"): body = json.dumps([r for r, _ in all]).encode()
        elif self.path.startswith("/moved/"): code, to = 302, "/files/" + self.path[7:]
        elif self.path.startswith("/files/"): body = all[int(self.path[7:])][1]
        else: code = 500
        self.send_response(code)
        if to: self.send_header("Location", to)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


server = HTTPServer(("127.0.0.1", 0), Shop)
address = f"http://127.0.0.1:{server.server_port}"
with open(os.path.join(base, "address.part"), "w") as f: f.write(address)
os.rename(os.path.join(base, "address.part"), os.path.join(base, "address"))
server.serve_forever()
