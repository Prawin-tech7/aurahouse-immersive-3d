import json
import re
import threading
from datetime import datetime, timezone
from pathlib import Path

from flask import Flask, jsonify, render_template, request


ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
INQUIRIES_FILE = DATA_DIR / "inquiries.json"
INQUIRIES_LOCK = threading.Lock()

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024


def load_json(filename):
    with (DATA_DIR / filename).open(encoding="utf-8") as data_file:
        return json.load(data_file)


@app.get("/")
def home():
    return render_template(
        "index.html",
        projects=load_json("projects.json"),
        progress=load_json("progress.json"),
    )


@app.get("/api/progress")
def progress():
    return jsonify(load_json("progress.json"))


@app.post("/api/contact")
def contact():
    if not request.is_json:
        return jsonify(error="Please submit the enquiry as JSON."), 415

    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify(error="The enquiry could not be read."), 400

    fields = ("name", "email", "phone", "message")
    if any(not isinstance(payload.get(field, ""), str) for field in fields):
        return jsonify(error="All enquiry fields must be text."), 400

    name = payload.get("name", "").strip()
    email = payload.get("email", "").strip()
    phone = payload.get("phone", "").strip()
    message = payload.get("message", "").strip()

    if not name or not email or not message:
        return jsonify(error="Name, email, and project notes are required."), 400
    if len(name) > 100 or len(email) > 254 or len(phone) > 40 or len(message) > 3000:
        return jsonify(error="One or more fields exceed the allowed length."), 400
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        return jsonify(error="Enter a valid email address."), 400

    inquiry = {
        "name": name,
        "email": email,
        "phone": phone,
        "message": message,
        "receivedAt": datetime.now(timezone.utc).isoformat(),
    }

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with INQUIRIES_LOCK:
        if INQUIRIES_FILE.exists():
            with INQUIRIES_FILE.open(encoding="utf-8") as data_file:
                inquiries = json.load(data_file)
        else:
            inquiries = []
        inquiries.append(inquiry)
        with INQUIRIES_FILE.open("w", encoding="utf-8") as data_file:
            json.dump(inquiries, data_file, indent=2, ensure_ascii=False)
            data_file.write("\n")

    return jsonify(message="Thanks for reaching out. Our team will be in touch soon."), 201


@app.get("/health")
def health():
    return jsonify(status="ok")


if __name__ == "__main__":
    app.run(debug=True)
