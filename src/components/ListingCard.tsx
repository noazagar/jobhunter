"use client";

import { useState } from "react";
import type { RankedListing, Source } from "@/lib/types";

export const SOURCE_STYLE: Record<Source, { label: string; cls: string }> = {
  indeed: { label: "Indeed", cls: "bg-blue-50 text-blue-700 ring-blue-200" },
  linkedin: { label: "LinkedIn", cls: "bg-sky-50 text-sky-700 ring-sky-200" },
  karriere: { label: "karriere.at", cls: "bg-rose-50 text-rose-700 ring-rose-200" },
  willhaben: { label: "willhaben", cls: "bg-teal-50 text-teal-700 ring-teal-200" },
  ams: { label: "AMS", cls: "bg-red-50 text-red-700 ring-red-200" },
  remote: { label: "Remote boards", cls: "bg-violet-50 text-violet-700 ring-violet-200" },
  demo: { label: "Demo", cls: "bg-slate-100 text-slate-600 ring-slate-200" },
};

function formatDistance(l: RankedListing): string {
  if (l.distanceKm == null) return "distance unknown";
  if (l.geoPrecision === "city" && l.distanceKm < 2) return "city area (no exact address)";
  const approx = l.geoPrecision === "district" || l.geoPrecision === "city" ? "~" : "";
  return l.distanceKm < 1 ? `${approx}${Math.round(l.distanceKm * 1000)} m` : `${approx}${l.distanceKm.toFixed(1)} km`;
}

function ScoreRing({ score }: { score: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const color = score >= 75 ? "text-emerald-500" : score >= 50 ? "text-amber-500" : "text-slate-400";
  return (
    <div className="relative h-14 w-14 shrink-0">
      <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90">
        <circle cx="28" cy="28" r={r} className="fill-none stroke-slate-100" strokeWidth="5" />
        <circle
          cx="28"
          cy="28"
          r={r}
          className={`fill-none stroke-current ${color} transition-all duration-700`}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (score / 100) * c}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-slate-800">{score}</span>
    </div>
  );
}

function formatPosted(postedAt: string | null): string | null {
  if (!postedAt) return null;
  const d = new Date(postedAt);
  if (Number.isNaN(d.getTime())) return postedAt;
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return d.toLocaleDateString();
}

export default function ListingCard({ listing, remoteView = false }: { listing: RankedListing; remoteView?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const src = SOURCE_STYLE[listing.source] ?? SOURCE_STYLE.demo;
  const posted = formatPosted(listing.postedAt);

  return (
    <article
      className={`group relative flex flex-col rounded-2xl border bg-white p-5 shadow-sm transition hover:shadow-md ${
        listing.isNew ? "border-indigo-300 ring-2 ring-indigo-100" : "border-slate-200"
      }`}
    >
      {listing.isNew && (
        <span className="absolute -top-2.5 right-4 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow">
          New
        </span>
      )}

      <div className="flex items-start gap-4">
        <ScoreRing score={listing.score} />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold leading-snug text-slate-900">{listing.title}</h3>
          <p className="mt-0.5 truncate text-sm text-slate-600">{listing.company}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <span className={`rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${src.cls}`}>
              {listing.board ?? src.label}
            </span>
            {remoteView ? (
              <span
                className={`rounded-full px-2 py-0.5 font-medium ${
                  listing.workArrangement === "hybrid" ? "bg-amber-50 text-amber-800" : "bg-violet-600 text-white"
                }`}
              >
                {listing.workArrangement === "hybrid" ? "🏠 Hybrid" : "🌍 Remote"}
              </span>
            ) : (
              <span
                className={`rounded-full px-2 py-0.5 font-medium ${
                  listing.distanceKm == null ? "bg-slate-50 text-slate-400" : "bg-slate-100 text-slate-700"
                }`}
                title={listing.geoPrecision ? `Location precision: ${listing.geoPrecision}` : undefined}
              >
                📍 {formatDistance(listing)}
              </span>
            )}
            {listing.district && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800">{listing.district}</span>
            )}
            {posted && <span className="text-slate-400">· {posted}</span>}
          </div>
        </div>
      </div>

      {(listing.salary || listing.employmentType || remoteView) && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          {listing.employmentType && <span>🕒 {listing.employmentType}</span>}
          {listing.salary && <span>💶 {listing.salary}</span>}
          {remoteView &&
            (listing.workArrangement === "hybrid" ? (
              <span>🏢 Office: {listing.location || "not specified"}</span>
            ) : (
              <span>🗺️ Open to: {listing.eligibleRegions || listing.location || "not specified"}</span>
            ))}
        </div>
      )}

      <p className="mt-4 rounded-lg bg-indigo-50/60 px-3 py-2 text-sm text-indigo-900">
        <span className="mr-1 font-semibold">Why:</span>
        {listing.reason}
      </p>

      <p className={`mt-3 text-sm leading-relaxed text-slate-600 ${expanded ? "" : "line-clamp-3"}`}>{listing.description}</p>
      <div className="mt-1 flex items-center justify-between">
        <button onClick={() => setExpanded((e) => !e)} className="text-xs font-medium text-slate-500 hover:text-slate-800">
          {expanded ? "Show less" : "Show more"}
        </button>
        <span className="truncate pl-3 text-xs text-slate-400">{listing.location}</span>
      </div>

      <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-4">
        <a
          href={listing.url}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          View posting ↗
        </a>
      </div>
    </article>
  );
}
