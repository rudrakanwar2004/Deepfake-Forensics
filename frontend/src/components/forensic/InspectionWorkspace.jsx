import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { useApp } from "../../context/AppContext.jsx";
import ForensicCanvas from "./ForensicCanvas.jsx";
import FindingsPanel from "./FindingsPanel.jsx";

/**
 * Canvas + findings sidebar, wired together (selection, hover, dimming).
 * Used by both the New Analysis results view and the Forensic Findings page.
 */
export default function InspectionWorkspace({ analysis, scanOnMount = false, initialSelectedId = null }) {
  const { resolveImage, restoreImage } = useApp();
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [dimmed, setDimmed] = useState(() => new Set());
  const { src, full } = resolveImage(analysis);

  useEffect(() => {
    if (!initialSelectedId) return undefined;
    const t = setTimeout(() => setSelectedId(initialSelectedId), 450);
    return () => clearTimeout(t);
  }, [initialSelectedId]);

  return (
    <div className="space-y-3">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <ForensicCanvas
            src={src}
            fullRes={full}
            aspect={analysis.width / analysis.height}
            naturalWidth={analysis.width}
            fileName={analysis.fileName}
            findings={analysis.findings}
            selectedId={selectedId}
            onSelect={setSelectedId}
            hoveredId={hoveredId}
            onHover={setHoveredId}
            dimmedIds={dimmed}
            scanOnMount={scanOnMount}
            onRestoreImage={(file) => restoreImage(analysis.id, file)}
          />
        </div>
        <div className="relative min-w-0">
          <FindingsPanel
            findings={analysis.findings}
            selectedId={selectedId}
            onSelect={setSelectedId}
            hoveredId={hoveredId}
            onHover={setHoveredId}
            onDimmedChange={setDimmed}
            className="h-[460px] xl:absolute xl:inset-0 xl:h-auto"
          />
        </div>
      </div>
      {analysis.source === "upload" && analysis.findings.length > 0 && (
        <p className="flex items-start gap-2 px-1 text-[11px] leading-relaxed text-mute">
          <Info size={13} className="mt-px shrink-0 text-violet" aria-hidden="true" />
          Anomaly boxes on uploaded images are placed procedurally to demonstrate the interface — they do not point to real detected regions.
        </p>
      )}
    </div>
  );
}
