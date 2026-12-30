"""Tiny JSON API around the saved flight-price model (stdlib only + joblib/pandas/sklearn).

Run from the project root:   python api/server.py
Listens on http://127.0.0.1:8000  (override with FLIGHT_API_PORT).
"""
import json
import os
import warnings
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import joblib
import pandas as pd
from sklearn.exceptions import InconsistentVersionWarning

warnings.filterwarnings("ignore", category=InconsistentVersionWarning)

BASE_DIR = Path(os.environ.get("FLIGHT_BASE_DIR", Path(__file__).resolve().parent.parent))
_ART = BASE_DIR / "artifacts"
# Prefer the light model (fits 512 MB hosts); fall back to the full local model.
_NAME = "flight_price_model_light" if (_ART / "flight_price_model_light.joblib").exists() else "flight_price_model"
MODEL_PATH = _ART / f"{_NAME}.joblib"
META_PATH = _ART / f"{_NAME}.meta.json"

AIRLINES = ["AirAsia", "Air_India", "GO_FIRST", "Indigo", "SpiceJet", "Vistara"]
CITIES = ["Bangalore", "Chennai", "Delhi", "Hyderabad", "Kolkata", "Mumbai"]
TIMES = ["Afternoon", "Early_Morning", "Evening", "Late_Night", "Morning", "Night"]
# sklearn's OrdinalEncoder sorts categories alphabetically (same as app/app.py)
STOPS_CODE = {"one": 0.0, "two_or_more": 1.0, "zero": 2.0}
CLASS_CODE = {"Business": 0.0, "Economy": 1.0}

def _load():
    """Load the model; if it was pickled with another scikit-learn version, retrain the
    light model from data/Clean_Dataset.csv with the installed version and use that."""
    global MODEL_PATH, META_PATH
    try:
        return joblib.load(MODEL_PATH)
    except Exception as exc:  # noqa: BLE001  (version mismatch -> TypeError/AttributeError/ModuleNotFoundError...)
        print(f"Could not load {MODEL_PATH.name} ({type(exc).__name__}: {exc}).", flush=True)
        print("Retraining the light model with the installed scikit-learn (about a minute) …", flush=True)
        import subprocess
        import sys
        subprocess.run([sys.executable, str(Path(__file__).resolve().parent / "train_light.py")], check=True)
        MODEL_PATH = _ART / "flight_price_model_light.joblib"
        META_PATH = _ART / "flight_price_model_light.meta.json"
        return joblib.load(MODEL_PATH)


print("Loading model …", flush=True)
PIPELINE = _load()
META = json.loads(META_PATH.read_text(encoding="utf-8"))
FEATURES = list(META["features"])
print(f"Model ready: {META.get('model_name')} ({len(FEATURES)} features)", flush=True)


def validate(i):
    def pick(key, allowed):
        if i.get(key) not in allowed:
            raise ValueError(f"Invalid {key!r}: {i.get(key)!r}. Allowed: {allowed}")
        return i[key]

    out = {
        "airline": pick("airline", AIRLINES),
        "source_city": pick("source_city", CITIES),
        "destination_city": pick("destination_city", CITIES),
        "departure_time": pick("departure_time", TIMES),
        "arrival_time": pick("arrival_time", TIMES),
        "stops": pick("stops", list(STOPS_CODE)),
        "class": pick("class", list(CLASS_CODE)),
        "duration": float(i.get("duration", 0)),
        "days_left": int(i.get("days_left", 0)),
    }
    if out["source_city"] == out["destination_city"]:
        raise ValueError("Source and destination must differ.")
    if not 0.5 <= out["duration"] <= 60:
        raise ValueError("duration must be between 0.5 and 60 hours.")
    if not 1 <= out["days_left"] <= 49:
        raise ValueError("days_left must be between 1 and 49.")
    return out


def to_features(rows):
    frame = pd.DataFrame(0.0, index=range(len(rows)), columns=FEATURES)
    for n, r in enumerate(rows):
        frame.loc[n, "duration"] = r["duration"]
        frame.loc[n, "days_left"] = r["days_left"]
        frame.loc[n, "stops"] = STOPS_CODE[r["stops"]]
        frame.loc[n, "class"] = CLASS_CODE[r["class"]]
        for col in ("airline", "source_city", "departure_time", "arrival_time", "destination_city"):
            name = f"{col}_{r[col]}"
            if name in frame.columns:
                frame.loc[n, name] = 1.0
    return frame


def predict_all(inputs):
    base = validate(inputs)
    rows = [base]
    rows += [{**base, "days_left": d} for d in range(1, 50)]
    for cls in ("Economy", "Business"):
        rows.append({**base, "class": cls})
    preds = [float(p) for p in PIPELINE.predict(to_features(rows))]
    price = preds[0]
    mae = float(META.get("metrics", {}).get("MAE", 0))
    return {
        "price": price,
        "low": max(0.0, price - mae),
        "high": price + mae,
        "curve": [{"day": d, "price": preds[d]} for d in range(1, 50)],
        "compare": {"Economy": preds[50], "Business": preds[51]},
    }


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, payload):
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._send(200, {"ok": True})
        elif self.path == "/meta":
            self._send(200, {"model_name": META.get("model_name"), "n_features": len(FEATURES), "metrics": META.get("metrics", {})})
        else:
            self._send(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/predict":
            return self._send(404, {"error": "not found"})
        try:
            length = int(self.headers.get("Content-Length", 0))
            self._send(200, predict_all(json.loads(self.rfile.read(length) or b"{}")))
        except (ValueError, TypeError, KeyError) as exc:
            self._send(400, {"error": str(exc)})
        except Exception as exc:  # noqa: BLE001
            self._send(500, {"error": f"Model error: {exc}"})

    def log_message(self, *_):
        pass


if __name__ == "__main__":
    port = int(os.environ.get("PORT") or os.environ.get("FLIGHT_API_PORT", "8000"))
    host = os.environ.get("FLIGHT_API_HOST", "0.0.0.0" if os.environ.get("PORT") else "127.0.0.1")
    print(f"API on http://{host}:{port}", flush=True)
    ThreadingHTTPServer((host, port), Handler).serve_forever()
