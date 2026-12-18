"use client";

import type { Profile } from "@/lib/types";

export interface FormState {
  place: string;
  radiusKm: number;
  keywords: string;
  profile: Profile;
}

export const DEFAULT_FORM: FormState = {
  place: "Wien",
  radiusKm: 10,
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
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 flex items-baseline justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
        {hint && <span className="font-normal normal-case tracking-normal text-slate-400">{hint}</span>}
      </span>
      {children}
    </label>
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

      <Field label="Search terms" hint="sent to the job boards">
        <input
          className={inputCls}
          value={value.keywords}
          onChange={(e) => onChange({ ...value, keywords: e.target.value })}
          placeholder="e.g. Teilzeit, Werkstudent, Barista"
        />
        <div className="mt-1.5 flex flex-wrap gap-1">
          {["Teilzeit", "Werkstudent", "geringfügig", "Praktikum", "Studentenjob"].map((k) => (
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
      </Field>

      <div className="h-px bg-slate-100" />

      <Field label="What job do you want?">
        <input
          className={inputCls}
          value={value.profile.desiredJob}
          onChange={(e) => setProfile({ desiredJob: e.target.value })}
          placeholder="e.g. Student job, part-time barista, junior developer"
        />
      </Field>

      <Field label="Skills">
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
        ) : (
          "Find jobs"
        )}
      </button>
    </form>
  );
}
