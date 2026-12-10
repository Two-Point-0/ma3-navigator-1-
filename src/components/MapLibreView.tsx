import { useEffect, useRef, useState, useImperativeHandle, forwardRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

export interface MapLibreHandle {
  getMap: () => maplibregl.Map | null;
  flyTo: (lon: number, lat: number, zoom?: number) => void;
  fitBounds: (bounds: [[number, number], [number, number]], padding?: number) => void;
}

interface MapLibreViewProps {
  center: [number, number]; // [lat, lon]
  zoom?: number;
  pitch?: number;
  bearing?: number;
  height?: number | string;
  borderRadius?: number;
  onLoad?: (map: maplibregl.Map) => void;
  onClick?: (lng: number, lat: number) => void;
  /** + and - buttons so people can zoom without pinching (default on) */
  zoomButtons?: boolean;
}

// OpenFreeMap — tokenless, open-source vector tiles (OpenMapTiles schema),
// supports real building-height extrusion data unlike raster tiles.
const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

function add3DBuildingLayer(map: maplibregl.Map) {
  if (map.getLayer("3d-buildings")) return;
  try {
    const layers = map.getStyle().layers ?? [];
    let labelLayerId: string | undefined;
    for (const l of layers) {
      if (l.type === "symbol" && (l.layout as any)?.["text-field"]) { labelLayerId = l.id; break; }
    }
    map.addLayer(
      {
        id: "3d-buildings",
        source: "openmaptiles",
        "source-layer": "building",
        type: "fill-extrusion",
        minzoom: 13,
        filter: ["!=", ["get", "hide_3d"], true],
        paint: {
          "fill-extrusion-color": [
            "interpolate", ["linear"], ["coalesce", ["get", "render_height"], 8],
            0, "#2a2a3a", 50, "#3a3a52", 150, "#4a4a6a", 300, "#5a5a82",
          ],
          "fill-extrusion-height": [
            "interpolate", ["linear"], ["zoom"],
            13, 0, 16, ["coalesce", ["get", "render_height"], 8],
          ],
          "fill-extrusion-base": [
            "case", [">=", ["zoom"], 16],
            ["coalesce", ["get", "render_min_height"], 0], 0,
          ],
          "fill-extrusion-opacity": 0.78,
        },
      } as any,
      labelLayerId
    );
  } catch {
    // source-layer "building" not present in this style — silently skip
  }
}

const MapLibreView = forwardRef<MapLibreHandle, MapLibreViewProps>(function MapLibreView(
  { center, zoom = 12, pitch = 0, bearing = 0, height = 280, borderRadius = 0, onLoad, onClick, zoomButtons = true },
  ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  // 3D view: tilts the map so buildings and flight lines stand up. The choice is remembered for every map page.
  const [tilt, setTilt] = useState<boolean>(() => { try { return localStorage.getItem("ma3_map3d") === "1"; } catch { return false; } });
  const toggleTilt = () => setTilt(on => { const next = !on; try { localStorage.setItem("ma3_map3d", next ? "1" : "0"); } catch { /* private mode */ } return next; });

  useImperativeHandle(ref, () => ({
    getMap: () => mapRef.current,
    flyTo: (lon, lat, z) => mapRef.current?.flyTo({ center: [lon, lat], zoom: z ?? mapRef.current.getZoom(), duration: 800, essential: true }),
    fitBounds: (bounds, padding = 60) => mapRef.current?.fitBounds(bounds, { padding, duration: 800 }),
  }));

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: [center[1], center[0]],
      zoom, pitch: tilt ? 62 : pitch, bearing: tilt ? -18 : bearing,
      attributionControl: false,
      antialias: true,
    });

    mapRef.current = map;

    map.on("load", () => {
      add3DBuildingLayer(map);
      setReady(true);
      onLoad?.(map);
    });

    // If the vector style fails to load (network hiccup), fall back to reliable raster tiles
    let fellBack = false;
    map.on("error", (e) => {
      if (fellBack) return;
      const msg = (e?.error as any)?.message ?? "";
      if (msg.toLowerCase().includes("style") || msg.toLowerCase().includes("openfreemap") || msg.toLowerCase().includes("fetch")) {
        fellBack = true;
        try {
          map.setStyle({
            version: 8,
            sources: {
              carto: {
                type: "raster",
                tiles: ["https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png"],
                tileSize: 256,
              },
            },
            layers: [{ id: "carto-dark", type: "raster", source: "carto", minzoom: 0, maxzoom: 20 }],
          } as any);
        } catch {}
      }
    });

    if (onClick) {
      map.on("click", e => onClick(e.lngLat.lng, e.lngLat.lat));
    }

    return () => { map.remove(); mapRef.current = null; setReady(false); };
  }, []);

  // Smooth recenter / pitch change
  useEffect(() => {
    if (mapRef.current && ready) {
      mapRef.current.easeTo({ center: [center[1], center[0]], zoom, pitch: tilt ? 62 : pitch, bearing: tilt ? -18 : bearing, duration: 600, essential: true });
    }
  }, [center[0], center[1], zoom, pitch, bearing, ready, tilt]);

  return (
    <div style={{ position: "relative", width: "100%", height, borderRadius, overflow: "hidden" }}>
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
      <button type="button" aria-pressed={tilt} aria-label={tilt ? "Switch to flat map" : "Switch to 3D map"} onClick={toggleTilt}
        style={{ position: "absolute", right: 10, top: 118, zIndex: 45, minWidth: 44, height: 36, padding: "0 10px", borderRadius: 12, fontWeight: 800, fontSize: ".66rem", letterSpacing: ".04em", cursor: "pointer",
          border: `1px solid ${tilt ? "var(--stop)" : "rgba(255,255,255,.28)"}`, background: tilt ? "rgba(60,8,8,.82)" : "rgba(8,8,16,.7)", color: tilt ? "#ff6b6b" : "#fff", backdropFilter: "blur(8px)", boxShadow: tilt ? "0 0 12px rgba(239,68,68,.6)" : "0 4px 12px rgba(0,0,0,.4)" }}>{tilt ? "3D ✓" : "3D"}</button>
      {false && zoomButtons && <div style={{ position: "absolute", right: 12, top: 168, zIndex: 40, display: "grid", gap: 6 }}>
        {([["+", "Zoom in", 1], ["−", "Zoom out", -1]] as const).map(([symbol, label, step]) => (
          <button key={label} type="button" aria-label={label} onClick={() => mapRef.current?.easeTo({ zoom: mapRef.current.getZoom() + step, duration: 300 })}
            style={{ width: 40, height: 40, borderRadius: 12, border: "1px solid var(--border2)", background: "rgba(8,8,16,.82)", color: "#fff", fontSize: 20, fontWeight: 700, lineHeight: 1, cursor: "pointer" }}>{symbol}</button>
        ))}
      </div>}
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "radial-gradient(ellipse at center, transparent 60%, rgba(8,8,16,.35) 100%)", borderRadius }} />
    </div>
  );
});

export default MapLibreView;
