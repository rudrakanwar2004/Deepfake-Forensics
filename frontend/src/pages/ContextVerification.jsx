
import { useMemo } from "react";
import { Plus, Search } from "lucide-react";

import { useApp } from "../context/AppContext.jsx";

import {
  PageHeader,
  Panel,
} from "../components/common/Panel.jsx";

import Button from "../components/common/Button.jsx";
import EmptyState from "../components/common/EmptyState.jsx";
import AnalysisPicker from "../components/common/AnalysisPicker.jsx";
import InspectionWorkspace from "../components/forensic/InspectionWorkspace.jsx";

export default function ContextVerification() {
  const {
    history,
    activeAnalysis,
    setActiveId,
    navigate,
  } = useApp();

  const allAnalyses = Array.isArray(history) ? history : [];

  const analyses = useMemo(
    () =>
      allAnalyses.filter(
        (entry) => entry?.analysisEngine === "backend"
      ),
    [allAnalyses]
  );

  const analysis = useMemo(() => {
    if (
      activeAnalysis &&
      activeAnalysis.analysisEngine === "backend" &&
      analyses.some((entry) => entry.id === activeAnalysis.id)
    ) {
      return activeAnalysis;
    }

    return analyses[0] || null;
  }, [activeAnalysis, analyses]);

  if (!analysis) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="External evidence"
          title="Context verification"
          description="Verify image context using publicly available visual matches and related webpages."
        />

        <Panel className="mx-auto mt-10 max-w-2xl">
          <EmptyState
            icon={Search}
            title="No completed analyses yet"
            message="Run an image analysis first. Once an image has been examined, you can verify its context here."
            action={
              <Button
                variant="primary"
                icon={Plus}
                onClick={() => navigate("new")}
              >
                Start new analysis
              </Button>
            }
          />
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="External evidence"
        title="Context verification"
        description="Verify the selected image using the existing context verification integration."
      />

      <Panel className="p-4">
        <AnalysisPicker
          value={analysis.id}
          onChange={(id) => setActiveId(id)}
          label="Analysis to verify"
        />
      </Panel>

      <InspectionWorkspace
        key={`context-${analysis.id}`}
        analysis={analysis}
        contextOnly
      />
    </div>
  );
}
