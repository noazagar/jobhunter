"use client";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { composeCv, profileFromCv, type ComposedCv } from "@/lib/compose-cv";
import type { FormState } from "@/components/SearchForm";
import { cn } from "@/lib/utils";
import { Check, PenLine } from "lucide-react";
import { useEffect, useState } from "react";

const PROMPTS = ["School: ", "Work: ", "I am good at ", "I speak ", "I can work "];

export default function CvBuilder({ value, onChange }: { value: FormState; onChange: (next: FormState) => void }) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState(value.cvNotes);
  const [preview, setPreview] = useState<ComposedCv | null>(value.composedCv);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    setNotes(value.cvNotes);
    setPreview(value.composedCv);
  }, [value.cvNotes, value.composedCv]);

  function insert(prompt: string) {
    setOpen(true);
    setNotes((current) => (current.includes(prompt) ? current : `${current.trim()}${current.trim() ? "\n" : ""}${prompt}`));
  }

  function compose() {
    const cv = composeCv(notes);
    if (!cv) {
      setPreview(null);
      setHint("Write a few sentences first. School, work, and what you are good at is enough.");
      return;
    }
    setHint(null);
    setPreview(cv);
  }

  function useCv(cv: ComposedCv) {
    onChange({
      ...value,
      cvNotes: notes,
      composedCv: cv,
      profile: profileFromCv(cv, value.profile),
    });
    setOpen(false);
  }

  return (
    <div className="rounded-2xl border border-primary/20 bg-primary/[0.04] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Don&apos;t have a CV? We&apos;ll make it for you.</p>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground">
            Write anything you know about yourself. School, jobs, qualities, languages, when you can work. JobHunter turns that into a CV, then adapts it to each job you approve.
          </p>
        </div>
        <Button type="button" variant={value.composedCv ? "outline" : "default"} size="sm" onClick={() => setOpen((v) => !v)}>
          {value.composedCv ? <Check /> : <PenLine />}
          {open ? "Hide" : value.composedCv ? "CV ready" : "Write it"}
        </Button>
      </div>

      {open && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => insert(prompt)}
                className="cursor-pointer rounded-full border border-foreground/15 bg-card px-2.5 py-1 text-xs font-medium hover:border-primary hover:bg-primary/10"
              >
                {prompt.trim()}
              </button>
            ))}
          </div>
          <Textarea
            aria-label="Everything you want in your CV"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={8}
            placeholder={"I am a student at …\nI worked …\nI am good at …\nI speak …\nI can work …"}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={compose}>
              Compose my CV
            </Button>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          </div>
          {preview && (
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">{preview.headline}</p>
              <p className="mt-2 text-sm leading-relaxed">{preview.summary}</p>
              <div className="mt-3 space-y-2">
                {preview.sections.map((section) => (
                  <div key={section.title}>
                    <p className="text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">{section.title}</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm leading-relaxed">
                      {section.lines.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <Button type="button" size="sm" className="mt-4" onClick={() => useCv(preview)}>
                <Check />
                Use this CV
              </Button>
              <p className={cn("mt-2 text-[11px] leading-relaxed text-muted-foreground")}>
                Only your sentences are used. Approving a job rearranges them around that role. Nothing you did not write is added.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
