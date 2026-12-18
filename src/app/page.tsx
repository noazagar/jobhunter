"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ListingCard, { SOURCE_STYLE } from "@/components/ListingCard";
import SearchForm, { DEFAULT_FORM, type FormState } from "@/components/SearchForm";
import StepProgress, { initialSteps, type StepState } from "@/components/StepProgress";
import { streamSearch } from "@/lib/client";
import type { SearchResult } from "@/lib/types";

const FORM_KEY = "jobhunter.form.v2";

export default function Home() {
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [steps, setSteps] = useState<StepState>(initialSteps);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(FORM_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setForm({ ...DEFAULT_FORM, ...JSON.parse(saved) });
    } catch {}
  }, []);

  const search = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    localStorage.setItem(FORM_KEY, JSON.stringify(form));
    setBusy(true);
    setError(null);
    setSteps(initialSteps());
    try {
      await streamSearch(
        { ...form },
        (ev) => {
          if (ev.type === "step") setSteps((s) => ({ ...s, [ev.step]: { status: ev.status, message: ev.message } }));
          else if (ev.type === "result") setResult(ev.data);
          else if (ev.type === "error") setError(ev.message);
        },
        ctrl.signal,
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError((err as Error).message || "Search failed.");
    } finally {
      if (abortRef.current === ctrl) setBusy(false);
    }
  }, [form]);

  const showProgress = busy || result || Object.values(steps).some((s) => s.status !== "pending");

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100">
      <header className="border-b border-slate-200/70 bg-white/70 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-lg text-white shadow-sm">🎯</div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">JobHunter</h1>
              <p className="text-xs text-slate-500">Jobs nearby or remote, ranked for you, applications ready to approve</p>
            </div>
          </div>
          <span className="hidden text-xs text-slate-400 sm:block">Data via Apify · Matching by Grok</span>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-6 py-6 lg:grid-cols-[360px_1fr]">
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-sm font-semibold text-slate-900">Your search</h2>
            <SearchForm value={form} onChange={setForm} onSubmit={search} busy={busy} />
          </div>
        </aside>

        <section className="min-w-0 space-y-5">
          {showProgress && (
            <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
              <StepProgress steps={steps} />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <span className="font-semibold">Oops.</span> {error}
            </div>
          )}

          {result?.usedDemoData && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
              Showing <span className="font-semibold">demo data</span> (
              {result.mode === "remote" ? "sample remote listings" : "sample listings around Vienna"}).
            </div>
          )}
          {result?.warnings.map((w) => (
            <div key={w} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600">
              {w}
            </div>
          ))}

          {result && (
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-bold tracking-tight text-slate-900">
                {result.mode === "remote"
                  ? `${result.listings.length} remote jobs · ${result.place.replace(/^Remote · /, "")}`
                  : `${result.listings.length} jobs within ${result.radiusKm} km of ${result.place}`}
              </h2>
              <p className="text-xs text-slate-500">
                {result.stats.collected} collected · {result.stats.dropped}{" "}
                {result.mode === "remote" ? "filtered out" : "outside radius"} · updated{" "}
                {new Date(result.finishedAt).toLocaleTimeString()}
              </p>
              <div className="flex w-full flex-wrap gap-1.5">
                {result.sources.map((s) => (
                  <span
                    key={s.label}
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                      s.error ? "bg-slate-50 text-slate-400 ring-slate-200 line-through" : SOURCE_STYLE[s.key].cls
                    }`}
                  >
                    {s.label} · {s.count}
                  </span>
                ))}
              </div>
            </div>
          )}

          {result && result.listings.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
              {result.mode === "remote"
                ? "No remote jobs matched. Try other search terms, add countries, or switch on “Anywhere”."
                : "No jobs found in this radius. Try a bigger radius or a broader job description."}
            </div>
          )}

          {result && result.listings.length > 0 && (
            <div className="grid gap-4 xl:grid-cols-2">
              {result.listings.map((l) => (
                <ListingCard key={l.id} listing={l} remoteView={result.mode === "remote"} />
              ))}
            </div>
          )}

          {!showProgress && !result && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-20 text-center">
              <div className="mb-3 text-4xl">🔎</div>
              <h2 className="text-lg font-semibold text-slate-800">Tell us where and what you&apos;re looking for</h2>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                JobHunter collects real listings near you or remote jobs open to your country, ranks them against your profile with Grok, and drafts
                applications. Nothing is sent until you approve it.
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
