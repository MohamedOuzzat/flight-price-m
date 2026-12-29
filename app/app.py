import json
import warnings
from pathlib import Path

import joblib
import pandas as pd
import streamlit as st
from sklearn.exceptions import InconsistentVersionWarning
from sklearn.preprocessing import OneHotEncoder, OrdinalEncoder

warnings.filterwarnings("ignore", category=InconsistentVersionWarning)

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_PATH = BASE_DIR / "artifacts" / "flight_price_model.joblib"
META_PATH = BASE_DIR / "artifacts" / "flight_price_model.meta.json"
DATA_PATH = BASE_DIR / "data" / "Clean_Dataset.csv"

ORDINAL_COLS = ["class", "stops"]
PASSTHROUGH_COLS = ["duration", "days_left"]
NOMINAL_COLS = ["airline", "source_city", "departure_time", "arrival_time", "destination_city"]


@st.cache_resource
def load_model():
    missing = [p for p in (MODEL_PATH, META_PATH, DATA_PATH) if not p.exists()]
    if missing:
        st.error("Missing required file(s):\n\n" + "\n\n".join(f"- `{p}`" for p in missing))
        st.info("Re-run the `Export()` cell in `notebooks/flight_price_prediction.ipynb` to regenerate the artifacts.")
        st.stop()

    pipeline = joblib.load(MODEL_PATH)
    metadata = json.loads(META_PATH.read_text(encoding="utf-8"))
    feature_names = list(metadata["features"])

    reference = pd.read_csv(DATA_PATH)
    ordinal_encoder = OrdinalEncoder()
    one_hot_encoder = OneHotEncoder(sparse_output=False)
    ordinal_encoder.fit(reference[ORDINAL_COLS])
    one_hot_encoder.fit(reference[NOMINAL_COLS])

    all_names = list(one_hot_encoder.get_feature_names_out())
    nominal_names = {}
    start = 0
    for i, col in enumerate(NOMINAL_COLS):
        width = len(one_hot_encoder.categories_[i])
        nominal_names[col] = all_names[start : start + width]
        start += width

    expected = set(ORDINAL_COLS) | set(PASSTHROUGH_COLS) | {n for names in nominal_names.values() for n in names}
    if expected != set(feature_names):
        st.error("Feature schema mismatch between the model and `data/Clean_Dataset.csv`.")
        st.code(
            f"only in model:  {sorted(set(feature_names) - expected)}\n"
            f"only in data:   {sorted(expected - set(feature_names))}"
        )
        st.stop()

    return pipeline, metadata, ordinal_encoder, one_hot_encoder, nominal_names, feature_names


def build_features(inputs, ordinal_encoder, one_hot_encoder, nominal_names, feature_names):
    row = pd.DataFrame([inputs])
    for col in NOMINAL_COLS:
        known = one_hot_encoder.categories_[NOMINAL_COLS.index(col)]
        if row[col].iloc[0] not in set(known):
            raise ValueError(f"Unknown value {row[col].iloc[0]!r} for {col!r}. Known values: {sorted(known)}")

    ordinal_values = ordinal_encoder.transform(row[ORDINAL_COLS])
    nominal_values = one_hot_encoder.transform(row[NOMINAL_COLS])

    features = pd.DataFrame(index=row.index)
    for col in PASSTHROUGH_COLS:
        features[col] = row[col].to_numpy(dtype=float)
    for i, col in enumerate(ORDINAL_COLS):
        features[col] = ordinal_values[:, i]

    offset = 0
    for col in NOMINAL_COLS:
        names = nominal_names[col]
        features[names] = nominal_values[:, offset : offset + len(names)]
        offset += len(names)

    features = features.reindex(columns=feature_names)
    incomplete = features.columns[features.isna().any()].tolist()
    if incomplete:
        raise ValueError(f"Feature(s) not produced: {incomplete}")
    return features


pipeline, metadata, ordinal_encoder, one_hot_encoder, nominal_names, feature_names = load_model()

st.title("✈️ Flight Price Predictor")
st.markdown("Enter the flight details to get an estimated ticket price.")

CITIES = ["Bangalore", "Chennai", "Delhi", "Hyderabad", "Kolkata", "Mumbai"]
TIMES = ["Afternoon", "Early_Morning", "Evening", "Late_Night", "Morning", "Night"]
STOPS = ["zero", "one", "two_or_more"]
STOPS_LABELS = {"zero": "Non-stop", "one": "1 stop", "two_or_more": "2 or more stops"}

airline = st.selectbox("Airline", ["AirAsia", "Air_India", "GO_FIRST", "Indigo", "SpiceJet", "Vistara"])
source = st.selectbox("Source City", CITIES)
destination = st.selectbox("Destination City", CITIES)
stops = st.selectbox("Number of Stops", STOPS, format_func=lambda s: STOPS_LABELS[s])
departure_time = st.selectbox("Departure Time", TIMES)
arrival_time = st.selectbox("Arrival Time", TIMES)
flight_class = st.selectbox("Class", ["Economy", "Business"])
duration = st.number_input("Duration (hours)", min_value=0.83, max_value=49.83, value=2.5, step=0.5, format="%.2f")
days_left = st.number_input("Days Before Departure", min_value=1, max_value=49, value=30)

if st.button("Predict Price"):
    inputs = {
        "airline": airline,
        "source_city": source,
        "destination_city": destination,
        "stops": stops,
        "departure_time": departure_time,
        "arrival_time": arrival_time,
        "class": flight_class,
        "duration": duration,
        "days_left": days_left,
    }

    try:
        features = build_features(inputs, ordinal_encoder, one_hot_encoder, nominal_names, feature_names)
    except ValueError as exc:
        st.error(str(exc))
    else:
        prediction = pipeline.predict(features)[0]
        st.success(f"💰 Estimated Price: **{prediction:,.0f} INR**")

        with st.expander("Prediction details"):
            st.write("**Input used:**")
            st.dataframe(pd.DataFrame([inputs]))
            st.write("**Encoded features:**")
            st.dataframe(features.T.rename(columns={0: "value"}))

with st.expander("Model info"):
    metrics = metadata.get("metrics", {})
    st.write(f"**Model:** {metadata.get('model_name', 'unknown')} — {len(feature_names)} features")
    st.dataframe(pd.DataFrame([metrics]))
