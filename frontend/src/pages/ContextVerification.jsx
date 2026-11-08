import { useState } from "react";
import clsx from "clsx";
import { Newspaper, Plus, Layers, ScanSearch } from "lucide-react";
import { useApp } from "../context/AppContext.jsx";
import { CONTEXT_STATUS, CATEGORIES } from "../data/mockAnalyses.js";
import { TONE_CLASSES } from "../utils/scoreUtils.js";
import { getIcon } from "../utils/iconMap.js";
import { PageHeader, Panel, PanelHeader } from "../components/common/Panel.jsx";
import Button from "../components/common/Button.jsx";
import EmptyState from "../components/common/EmptyState.jsx";
import AnalysisPicker from "../components/common/AnalysisPicker.jsx";
import { Badge } from "../components/common/Badges.jsx";
import ContextPanel from "../components/forensic/ContextPanel.jsx";

export default function ContextVerification() {
  const { history, activeAnalysis, setActiveId, navigate, resolveImage } = useApp();
  const [filter, setFilter] = useState("all");
  const analysis = activeAnalysis || history[0] || null;

  if (!analysis) {
    return (
      <Panel className="mx-auto mt-10 max-w-2xl">
        <EmptyState icon={Newspaper} title="No context checks yet" message="Context verification results appear once you've run an analysis." action={<Button variant="primary" icon={Plus} onClick={() => navigate("new")}>Start new analysis</Button>} />
      </Panel>
    );
  }

  const counts = Object.fromEntries(Object.keys(CONTEXT_STATUS).map((k) => [k, history.filter((h) => h.context.status === k).length]));
  const list = history.filter((h) => filter === "all" || h.context.status === filter);

  return (
    <div>
      <PageHeader
        eyebrow="Mock source cross-check"
        title="Context verification"
        description="Fictional public-figure and news-context checks. Context can support or undermine a story about an image — but it is never proof that the image itself is authentic."
        actions={
          <Button variant="secondary" icon={ScanSearch} onClick={() => navigate("new", { open: analysis.id })}>
            Open full report
          </Button>
        }
      />

      <div className="space-y-4">
        <AnalysisPicker value={analysis.id} onChange={setActiveId} label="Analysis" />
        <Panel key={analysis.id} className="fade-up">
          <ContextPanel analysis={analysis} />
        </Panel>
      </div>

      <Panel className="mt-8">
        <PanelHeader icon={Layers} title="All analyses at a glance" subtitle="Filter by context verdict, then pick one to view its sources" />
        <div className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-4">
          {Object.values(CONTEXT_STATUS).map((s) => {
            const t = TONE_CLASSES[s.tone];
            const Icon = getIcon(s.icon);
            const active = filter === s.key;
            return (
              <button
                key={s.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(active ? "all" : s.key)}
                className={clsx("focus-ring flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all hover:-translate-y-0.5", active ? `${t.border} ${t.bg}` : "border-line bg-surface-2/60 hover:border-line-strong")}
              >
                <span className={clsx("flex h-10 w-10 items-center justify-center rounded-lg", t.bg, t.text)}>
                  <Icon size={19} aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-mono text-2xl font-semibold leading-none tabular-nums">{counts[s.key]}</span>
                  <span className="mt-1 block text-xs text-mute">{s.label}</span>
                </span>
              </button>
            );
          })}
        </div>
        {list.length === 0 ? (
          <EmptyState compact icon={Newspaper} title="No analyses with this verdict" message="Choose another verdict to see matching analyses." action={<Button size="sm" onClick={() => setFilter("all")}>Show all</Button>} />
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {list.map((h) => {
              const st = CONTEXT_STATUS[h.context.status];
              const { src } = resolveImage(h);
              const current = h.id === analysis.id;
              return (
                <li key={h.id} className="flex flex-wrap items-center gap-3 px-3 py-3 sm:px-4">
                  <span className="h-10 w-14 shrink-0 overflow-hidden rounded-md bg-surface-3">{src && <img src={src} alt="" className="h-full w-full object-cover" />}</span>
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="truncate text-sm font-semibold">{h.fileName}</p>
                    <p className="truncate text-xs text-mute">{CATEGORIES[h.category].label} · {h.context.sources.length} mock sources</p>
                  </div>
                  <Badge tone={st.tone} icon={getIcon(st.icon)}>
                    {st.label}
                  </Badge>
                  <Button
                    size="sm"
                    variant={current ? "ghost" : "outline"}
                    disabled={current}
                    onClick={() => {
                      setActiveId(h.id);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    {current ? "Viewing" : "View sources"}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
