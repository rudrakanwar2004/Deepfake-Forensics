import { useState } from "react";
import clsx from "clsx";
import { Moon, Sun, Zap, Eye, Flame, Crosshair, PanelLeftClose, FlaskConical, Gauge, Database, Trash2, RotateCcw, Palette, ScanLine, Maximize2, Scan, Check, HardDrive } from "lucide-react";
import { useApp } from "../context/AppContext.jsx";
import { STORAGE_PREFIX } from "../hooks/useLocalStorage.js";
import { formatBytes } from "../utils/imageUtils.js";
import { PageHeader, Panel, PanelHeader } from "../components/common/Panel.jsx";
import Button from "../components/common/Button.jsx";
import Modal from "../components/common/Modal.jsx";

function Row({ icon: Icon, title, description, children, id }) {
  return (
    <div className="flex flex-wrap items-center gap-4 border-b border-line px-4 py-4 last:border-0 sm:px-5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-mute">
        <Icon size={17} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <p id={id} className="text-sm font-medium">
          {title}
        </p>
        <p className="mt-0.5 text-xs text-mute">{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Switch({ checked, onChange, labelledBy }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      onClick={() => onChange(!checked)}
      className={clsx("focus-ring relative h-6 w-11 rounded-full border transition-colors", checked ? "border-accent bg-accent" : "border-line-strong bg-surface-3")}
    >
      <span className={clsx("absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-all", checked ? "left-[1.35rem]" : "left-0.5")} style={{ width: 18, height: 18 }} />
    </button>
  );
}

function Segmented({ value, onChange, options, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-lg border border-line bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx("focus-ring flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors", value === o.value ? "bg-accent text-on-accent" : "text-mute hover:text-ink")}
        >
          {o.icon && <o.icon size={13} />} {o.label}
        </button>
      ))}
    </div>
  );
}

function storageInfo() {
  try {
    const keys = Object.keys(window.localStorage).filter((k) => k.startsWith(STORAGE_PREFIX));
    const bytes = keys.reduce((a, k) => a + k.length + (window.localStorage.getItem(k) || "").length, 0) * 2;
    return { keys: keys.length, bytes };
  } catch {
    return { keys: 0, bytes: 0, blocked: true };
  }
}

export default function Settings() {
  const { settings, setSetting, history, resetAllData, restoreDemoHistory } = useApp();
  const [confirm, setConfirm] = useState(false);
  const info = storageInfo();

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Preferences" title="Settings" description="Preferences are saved in this browser's localStorage. Nothing is sent anywhere." />

      <div className="space-y-6">
        <Panel>
          <PanelHeader icon={Palette} title="Appearance" />
          <Row icon={settings.theme === "dark" ? Moon : Sun} title="Theme" description="Dark is the default cyber-forensics look; light is optimised for bright rooms and printing." id="s-theme">
            <Segmented
              label="Theme"
              value={settings.theme}
              onChange={(v) => setSetting("theme", v)}
              options={[
                { value: "dark", label: "Dark", icon: Moon },
                { value: "light", label: "Light", icon: Sun },
              ]}
            />
          </Row>
          <Row icon={Zap} title="Animations" description="Scan lines, animated gauges and transitions. Turn off for a calmer, faster interface." id="s-anim">
            <Switch checked={settings.animations} onChange={(v) => setSetting("animations", v)} labelledBy="s-anim" />
          </Row>
          <Row icon={PanelLeftClose} title="Collapse sidebar by default" description="Use the compact icon-only sidebar on desktop screens." id="s-side">
            <Switch checked={settings.sidebarCollapsed} onChange={(v) => setSetting("sidebarCollapsed", v)} labelledBy="s-side" />
          </Row>
        </Panel>

        <Panel>
          <PanelHeader icon={ScanLine} title="Forensic canvas defaults" subtitle="Applied each time an image is opened" />
          <Row icon={Eye} title="Show anomaly overlays" description="Display numbered bounding boxes when an analysis opens." id="s-ov">
            <Switch checked={settings.showOverlays} onChange={(v) => setSetting("showOverlays", v)} labelledBy="s-ov" />
          </Row>
          <Row icon={Scan} title="Default image version" description="Start on the annotated image (grid + boxes) or the untouched original." id="s-view">
            <Segmented
              label="Default image version"
              value={settings.defaultView}
              onChange={(v) => setSetting("defaultView", v)}
              options={[
                { value: "annotated", label: "Annotated" },
                { value: "original", label: "Original" },
              ]}
            />
          </Row>
          <Row icon={Maximize2} title="Default zoom" description="Fit the whole image in view, or start at 100% pixel size." id="s-zoom">
            <Segmented
              label="Default zoom"
              value={settings.defaultZoom}
              onChange={(v) => setSetting("defaultZoom", v)}
              options={[
                { value: "fit", label: "Fit to screen" },
                { value: "actual", label: "Actual size" },
              ]}
            />
          </Row>
          <Row icon={Flame} title="Anomaly heatmap glow" description="Soft glow behind each anomaly box in annotated view." id="s-heat">
            <Switch checked={settings.showHeatmap} onChange={(v) => setSetting("showHeatmap", v)} labelledBy="s-heat" />
          </Row>
          <Row icon={Crosshair} title="Auto-focus selected finding" description="Pan and zoom the canvas to a finding when you select it." id="s-focus">
            <Switch checked={settings.autoFocus} onChange={(v) => setSetting("autoFocus", v)} labelledBy="s-focus" />
          </Row>
        </Panel>

        <Panel>
          <PanelHeader icon={FlaskConical} title="Simulation behaviour" />
          <Row icon={Gauge} title="Fast analysis" description="Shorten the simulated pipeline to about 5 seconds." id="s-fast">
            <Switch checked={settings.fastMode} onChange={(v) => setSetting("fastMode", v)} labelledBy="s-fast" />
          </Row>
          <Row icon={FlaskConical} title="Simulate a failure on first run" description="The next analysis fails part-way so you can try the error + retry flow." id="s-fail">
            <Switch checked={settings.simulateFailure} onChange={(v) => setSetting("simulateFailure", v)} labelledBy="s-fail" />
          </Row>
        </Panel>

        <Panel>
          <PanelHeader icon={Database} title="Local data" subtitle="Stored only in this browser" />
          <div className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
            {[
              ["Saved analyses", history.length],
              ["Storage keys", info.blocked ? "blocked" : info.keys],
              ["Approx. size", info.blocked ? "—" : formatBytes(info.bytes)],
            ].map(([k, v]) => (
              <div key={k} className="panel-inset p-3.5">
                <p className="hud-label mb-1">{k}</p>
                <p className="font-mono text-lg font-semibold">{v}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 border-t border-line p-4 sm:px-5">
            <Button variant="secondary" icon={RotateCcw} onClick={restoreDemoHistory}>
              Restore demo history
            </Button>
            <Button variant="danger" icon={Trash2} onClick={() => setConfirm(true)}>
              Clear all stored prototype data
            </Button>
            <p className="flex w-full items-center gap-2 text-xs text-mute">
              <HardDrive size={13} /> Uploaded images are never persisted — only a small thumbnail and the mock report are kept in history.
            </p>
          </div>
        </Panel>
      </div>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        icon={Trash2}
        tone="danger"
        size="sm"
        title="Clear all prototype data?"
        description="This wipes settings, history, notifications and activity from localStorage, then restores the seeded demo data."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)} data-autofocus>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={Check}
              onClick={() => {
                resetAllData();
                setConfirm(false);
              }}
            >
              Clear &amp; reset
            </Button>
          </>
        }
      />
    </div>
  );
}
