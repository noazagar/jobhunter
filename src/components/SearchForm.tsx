"use client";

import { Button } from "@/components/ui/button";
import { fieldClass, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import LocationPicker from "@/components/LocationPicker";
import { COUNTRY_CODES, countryName, MAX_EXTRA_COUNTRIES } from "@/lib/countries";
import { HIDDEN_CATEGORIES } from "@/lib/hidden";
import { hasTerm, profileSuggestions, toggleTerm } from "@/lib/keywords";
import { cn } from "@/lib/utils";
import { formatKm, RADIUS_PRESETS, travelLabel } from "@/lib/travel";
import type { ComposedCv } from "@/lib/compose-cv";
import type { Origin, Profile, RemoteOptions, SearchMode } from "@/lib/types";
import { Globe, Loader2, LocateFixed, MapPin, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export interface FormState {
  mode: SearchMode;
  place: string;
  radiusKm: number;
  remote: RemoteOptions;
  keywords: string;
  profile: Profile;
  origin: Origin | null;
  watch: boolean;
  watchHours: 1 | 6 | 12;
  hiddenEnabled: boolean;
  hiddenCategories: string[];
  cvNotes: string;
  composedCv: ComposedCv | null;
  autoApply: boolean;
  autoMinScore: 50 | 70 | 85;
  autoMax: 1 | 3 | 5;
}

export const DEFAULT_FORM: FormState = {
  mode: "nearby",
  place: "Vienna",
  radiusKm: 5,
  remote: { homeCountry: "at", extraCountries: [], anywhere: false, maxJobs: 25 },
  keywords: "",
  origin: { lat: 48.2084, lng: 16.3725 },
  watch: false,
  watchHours: 12,
  hiddenEnabled: true,
  hiddenCategories: HIDDEN_CATEGORIES.map((c) => c.id),
  cvNotes: "",
  composedCv: null,
  autoApply: false,
  autoMinScore: 70,
  autoMax: 3,
  profile: {
    skills: "React, TypeScript, Python, customer service, barista",
    availability: "15-20 h/week, evenings and weekends",
    languages: "German (B2), English (C1)",
    desiredJob: "Student job, part-time, ideally barista or support",
    background:
      "I am a second-year student at the University of Vienna.\nI worked weekend shifts as a barista and on the counter.\nI built a small React and TypeScript page for a student club.\nI can work evenings and weekends.",
  },
};

interface Props {
  value: FormState;
  onChange: (v: FormState) => void;
  onSubmit: () => void;
  busy: boolean;
}

function Choice({
  on,
  children,
  onClick,
  disabled,
}: {
  on: boolean;
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-[transform,background-color,border-color,color] duration-200 ease-out active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transform-none",
        on
          ? "border-primary bg-primary/10 text-foreground"
          : "border-border bg-card text-foreground hover:border-primary hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

function Section({ step, title, children }: { step: string; title: string; children: React.ReactNode }) {
  return (
    <section className={cn("space-y-4 rounded-2xl border border-border bg-card p-4 transition-colors duration-200 focus-within:border-primary", step === "1" && "jh-rise jh-d4", step === "3" && "jh-rise jh-d5")}>
      <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
        <span className="inline-flex size-5 items-center justify-center rounded-full border border-primary/40 bg-primary/10 font-mono text-[11px] text-primary tabular-nums">{step}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <Label htmlFor={id}>{label}</Label>
        {hint && <span className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function ModeToggle({ mode, onChange }: { mode: SearchMode; onChange: (m: SearchMode) => void }) {
  const opts: { id: SearchMode; label: string; sub: string; icon: React.ReactNode }[] = [
    { id: "nearby", label: "Nearby", sub: "Place and radius", icon: <MapPin /> },
    { id: "remote", label: "Remote", sub: "Work from anywhere", icon: <Globe /> },
  ];
  return (
    <div className="jh-rise jh-d3 grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted p-1" role="tablist">
      {opts.map((o) => {
        const selected = mode === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(o.id)}
            className={cn(
              "flex items-center gap-2.5 rounded-[10px] border px-3 py-2 text-left transition-[transform,background-color,border-color,color] duration-200 ease-out active:scale-[0.985] motion-reduce:transform-none",
              selected
                ? "border-primary bg-card text-foreground"
                : "border-transparent text-muted-foreground hover:border-primary hover:bg-card hover:text-foreground",
            )}
          >
            <span className="[&_svg]:size-4">{o.icon}</span>
            <span>
              <span className="block text-sm font-medium">{o.label}</span>
              <span className="block text-[11px] text-muted-foreground">{o.sub}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function RemoteFields({ value, onChange }: { value: RemoteOptions; onChange: (v: RemoteOptions) => void }) {
  const available = COUNTRY_CODES.filter((c) => c !== value.homeCountry && !value.extraCountries.includes(c));
  const full = value.extraCountries.length >= MAX_EXTRA_COUNTRIES;

  return (
    <div className="space-y-4">
      <Field id="home-country" label="Your country" hint="Where you live">
        <select
          id="home-country"
          className={cn(fieldClass, "h-10")}
          value={value.homeCountry}
          onChange={(e) =>
            onChange({
              ...value,
              homeCountry: e.target.value,
              extraCountries: value.extraCountries.filter((c) => c !== e.target.value),
            })
          }
        >
          {COUNTRY_CODES.map((c) => (
            <option key={c} value={c}>
              {countryName(c)}
            </option>
          ))}
        </select>
      </Field>

      <div className={cn(value.anywhere && "pointer-events-none opacity-40")}>
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <Label>Also open to</Label>
          <span className="text-[11px] text-muted-foreground">Optional, up to {MAX_EXTRA_COUNTRIES}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {value.extraCountries.map((c) => (
            <span
              key={c}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-card py-0.5 pr-1 pl-2 text-xs font-medium whitespace-nowrap"
            >
              {countryName(c)}
              <button
                type="button"
                aria-label={`Remove ${countryName(c)}`}
                onClick={() => onChange({ ...value, extraCountries: value.extraCountries.filter((x) => x !== c) })}
                className="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          {!full && (
            <select
              aria-label="Add country"
              className="h-7 rounded-full border border-dashed border-border bg-card px-2 text-xs text-muted-foreground outline-none hover:border-foreground/20 disabled:opacity-50"
              value=""
              disabled={value.anywhere}
              onChange={(e) => e.target.value && onChange({ ...value, extraCountries: [...value.extraCountries, e.target.value] })}
            >
              <option value="">Add country</option>
              {available.map((c) => (
                <option key={c} value={c}>
                  {countryName(c)}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-3">
          <Label>Job limit</Label>
          <span className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">Best matches</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([10, 25, 50] as const).map((n) => (
            <Choice key={n} on={value.maxJobs === n} onClick={() => onChange({ ...value, maxJobs: n })}>
              {n} jobs
            </Choice>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-3">
        <label htmlFor="anywhere" className="cursor-pointer">
          <span className="block text-sm font-medium normal-case tracking-normal text-foreground">Anywhere in the world</span>
          <span className="block text-xs font-normal normal-case tracking-normal text-muted-foreground">
            No restriction on where the job is based
          </span>
        </label>
        <Switch id="anywhere" checked={value.anywhere} onCheckedChange={(anywhere) => onChange({ ...value, anywhere })} />
      </div>
    </div>
  );
}

async function lookupPlace(params: string) {
  const res = await fetch(`/api/geocode?${params}`);
  if (!res.ok) return null;
  return (await res.json()) as { lat: number; lng: number; label?: string };
}

export default function SearchForm({ value, onChange, onSubmit, busy }: Props) {
  const setProfile = (patch: Partial<Profile>) => onChange({ ...value, profile: { ...value.profile, ...patch } });
  const latest = useRef(value);
  const skipGeocode = useRef(false);
  const [locError, setLocError] = useState<string | null>(null);
  latest.current = value;
  const keywords =
    value.mode === "remote"
      ? ["part-time", "freelance", "junior", "internship", "remote"]
      : ["part-time", "internship", "student", "junior", "weekend"];
  const suggestions = profileSuggestions(value.profile, value.keywords);

  useEffect(() => {
    if (value.mode !== "nearby") return;
    const q = value.place.trim();
    if (skipGeocode.current) {
      skipGeocode.current = false;
      return;
    }
    if (q.length < 2) return;
    let cancel = false;
    const timer = window.setTimeout(async () => {
      const hit = await lookupPlace(`q=${encodeURIComponent(q)}`);
      if (cancel || !hit) return;
      const cur = latest.current;
      if (cur.place.trim() !== q) return;
      if (cur.origin && Math.abs(cur.origin.lat - hit.lat) < 0.0008 && Math.abs(cur.origin.lng - hit.lng) < 0.0008) return;
      onChange({ ...cur, origin: { lat: hit.lat, lng: hit.lng } });
    }, 700);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
    // Only re-geocode when the typed place changes. Pin drops set a skip flag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.place, value.mode]);

  async function pinTo(lat: number, lng: number) {
    setLocError(null);
    const hit = await lookupPlace(`lat=${lat}&lng=${lng}`);
    skipGeocode.current = true;
    const cur = latest.current;
    onChange({ ...cur, origin: { lat, lng }, place: hit?.label || cur.place || `${lat.toFixed(4)}, ${lng.toFixed(4)}` });
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setLocError("This browser has no location service. Drop a pin on the map instead.");
      return;
    }
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => void pinTo(pos.coords.latitude, pos.coords.longitude),
      () => setLocError("Location was blocked. You can still click the map to drop a pin."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <ModeToggle mode={value.mode} onChange={(mode) => onChange({ ...value, mode })} />

      <div className="grid items-start gap-4 md:grid-cols-2">
        <div className="space-y-4">
          <Section step="1" title={value.mode === "nearby" ? "Where to look" : "Where you can work"}>
          {value.mode === "nearby" ? (
            <>
              <Field id="place" label="Where" hint="Any city">
                <Input
                  id="place"
                  value={value.place}
                  onChange={(e) => onChange({ ...value, place: e.target.value })}
                  placeholder="London, Prague, Zagreb, or a street address"
                  required={!value.origin}
                />
              </Field>
              <Button type="button" variant="outline" className="w-full" onClick={useMyLocation}>
                <LocateFixed />
                Use my location
              </Button>
              {locError && <p className="text-xs text-destructive">{locError}</p>}
              <LocationPicker origin={value.origin} radiusKm={value.radiusKm} onPick={(lat, lng) => void pinTo(lat, lng)} />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Click the map or drag the pin. The circle is a straight line from that point, not a driving route.
              </p>
              <div>
                <div className="mb-1.5 flex items-baseline justify-between gap-3">
                  <Label htmlFor="radius">Radius</Label>
                  <span className="text-sm font-medium tabular-nums">
                    {formatKm(value.radiusKm)} km · {travelLabel(value.radiusKm)}
                  </span>
                </div>
                <Slider
                  id="radius"
                  min={0.5}
                  max={100}
                  step={0.25}
                  value={[value.radiusKm]}
                  onValueChange={([km]) => km != null && onChange({ ...value, radiusKm: km })}
                  aria-label={`Radius ${formatKm(value.radiusKm)} kilometers`}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {RADIUS_PRESETS.map((p) => (
                    <Choice key={p.label} on={value.radiusKm === p.km} onClick={() => onChange({ ...value, radiusKm: p.km })}>
                      {p.label}
                    </Choice>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <RemoteFields value={value.remote} onChange={(remote) => onChange({ ...value, remote })} />
          )}
          </Section>

          <Section step="2" title="What to search">
            <Field id="keywords" label="Search terms" hint={value.keywords.trim() ? "Narrows the list" : "Wide search"}>
              <Input
                id="keywords"
                value={value.keywords}
                onChange={(e) => onChange({ ...value, keywords: e.target.value })}
                placeholder="Leave empty for more jobs, or add internship, student, barista"
              />
            </Field>
            <div className="flex flex-wrap gap-1.5">
              {keywords.map((k) => (
                <Choice key={k} on={hasTerm(value.keywords, k)} onClick={() => onChange({ ...value, keywords: toggleTerm(value.keywords, k) })}>
                  {k}
                </Choice>
              ))}
              {value.keywords.trim() && (
                <Choice on={false} onClick={() => onChange({ ...value, keywords: "" })}>
                  Clear terms
                </Choice>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {value.keywords.trim()
                ? "Each term you add makes the results more specific. Clearing them shows more jobs in the area."
                : "Nothing is narrowing this search, so more recent jobs in the area come back. Your profile still ranks the closest ones first."}
            </p>
            {suggestions.length > 0 && (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 shadow-sm transition-[border-color,box-shadow] duration-200 hover:border-primary/60 hover:shadow-md">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold">You might also like</p>
                  <Choice
                    on={false}
                    onClick={() =>
                      onChange({
                        ...value,
                        keywords: suggestions.reduce((keywords, term) => toggleTerm(keywords, term), value.keywords),
                      })
                    }
                  >
                    Add all
                  </Choice>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  From the job you want and your skills. Adding one makes the search more specific.
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {suggestions.map((term) => (
                    <Choice key={term} on={false} onClick={() => onChange({ ...value, keywords: toggleTerm(value.keywords, term) })}>
                      + {term}
                    </Choice>
                  ))}
                </div>
              </div>
            )}
          </Section>
        </div>

        <Section step="3" title="What you're good at">
          <Field id="desired" label="What job do you want?">
            <Input
              id="desired"
              value={value.profile.desiredJob}
              onChange={(e) => setProfile({ desiredJob: e.target.value })}
              placeholder="e.g. Student job, part-time barista, junior developer"
            />
          </Field>
          <Field id="skills" label="Skills" hint={value.mode === "remote" ? "Also filters remote boards" : undefined}>
            <Textarea
              id="skills"
              value={value.profile.skills}
              onChange={(e) => setProfile({ skills: e.target.value })}
              placeholder="e.g. React, Excel, customer service"
            />
          </Field>
          <div className="grid gap-4">
            <Field id="availability" label="Availability">
              <Input
                id="availability"
                value={value.profile.availability}
                onChange={(e) => setProfile({ availability: e.target.value })}
                placeholder="e.g. 16h/week"
              />
            </Field>
            <Field id="languages" label="Languages">
              <Input
                id="languages"
                value={value.profile.languages}
                onChange={(e) => setProfile({ languages: e.target.value })}
                placeholder="e.g. German, English"
              />
            </Field>
          </div>
          <Field id="background" label="Your background" hint="Only this is used in a CV">
            <Textarea
              id="background"
              value={value.profile.background}
              onChange={(e) => setProfile({ background: e.target.value })}
              placeholder="Real jobs, studies, and projects, in your own words. One fact per line. Nothing else is invented."
            />
          </Field>
        </Section>
      </div>

      {value.mode === "nearby" && (
        <div className="rounded-xl border border-foreground/15 bg-background p-4 shadow-sm transition-[border-color,box-shadow] duration-200 hover:border-primary/35 hover:shadow-md">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Hidden jobs</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                This does not search. It shows 11 fictional employers saved in the app, all around central Vienna: cafés, restaurants, shops, and similar. They are not real businesses, and they are not places the app found because they hire a lot.
              </p>
            </div>
            <Switch
              checked={value.hiddenEnabled}
              onCheckedChange={(hiddenEnabled) => onChange({ ...value, hiddenEnabled })}
              aria-label="Include hidden jobs"
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {HIDDEN_CATEGORIES.map((c) => {
              const on = value.hiddenEnabled && value.hiddenCategories.includes(c.id);
              return (
                <Choice
                  key={c.id}
                  disabled={!value.hiddenEnabled}
                  on={on}
                  onClick={() =>
                    onChange({
                      ...value,
                      hiddenCategories: on
                        ? value.hiddenCategories.filter((id) => id !== c.id)
                        : [...value.hiddenCategories, c.id],
                    })
                  }
                >
                  {c.label}
                </Choice>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            They appear only when your radius covers those saved points. No maps lookup, no job board, no Apify credit. Emails end in .example. Send only opens a mail draft on this device.
          </p>
        </div>
      )}

      <div className="rounded-xl border border-foreground/15 bg-background p-4 shadow-sm transition-[border-color,box-shadow] duration-200 hover:border-primary/35 hover:shadow-md">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">Keep searching</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              While this tab stays open, search again on a timer and notify you about new listings. Each run uses Apify credits.
            </p>
          </div>
          <Switch
            checked={value.watch}
            onCheckedChange={(watch) => onChange({ ...value, watch })}
            aria-label="Keep searching on a timer"
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {([1, 6, 12] as const).map((hours) => (
            <Choice
              key={hours}
              disabled={!value.watch}
              on={value.watch && value.watchHours === hours}
              onClick={() => onChange({ ...value, watchHours: hours })}
            >
              {hours === 1 ? "Every hour" : `Every ${hours} hours`}
            </Choice>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-foreground/15 bg-background p-4 shadow-sm transition-[border-color,box-shadow] duration-200 hover:border-primary/35 hover:shadow-md">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">Auto-send</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              After each search, write and file an application for matches at or above this score, up to the cap. The same job is not sent twice. Mail stays closed until you open a row.
            </p>
          </div>
          <Switch
            checked={value.autoApply}
            onCheckedChange={(autoApply) => onChange({ ...value, autoApply })}
            aria-label="Auto-send applications"
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">Score</span>
          {([50, 70, 85] as const).map((score) => (
            <Choice
              key={score}
              disabled={!value.autoApply}
              on={value.autoApply && value.autoMinScore === score}
              onClick={() => onChange({ ...value, autoMinScore: score })}
            >
              {score}+
            </Choice>
          ))}
          <span className="mx-1 text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">Cap</span>
          {([1, 3, 5] as const).map((max) => (
            <Choice
              key={max}
              disabled={!value.autoApply}
              on={value.autoApply && value.autoMax === max}
              onClick={() => onChange({ ...value, autoMax: max })}
            >
              {max} {max === 1 ? "job" : "jobs"}
            </Choice>
          ))}
        </div>
      </div>

      <Button type="submit" size="lg" className="w-full shadow-md" disabled={busy}>
        {busy ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Search />}
        {busy ? "Hunting…" : value.mode === "remote" ? "Find remote jobs" : "Find jobs nearby"}
      </Button>
    </form>
  );
}
