import { MA3_GTFS } from "@/data/ma3_gtfs";
import { searchPlaces } from "@/lib/places";

type LatLon = [number, number];
const SHAPES = MA3_GTFS.shapes as unknown as Record<string, LatLon[]>;
const km = (a: LatLon, b: LatLon) => Math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * Math.cos((a[0] * Math.PI) / 180));
const nearestIndex = (shape: LatLon[], point: LatLon) => { let best = 0, bestD = Infinity; shape.forEach((p, i) => { const d = km(p, point); if (d < bestD) { bestD = d; best = i; } }); return { index: best, distance: bestD }; };

/** Finds a coordinate for a typed place name using the stops and landmarks the app already knows. */
export function resolvePlace(name: string): LatLon | null {
  const hit = searchPlaces(name, 1)[0];
  return hit ? [hit.lat, hit.lon] : null;
}

/**
 * Draws a believable road line between two places by following a real matatu route that passes near both.
 * Cars and passengers wait at matatu stages, so the matatu shapes are the best road data we have.
 * Falls back to a straight line when no route passes close to both places.
 */
export function pathBetween(from: LatLon | string, to: LatLon | string): { path: LatLon[]; routeId?: string } {
  const a = typeof from === "string" ? resolvePlace(from) : from;
  const b = typeof to === "string" ? resolvePlace(to) : to;
  if (!a || !b) { const fallbackA: LatLon = a ?? [-1.2864, 36.8172], fallbackB: LatLon = b ?? [fallbackA[0] + 0.03, fallbackA[1] + 0.03]; return { path: [fallbackA, fallbackB] }; }
  let best: { id: string; i: number; j: number; score: number } | null = null;
  for (const [id, shape] of Object.entries(SHAPES)) {
    if (!shape || shape.length < 2) continue;
    const s = nearestIndex(shape, a), e = nearestIndex(shape, b);
    const score = s.distance + e.distance;
    if (s.index !== e.index && (!best || score < best.score)) best = { id, i: s.index, j: e.index, score };
  }
  if (best && best.score <= 3) {
    const shape = SHAPES[best.id];
    const slice = best.i <= best.j ? shape.slice(best.i, best.j + 1) : shape.slice(best.j, best.i + 1).reverse();
    return { path: [a, ...slice, b], routeId: best.id };
  }
  return { path: [a, b] };
}

/** The whole shape of one matatu route. */
export const routeShape = (routeId: string): LatLon[] | undefined => SHAPES[routeId];
