import { geocode, reverseGeocode } from "@/lib/geo";

export const maxDuration = 20;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const latRaw = url.searchParams.get("lat");
  const lngRaw = url.searchParams.get("lng");
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  const hasPoint = latRaw != null && lngRaw != null && latRaw !== "" && lngRaw !== "";

  const hit =
    hasPoint && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
      ? await reverseGeocode(lat, lng)
      : await geocode(url.searchParams.get("q") ?? "");

  if (!hit?.countryCode) return Response.json({ error: "Place not found." }, { status: 404 });
  return Response.json(hit);
}
