import json
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

HOST = "127.0.0.1"
PORT = 8001

PROJECT_ROOT = Path(__file__).resolve().parents[2]

EVIDENCE_DIR = PROJECT_ROOT / "evidence" / "monitoring"
EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)

LOG_FILE = EVIDENCE_DIR / "alert-notifications.jsonl"


class AlertReceiver(BaseHTTPRequestHandler):

    def send_json(self, status_code, payload):

        body = json.dumps(payload).encode("utf-8")

        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()

        self.wfile.write(body)

    def do_GET(self):

        if self.path == "/health":

            self.send_json(200, {
                "status": "UP",
                "service": "alert-receiver"
            })

        elif self.path == "/notifications":

            notifications = []

            if LOG_FILE.exists():

                with LOG_FILE.open("r", encoding="utf-8") as file:

                    for line in file:

                        if line.strip():
                            notifications.append(json.loads(line))

            self.send_json(200, {
                "count": len(notifications),
                "notifications": notifications
            })

        else:

            self.send_json(404, {
                "status": "error",
                "message": "Endpoint not found"
            })

    def do_POST(self):

        if self.path != "/webhook":

            self.send_json(404, {
                "status": "error"
            })

            return

        try:

            content_length = int(
                self.headers.get("Content-Length", "0")
            )

            payload = json.loads(
                self.rfile.read(content_length)
            )

            if not isinstance(payload, dict) or not isinstance(
                payload.get("alerts"), list
            ):
                self.send_json(400, {
                    "status": "invalid alert payload"
                })
                return

            event = {
                "received_at": datetime.now(
                    timezone.utc
                ).isoformat(),

                "payload": payload
            }

            with LOG_FILE.open("a", encoding="utf-8") as file:

                file.write(json.dumps(event) + "\n")

            print(
                f"Notification received: "
                f"{payload.get('status')}",
                flush=True
            )

            for alert in payload["alerts"]:

                print(
                    f"Alert: "
                    f"{alert.get('labels', {}).get('alertname')} "
                    f"| Status: {alert.get('status')}",
                    flush=True
                )

            self.send_json(200, {
                "status": "received"
            })

        except (ValueError, TypeError):

            self.send_json(400, {
                "status": "invalid payload"
            })


if __name__ == "__main__":

    server = HTTPServer(
        (HOST, PORT),
        AlertReceiver
    )

    print(
        f"Alert receiver running on http://{HOST}:{PORT}",
        flush=True
    )

    print(
        f"Evidence file: {LOG_FILE}",
        flush=True
    )

    try:

        server.serve_forever()

    except KeyboardInterrupt:

        print("Alert receiver stopped")

    finally:

        server.server_close()