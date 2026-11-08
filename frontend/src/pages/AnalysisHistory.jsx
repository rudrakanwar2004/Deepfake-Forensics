import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Trash2, ExternalLink, ImageOff, Upload, X, History as HistoryIcon, SearchX, Plus, Calendar, Crosshair, ArrowDownUp, Eraser } from "lucide-react";
import { useApp } from "../context/AppContext.jsx";
import { useLocalStorage } from "../hooks/useLocalStorage.js";
import { CATEGORIES } from "../data/mockAnalyses.js";
import { deriveStatus, SCORE_META } from "../utils/scoreUtils.js";
import { formatDate } from "../utils/imageUtils.js";
import { getIcon } from "../utils/iconMap.js";
import { PageHeader, Panel } from "../components/common/Panel.jsx";
import Button from "../components/common/Button.jsx";
import Modal from "../components/common/Modal.jsx";
import EmptyState from "../components/common/EmptyState.jsx";
import { Badge } from "../components/common/Badges.jsx";
import { Skeleton } from "../components/common/Skeleton.jsx";

const SORTS = {
  newest: { label: "Newest first", fn: (a, b) => new Date(b.createdAt) - new Date(a.createdAt) },
  oldest: { label: "Oldest first", fn: (a, b) => new Date(a.createdAt) - new Date(b.createdAt) },
  "real-desc": { label: "Realness: high → low", fn: (a, b) => b.scores.real - a.scores.real },
  "real-asc": { label: "Realness: low → high", fn: (a, b) => a.scores.real - b.scores.real },
  "ai-desc": { label: "AI-manipulation: high → low", fn: (a, b) => b.scores.ai - a.scores.ai },
  uncertainty: { label: "Uncertainty: high → low", fn: (a, b) => b.scores.unc - a.scores.unc },
  findings: { label: "Most findings", fn: (a, b) => b.findings.length - a.findings.length },
};

const STATUS_FILTERS = [
  { id: "all", label: "All statuses" },
  { id: "suspicious", label: "Suspicious (review + manipulated)" },
  { id: "authentic", label: "Likely Authentic" },
  { id: "review", label: "Needs Review" },
  { id: "manipulated", label: "Likely Manipulated" },
  { id: "inconclusive", label: "Inconclusive" },
];

const DEFAULT_PREFS = { category: "all", status: "all", sort: "newest" };
const validatePrefs = (v) =>
  v && typeof v === "object" && typeof v.category === "string" && STATUS_FILTERS.some((s) => s.id === v.status) && SORTS[v.sort]
    ? { category: v.category === "all" || CATEGORIES[v.category] ? v.category : "all", status: v.status, sort: v.sort }
    : undefined;

function parseBin(bin) {
  const m = /^(real|ai|unc):(\d+)-(\d+)$/.exec(bin || "");
  return m ? { metric: m[1], lo: Number(m[2]), hi: Number(m[3]) } : null;
}

function SelectField({ label, value, onChange, children, id }) {
  return (
    <label className="block min-w-0" htmlFor={id}>
      <span className="sr-only">{label}</span>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full cursor-pointer rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none transition-colors hover:border-line-strong focus:border-accent/60"
      >
        {children}
      </select>
    </label>
  );
}

function ScorePill({ kind, value }) {
  const m = SCORE_META[kind];
  const color = { accent: "text-accent bg-accent/10", danger: "text-danger bg-danger/10", warn: "text-warn bg-warn/10" }[m.tone];
  return (
    <span className={`flex flex-col items-center rounded-lg px-2.5 py-1 ${color}`} title={`${m.label}: ${value}% (mock)`}>
      <span className="font-mono text-sm font-semibold tabular-nums leading-tight">{value}%</span>
      <span className="text-[9px] uppercase tracking-wider opacity-80">{kind === "real" ? "Real" : kind === "ai" ? "AI" : "Unc."}</span>
    </span>
  );
}

function HistoryRow({ entry, onOpen, onRemove }) {
  const { resolveImage, restoreImage } = useApp();
  const { src, full } = resolveImage(entry);
  const st = deriveStatus(entry.scores);
  const Icon = getIcon(CATEGORIES[entry.category].icon);
  const fileRef = useRef(null);

  return (
    <li className="panel fade-up group flex flex-col gap-3 p-3 transition-colors hover:border-line-strong sm:flex-row sm:items-center sm:gap-4">
      <button type="button" onClick={onOpen} className="focus-ring relative h-32 w-full shrink-0 overflow-hidden rounded-xl bg-surface-3 sm:h-[76px] sm:w-28" aria-label={`Open ${entry.fileName}`}>
        {src ? (
          <img src={src} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" />
        ) : (
          <span className="hatch flex h-full w-full flex-col items-center justify-center gap-1 text-mute">
            <ImageOff size={18} />
            <span className="text-[10px]">No preview</span>
          </span>
        )}
        {!full && src && <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 font-mono text-[9px] text-amber-200">LOW-RES</span>}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onOpen} className="focus-ring max-w-full truncate rounded text-left text-sm font-semibold hover:text-accent">
            {entry.fileName}
          </button>
          <Badge tone={st.tone}>{st.label}</Badge>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mute">
          <span className="flex items-center gap-1.5">
            <Icon size={13} aria-hidden="true" /> {CATEGORIES[entry.category].label}
          </span>
          <span className="flex items-center gap-1.5">
            <Calendar size={13} aria-hidden="true" /> {formatDate(entry.createdAt)}
          </span>
          <span className="flex items-center gap-1.5">
            <Crosshair size={13} aria-hidden="true" /> {entry.findings.length} finding{entry.findings.length === 1 ? "" : "s"}
          </span>
        </div>
        {entry.source === "upload" && !full && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-warn">
            Original image isn't stored after a reload.
            <input
              ref={fileRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) restoreImage(entry.id, f);
                e.target.value = "";
              }}
            />
            <button type="button" onClick={() => fileRef.current?.click()} className="focus-ring flex items-center gap-1 rounded font-semibold text-accent hover:underline">
              <Upload size={11} /> Re-upload
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <ScorePill kind="real" value={entry.scores.real} />
        <ScorePill kind="ai" value={entry.scores.ai} />
        <ScorePill kind="unc" value={entry.scores.unc} />
      </div>

      <div className="flex items-center gap-1.5 sm:ml-2">
        <Button size="sm" variant="secondary" icon={ExternalLink} onClick={onOpen}>
          Open
        </Button>
        <Button size="icon" variant="ghost" aria-label={`Remove ${entry.fileName}`} title="Remove" onClick={onRemove} className="hover:!text-danger">
          <Trash2 size={16} />
        </Button>
      </div>
    </li>
  );
}

export default function AnalysisHistory() {
  const { route, history, openAnalysis, removeAnalysis, clearHistory, navigate, settings } = useApp();
  const [prefs, setPrefs] = useLocalStorage("ui.history", DEFAULT_PREFS, validatePrefs);
  const [query, setQuery] = useState("");
  const [bin, setBin] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [loading, setLoading] = useState(settings.animations);

  useEffect(() => {
    if (!loading) return undefined;
    const t = setTimeout(() => setLoading(false), 450);
    return () => clearTimeout(t);
  }, [loading]);

  // Deep links from the overview page (?status=…, ?sort=…, ?bin=…)
  useEffect(() => {
    if (route.path !== "history") return;
    const p = route.params;
    if (p.status || p.sort) setPrefs((x) => ({ ...x, status: STATUS_FILTERS.some((s) => s.id === p.status) ? p.status : "all", sort: SORTS[p.sort] ? p.sort : x.sort }));
    setBin(parseBin(p.bin));
  }, [route, setPrefs]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history
      .filter((h) => {
        if (prefs.category !== "all" && h.category !== prefs.category) return false;
        const st = deriveStatus(h.scores).key;
        if (prefs.status === "suspicious" ? !["review", "manipulated"].includes(st) : prefs.status !== "all" && st !== prefs.status) return false;
        if (bin) {
          const v = h.scores[bin.metric];
          if (!(v >= bin.lo && (v < bin.hi || (bin.hi === 100 && v <= 100)))) return false;
        }
        if (!q) return true;
        return `${h.fileName} ${CATEGORIES[h.category].label} ${deriveStatus(h.scores).label}`.toLowerCase().includes(q);
      })
      .sort(SORTS[prefs.sort].fn);
  }, [history, prefs, query, bin]);

  const filtersActive = query || bin || prefs.category !== "all" || prefs.status !== "all";
  const resetFilters = () => {
    setQuery("");
    setBin(null);
    setPrefs((x) => ({ ...x, category: "all", status: "all" }));
    navigate("history");
  };

  return (
    <div>
      <PageHeader
        eyebrow="Archive"
        title="Analysis history"
        description="Every simulated analysis from this browser — seeded examples and anything you run during this session."
        actions={
          <>
            <Button variant="primary" icon={Plus} onClick={() => navigate("new")}>
              New analysis
            </Button>
            <Button variant="danger" icon={Eraser} disabled={history.length === 0} onClick={() => setConfirmClear(true)}>
              Clear all
            </Button>
          </>
        }
      />

      <Panel className="mb-4 p-3 sm:p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
          <label className="relative block md:col-span-2 xl:col-span-1">
            <span className="sr-only">Search history</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by file name, category or status…"
              className="h-10 w-full rounded-lg border border-line bg-surface-2 pl-9 pr-3 text-sm outline-none transition-colors placeholder:text-mute focus:border-accent/60"
            />
          </label>
          <SelectField id="f-cat" label="Filter by category" value={prefs.category} onChange={(v) => setPrefs((x) => ({ ...x, category: v }))}>
            <option value="all">All categories</option>
            {Object.values(CATEGORIES).map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </SelectField>
          <SelectField id="f-status" label="Filter by status" value={prefs.status} onChange={(v) => setPrefs((x) => ({ ...x, status: v }))}>
            {STATUS_FILTERS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </SelectField>
          <SelectField id="f-sort" label="Sort by" value={prefs.sort} onChange={(v) => setPrefs((x) => ({ ...x, sort: v }))}>
            {Object.entries(SORTS).map(([k, s]) => (
              <option key={k} value={k}>
                {s.label}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-mute">
          <ArrowDownUp size={13} aria-hidden="true" />
          <span aria-live="polite">
            Showing <span className="font-mono text-ink">{results.length}</span> of <span className="font-mono text-ink">{history.length}</span>
          </span>
          {bin && (
            <span className="flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-accent">
              {SCORE_META[bin.metric].label} {bin.lo}–{bin.hi}%
              <button type="button" onClick={() => setBin(null)} aria-label="Remove score range filter" className="focus-ring rounded-full">
                <X size={12} />
              </button>
            </span>
          )}
          {filtersActive && (
            <button type="button" onClick={resetFilters} className="focus-ring ml-auto rounded font-medium text-accent hover:underline">
              Reset filters
            </button>
          )}
        </div>
      </Panel>

      {loading ? (
        <div className="space-y-3" role="status" aria-label="Loading history">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : history.length === 0 ? (
        <Panel>
          <EmptyState icon={HistoryIcon} title="History is empty" message="Run an analysis to see it here. Seeded demo data can be restored from Settings." action={<Button variant="primary" icon={Plus} onClick={() => navigate("new")}>Start new analysis</Button>} />
        </Panel>
      ) : results.length === 0 ? (
        <Panel>
          <EmptyState icon={SearchX} title="No analyses match your filters" message="Try a different search term, or reset the filters to see everything." action={<Button variant="secondary" onClick={resetFilters}>Reset filters</Button>} />
        </Panel>
      ) : (
        <ul className="space-y-3">
          {results.map((h) => (
            <HistoryRow key={h.id} entry={h} onOpen={() => openAnalysis(h.id)} onRemove={() => removeAnalysis(h.id)} />
          ))}
        </ul>
      )}

      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        icon={Trash2}
        tone="danger"
        title="Clear entire history?"
        description={`This removes all ${history.length} saved analyses from this browser. This can't be undone.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmClear(false)} data-autofocus>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={Trash2}
              onClick={() => {
                clearHistory();
                setConfirmClear(false);
              }}
            >
              Yes, clear history
            </Button>
          </>
        }
      >
        <p className="text-sm text-mute">Settings and theme preferences are kept. You can restore the seeded demo data from Settings.</p>
      </Modal>
    </div>
  );
}
