# Skyfare — Next.js interface for flight-price-m

Two processes: the Python model API and the Next.js UI.

```bash
# 1) from the project root (uses artifacts/flight_price_model.joblib)
python api/server.py            # http://127.0.0.1:8000

# 2) in a second terminal
cd web
npm install
npm run dev                     # http://localhost:3000
```

Set `FLIGHT_API_URL` (e.g. in `web/.env.local`) if the API runs elsewhere.
The first start of the API takes a while: the saved model is ~900 MB.
