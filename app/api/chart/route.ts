import { NextResponse } from "next/server";
import { isChartInterval, isChartRange } from "@/lib/symbols";
import { loadChart } from "@/lib/yahoo";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get("symbol") ?? "";
  const rangeParam = searchParams.get("range") ?? "1y";
  const intervalParam = searchParams.get("interval") ?? "1d";

  if (!isChartRange(rangeParam)) {
    return NextResponse.json({ error: "Range must be 30d, ytd, or 1y through 20y." }, { status: 400 });
  }
  if (!isChartInterval(intervalParam)) {
    return NextResponse.json({ error: "Interval must be 1d, 1wk, or 1mo." }, { status: 400 });
  }

  try {
    const payload = await loadChart(symbol, rangeParam, intervalParam);
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "public, max-age=60" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Symbol could not be loaded.";
    return NextResponse.json({ error: message, symbol }, { status: 404 });
  }
}
