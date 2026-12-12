"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Columns3, MoreHorizontal, Plus, Search } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { LifeLine, lifeLineCaption, lifeLineShort } from "@/components/LifeLine";
import { ApiError, del, post, useApi } from "@/lib/api";
import type { InitiativeList, InitiativeRow } from "@/lib/types";
import { date, money, pct } from "@/lib/format";
import { Button, ButtonLink, cx, EmptyState, ErrorState, FormErrors, inputClass, PageHeader, RiskBadge, SampleTag,
  Segmented, Skeleton, TermLabel, VerdictBadge } from "@/components/ui";

type SortKey = "name" | "department" | "investment" | "roi" | "npv" | "score" | "risk" | "recommendation" | "last_evaluated";

const COLUMNS: { key: SortKey; label: string; align?: "right"; term?: "roi" | "npv" | "score" }[] = [
  { key: "name", label: "Initiative" },
  { key: "department", label: "Department" },
  { key: "investment", label: "Investment", align: "right" },
  { key: "roi", label: "ROI", align: "right", term: "roi" },
  { key: "npv", label: "NPV", align: "right", term: "npv" },
  { key: "score", label: "Score", align: "right", term: "score" },
  { key: "risk", label: "Risk" },
  { key: "recommendation", label: "Recommendation" },
  { key: "last_evaluated", label: "Last evaluated" },
];

export default function Inventory() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [department, setDepartment] = useState("");
  const [rec, setRec] = useState("");
  const [risk, setRisk] = useState("");
  const [archived, setArchived] = useState(false);
  const [sort, setSort] = useState<SortKey>("score");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [actionError, setActionError] = useState<string[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => setDebounced(q), 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => setPage(1), [debounced, department, rec, risk, archived, sort, order]);

  const params = new URLSearchParams({ sort, order, page: String(page), page_size: "25", archived: String(archived) });
  if (debounced) params.set("q", debounced);
  if (department) params.set("department", department);
  if (rec) params.set("recommendation", rec);
  if (risk) params.set("risk_level", risk);
  const { data, error, loading, reload } = useApi<InitiativeList>(`/api/initiatives?${params}`);

  function toggleSort(key: SortKey) {
    if (sort === key) setOrder(order === "asc" ? "desc" : "asc");
    else { setSort(key); setOrder(key === "name" || key === "department" ? "asc" : "desc"); }
  }

  async function act(label: string, fn: () => Promise<unknown>, after?: (r: unknown) => void) {
    setActionError(null); setNotice(null);
    try { const r = await fn(); setNotice(label); after?.(r); reload(); }
    catch (e) { setActionError(e instanceof ApiError ? e.messages : [String(e)]); }
  }

  const filtersActive = Boolean(debounced || department || rec || risk);

  return (
    <>
      <PageHeader
        title="Opportunity inventory"
        description="Every proposed AI initiative in this workspace, with its latest base-case evaluation."
        actions={<>
          <Button disabled={selected.length < 2 || selected.length > 6} onClick={() => router.push(`/compare?ids=${selected.join(",")}`)}
            title="Select 2 to 6 initiatives">
            <Columns3 className="size-4" /> Compare{selected.length ? ` (${selected.length})` : ""}
          </Button>
          <ButtonLink href="/initiatives/new" variant="primary"><Plus className="size-4" /> New initiative</ButtonLink>
        </>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-ink-3" aria-hidden />
          <input type="search" aria-label="Search initiatives" placeholder="Search name, problem, department" value={q}
            onChange={(e) => setQ(e.target.value)} className={cx(inputClass, "pl-8")} />
        </div>
        <select aria-label="Department" value={department} onChange={(e) => setDepartment(e.target.value)} className={cx(inputClass, "w-auto!")}>
          <option value="">All departments</option>
          {data?.departments.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select aria-label="Recommendation" value={rec} onChange={(e) => setRec(e.target.value)} className={cx(inputClass, "w-auto!")}>
          <option value="">All recommendations</option>
          {["Pursue", "Pilot first", "Reassess", "Do not pursue", "Not evaluated"].map((r) => <option key={r}>{r}</option>)}
        </select>
        <select aria-label="Risk level" value={risk} onChange={(e) => setRisk(e.target.value)} className={cx(inputClass, "w-auto!")}>
          <option value="">Any risk level</option>
          {["Critical", "High", "Medium", "Low", "None"].map((r) => <option key={r} value={r}>{r === "None" ? "No open risks" : r}</option>)}
        </select>
        <div className="ml-auto">
          <Segmented label="Show" value={archived ? "archived" : "active"} onChange={(v) => setArchived(v === "archived")}
            options={[{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }]} />
        </div>
      </div>

      <div aria-live="polite" className="mb-3 empty:hidden">
        {notice && <p className="text-[13px] text-ink-2">{notice}</p>}
      </div>
      <div className="mb-3 empty:hidden"><FormErrors messages={actionError} /></div>

      {error ? <ErrorState messages={error.messages} onRetry={reload} /> : (
        <div className="overflow-x-auto rounded-[14px] border border-rule bg-panel">
          <table className="w-full min-w-[1080px] text-[13px]">
            <caption className="sr-only">AI initiatives, sortable</caption>
            <thead>
              <tr className="border-b border-rule-strong text-left text-[12px] text-ink-3">
                <th className="w-10 py-2 pl-4"><span className="sr-only">Select</span></th>
                {COLUMNS.map((c) => (
                  <Fragment key={c.key}>
                  <th aria-sort={sort === c.key ? (order === "asc" ? "ascending" : "descending") : "none"}
                    className={cx("py-2 pr-3 font-normal whitespace-nowrap", c.align === "right" && "text-right")}>
                    <button onClick={() => toggleSort(c.key)} className={cx("inline-flex items-center gap-1 hover:text-ink", sort === c.key && "font-semibold text-ink")}>
                      {c.label}
                      {sort === c.key && (order === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                    </button>
                  </th>
                  {c.key === "npv" && <th className="py-2 pr-3 font-normal whitespace-nowrap"><TermLabel k="payback">Payback</TermLabel></th>}
                  </Fragment>
                ))}
                <th className="py-2 pr-4 text-right font-normal">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data && Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b border-rule"><td colSpan={12} className="px-4 py-3"><Skeleton className="h-4 w-full" /></td></tr>
              ))}
              {data?.items.map((row) => (
                <Row key={row.id} row={row} selected={selected.includes(row.id)}
                  onSelect={(on) => setSelected(on ? [...selected, row.id] : selected.filter((x) => x !== row.id))}
                  onEvaluate={() => act(`Evaluated ${row.name}.`, () => post(`/api/initiatives/${row.id}/evaluate`))}
                  onDuplicate={() => act(`Duplicated ${row.name}.`, () => post<{ id: string }>(`/api/initiatives/${row.id}/duplicate`))}
                  onArchive={() => act(row.archived ? `Restored ${row.name}.` : `Archived ${row.name}. It no longer counts toward the dashboard; its history is kept.`,
                    () => post(`/api/initiatives/${row.id}/${row.archived ? "unarchive" : "archive"}`), () => setSelected(selected.filter((x) => x !== row.id)))}
                  onDelete={() => act(`Deleted ${row.name} and its evaluation history.`, () => del(`/api/initiatives/${row.id}`))}
                />
              ))}
            </tbody>
          </table>
          {data && data.items.length === 0 && (
            <div className="p-4">
              {filtersActive ? (
                <EmptyState title="No initiatives match these filters"
                  action={<Button onClick={() => { setQ(""); setDepartment(""); setRec(""); setRisk(""); }}>Clear filters</Button>} />
              ) : archived ? (
                <EmptyState title="No archived initiatives">Archive an initiative to take it off the dashboard while keeping its history.</EmptyState>
              ) : (
                <EmptyState title="No initiatives yet" action={<ButtonLink href="/initiatives/new" variant="primary">Add the first initiative</ButtonLink>}>
                  Describe a proposed AI initiative, score it and add financial assumptions to get a recommendation.
                </EmptyState>
              )}
            </div>
          )}
          {data && data.total > data.page_size && (
            <div className="flex items-center justify-between border-t border-rule px-4 py-2.5 text-[12.5px] text-ink-2">
              <span>{(page - 1) * data.page_size + 1}–{Math.min(page * data.page_size, data.total)} of {data.total}</span>
              <span className="flex gap-2">
                <Button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
                <Button disabled={page * data.page_size >= data.total} onClick={() => setPage(page + 1)}>Next</Button>
              </span>
            </div>
          )}
        </div>
      )}
      {data && <p className="mt-2 text-[12px] text-ink-3">{data.total} initiative{data.total === 1 ? "" : "s"}. Select 2 to 6 rows to compare them.
        Figures marked <TermLabel k="stale">stale</TermLabel> predate a change to their inputs or to the framework settings.</p>}
    </>
  );
}

function Row({ row, selected, onSelect, onEvaluate, onDuplicate, onArchive, onDelete }: {
  row: InitiativeRow; selected: boolean; onSelect: (on: boolean) => void;
  onEvaluate: () => void; onDuplicate: () => void; onArchive: () => void; onDelete: () => void;
}) {
  const e = row.evaluation;
  const [menu, setMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (ev: MouseEvent) => { if (!ref.current?.contains(ev.target as Node)) { setMenu(false); setConfirmDelete(false); } };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  const neg = (v: number | null | undefined) => (v != null && v < 0 ? "text-neg" : "");
  return (
    <tr className={cx("border-b border-rule last:border-0 hover:bg-sunk", selected && "bg-accent-soft/50")}>
      <td className="py-2.5 pl-4">
        <input type="checkbox" checked={selected} onChange={(ev) => onSelect(ev.target.checked)} aria-label={`Select ${row.name}`} className="size-4 accent-[var(--accent)]" />
      </td>
      <td className="py-2.5 pr-3">
        <span className="flex items-center gap-2">
          <Link href={`/initiatives/${row.id}`} className="font-medium hover:underline">{row.name}</Link>
          {row.is_sample && <SampleTag />}
        </span>
        <span className="text-[12px] text-ink-3">{row.status}</span>
      </td>
      <td className="py-2.5 pr-3 text-ink-2">{row.department ?? "Unassigned"}</td>
      <td className="py-2.5 pr-3 text-right whitespace-nowrap">{money(row.investment, { compact: true })}</td>
      <td className={cx("py-2.5 pr-3 text-right whitespace-nowrap", neg(e?.roi))}>{e ? pct(e.roi) : ""}</td>
      <td className={cx("py-2.5 pr-3 text-right whitespace-nowrap", neg(e?.npv))}>{e ? money(e.npv, { compact: true }) : ""}</td>
      <td className="py-2.5 pr-3">
        {e && (
          <span className="flex items-center gap-2" title={lifeLineCaption(e.payback_years, 5, false)}>
            <LifeLine paybackYears={e.payback_years} horizonKnown={false} showCaption={false} className="w-14" />
            <span aria-hidden className={cx("text-[12px] whitespace-nowrap", e.payback_years == null ? "text-neg" : "text-ink-2")}>{lifeLineShort(e.payback_years)}</span>
          </span>
        )}
      </td>
      <td className="py-2.5 pr-3 text-right font-semibold">{e ? e.score.toFixed(1) : ""}</td>
      <td className="py-2.5 pr-3">{e ? <RiskBadge level={e.risk_level} /> : ""}</td>
      <td className="py-2.5 pr-3">
        <VerdictBadge verdict={e?.recommendation} stale={e?.stale} />
        {e && !e.financials_complete && <div className="text-[11.5px] text-ink-3">Financials incomplete</div>}
      </td>
      <td className="py-2.5 pr-3 whitespace-nowrap text-ink-2">{date(e?.run_at)}</td>
      <td className="py-2.5 pr-4">
        <div className="flex items-center justify-end gap-1" ref={ref}>
          {!row.archived && <Button variant="ghost" onClick={onEvaluate}>{e ? "Re-evaluate" : "Evaluate"}</Button>}
          <Link href={`/initiatives/${row.id}/edit`} className="inline-flex h-8 items-center rounded-[8px] px-2 text-[13px] text-ink-2 hover:bg-panel hover:text-ink">Edit</Link>
          <span className="relative">
            <Button variant="ghost" aria-label={`More actions for ${row.name}`} aria-expanded={menu} onClick={() => setMenu(!menu)}><MoreHorizontal className="size-4" /></Button>
            {menu && (
              <div role="menu" className="absolute right-0 z-20 mt-1 w-48 rounded-md border border-rule-strong bg-panel py-1 text-[13px]">
                <MenuItem onClick={() => { setMenu(false); onDuplicate(); }}>Duplicate</MenuItem>
                <MenuItem onClick={() => { setMenu(false); onArchive(); }}>{row.archived ? "Restore from archive" : "Archive"}</MenuItem>
                {confirmDelete ? (
                  <div className="border-t border-rule px-3 py-2">
                    <p className="mb-2 text-[12px] text-ink-2">Delete permanently, including evaluation history?</p>
                    <Button variant="danger" onClick={() => { setMenu(false); onDelete(); }}>Delete</Button>
                  </div>
                ) : <MenuItem danger onClick={() => setConfirmDelete(true)}>Delete…</MenuItem>}
              </div>
            )}
          </span>
        </div>
      </td>
    </tr>
  );
}

function MenuItem({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return <button role="menuitem" onClick={onClick} className={cx("block w-full px-3 py-1.5 text-left hover:bg-sunk", danger && "text-neg")}>{children}</button>;
}
