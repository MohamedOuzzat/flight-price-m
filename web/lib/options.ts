export const CITIES = [
  { name: "Delhi", code: "DEL" },
  { name: "Mumbai", code: "BOM" },
  { name: "Bangalore", code: "BLR" },
  { name: "Hyderabad", code: "HYD" },
  { name: "Chennai", code: "MAA" },
  { name: "Kolkata", code: "CCU" },
] as const;

export const AIRLINES = [
  { id: "Vistara", label: "Vistara" },
  { id: "Air_India", label: "Air India" },
  { id: "Indigo", label: "IndiGo" },
  { id: "SpiceJet", label: "SpiceJet" },
  { id: "GO_FIRST", label: "Go First" },
  { id: "AirAsia", label: "AirAsia" },
] as const;

export const TIMES = [
  { id: "Early_Morning", label: "Early", hint: "4–8" },
  { id: "Morning", label: "Morning", hint: "8–12" },
  { id: "Afternoon", label: "Afternoon", hint: "12–16" },
  { id: "Evening", label: "Evening", hint: "16–20" },
  { id: "Night", label: "Night", hint: "20–24" },
  { id: "Late_Night", label: "Late", hint: "0–4" },
] as const;

export const STOPS = [
  { id: "zero", label: "Non-stop" },
  { id: "one", label: "1 stop" },
  { id: "two_or_more", label: "2+ stops" },
] as const;

export type Inputs = {
  airline: string;
  source_city: string;
  destination_city: string;
  departure_time: string;
  arrival_time: string;
  stops: string;
  class: "Economy" | "Business";
  duration: number;
  days_left: number;
};

export type Prediction = {
  price: number;
  low: number;
  high: number;
  curve: { day: number; price: number }[];
  compare: { Economy: number; Business: number };
};

export const inr = (n: number) =>
  "₹" + Math.round(n).toLocaleString("en-IN");

export const hm = (h: number) => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};
