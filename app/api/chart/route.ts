import { NextResponse } from "next/server";
import { isChartRange } from "@/lib/symbols";
import { loadChart } from "@/lib/yahoo";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get("symbol") ?? "";
  const rangeParam = searchParams.get("range") ?? "1y";

  if (!isChartRange(rangeParam)) {
    return NextResponse.json({ error: "Range must be one of 3mo, 6mo, 1y, 2y, or 5y." }, { status: 400 });
  }

  try {
    const payload = await loadChart(symbol, rangeParam);
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "public, max-age=60" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Symbol could not be loaded.";
    return NextResponse.json({ error: message, symbol }, { status: 404 });
  }
}
