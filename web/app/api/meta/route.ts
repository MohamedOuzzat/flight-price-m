import { NextResponse } from "next/server";

const API = process.env.FLIGHT_API_URL ?? "http://127.0.0.1:8000";

export async function GET() {
  try {
    const res = await fetch(`${API}/meta`, { cache: "no-store" });
    return NextResponse.json(await res.json(), { status: res.status });
  } catch {
    return NextResponse.json({ error: "model-offline" }, { status: 503 });
  }
}
