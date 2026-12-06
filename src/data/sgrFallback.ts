// Built-in SGR (Madaraka Express) route, used when the database has none yet. Station pins are approximate.
const stations: { id: string; name: string; lat: number; lon: number }[] = [
  { id: "sgr-nairobi", name: "Nairobi Terminus", lat: -1.3553597, lon: 36.8980718 },
  { id: "sgr-athi", name: "Athi River", lat: -1.4592, lon: 36.9786 },
  { id: "sgr-emali", name: "Emali", lat: -2.0861, lon: 37.4672 },
  { id: "sgr-mtito", name: "Mtito Andei", lat: -2.6906, lon: 38.1672 },
  { id: "sgr-voi", name: "Voi", lat: -3.4067, lon: 38.5517 },
  { id: "sgr-miasenyi", name: "Miasenyi", lat: -3.6347, lon: 38.9020 },
  { id: "sgr-mariakani", name: "Mariakani", lat: -3.8639, lon: 39.4639 },
  { id: "sgr-miritini", name: "Miritini", lat: -4.0170, lon: 39.5560 },
  { id: "sgr-mombasa", name: "Mombasa Terminus", lat: -4.0337, lon: 39.5753 },
];
// Track points between stations so the line bends with the real corridor instead of cutting across country.
// These are approximate; replace them by saving the surveyed line in sgr_routes.geometry in Supabase.
const TRACK: [number, number][] = [
  [36.8981, -1.3554], [36.9300, -1.3900], [36.9786, -1.4592], [37.0300, -1.5400], [37.1200, -1.7400], [37.2300, -1.9000], [37.4672, -2.0861],
  [37.6200, -2.2200], [37.8000, -2.3800], [37.9700, -2.4800], [38.1672, -2.6906], [38.2800, -2.8300], [38.4300, -3.0500], [38.5300, -3.2800], [38.5517, -3.4067],
  [38.7200, -3.5300], [38.9020, -3.6347], [39.1500, -3.7200], [39.4639, -3.8639], [39.5300, -3.9500], [39.5560, -4.0170], [39.5753, -4.0337],
];
export const SGR_ROUTE_ID = "sgr-madaraka";
export const SGR_FALLBACK = {
  route: { id: SGR_ROUTE_ID, name: "Madaraka Express · Nairobi – Mombasa", operator: "Kenya Railways", source_url: "https://metickets.krc.co.ke/", source_updated_at: null,
    geometry: { type: "LineString", coordinates: TRACK } },
  stations: stations.map((station, index) => ({ id: station.id, name: station.name, route_id: SGR_ROUTE_ID, latitude: station.lat, longitude: station.lon, sequence_number: index + 1 })),
};
