import { NextResponse, type NextRequest } from "next/server";
import { fetchShootWeather } from "@repo/shared";

export async function GET(request: NextRequest) {
  const city = request.nextUrl.searchParams.get("city")?.trim() ?? "";
  if (!city || city.length > 100) {
    return NextResponse.json(
      { weather: null, error: "Provide a city name (1-100 characters)." },
      { status: 400 },
    );
  }

  const weather = await fetchShootWeather(city);
  if (!weather) {
    return NextResponse.json(
      { weather: null },
      {
        status: 404,
        headers: {
          "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
        },
      },
    );
  }

  return NextResponse.json(
    { weather },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=1800, stale-while-revalidate=3600",
      },
    },
  );
}
