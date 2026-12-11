import argparse
from contextlib import closing
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from itertools import product
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
from urllib.parse import parse_qs, urlsplit
from uuid import UUID


PUBLIC = Path(__file__).resolve().parent.parent / "public"
AXES = ("x", "y", "z", "w")
CODES = ["".join(parts) for parts in product("+-", repeat=4)]
STATIC = {
    "/": ("index.html", "text/html"),
    "/admin": ("admin.html", "text/html"),
    "/quiz.js": ("quiz.js", "text/javascript"),
    "/save.js": ("save.js", "text/javascript"),
    "/admin.js": ("admin.js", "text/javascript"),
    "/types.json": ("types.json", "application/json"),
}
PAGE_SIZE = 50


def submission(data):
    if not isinstance(data, dict) or set(data) != {"id", "nickname", "scores"}:
        raise ValueError()
    identifier = UUID(data["id"]) if isinstance(data["id"], str) else None
    if identifier is None or identifier.version != 4 or str(identifier) != data["id"]:
        raise ValueError()
    scores = data["scores"]
    if not isinstance(scores, dict) or set(scores) != set(AXES):
        raise ValueError()
    values = [scores[axis] for axis in AXES]
    if any(type(value) is not int or value not in (-4, -2, 0, 2, 4) for value in values):
        raise ValueError()
    nickname = data["nickname"]
    if not isinstance(nickname, str) or len(nickname) > 40:
        raise ValueError()
    nickname = nickname.strip()
    if any(ord(char) < 32 or 127 <= ord(char) <= 159 or 0xD800 <= ord(char) <= 0xDFFF
           for char in nickname):
        raise ValueError()
    code = "".join("+" if value >= 0 else "-" for value in values)
    return str(identifier), nickname or None, code, *values


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(10)
        super().setup()

    def log_message(self, *_args):
        pass

    def send(self, status, content_type, payload):
        self.send_response(status)
        self.send_header("Content-Type", content_type + "; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; script-src 'self'; "
                         "style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(payload)

    def json(self, status, payload):
        self.send(status, "application/json", json.dumps(payload, ensure_ascii=False).encode())

    def admin(self):
        supplied = self.headers.get("Authorization", "").encode()
        if secrets.compare_digest(supplied, self.server.authorization):
            return True
        self.json(401, {"error": "관리자 키를 확인해 주세요."})
        return False

    def database(self):
        connection = sqlite3.connect(self.server.database_path, timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA secure_delete = ON")
        return connection

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path in STATIC:
            filename, content_type = STATIC[url.path]
            self.send(200, content_type, (PUBLIC / filename).read_bytes())
            return
        if url.path != "/api/admin/results":
            self.json(404, {"error": "페이지를 찾을 수 없어요."})
            return
        if not self.admin():
            return
        try:
            offset = int(parse_qs(url.query).get("offset", ["0"])[0])
            if not 0 <= offset <= 2_000_000_000:
                raise ValueError()
        except ValueError:
            self.json(400, {"error": "목록 범위를 확인해 주세요."})
            return
        with closing(self.database()) as db:
            db.execute("BEGIN")
            counts = dict.fromkeys(CODES, 0)
            for row in db.execute("SELECT code, COUNT(*) AS n FROM results GROUP BY code"):
                counts[row["code"]] = row["n"]
            records = db.execute(
                "SELECT * FROM results ORDER BY saved_at DESC, id DESC LIMIT ? OFFSET ?",
                (PAGE_SIZE, offset),
            ).fetchall()
        self.json(200, {"total": sum(counts.values()), "counts": counts,
                        "records": [dict(row) for row in records], "page_size": PAGE_SIZE})

    def do_POST(self):
        if self.path != "/api/results":
            self.json(404, {"error": "페이지를 찾을 수 없어요."})
            return
        if self.headers.get_content_type() != "application/json":
            self.json(415, {"error": "저장 요청 형식을 확인해 주세요."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 1 <= length <= 2048:
                raise ValueError()
            record = submission(json.loads(self.rfile.read(length)))
        except (ValueError, TimeoutError, RecursionError):
            self.json(400, {"error": "이름·별명과 결과 형식을 확인해 주세요."})
            return
        saved_at = datetime.now(timezone.utc).isoformat(timespec="milliseconds")
        try:
            with closing(self.database()) as db, db:
                duplicate = db.execute(
                    "INSERT INTO results VALUES (?, ?, ?, ?, ?, ?, ?, ?) "
                    "ON CONFLICT(id) DO NOTHING", (*record, saved_at),
                ).rowcount == 0
        except sqlite3.Error:
            self.json(503, {"error": "저장소에 연결하지 못했어요. 다시 시도해 주세요."})
            return
        self.json(200 if duplicate else 201, {"saved": True})

    def do_DELETE(self):
        match = re.fullmatch(r"/api/admin/results/([0-9a-f-]{36})", self.path)
        if not match:
            self.json(404, {"error": "기록을 찾을 수 없어요."})
            return
        if not self.admin():
            return
        with closing(self.database()) as db, db:
            db.execute("DELETE FROM results WHERE id = ?", (match[1],))
        self.json(200, {"deleted": True})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--db", type=Path, default=Path("data/results.sqlite3"))
    args = parser.parse_args()
    token = os.environ.get("COMMONER_ADMIN_KEY", "")
    if len(token) < 32 or not token.isascii() or not re.fullmatch(r"[A-Za-z0-9_-]+", token):
        parser.error("Set COMMONER_ADMIN_KEY to a random URL-safe token of at least 32 characters.")
    args.db.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(args.db)) as db, db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS results (
                id TEXT PRIMARY KEY NOT NULL, nickname TEXT, code TEXT NOT NULL,
                x INTEGER NOT NULL, y INTEGER NOT NULL, z INTEGER NOT NULL,
                w INTEGER NOT NULL, saved_at TEXT NOT NULL
            )
        """)
        db.execute("CREATE INDEX IF NOT EXISTS results_order ON results(saved_at DESC, id DESC)")
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        server.database_path = args.db
        server.authorization = ("Bearer " + token).encode()
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
