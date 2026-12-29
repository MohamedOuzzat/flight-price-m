"use client";
import { useState } from "react";
import { inr } from "@/lib/options";

type Pt = { day: number; price: number };

export default function PriceChart({ curve, day }: { curve: Pt[]; day: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560, H = 190, P = { l: 8, r: 8, t: 22, b: 26 };
  const min = Math.min(...curve.map((c) => c.price));
  const max = Math.max(...curve.map((c) => c.price));
  const span = Math.max(max - min, 1);
  // x: 49 days left on the left → 1 day left on the right
  const x = (d: number) => P.l + ((49 - d) / 48) * (W - P.l - P.r);
  const y = (p: number) => P.t + (1 - (p - min) / span) * (H - P.t - P.b);
  const pts = curve.map((c) => `${x(c.day).toFixed(1)},${y(c.price).toFixed(1)}`);
  const line = "M" + pts.join("L");
  const area = `${line}L${x(1)},${H - P.b}L${x(49)},${H - P.b}Z`;
  const cheapest = curve.reduce((a, b) => (b.price < a.price ? b : a));
  const active = curve.find((c) => c.day === (hover ?? day))!;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const d = Math.round(49 - ((px - P.l) / (W - P.l - P.r)) * 48);
    setHover(Math.min(49, Math.max(1, d)));
  };

  const tipLeft = Math.min(Math.max((x(active.day) / W) * 100, 12), 88);

  return (
    <div className="chart">
      <div className="chart-tip" style={{ left: `${tipLeft}%` }}>
        <b>{inr(active.price)}</b>
        <span>{active.day} days out</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label="Predicted price by days before departure">
        <defs>
          <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--blue)" stopOpacity=".28" />
            <stop offset="1" stopColor="var(--blue)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#fill)" />
        <path d={line} fill="none" stroke="var(--blue)" strokeWidth="2.5" strokeLinejoin="round" />
        <line x1={x(active.day)} x2={x(active.day)} y1={P.t - 6} y2={H - P.b} stroke="var(--ink)" strokeDasharray="3 4" strokeOpacity=".5" />
        <circle cx={x(cheapest.day)} cy={y(cheapest.price)} r="6" fill="var(--lime)" stroke="var(--ink)" strokeWidth="2" />
        <circle cx={x(active.day)} cy={y(active.price)} r="5" fill="var(--ink)" />
        {[49, 35, 21, 7, 1].map((d) => (
          <text key={d} x={x(d)} y={H - 6} textAnchor={d === 49 ? "start" : d === 1 ? "end" : "middle"} className="axis">
            {d === 1 ? "1d" : d === 49 ? "49d" : `${d}d`}
          </text>
        ))}
      </svg>
      <p className="chart-note">
        <i className="dot" /> Cheapest at <b>{cheapest.day} days</b> out ({inr(cheapest.price)})
      </p>
    </div>
  );
}
