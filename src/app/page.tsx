"use client";

import Applications from "@/components/Applications";
import CvBuilder from "@/components/CvBuilder";
import HiddenCard from "@/components/HiddenCard";
import ListingCard, { ResultSkeleton, type ApplicationDraft } from "@/components/ListingCard";
import ResultsMap, { type ResultPin } from "@/components/ResultsMap";
import SearchForm, { DEFAULT_FORM, type FormState } from "@/components/SearchForm";
import SearchLens from "@/components/SearchLens";
import StepProgress, { initialSteps, type StepState } from "@/components/StepProgress";
import { ThemeToggle } from "@/components/theme-toggle";
import { applicationPacket, type ApplicationRecord } from "@/lib/application";
import { streamSearch } from "@/lib/client";
import { hiddenNear } from "@/lib/hidden";
import type { CvDraft, Profile, RankedListing, SearchResult, Source, StepId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
import { Radar } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const HIDDEN_OFF_WARNING = "Hidden jobs use the Vienna demo sample, so this live search left that list off.";
const FORM_KEY = "jobhunter.form.v4";
const SEEN_KEY = "jobhunter.seen";
const APPS_KEY = "jobhunter.applications.v1";

const rise = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as const } },
};

function Chip({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium shadow-sm transition-[transform,box-shadow,background-color,border-color,color] duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] motion-reduce:transform-none",
        active
          ? "border-primary bg-primary text-primary-foreground hover:shadow-[0_8px_16px_rgba(29,78,216,0.35)]"
          : "border-foreground/15 bg-card text-foreground hover:border-primary hover:bg-primary/10 hover:shadow-md",
      )}
    >
      {children}
    </button>
  );
}

export default function Home() {
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [steps, setSteps] = useState<StepState>(initialSteps);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [sources, setSources] = useState<Source[] | null>(null);
  const [scoreMin, setScoreMin] = useState(0);
  const [distanceMax, setDistanceMax] = useState<number | null>(null);
  const [arrangement, setArrangement] = useState<"all" | "remote" | "hybrid">("all");
  const [toast, setToast] = useState<string | null>(null);
  const [nextRun, setNextRun] = useState<number | null>(null);
  const [tab, setTab] = useState<"jobs" | "hidden">("jobs");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pinIds, setPinIds] = useState<string[]>([]);
  const [mapOpen, setMapOpen] = useState(true);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [appsReady, setAppsReady] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const formRef = useRef(form);
  const searchRef = useRef<(opts?: { tick?: boolean }) => Promise<void>>(async () => {});
  const seenRef = useRef<Set<string>>(new Set());
  const nextRunRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const hydrated = useRef(false);
  const applicationsRef = useRef(applications);
  formRef.current = form;
  applicationsRef.current = applications;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(FORM_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<FormState> & { profile?: Partial<FormState["profile"]> };
        const hours = parsed.watchHours;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setForm({
          ...DEFAULT_FORM,
          ...parsed,
          profile: { ...DEFAULT_FORM.profile, ...parsed.profile },
          remote: {
            ...DEFAULT_FORM.remote,
            ...parsed.remote,
            maxJobs: parsed.remote?.maxJobs === 10 || parsed.remote?.maxJobs === 25 || parsed.remote?.maxJobs === 50 ? parsed.remote.maxJobs : 25,
          },
          watchHours: hours === 1 || hours === 6 || hours === 12 ? hours : 12,
          hiddenEnabled: typeof parsed.hiddenEnabled === "boolean" ? parsed.hiddenEnabled : DEFAULT_FORM.hiddenEnabled,
          hiddenCategories:
            Array.isArray(parsed.hiddenCategories) && parsed.hiddenCategories.length
              ? parsed.hiddenCategories
              : DEFAULT_FORM.hiddenCategories,
        });
      }
      const seen = localStorage.getItem(SEEN_KEY);
      if (seen) seenRef.current = new Set(JSON.parse(seen) as string[]);
      const apps = localStorage.getItem(APPS_KEY);
      if (apps) {
        const parsedApps = JSON.parse(apps) as ApplicationRecord[];
        if (Array.isArray(parsedApps)) setApplications(parsedApps.filter((item) => item && typeof item.listingId === "string"));
      }
    } catch {}
    setAppsReady(true);
  }, []);

  useEffect(() => {
    if (!appsReady) return;
    localStorage.setItem(APPS_KEY, JSON.stringify(applications));
  }, [applications, appsReady]);

  useEffect(() => {
    if (!hydrated.current) {
      hydrated.current = true;
      return;
    }
    localStorage.setItem(FORM_KEY, JSON.stringify(form));
  }, [form]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const remember = useCallback((urls: string[]) => {
    for (const url of urls) if (url) seenRef.current.add(url);
    const kept = [...seenRef.current].slice(-2000);
    seenRef.current = new Set(kept);
    localStorage.setItem(SEEN_KEY, JSON.stringify(kept));
  }, []);

  const saveApplication = useCallback(
    (
      listing: { id: string; title: string; company: string; score: number | null; url: string },
      draft: ApplicationDraft,
      via: "manual" | "auto",
    ) => {
      setApplications((prev) => {
        const existing = prev.find((item) => item.listingId === listing.id);
        if (existing?.status === "sent" && draft.status === "drafted") return prev;
        const now = new Date().toISOString();
        const next: ApplicationRecord = {
          listingId: listing.id,
          title: listing.title,
          company: listing.company,
          score: listing.score,
          url: listing.url,
          email: draft.email,
          summary: draft.summary,
          letter: draft.letter,
          packet: draft.packet,
          status: draft.status === "sent" ? "sent" : (existing?.status ?? "drafted"),
          via: existing?.via ?? via,
          draftedAt: existing?.draftedAt ?? now,
          sentAt: draft.status === "sent" ? now : (existing?.sentAt ?? null),
        };
        return [next, ...prev.filter((item) => item.listingId !== listing.id)];
      });
    },
    [],
  );

  const fileAuto = useCallback(
    async (listings: RankedListing[], profile: Profile, signal: AbortSignal) => {
      const current = formRef.current;
      if (!current.autoApply) return;
      const already = new Set(applicationsRef.current.filter((item) => item.status === "sent").map((item) => item.listingId));
      const picks = listings.filter((listing) => listing.score >= current.autoMinScore && !already.has(listing.id)).slice(0, current.autoMax);
      let count = 0;
      for (const listing of picks) {
        if (signal.aborted) return;
        try {
          const res = await fetch("/api/draft", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ listing, profile }),
            signal,
          });
          if (!res.ok) continue;
          const draft = (await res.json()) as CvDraft;
          saveApplication(
            listing,
            {
              status: "sent",
              summary: draft.summary,
              letter: draft.letter,
              packet: applicationPacket(listing, draft),
              email: listing.contactEmail ?? null,
            },
            "auto",
          );
          count += 1;
        } catch {
          if (signal.aborted) return;
        }
      }
      if (count > 0) setToast(count === 1 ? "Sent 1 application" : `Sent ${count} applications`);
    },
    [saveApplication],
  );

  const search = useCallback(async (opts?: { tick?: boolean }) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const current = formRef.current;
    localStorage.setItem(FORM_KEY, JSON.stringify(current));
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setSteps(initialSteps());
    setTab("jobs");
    setActiveId(null);
    setPinIds([]);
    try {
      await streamSearch(
        {
          mode: current.mode,
          place: current.place,
          radiusKm: current.radiusKm,
          remote: current.remote,
          keywords: current.keywords,
          profile: current.profile,
          origin: current.origin,
          watch: current.watch,
          hidden: { enabled: current.hiddenEnabled, categories: current.hiddenCategories },
        },
        (ev) => {
          if (ev.type === "step") setSteps((s) => ({ ...s, [ev.step]: { status: ev.status, message: ev.message } }));
          else if (ev.type === "result") {
            if (opts?.tick) {
              const fresh = ev.data.listings.filter((l) => l.url && !seenRef.current.has(l.url));
              remember(ev.data.listings.map((l) => l.url));
              setResult((prev) => {
                const marked = fresh.map((l) => ({ ...l, isNew: true }));
                if (!prev) return { ...ev.data, listings: marked.length ? marked : ev.data.listings };
                const known = new Set(prev.listings.map((l) => l.url || l.id));
                const added = marked.filter((l) => !known.has(l.url || l.id));
                return { ...ev.data, listings: [...added, ...prev.listings.map((l) => ({ ...l, isNew: false }))] };
              });
              if (fresh.length > 0) {
                const msg = fresh.length === 1 ? "1 new job matches your search" : `${fresh.length} new jobs match your search`;
                setToast(msg);
                if (typeof Notification !== "undefined" && Notification.permission === "granted") {
                  new Notification("JobHunter", { body: msg });
                }
              }
              if (current.autoApply) void fileAuto(fresh, current.profile, ctrl.signal);
            } else {
              remember(ev.data.listings.map((l) => l.url));
              setResult(ev.data);
              setSources(null);
              setScoreMin(0);
              setDistanceMax(null);
              setArrangement("all");
              if (current.autoApply) void fileAuto(ev.data.listings, current.profile, ctrl.signal);
            }
          } else if (ev.type === "error") setError(ev.message);
        },
        ctrl.signal,
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError((err as Error).message || "Search failed.");
    } finally {
      if (abortRef.current === ctrl) {
        busyRef.current = false;
        setBusy(false);
      }
    }
  }, [fileAuto, remember]);
  searchRef.current = search;

  useEffect(() => {
    if (!form.watch) return;
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      void Notification.requestPermission();
    }
    let timer = 0;
    const arm = () => {
      const wait = form.watchHours * 60 * 60 * 1000;
      nextRunRef.current = Date.now() + wait;
      setNextRun(nextRunRef.current);
      timer = window.setTimeout(() => {
        if (busyRef.current) {
          arm();
          return;
        }
        void searchRef.current({ tick: true });
        arm();
      }, wait);
    };
    arm();
    const onVisible = () => {
      if (document.visibilityState !== "visible" || !nextRunRef.current || Date.now() < nextRunRef.current) return;
      window.clearTimeout(timer);
      if (!busyRef.current) void searchRef.current({ tick: true });
      arm();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      nextRunRef.current = null;
      setNextRun(null);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [form.watch, form.watchHours]);

  const businesses = useMemo(() => {
    if (!result || result.mode !== "nearby" || !result.center || !form.hiddenEnabled) return [];
    if (result.businesses && result.businesses.length > 0) return result.businesses;
    return hiddenNear(result.center, result.radiusKm, form.hiddenCategories);
  }, [result, form.hiddenEnabled, form.hiddenCategories]);

  const pins = useMemo(() => {
    if (!result?.center) return [] as ResultPin[];
    const jobs: ResultPin[] = result.listings
      .filter((l) => l.lat != null && l.lng != null)
      .map((l) => ({
        id: l.id,
        lat: l.lat as number,
        lng: l.lng as number,
        title: l.title,
        company: l.company,
        score: l.score,
        distanceKm: l.distanceKm,
        kind: "listing",
      }));
    const hidden: ResultPin[] = businesses.map((b) => ({
      id: b.id,
      lat: b.lat,
      lng: b.lng,
      title: b.name,
      company: b.category,
      score: b.confidence,
      distanceKm: b.distanceKm,
      kind: "hidden",
    }));
    return [...jobs, ...hidden];
  }, [result, businesses]);

  useEffect(() => {
    if (!result) return;
    const ids = pins.map((p) => p.id);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      // Pins arrive together when motion is reduced.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPinIds(ids);
      return;
    }
    setPinIds([]);
    const timers = ids.map((id, i) =>
      window.setTimeout(() => {
        setPinIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      }, 80 * i),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [result, pins]);

  function focusPin(id: string) {
    const isHidden = businesses.some((b) => b.id === id);
    setTab(isHidden ? "hidden" : "jobs");
    setActiveId(id);
    if (!isHidden) {
      setSources(null);
      setScoreMin(0);
      setDistanceMax(null);
      setArrangement("all");
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => {
      document.getElementById(`result-${id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    }, 60);
  }

  const visible = useMemo(() => {
    if (!result) return [];
    return result.listings.filter((l) => {
      if (sources && !sources.includes(l.source)) return false;
      if (l.score < scoreMin) return false;
      if (result.mode === "nearby" && distanceMax != null && (l.distanceKm == null || l.distanceKm > distanceMax)) return false;
      if (result.mode === "remote" && arrangement !== "all" && l.workArrangement !== arrangement) return false;
      return true;
    });
  }, [result, sources, scoreMin, distanceMax, arrangement]);

  function toggleSource(key: Source) {
    setSources((cur) => {
      if (cur === null) return [key];
      if (cur.includes(key)) {
        const next = cur.filter((s) => s !== key);
        return next.length ? next : null;
      }
      return [...cur, key];
    });
  }

  const showProgress = busy || result || Object.values(steps).some((s) => s.status !== "pending");
  const stepOrder: StepId[] = ["collecting", "filtering", "matching", "drafting"];
  const runningStep = stepOrder.find((id) => steps[id].status === "running");
  const lensPhase =
    runningStep ??
    (busy ? "collecting" : stepOrder.some((id) => steps[id].status === "done" || steps[id].status === "error") ? "done" : "idle");
  const heading = !result
    ? ""
    : result.mode === "remote"
      ? `${visible.length} remote jobs · ${result.place.replace(/^Remote · /, "")}`
      : `${visible.length} jobs within ${result.radiusKm} km of ${result.place}`;

  return (
    <div className="jh-shell min-h-screen">
      <div className="jh-orb jh-orb-a" aria-hidden />
      <div className="jh-orb jh-orb-b" aria-hidden />
      <motion.div className="relative z-10" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.07 } } }}>
        <motion.header variants={rise} className="jh-enter-nav sticky top-0 z-20 border-b border-border bg-background">
          <div className="mx-auto flex h-14 max-w-[1100px] items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className={cn("flex size-8 items-center justify-center rounded-xl border border-primary/20 bg-card text-primary shadow-[0_0_0_4px_rgb(29_78_216_/_0.06)]", busy && "jh-logo-live")}>
                <Radar className="size-4" />
              </span>
              <span className="text-[15px] font-semibold tracking-tight">JobHunter</span>
            </div>
            <ThemeToggle />
          </div>
        </motion.header>

        <main className="mx-auto max-w-[1100px] px-4 pt-10 pb-16 sm:px-6 sm:pt-14">
          <motion.section variants={rise}>
            <div className="flex flex-col items-start justify-between gap-8 sm:flex-row sm:items-center">
              <div className="max-w-xl">
                <p className="jh-rise jh-d0 mb-3 inline-flex items-center gap-2 font-mono text-[11px] font-medium tracking-[0.14em] text-primary uppercase">
                  <span className="size-1.5 rounded-full bg-[#3B82F6]" />
                  Search, score, then approve
                </p>
                <h1 className="jh-rise jh-d1 text-4xl font-semibold tracking-tight text-balance sm:text-5xl sm:leading-[1.05]">
                  Find work that fits.
                </h1>
                <p className="jh-rise jh-d2 mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Nearby or remote, ranked against your profile. No CV yet? Write what you know and it is composed for you, then adapted to each job you approve. Send files that application and opens a mail draft or the posting.
                </p>
              </div>
              <SearchLens phase={lensPhase} />
            </div>
            <div className="relative mt-8 overflow-hidden rounded-2xl border border-border bg-card p-4 sm:p-6">
              <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-border" />
              <div className="mb-5">
                <CvBuilder value={form} onChange={setForm} />
              </div>
              <SearchForm value={form} onChange={setForm} onSubmit={() => void search()} busy={busy} />
              {nextRun && (
                <p className="mt-3 text-center text-xs text-muted-foreground">
                  Next search {new Date(nextRun).toLocaleString()} · leave this tab open. Each search spends Apify credits.
                </p>
              )}
            </div>
          </motion.section>

          <Applications items={applications} />

          {showProgress && (
            <section className="mt-8 rounded-2xl border border-border bg-card/90 px-4 py-4 shadow-[0_18px_50px_rgb(29_78_216_/_0.06)] ring-1 ring-primary/10 sm:px-5">
              <StepProgress steps={steps} live={busy} />
            </section>
          )}

          {error && (
            <div role="alert" className="mt-4 rounded-xl border border-destructive/25 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {error}
            </div>
          )}

          {result?.usedDemoData && (
            <div className="mt-4 rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-muted-foreground">
              Showing demo data ({result.mode === "remote" ? "sample remote listings" : "sample listings around Vienna"}).
            </div>
          )}
          {result?.warnings.filter((w) => w !== HIDDEN_OFF_WARNING).map((w) => (
            <div key={w} className="mt-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-muted-foreground">
              {w}
            </div>
          ))}

          {busy && !result && (
            <div className="mt-8 grid gap-4 md:grid-cols-2" aria-hidden>
              {Array.from({ length: 4 }, (_, i) => (
                <ResultSkeleton key={i} />
              ))}
            </div>
          )}

          {result && (
            <section className="mt-10">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 className="text-2xl font-semibold tracking-tight">{heading}</h2>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {result.stats.collected} collected · {result.stats.dropped}{" "}
                  {result.mode === "remote" ? "filtered out" : "outside radius"} ·{" "}
                  {new Date(result.finishedAt).toLocaleTimeString()}
                </p>
              </div>

              {tab === "jobs" && <div className="mt-4 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">Source</span>
                  <Chip active={sources === null} onClick={() => setSources(null)}>
                    All
                  </Chip>
                  {result.sources.map((s) => (
                    <Chip key={s.label} active={sources?.includes(s.key) ?? false} onClick={() => toggleSource(s.key)}>
                      <span className={s.error ? "line-through" : undefined}>
                        {s.label} · <span className="tabular-nums">{s.count < 0 ? "…" : s.count}</span>
                      </span>
                    </Chip>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">Score</span>
                  <Chip active={scoreMin === 0} onClick={() => setScoreMin(0)}>
                    Any
                  </Chip>
                  <Chip active={scoreMin === 50} onClick={() => setScoreMin(50)}>
                    50+
                  </Chip>
                  <Chip active={scoreMin === 70} onClick={() => setScoreMin(70)}>
                    70+
                  </Chip>
                  {result.mode === "nearby" ? (
                    <>
                      <span className="mx-1 text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">Distance</span>
                      <Chip active={distanceMax == null} onClick={() => setDistanceMax(null)}>
                        Any
                      </Chip>
                      <Chip active={distanceMax === 5} onClick={() => setDistanceMax(5)}>
                        ≤ 5 km
                      </Chip>
                      <Chip active={distanceMax === 15} onClick={() => setDistanceMax(15)}>
                        ≤ 15 km
                      </Chip>
                    </>
                  ) : (
                    <>
                      <span className="mx-1 text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">Setup</span>
                      <Chip active={arrangement === "all"} onClick={() => setArrangement("all")}>
                        Any
                      </Chip>
                      <Chip active={arrangement === "remote"} onClick={() => setArrangement("remote")}>
                        Remote
                      </Chip>
                      <Chip active={arrangement === "hybrid"} onClick={() => setArrangement("hybrid")}>
                        Hybrid
                      </Chip>
                    </>
                  )}
                </div>
              </div>}

              <div className={cn("mt-4 grid items-start gap-4", result.mode === "nearby" && result.center && "lg:grid-cols-[minmax(0,1fr)_340px]")}>
                <div className={result.mode === "nearby" && result.center ? "order-2 lg:order-1" : undefined}>
                  {result.mode === "nearby" && (
                    <div className="mb-4 flex flex-wrap gap-1.5">
                      <Chip active={tab === "jobs"} onClick={() => setTab("jobs")}>
                        Posted jobs · {visible.length}
                      </Chip>
                      <Chip active={tab === "hidden"} onClick={() => setTab("hidden")}>
                        Hidden jobs · {businesses.length}
                      </Chip>
                    </div>
                  )}

                  {tab === "hidden" && result.mode === "nearby" ? (
                    <div className="space-y-4">
                      <p className="text-sm text-muted-foreground">
                        Fictional samples inside this radius, not workplaces found by a search. Ring pins on the map. Approve saves a draft. Send opens a mail draft when the sample has an email.
                      </p>
                      {businesses.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-border px-6 py-14 text-center text-sm text-muted-foreground">
                          {form.hiddenEnabled
                            ? "None of the 11 fictional Vienna samples are inside this radius. They sit around the city center."
                            : "Turn on Hidden jobs in the form and search again."}
                        </div>
                      ) : (
                        businesses.map((b) => (
                          <HiddenCard
                            key={b.id}
                            business={b}
                            profile={form.profile}
                            active={activeId === b.id}
                            onHover={setActiveId}
                            onApplication={(draft) =>
                              saveApplication(
                                { id: b.id, title: b.name, company: b.category, score: b.confidence, url: b.contactUrl || b.website || "" },
                                draft,
                                "manual",
                              )
                            }
                          />
                        ))
                      )}
                    </div>
                  ) : visible.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-border px-6 py-14 text-center text-sm text-muted-foreground">
                      {result.listings.length === 0
                        ? result.mode === "remote"
                          ? "No remote jobs matched. Try other search terms, add countries, or switch on Anywhere."
                          : "No jobs found in this radius. Try a bigger radius or a broader job description."
                        : "Nothing matches these filters."}
                    </div>
                  ) : (
                    <div className={cn("grid gap-4", busy && "opacity-70")}>
                      <AnimatePresence mode="popLayout">
                        {visible.map((l, i) => (
                          <ListingCard
                            key={l.id}
                            listing={l}
                            profile={form.profile}
                            remoteView={result.mode === "remote"}
                            index={i}
                            active={activeId === l.id}
                            onHover={setActiveId}
                            applicationStatus={applications.find((item) => item.listingId === l.id)?.status ?? null}
                            onApplication={(draft) =>
                              saveApplication(
                                { id: l.id, title: l.title, company: l.company, score: l.score, url: l.url },
                                draft,
                                "manual",
                              )
                            }
                          />
                        ))}
                      </AnimatePresence>
                    </div>
                  )}
                </div>

                {result.mode === "nearby" && result.center && mapOpen && (
                  <div className="order-1 lg:sticky lg:top-20 lg:order-2">
                    <div className="mb-2 flex justify-end lg:hidden">
                      <button type="button" className="text-xs font-medium text-muted-foreground" onClick={() => setMapOpen(false)}>
                        Hide map
                      </button>
                    </div>
                    <ResultsMap
                      center={result.center}
                      radiusKm={result.radiusKm}
                      pins={pins.filter((p) => pinIds.includes(p.id))}
                      activeId={activeId}
                      onSelect={focusPin}
                    />
                    <button
                      type="button"
                      className="mt-2 hidden text-xs font-medium text-muted-foreground lg:inline"
                      onClick={() => setMapOpen(false)}
                    >
                      Hide map
                    </button>
                  </div>
                )}
                {result.mode === "nearby" && result.center && !mapOpen && (
                  <div className="order-1 lg:order-2">
                    <button
                      type="button"
                      className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium"
                      onClick={() => setMapOpen(true)}
                    >
                      Show map
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}

          <p className="mt-12 text-center text-[11px] tracking-wide text-muted-foreground">Listings via Apify · Matching by Grok</p>
        </main>
      </motion.div>

      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: 12, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 8, x: "-50%" }}
            className="fixed bottom-5 left-1/2 z-50 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
