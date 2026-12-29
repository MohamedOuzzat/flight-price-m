"""Train a small RandomForest (fits Render free 512 MB) from data/Clean_Dataset.csv.

Writes artifacts/flight_price_model_light.joblib + .meta.json (same feature layout as api/server.py).
Run from the project root:  python api/train_light.py
"""
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "artifacts"

df = pd.read_csv(ROOT / "data" / "Clean_Dataset.csv")
df["stops"] = df["stops"].map({"one": 0.0, "two_or_more": 1.0, "zero": 2.0})
df["class"] = df["class"].map({"Business": 0.0, "Economy": 1.0})
cats = ["airline", "source_city", "departure_time", "arrival_time", "destination_city"]
X = pd.get_dummies(df[["stops", "class", "duration", "days_left"] + cats], columns=cats, dtype=float)
X = X.astype(np.float32)
y = df["price"].values
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.2, random_state=42)

model = RandomForestRegressor(n_estimators=40, min_samples_leaf=8, max_features=0.6, n_jobs=1, random_state=42)
model.fit(Xtr, ytr)
pred = model.predict(Xte)
metrics = {
    "R2": round(float(r2_score(yte, pred)), 4),
    "MAE": round(float(mean_absolute_error(yte, pred)), 2),
    "MSE": round(float(mean_squared_error(yte, pred)), 2),
    "RMSE": round(float(mean_squared_error(yte, pred) ** 0.5), 2),
}
OUT.mkdir(exist_ok=True)
joblib.dump(model, OUT / "flight_price_model_light.joblib", compress=3)
meta = {"model_name": "RandomForestRegressor (light)", "target": "price", "features": list(X.columns), "n_features": X.shape[1], "metrics": metrics}
(OUT / "flight_price_model_light.meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
print(metrics, (OUT / "flight_price_model_light.joblib").stat().st_size // 1024, "KB")
