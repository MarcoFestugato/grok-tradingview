import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Stock Compare",
  description: "Look up and compare delayed daily stock, ETF, and index charts. TSX, TSXV, US listings. Not live prices.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
