# VERITAS Lab — AI Deepfake Detection & Visual Forensics Dashboard (Prototype)

A front-end-only, presentation-ready prototype of an image-forensics platform.
**All scores, findings, bounding boxes, explanations and context results are simulated demonstration data — not forensic evidence.**
JavaScript + JSX only (no TypeScript), React + Vite + Tailwind CSS v4 + Lucide icons.

## Run

```bash
npm install
npm run dev      # development server
npm run build    # production build → dist/index.html (single file)
```

## Demo workflow

1. **Overview** – explore seeded analyses, charts and activity (click cards/bars to deep-link).
2. **New Analysis** – upload a JPG/PNG/WEBP or pick a sample, press **Analyze Image**.
3. Watch the 6-stage animated pipeline (cancel / restart; enable *Simulate failure* in Settings to try retry).
4. Inspect the **forensic canvas**: numbered boxes, zoom/pan/fit/reset, original ↔ annotated, overlay + heatmap toggles, floating info card.
5. Click findings in the sidebar (search + severity filters), generate the explanation, review context verification.
6. Reopen anything from **Analysis History**; change theme/animation/canvas defaults in **Settings**.

## Structure

- `src/data/mockAnalyses.js` – five seeded demo analyses (normalised 0–1 box coordinates), finding types, stages
- `src/utils/analysisGenerator.js` – deterministic mock results for uploaded images
- `src/components/forensic/ForensicCanvas.jsx` – the interactive viewer (boxes are percentage-positioned children of the zoomed image, so they never drift)
- `src/context/AppContext.jsx` – settings, history, notifications, toasts (persisted in `localStorage`, validated on load)

Uploaded images never leave the browser. Only a small thumbnail and the mock report are stored in history; if the full image is gone after a reload, a placeholder with a **Re-upload** option is shown.
