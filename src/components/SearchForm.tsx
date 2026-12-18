"use client";

import { COUNTRY_CODES, countryName, MAX_EXTRA_COUNTRIES } from "@/lib/countries";
import type { Profile, RemoteOptions, SearchMode } from "@/lib/types";

export interface FormState {
  mode: SearchMode;
  place: string;
  radiusKm: number;
  remote: RemoteOptions;
  keywords: string;
  profile: Profile;
}

export const DEFAULT_FORM: FormState = {
  mode: "nearby",
  place: "Wien",
  radiusKm: 10,
  remote: { homeCountry: "at", extraCountries: [], anywhere: false },
  keywords: "Teilzeit",
  profile: {
    skills: "React, TypeScript, Python, customer service, barista",
    availability: "15-20 h/week, evenings and weekends",
    languages: "German (B2), English (C1)",
    desiredJob: "Student job, part-time or geringfügig, ideally developer or support",
  },
};

interface Props {
  value: FormState;
  onChange: (v: FormState) => void;
  onSubmit: () => void;
  busy: boolean;
}

const inputCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400";

function Label({ text, hint }: { text: string; hint?: string }) {
  return (
    <span className="mb-1 flex items-baseline justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
      {text}
      {hint && <span className="font-normal normal-case tracking-normal text-slate-400">{hint}</span>}
    </span>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <Label text={label} hint={hint} />
      {children}
    </label>
  );
}

const flag = (code: string) =>
  String.fromCodePoint(...code.toUpperCase().split("").map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));

function ModeToggle({ mode, onChange }: { mode: SearchMode; onChange: (m: SearchMode) => void }) {
  const opts: { id: SearchMode; label: string; sub: string }[] = [
    { id: "nearby", label: "📍 Nearby", sub: "place + radius" },
    { id: "remote", label: "🌍 Remote", sub: "work from anywhere" },
  ];
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="tablist">
      {opts.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={mode === o.id}
          onClick={() => onChange(o.id)}
          className={`rounded-lg px-3 py-2 text-left transition ${
            mode === o.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
          }`}
        >
          <span className="block text-sm font-semibold">{o.label}</span>
          <span className="block text-[11px] text-slate-400">{o.sub}</span>
        </button>
      ))}
    </div>
  );
}

function RemoteFields({ value, onChange }: { value: RemoteOptions; onChange: (v: RemoteOptions) => void }) {
  const available = COUNTRY_CODES.filter((c) => c !== value.homeCountry && !value.extraCountries.includes(c));
  const full = value.extraCountries.length >= MAX_EXTRA_COUNTRIES;

  return (
    <div className="space-y-4">
      <Field label="Your country" hint="where you live">
        <select
          className={inputCls}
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
              {flag(c)} {countryName(c)}
            </option>
          ))}
        </select>
      </Field>

      <div>
        <Label text="Also open to" hint={`optional, up to ${MAX_EXTRA_COUNTRIES}`} />
        <div className="flex flex-wrap items-center gap-1.5">
          {value.extraCountries.map((c) => (
            <span
              key={c}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full py-0.5 pl-2 pr-1 text-xs font-medium ${
                value.anywhere ? "bg-slate-100 text-slate-400" : "bg-indigo-50 text-indigo-700"
              }`}
            >
              {flag(c)} {countryName(c)}
              <button
                type="button"
                aria-label={`Remove ${countryName(c)}`}
                onClick={() => onChange({ ...value, extraCountries: value.extraCountries.filter((x) => x !== c) })}
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full hover:bg-indigo-100"
              >
                ×
              </button>
            </span>
          ))}
          {!full && (
            <select
              className="rounded-full border border-dashed border-slate-300 bg-white px-2 py-0.5 text-xs text-slate-500 outline-none hover:border-slate-400 disabled:opacity-50"
              value=""
              disabled={value.anywhere}
              onChange={(e) => e.target.value && onChange({ ...value, extraCountries: [...value.extraCountries, e.target.value] })}
            >
              <option value="">+ Add country</option>
              {available.map((c) => (
                <option key={c} value={c}>
                  {flag(c)} {countryName(c)}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 transition hover:bg-slate-50">
        <span className="relative mt-0.5 inline-flex">
          <input
            type="checkbox"
            className="peer sr-only"
            checked={value.anywhere}
            onChange={(e) => onChange({ ...value, anywhere: e.target.checked })}
          />
          <span className="h-5 w-9 rounded-full bg-slate-200 transition peer-checked:bg-indigo-600" />
          <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
        </span>
        <span>
          <span className="block text-sm font-medium text-slate-800">Anywhere in the world</span>
          <span className="block text-xs text-slate-500">No restriction on where the job is based</span>
        </span>
      </label>
    </div>
  );
}

export default function SearchForm({ value, onChange, onSubmit, busy }: Props) {
  const setProfile = (patch: Partial<Profile>) => onChange({ ...value, profile: { ...value.profile, ...patch } });

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <ModeToggle mode={value.mode} onChange={(mode) => onChange({ ...value, mode })} />

      {value.mode === "nearby" ? (
        <>
          <Field label="Where">
            <input
              className={inputCls}
              value={value.place}
              onChange={(e) => onChange({ ...value, place: e.target.value })}
              placeholder="City or address, e.g. Wien, Mariahilfer Straße 1"
              required
            />
          </Field>

          <Field label="Radius" hint={`${value.radiusKm} km`}>
            <input
              type="range"
              min={1}
              max={100}
              value={value.radiusKm}
              onChange={(e) => onChange({ ...value, radiusKm: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
          </Field>
        </>
      ) : (
        <RemoteFields value={value.remote} onChange={(remote) => onChange({ ...value, remote })} />
      )}

      <div>
        <Label text="Search terms" hint="sent to the job boards" />
        <input
          className={inputCls}
          value={value.keywords}
          onChange={(e) => onChange({ ...value, keywords: e.target.value })}
          placeholder="e.g. Teilzeit, Werkstudent, Barista"
        />
        <div className="mt-1.5 flex flex-wrap gap-1">
          {(value.mode === "remote"
            ? ["Teilzeit", "part-time", "Werkstudent", "freelance", "junior"]
            : ["Teilzeit", "Werkstudent", "geringfügig", "Praktikum", "Studentenjob"]
          ).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onChange({ ...value, keywords: k })}
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                value.keywords === k ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      <div className="h-px bg-slate-100" />

      <Field label="What job do you want?">
        <input
          className={inputCls}
          value={value.profile.desiredJob}
          onChange={(e) => setProfile({ desiredJob: e.target.value })}
          placeholder="e.g. Student job, part-time barista, junior developer"
        />
      </Field>

      <Field label="Skills" hint={value.mode === "remote" ? "also filters remote boards" : undefined}>
        <textarea
          className={`${inputCls} min-h-[64px] resize-y`}
          value={value.profile.skills}
          onChange={(e) => setProfile({ skills: e.target.value })}
          placeholder="e.g. React, Excel, customer service"
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Availability">
          <input
            className={inputCls}
            value={value.profile.availability}
            onChange={(e) => setProfile({ availability: e.target.value })}
            placeholder="e.g. 16h/week"
          />
        </Field>
        <Field label="Languages">
          <input
            className={inputCls}
            value={value.profile.languages}
            onChange={(e) => setProfile({ languages: e.target.value })}
            placeholder="e.g. German, English"
          />
        </Field>
      </div>

      <button
        type="submit"
        disabled={busy}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            Hunting…
          </>
        ) : value.mode === "remote" ? (
          "Find remote jobs"
        ) : (
          "Find jobs nearby"
        )}
      </button>
    </form>
  );
}
