
import json
import os
import time
import threading

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs


HOST = "127.0.0.1"
PORT = 8000

START_TIME = time.monotonic()

request_count = 0
request_lock = threading.Lock()


class NaviaRequestHandler(BaseHTTPRequestHandler):

    def send_json(self, status_code, data):

        response = json.dumps(data).encode("utf-8")

        self.send_response(status_code)

        self.send_header(
            "Content-Type", "application/json"
        )

        self.send_header(
            "Content-Length", str(len(response))
        )

        self.end_headers()

        self.wfile.write(response)

    def do_GET(self):

        global request_count

        with request_lock:
            request_count += 1
            current_count = request_count

        parsed_url = urlparse(self.path)

        path = parsed_url.path

        if path == "/":

            self.send_json(200, {
                "application": "Navia Monitoring Test Backend",
                "status": "running",
                "environment": "local-test"
            })

        elif path == "/health":

            self.send_json(200, {
                "status": "UP",
                "pid": os.getpid(),
                "uptime_seconds": round(
                    time.monotonic() - START_TIME, 2
                )
            })

        elif path == "/status":

            self.send_json(200, {
                "status": "running",
                "pid": os.getpid(),
                "active_threads": threading.active_count(),
                "request_count": current_count,
                "uptime_seconds": round(
                    time.monotonic() - START_TIME, 2
                )
            })

        elif path == "/work":

            params = parse_qs(parsed_url.query)

            try:

                duration = float(
                    params.get("duration", ["2"])[0]
                )

                if not 0 <= duration <= 10:
                    raise ValueError()

            except ValueError:

                self.send_json(400, {
                    "status": "error",
                    "message": "Duration must be between 0 and 10 seconds"
                })

                return

            time.sleep(duration)

            self.send_json(200, {
                "status": "completed",
                "duration_seconds": duration
            })

        else:

            self.send_json(404, {
                "status": "error",
                "message": "Endpoint not found"
            })


if __name__ == "__main__":

    server = ThreadingHTTPServer(
        (HOST, PORT),
        NaviaRequestHandler
    )

    print(
        f"Navia backend running on http://{HOST}:{PORT}",
        flush=True
    )

    try:

        server.serve_forever()

    except KeyboardInterrupt:

        print("Backend stopped")

    finally:

        server.server_close()
