"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type { Circle, Map as LeafletMap, Marker, TileLayer } from "leaflet";

const TILES = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

export default function LocationPicker({
  origin,
  radiusKm,
  onPick,
}: {
  origin: { lat: number; lng: number } | null;
  radiusKm: number;
  onPick: (lat: number, lng: number) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const circleRef = useRef<Circle | null>(null);
  const tileRef = useRef<TileLayer | null>(null);
  const onPickRef = useRef(onPick);
  const [ready, setReady] = useState(false);
  onPickRef.current = onPick;

  useEffect(() => {
    let dead = false;
    let map: LeafletMap | null = null;
    let timer = 0;
    (async () => {
      const L = await import("leaflet");
      if (dead || !el.current || mapRef.current) return;
      map = L.map(el.current, { zoomControl: true }).setView([50.5, 10.5], 4);
      if (dead) {
        map.remove();
        map = null;
        return;
      }
      mapRef.current = map;
      tileRef.current = L.tileLayer(TILES, { attribution: "&copy; OpenStreetMap" }).addTo(map);
      map.on("click", (e) => onPickRef.current(e.latlng.lat, e.latlng.lng));
      timer = window.setTimeout(() => {
        if (!dead) map?.invalidateSize();
      }, 150);
      if (!dead) setReady(true);
    })();
    return () => {
      dead = true;
      window.clearTimeout(timer);
      map?.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
      tileRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !origin) return;
    let dead = false;
    (async () => {
      const L = await import("leaflet");
      if (dead) return;
      const ll = L.latLng(origin.lat, origin.lng);
      if (!markerRef.current) {
        const icon = L.divIcon({
          className: "",
          html: '<div style="width:16px;height:16px;border-radius:999px;background:#1d4ed8;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></div>',
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        });
        markerRef.current = L.marker(ll, { draggable: true, icon }).addTo(map);
        markerRef.current.on("dragend", () => {
          const p = markerRef.current?.getLatLng();
          if (p) onPickRef.current(p.lat, p.lng);
        });
      } else {
        markerRef.current.setLatLng(ll);
      }
      if (!circleRef.current) {
        circleRef.current = L.circle(ll, {
          radius: radiusKm * 1000,
          color: "#1d4ed8",
          weight: 1.5,
          fillColor: "#1d4ed8",
          fillOpacity: 0.12,
        }).addTo(map);
      } else {
        circleRef.current.setLatLng(ll);
        circleRef.current.setRadius(radiusKm * 1000);
      }
      if (map.getZoom() < 11) map.setView(ll, 13);
      else map.panTo(ll);
    })();
    return () => {
      dead = true;
    };
  }, [origin, radiusKm, ready]);

  return (
    <div className="jh-map isolate overflow-hidden rounded-xl border border-border">
      <div ref={el} className="h-56 w-full bg-muted" />
    </div>
  );
}
