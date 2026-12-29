"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import PriceChart from "@/components/PriceChart";
import { AIRLINES, CITIES, STOPS, TIMES, hm, inr, type Inputs, type Prediction } from "@/lib/options";

const DEFAULTS: Inputs = {
  airline: "Vistara",
  source_city: "Delhi",
  destination_city: "Mumbai",
  departure_time: "Morning",
  arrival_time: "Afternoon",
  stops: "zero",
  class: "Economy",
  duration: 2.5,
  days_left: 21,
};

const code = (n: string) => CITIES.find((c) => c.name === n)?.code ?? "";

function useCountUp(target: number | undefined) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (target === undefined) return;
    const start = from.current, t0 = performance.now(), dur = 600;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      const cur = start + (target - start) * e;
      setV(Math.max(0, cur));
      from.current = cur;
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}

export default function Page() {
  const [f, setF] = useState<Inputs>(DEFAULTS);
  const [pred, setPred] = useState<Prediction | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "offline" | "error">("loading");
  const [errMsg, setErrMsg] = useState("");
  const [meta, setMeta] = useState<{ model_name: string; metrics: Record<string, number> } | null>(null);
  const set = <K extends keyof Inputs>(k: K, v: Inputs[K]) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    fetch("/api/meta").then((r) => (r.ok ? r.json() : null)).then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    setState((s) => (s === "ok" ? s : "loading"));
    const id = setTimeout(async () => {
      try {
        const r = await fetch("/api/predict", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(f),
          signal: ctrl.signal,
        });
        const j = await r.json();
        if (r.status === 503) return setState("offline");
        if (!r.ok) { setErrMsg(j.error ?? "Unknown error"); return setState("error"); }
        setPred(j); setState("ok");
        if (!meta) fetch("/api/meta").then((x) => (x.ok ? x.json() : null)).then(setMeta).catch(() => {});
      } catch (e) {
        if ((e as Error).name !== "AbortError") setState("offline");
      }
    }, 220);
    return () => { clearTimeout(id); ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);

  const price = useCountUp(pred?.price);
  const swap = () => setF((p) => ({ ...p, source_city: p.destination_city, destination_city: p.source_city }));
  const setCity = (k: "source_city" | "destination_city", v: string) =>
    setF((p) => {
      const other = k === "source_city" ? "destination_city" : "source_city";
      return p[other] === v ? { ...p, [k]: v, [other]: p[k] } : { ...p, [k]: v };
    });

  const insight = useMemo(() => {
    if (!pred) return null;
    const best = pred.curve.reduce((a, b) => (b.price < a.price ? b : a));
    const diff = pred.price - best.price;
    if (diff < 150) return { good: true, text: "You're at (or very near) the cheapest booking window for this itinerary." };
    return {
      good: false,
      text: `Booking ${best.day > f.days_left ? `${best.day - f.days_left} days earlier` : `${f.days_left - best.day} days later`} (${best.day} days out) could save about ${inr(diff)}.`,
    };
  }, [pred, f.days_left]);

  const premium = pred ? pred.compare.Business / pred.compare.Economy : 0;
  const rangePct = pred ? Math.min(100, Math.max(0, ((pred.price - pred.low) / (pred.high - pred.low || 1)) * 100)) : 50;

  return (
    <main className="shell">
      <header className="top">
        <div className="brand"><span className="logo">✈</span><span>Sky<b>fare</b></span></div>
        <div className="top-meta">
          {meta ? (
            <>
              <span className="pill">{meta.model_name}</span>
              <span className="pill">R² {meta.metrics.R2}</span>
              <span className="pill">±{inr(meta.metrics.MAE)} MAE</span>
            </>
          ) : (
            <span className="pill muted">Domestic India · 6 airlines</span>
          )}
        </div>
      </header>

      <section className="intro">
        <h1>What will your <em>ticket</em> cost?</h1>
        <p>Build your flight below — the model prices it live, and shows when to book.</p>
      </section>

      <div className="grid">
        {/* ---------- BOARDING PASS FORM ---------- */}
        <section className="pass" aria-label="Flight details">
          <div className="pass-head">
            <span>BOARDING PASS · DRAFT</span>
            <span>{f.class.toUpperCase()}</span>
          </div>

          <div className="route">
            <CityBox label="From" value={f.source_city} onChange={(v) => setCity("source_city", v)} />
            <button className="swap" onClick={swap} aria-label="Swap cities" title="Swap">⇄</button>
            <CityBox label="To" value={f.destination_city} onChange={(v) => setCity("destination_city", v)} align="right" />
          </div>

          <div className="perf" />

          <Field label="Airline">
            <div className="chips">
              {AIRLINES.map((a) => (
                <button key={a.id} className={"chip" + (f.airline === a.id ? " on" : "")} onClick={() => set("airline", a.id)} aria-pressed={f.airline === a.id}>
                  {a.label}
                </button>
              ))}
            </div>
          </Field>

          <div className="two">
            <Field label="Cabin">
              <div className="seg">
                {(["Economy", "Business"] as const).map((c) => (
                  <button key={c} className={f.class === c ? "on" : ""} onClick={() => set("class", c)} aria-pressed={f.class === c}>{c}</button>
                ))}
              </div>
            </Field>
            <Field label="Stops">
              <div className="seg">
                {STOPS.map((s) => (
                  <button key={s.id} className={f.stops === s.id ? "on" : ""} onClick={() => set("stops", s.id)} aria-pressed={f.stops === s.id}>{s.label}</button>
                ))}
              </div>
            </Field>
          </div>

          <Field label="Departs">
            <TimeRow value={f.departure_time} onChange={(v) => set("departure_time", v)} />
          </Field>
          <Field label="Arrives">
            <TimeRow value={f.arrival_time} onChange={(v) => set("arrival_time", v)} />
          </Field>

          <div className="two">
            <Field label="Flight time" value={hm(f.duration)}>
              <input type="range" min={0.83} max={30} step={0.25} value={f.duration} onChange={(e) => set("duration", +e.target.value)} />
            </Field>
            <Field label="Booked in advance" value={`${f.days_left} day${f.days_left > 1 ? "s" : ""}`}>
              <input type="range" min={1} max={49} step={1} value={f.days_left} onChange={(e) => set("days_left", +e.target.value)} />
            </Field>
          </div>
        </section>

        {/* ---------- RESULT ---------- */}
        <aside className="result">
          <div className={"ticket" + (state === "loading" ? " busy" : "")}>
            <div className="t-route">
              <div><strong>{code(f.source_city)}</strong><small>{f.source_city}</small></div>
              <div className="t-line"><span /><i>✈</i><span /></div>
              <div className="r"><strong>{code(f.destination_city)}</strong><small>{f.destination_city}</small></div>
            </div>

            {state === "offline" ? (
              <div className="notice">
                <b>Model API is offline.</b>
                <p>Start it from the project root, then this page will update by itself:</p>
                <code>python api/server.py</code>
              </div>
            ) : state === "error" ? (
              <div className="notice"><b>Couldn’t price this trip.</b><p>{errMsg}</p></div>
            ) : (
              <>
                <div className="t-label">Estimated fare</div>
                <div className="t-price" aria-live="polite">{pred ? inr(price) : "₹ —"}</div>
                {pred && (
                  <div className="range">
                    <div className="bar"><i style={{ left: `${rangePct}%` }} /></div>
                    <div className="ends"><span>{inr(pred.low)}</span><span>typical range</span><span>{inr(pred.high)}</span></div>
                  </div>
                )}
              </>
            )}

            <div className="stub">
              <span>{f.airline.replace("_", " ")}</span>
              <span>{STOPS.find((s) => s.id === f.stops)?.label}</span>
              <span>{hm(f.duration)}</span>
            </div>
          </div>

          {pred && state !== "offline" && (
            <>
              <div className="card">
                <h3>Cabin comparison</h3>
                <div className="cmp">
                  {(["Economy", "Business"] as const).map((c) => {
                    const v = pred.compare[c];
                    const w = (v / pred.compare.Business) * 100;
                    return (
                      <div key={c} className={"cmp-row" + (f.class === c ? " me" : "")}>
                        <span>{c}</span>
                        <div className="track"><i style={{ width: `${w}%` }} /></div>
                        <b>{inr(v)}</b>
                      </div>
                    );
                  })}
                </div>
                <p className="hint">Business costs about <b>{premium.toFixed(1)}×</b> economy on this route.</p>
              </div>

              <div className="card">
                <h3>When to book <small>price vs. days before departure</small></h3>
                <PriceChart curve={pred.curve} day={f.days_left} />
                {insight && <p className={"insight" + (insight.good ? " good" : "")}>{insight.text}</p>}
              </div>
            </>
          )}
        </aside>
      </div>

      <footer>Estimates from a Random Forest trained on Indian domestic fares — indicative only, not a booking.</footer>
    </main>
  );
}

function Field({ label, value, children }: { label: string; value?: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <div className="f-label"><span>{label}</span>{value && <b>{value}</b>}</div>
      {children}
    </div>
  );
}

function CityBox({ label, value, onChange, align }: { label: string; value: string; onChange: (v: string) => void; align?: "right" }) {
  return (
    <label className={"city" + (align ? " right" : "")}>
      <span className="f-label">{label}</span>
      <strong>{code(value)}</strong>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
      </select>
    </label>
  );
}

function TimeRow({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="times">
      {TIMES.map((t) => (
        <button key={t.id} className={value === t.id ? "on" : ""} onClick={() => onChange(t.id)} aria-pressed={value === t.id}>
          <span>{t.label}</span><small>{t.hint}h</small>
        </button>
      ))}
    </div>
  );
}
