"use client";

import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";
import type { Circle, Map as LeafletMap, Marker, TileLayer } from "leaflet";
import type * as LeafletNS from "leaflet";

const TILES = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

export interface ResultPin {
  id: string;
  lat: number;
  lng: number;
  title: string;
  company: string;
  score: number | null;
  distanceKm: number | null;
  kind: "listing" | "hidden";
}

function tone(score: number | null): "wait" | "high" | "mid" | "low" {
  if (score == null) return "wait";
  if (score >= 70) return "high";
  if (score >= 45) return "mid";
  return "low";
}

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}

function popupHtml(pin: ResultPin): string {
  const score = pin.score == null ? "not scored" : String(Math.round(pin.score));
  const distance = pin.distanceKm == null ? "distance unknown" : `${pin.distanceKm.toFixed(1)} km`;
  return `<strong>${esc(pin.title)}</strong><br/>${esc(pin.company)}<br/>${esc(score)} · ${esc(distance)}`;
}

export default function ResultsMap({
  center,
  radiusKm,
  pins,
  activeId,
  onSelect,
}: {
  center: { lat: number; lng: number };
  radiusKm: number;
  pins: ResultPin[];
  activeId: string | null;
  onSelect: (id: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const tileRef = useRef<TileLayer | null>(null);
  const circleRef = useRef<Circle | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const libRef = useRef<typeof LeafletNS | null>(null);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  onSelectRef.current = onSelect;

  useEffect(() => {
    let dead = false;
    let map: LeafletMap | null = null;
    let timer = 0;
    (async () => {
      const L = await import("leaflet");
      if (dead || !el.current || mapRef.current) return;
      libRef.current = L;
      map = L.map(el.current, { zoomControl: true }).setView([center.lat, center.lng], 12);
      if (dead) {
        map.remove();
        map = null;
        return;
      }
      mapRef.current = map;
      tileRef.current = L.tileLayer(TILES, { attribution: "&copy; OpenStreetMap" }).addTo(map);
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
      tileRef.current = null;
      circleRef.current = null;
      libRef.current = null;
      markers.current.clear();
    };
    // Map is created once. Center updates are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    let frame = 0;
    const L = libRef.current;
    if (!L) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    {
      const ll = L.latLng(center.lat, center.lng);
      const target = radiusKm * 1000;
      const zoom = radiusKm <= 2 ? 14 : radiusKm <= 6 ? 13 : radiusKm <= 15 ? 12 : 11;
      if (reduce) map.setView(ll, zoom, { animate: false });
      else map.flyTo(ll, zoom, { duration: 1 });
      if (!circleRef.current) {
        circleRef.current = L.circle(ll, {
          radius: reduce ? target : 0,
          color: "#1d4ed8",
          weight: 1.5,
          fillColor: "#1d4ed8",
          fillOpacity: 0.12,
        }).addTo(map);
      } else {
        circleRef.current.setLatLng(ll);
        circleRef.current.setRadius(reduce ? target : 0);
      }
      if (reduce) return;
      const start = performance.now();
      const tick = (now: number) => {
        if (!circleRef.current) return;
        const t = Math.min(1, (now - start) / 700);
        const eased = 1 - (1 - t) ** 3;
        circleRef.current.setRadius(target * eased);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    return () => {
      if (frame) cancelAnimationFrame(frame);
    };
  }, [center.lat, center.lng, radiusKm, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const L = libRef.current;
    if (!L) return;
    {
      const next = new Set(pins.map((p) => p.id));
      for (const [id, marker] of markers.current) {
        if (!next.has(id)) {
          marker.remove();
          markers.current.delete(id);
        }
      }
      for (const pin of pins) {
        let marker = markers.current.get(pin.id);
        if (!marker) {
          const icon = L.divIcon({
            className: "leaflet-marker-icon jh-pin-wrap",
            html: `<span class="jh-pin jh-pin-${pin.kind} jh-pin-${tone(pin.score)}"></span>`,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          });
          marker = L.marker([pin.lat, pin.lng], { icon, keyboard: true }).addTo(map);
          marker.bindPopup(popupHtml(pin), { closeButton: true, className: "jh-pop" });
          marker.on("click", () => onSelectRef.current(pin.id));
          markers.current.set(pin.id, marker);
        }
        const active = pin.id === activeId;
        marker.setZIndexOffset(active ? 1000 : 0);
        marker.getElement()?.classList.toggle("is-active", active);
      }
    }
  }, [pins, activeId, ready]);

  function fit() {
    const map = mapRef.current;
    if (!map) return;
    const points: [number, number][] = [[center.lat, center.lng], ...pins.map((p) => [p.lat, p.lng] as [number, number])];
    if (points.length === 1) {
      map.flyTo(points[0], 13, { duration: 0.4 });
      return;
    }
    map.fitBounds(points, { padding: [28, 28], maxZoom: 15 });
  }

  return (
    <div className={cn("jh-map isolate overflow-hidden rounded-xl border border-border bg-card")}>
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Map</p>
        <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="jh-pin jh-pin-listing jh-pin-high jh-pin-legend" /> Posted
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="jh-pin jh-pin-hidden jh-pin-high jh-pin-legend" /> Not posted
          </span>
          <Button type="button" variant="outline" size="sm" onClick={fit}>
            Fit
          </Button>
        </div>
      </div>
      <div ref={el} className={cn("h-64 w-full bg-muted lg:h-[480px]")} />
    </div>
  );
}
