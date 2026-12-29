import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Skyfare — flight price predictor",
  description: "Estimate Indian domestic ticket prices with a Random Forest model.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
