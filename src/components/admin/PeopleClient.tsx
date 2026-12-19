"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { ListedPerson, PersonDetail } from "@/lib/lead-admin";
import { STAGES } from "@/lib/lead-fields";
import { AddPersonForm } from "./AddPersonForm";
import {
  addressText,
  cap,
  filtersTouch,
  matches,
  matchesTouch,
  NO_TOUCH_FILTER,
  optOutsOf,
  personName,
  touchChoices,
  type TouchFilter,
} from "./people-format";
import { BUTTON, INPUT, OptOutMarks, problem } from "./people-ui";
import { PersonPanel } from "./PersonPanel";

async function readPerson(id: string): Promise<PersonDetail> {
  const res = await fetch(`/api/admin/people/${id}`, { cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as { person?: PersonDetail; error?: string };
  if (!res.ok || !data.person) {
    throw new Error(res.status === 401 ? "You are signed out. Sign in and try again." : (data.error ?? "That lead did not load."));
  }
  return data.person;
}

// Layout A (AJ, 2026-12-03): the list on the left, the person beside it. On a
// phone, one at a time.
export function PeopleClient({ people }: { people: ListedPerson[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("");
  const [touch, setTouch] = useState<TouchFilter>(NO_TOUCH_FILTER);
  const [includeTest, setIncludeTest] = useState(false);
  const [adding, setAdding] = useState(false);
  const [said, setSaid] = useState("");
  // The person picked by hand. With none, the first in the list is shown on a
  // wide screen, and the list alone on a phone.
  const [picked, setPicked] = useState<string | null>(null);

  const found = people.filter((p) => matches(p, search, stage) && matchesTouch(p, touch, includeTest));
  const choices = touchChoices(people);
  const pickTouch = (key: keyof TouchFilter, value: string) => {
    setTouch((now) => ({ ...now, [key]: value }));
    setPicked(null);
  };
  const shown = picked ?? found[0]?.id ?? null;

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3 px-6 py-4">
        <div className="min-w-56 flex-1">
          <label htmlFor="people-search" className="block text-[13px] text-ink-soft">
            Search
          </label>
          <input
            id="people-search"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPicked(null);
            }}
            placeholder="Name, phone, email or address"
            className={`mt-1 ${INPUT}`}
          />
        </div>
        <div>
          <label htmlFor="people-stage" className="block text-[13px] text-ink-soft">
            Stage
          </label>
          <select
            id="people-stage"
            value={stage}
            onChange={(e) => {
              setStage(e.target.value);
              setPicked(null);
            }}
            className={`mt-1 ${INPUT}`}
          >
            <option value="">All stages</option>
            {STAGES.map((value) => (
              <option key={value} value={value}>
                {cap(value)}
              </option>
            ))}
          </select>
        </div>
        {(["source", "medium", "campaign"] as const).map((key) => (
          <div key={key}>
            <label htmlFor={`people-${key}`} className="block text-[13px] text-ink-soft">
              {cap(key)}
            </label>
            <select
              id={`people-${key}`}
              value={touch[key]}
              onChange={(e) => pickTouch(key, e.target.value)}
              className={`mt-1 ${INPUT}`}
            >
              <option value="">Any {key}</option>
              {choices[key].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
        ))}
        {filtersTouch(touch) ? (
          <label className="flex items-center gap-2 pb-2 text-[13px] text-ink-soft">
            <input type="checkbox" checked={includeTest} onChange={(e) => setIncludeTest(e.target.checked)} />
            Include test leads
          </label>
        ) : null}
        <button type="button" aria-expanded={adding} onClick={() => setAdding((on) => !on)} className={BUTTON}>
          Add lead
        </button>
        <a href="/api/admin/people/export" download className={BUTTON}>
          Export CSV
        </a>
      </div>
      <p role="status" aria-live="polite" className="px-6 pb-3 text-[13px] text-ink-soft">
        {said || `${found.length} ${found.length === 1 ? "person" : "people"}`}
      </p>
      {adding ? (
        <AddPersonForm
          onCancel={() => setAdding(false)}
          onAdded={(id, created) => {
            setAdding(false);
            setSearch("");
            setStage("");
            setPicked(id);
            setSaid(created ? "Lead added." : "That person was already here. Their blanks were filled in.");
            router.refresh();
          }}
        />
      ) : null}
      <div className="grid border-t border-ink/10 md:grid-cols-[minmax(260px,360px)_1fr]">
        <ul className={`border-ink/10 md:max-h-[80vh] md:overflow-y-auto md:border-r ${picked ? "hidden md:block" : ""}`}>
          {found.length === 0 ? <li className="px-6 py-6 text-[14px] text-ink-soft">Nobody matches that search.</li> : null}
          {found.map((p) => (
            <li key={p.id} className="border-b border-ink/10">
              <button
                type="button"
                onClick={() => {
                  setPicked(p.id);
                  setSaid("");
                }}
                aria-current={p.id === shown ? "true" : undefined}
                className={`block w-full px-6 py-3 text-left hover:bg-sky-100 ${p.id === shown ? "md:bg-cream-deep/50" : ""}`}
              >
                <span className="block text-[15px] font-semibold text-ink">{personName(p)}</span>
                <span className="block text-[13px] text-ink-soft">
                  {[p.is_test ? "Test" : "", cap(p.stage), addressText(p)].filter(Boolean).join(". ")}
                </span>
                {p.came_from ? (
                  <span className="block wrap-anywhere text-[12px] text-ink-soft/80">Came from: {p.came_from}</span>
                ) : null}
                <OptOutMarks on={optOutsOf(p)} />
              </button>
            </li>
          ))}
        </ul>
        <div className={`min-w-0 px-6 py-6 ${picked ? "" : "hidden md:block"}`}>
          <button type="button" onClick={() => setPicked(null)} className={`mb-4 md:hidden ${BUTTON}`}>
            Back to list
          </button>
          {shown ? (
            <LoadedPerson key={shown} id={shown} onChanged={() => router.refresh()} />
          ) : (
            <p className="text-[14px] text-ink-soft">Pick someone from the list.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function LoadedPerson({ id, onChanged }: { id: string; onChanged: () => void }) {
  const [person, setPerson] = useState<PersonDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    readPerson(id).then(
      (loaded) => current && setPerson(loaded),
      (err) => current && setError(problem(err)),
    );
    return () => {
      current = false;
    };
  }, [id]);

  const reload = useCallback(async () => {
    setPerson(await readPerson(id));
    onChanged();
  }, [id, onChanged]);

  if (error) {
    return (
      <p role="alert" className="text-[14px] text-accent">
        {error}
      </p>
    );
  }
  if (!person) return <p className="text-[14px] text-ink-soft">Loading...</p>;
  return <PersonPanel person={person} reload={reload} />;
}
