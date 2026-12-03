# VeriSight – Deepfake Forensics

## 1. Overview

VeriSight is a local image-forensics tool that pairs a React dashboard with a FastAPI backend. An uploaded image is run through two independent real-versus-AI classifiers, a manipulation localizer, facial-part segmentation, face detection, optional cloud checks, and an Ollama vision model that writes the report prose.

**Important:** VeriSight is an investigation aid. It does not prove authenticity, manipulation, identity, or provenance. A classifier score is model output. A highlighted region is a lead to review. Face detection does not establish identity.

## 2. Features

- Accepts JPG, PNG, and WEBP uploads (backend default limit: 10 MB).
- Streams each stage — visual examination, classification, localization, facial analysis, face analysis, and the final explanation — to the UI.
- Combines two independent EfficientNet-B0 classifiers (CIFAKE and StyleGAN). When they disagree, the result is reported as `UNCERTAIN`.
- Locates and ranks candidate altered regions with CoCoGlide, and supports a follow-up visual review of any selected region.
- Segments 18 CelebAMask-HQ facial classes and reports their pixel coverage.
- Runs OpenCV face detection, with optional AWS Rekognition attributes and celebrity recognition.
- Supports opt-in Google Cloud Vision Web Detection, cached for 24 hours by image SHA-256.
- Stores reports and settings in browser storage and original files in IndexedDB, so past inspections can be reopened.

## 3. Technology Stack

| Area | Implementation |
| --- | --- |
| Client | React 19, Vite 7, Tailwind CSS 4, Lucide |
| API | FastAPI, Uvicorn, multipart uploads, Server-Sent Events (SSE) |
| ML | PyTorch, torchvision, `segmentation_models_pytorch`, OpenCV, Pillow |
| Models | EfficientNet-B0 classifiers; EfficientNet-B0-encoder U-Nets |
| Vision language model | Ollama, default model `gemma4:e2b` |
| Optional services | AWS Rekognition; Google Cloud Vision Web Detection |
| Persistence | Browser `localStorage`/IndexedDB; an SQLite cache helper that is not wired into API requests |

## 4. Architecture

```text
React/Vite browser
  ImageUpload → NewAnalysis → /backend proxy → FastAPI
                                                ├─ Ollama: descriptions and report prose
                                                ├─ CIFAKE + StyleGAN classification
                                                ├─ CoCoGlide candidate-region localization
                                                ├─ CelebAMask-HQ facial segmentation
                                                ├─ OpenCV → optional AWS Rekognition
                                                └─ optional Google Vision web context
  analysisAdapter → report canvas, panels, and history ← JSON/SSE response
```

`frontend/vite.config.js` proxies `/backend/*` to `http://127.0.0.1:8000/*`. The client normally calls `/analyze-stream`, adapts the FastAPI response through `analysisAdapter`, saves the report to `localStorage`, and saves the original file to IndexedDB.

## 5. Folder and File Structure

Generated folders are summarized rather than enumerated: `frontend/node_modules/` holds installed JavaScript dependencies, `venv/` is the local Python environment, `__pycache__/` holds Python bytecode, and `.git/` is Git metadata.

```text
.
├── api/                         FastAPI entry point and schemas
├── frontend/                    React/Vite dashboard
│   ├── src/assets/samples/      bundled example images
│   ├── src/components/          common, forensic, layout, score, upload UI
│   ├── src/context data hooks pages services utils/
│   └── index.html package*.json vite.config.js README.md node_modules/
├── models/                      model weights, evaluations, auxiliary embeddings
│   ├── classifier/ face_analysis/ localization/ stylegan/
├── src/                         Python inference and support modules
├── .vscode/                     editor settings
├── config.py requirements.txt
├── Deepfake_Detection_Training.ipynb sample.ipynb
├── cocoglide_original_test_*.csv
└── README.md
```

### Root and support files

| Item | Purpose |
| --- | --- |
| `README.md` | This project guide. |
| `config.py` | Loads `.env` and supplies Ollama, cache-path, upload, and Google Vision settings to Python modules. |
| `requirements.txt` | Pinned Python dependencies for the API, ML, cloud, and notebook work. |
| `.env` | Ignored local configuration. May contain secrets and must not be committed or copied. |
| `verisight-516507-cc5e20e1286c.json` | Google service-account credential file in this workspace. Private configuration, not source code. |
| `.gitignore` | Excludes environments, datasets, build output, editor/temp files, and JSON files. |
| `.gitattributes` | Routes large weight formats (`.pth`, `.pt`, `.h5`, `.onnx`) through Git LFS. |
| `.vscode/settings.json` | Empty editor-settings file; auxiliary only. |
| `cocoglide_original_test_split.csv` | CoCoGlide real/fake/mask/prompt test-split mapping. |
| `cocoglide_original_test_evaluation.csv` | Per-image CoCoGlide Dice, IoU, and coverage evaluation export. |
| `Deepfake_Detection_Training.ipynb` | A 216-cell CIFAKE inspection/training/evaluation experiment. Not invoked by the API. |
| `sample.ipynb` | Exploratory loader/dataset/prediction notebook for all four models. Not part of serving. |

### `api/`

| File | Purpose |
| --- | --- |
| `api/__init__.py` | Python package marker. |
| `api/main.py` | The active FastAPI app: upload validation, six-stage normal/streamed orchestration, context cache, and HTTP routes. Imports inference, identity, and explanation modules. A commented block of older API code after the active implementation is not executed. |
| `api/schemas.py` | Pydantic demo request/response schemas; auxiliary and not used by current routes. |

### `src/`

Every `__init__.py` under `src/` is an empty package marker.

| Path | Purpose |
| --- | --- |
| `src/cache/cache.py` | SQLite `ResultCache`, keyed by SHA-256 and model version. The current API instead uses a separate in-memory cache for Google context only. |
| `src/classifier/predict.py` | Resizes to 96×96, runs both active classifiers, and returns each result plus an average/agree-or-`UNCERTAIN` aggregate. Used by the analysis routes. |
| `src/classifier/dataset.py` | TODO dataset-loader placeholder; unused by serving. |
| `src/classifier/train.py` | TODO training scaffold; unused by serving. |
| `src/classifier/evaluate.py` | TODO evaluation scaffold; unused by serving. |
| `src/inference/model_loader.py` | Defines EfficientNet-B0/U-Net architectures and eagerly loads the four active weights onto CUDA when available, otherwise CPU. |
| `src/localization/predict.py` | Runs CoCoGlide at 256×256, thresholds sigmoid output at 0.30, derives connected candidate boxes, and ranks them. |
| `src/face_analysis/predict.py` | Runs the 18-class CelebAMask-HQ U-Net at 256×256 and returns detected flags, pixel percentages, and masks. |
| `src/face_analysis/detect_faces.py` | Unimplemented placeholder; live face detection lives in `identity/face_engine.py`. |
| `src/face_analysis/facial_regions.py` | Unimplemented placeholder; live facial segmentation is `face_analysis/predict.py`. |
| `src/face_analysis/identity_match.py` | Placeholder for a licensed embedding/reference matcher; unused. |
| `src/identity/aws_face_detector.py` | Optional AWS Rekognition `DetectFaces`/`RecognizeCelebrities` wrapper. Disabled by default and limits submitted bytes to 5 MB. |
| `src/identity/face_engine.py` | OpenCV Haar-cascade fallback, optional AWS calls, IoU box merging, and person-record construction. |
| `src/identity/identity_matcher.py` | API-facing coordinator for combined detection, people, and AWS celebrity-match results. |
| `src/identity/web_investigator.py` | Optional Google Vision Web Detection normalizer for whole-image matches, pages, entities, and labels. Not face recognition. |
| `src/explanation/generate.py` | Ollama client for visual JSON descriptions, region notes, non-identifying person descriptions, and final report prose. |
| `src/context_verification/news_search.py` | TODO permitted news-search placeholder; unused. |
| `src/utils/image_processing.py` | Byte-to-RGB-Pillow decoder; auxiliary to the API decoder. |
| `src/utils/metadata.py` | EXIF presence/count helper. Correctly notes that EXIF does not prove authenticity; unused. |

### `models/`

The active weights are selected only by `src/inference/model_loader.py`: `efficientnet_cifake_finetuned.pth`, `efficientnet_stylegan_group_best.pth`, `cocoglide_unet_best.pth`, and `celebamask_final_model.pth`. `.pth` files are binary checkpoints, not source code.

| Path | Purpose |
| --- | --- |
| `models/classifier/efficientnet_cifake_finetuned.pth` | **Active** fine-tuned CIFAKE EfficientNet-B0. |
| `models/classifier/efficientnet_cifake_baseline.pth` | Earlier frozen-feature CIFAKE checkpoint. |
| `models/classifier/efficientnet_best.pth`, `efficientnet_finetuned_best.pth` | Additional CIFAKE-era checkpoints; not selected at runtime. |
| `models/classifier/cifake_baseline_metrics.json` | Baseline CIFAKE accuracy and per-class metrics. |
| `models/classifier/cifake_finetuned_metrics.json` | Fine-tuned CIFAKE validation/test metrics. |
| `models/classifier/cifake_on_stylegan_metrics.json` | CIFAKE cross-dataset evaluation on StyleGAN data. |
| `models/stylegan/efficientnet_stylegan_group_best.pth` | **Active** StyleGAN EfficientNet-B0 checkpoint. |
| `models/stylegan/efficientnet_stylegan_best.pth` | Alternate StyleGAN checkpoint; inactive. |
| `models/stylegan/efficientnet_stylegan_group_metrics.json` | Grouped StyleGAN test metrics/confusion matrix. |
| `models/localization/cocoglide_unet_best.pth` | **Active** single-class CoCoGlide U-Net for manipulated-pixel localization. |
| `models/localization/efficientnet_unet_cocoglide_best.pth` | Alternate localization checkpoint. |
| `models/localization/efficientnet_unet_cocoglide_augmented.pth` | Alternate augmented-data localization checkpoint. |
| `models/localization/efficientnet_unet_cocoglide_cifake_transfer.pth` | Alternate transfer-learning localization checkpoint. |
| `models/localization/cocoglide_unet_metrics.json` | CoCoGlide metrics, 0.30 threshold, and mask convention. |
| `models/localization/cocoglide_test_metrics.json` | Separate CoCoGlide test-run metrics. |
| `models/face_analysis/celebamask_final_model.pth` | **Active** 18-class CelebAMask-HQ U-Net. |
| `models/face_analysis/celebamask_first_checkpoint.pth` | Early facial-segmentation checkpoint. |
| `models/face_analysis/celebamask_improved_best.pth` | Improved-experiment checkpoint. |
| `models/face_analysis/celebamask_weighted_best.pth` | Weighted-loss experiment checkpoint. |
| `models/face_analysis/celebamask_final_test_metrics.json` | Final test Dice scores by facial class. |
| `models/face_analysis/celebamask_full_validation_metrics.json` | Full validation Dice scores by facial class. |
| `models/face_analysis/celebamask_training_history.json` | Initial training history. |
| `models/face_analysis/celebamask_improved_history.json` | Improved-run epoch history. |
| `models/face_analysis/celebamask_weighted_history.json` | Weighted-loss run epoch history. |
| `models/face_analysis/identity_analysis/stylegan_face_embeddings.csv` | Large auxiliary export of names, split/face metadata, confidence, and embeddings. No live module reads it. |

### `frontend/`

| Path | Purpose |
| --- | --- |
| `frontend/package.json` | npm scripts (`dev`, `build`, `preview`) and React/Vite/Tailwind dependencies. |
| `frontend/package-lock.json` | Locked npm dependency tree. |
| `frontend/vite.config.js` | React/Tailwind/single-file plugins, `@` alias, and the `/backend` development proxy. |
| `frontend/index.html` | Vite host page and `#root` mount point. |
| `frontend/README.md` | Earlier frontend-prototype guide; the root README documents the integrated application. |
| `frontend/src/main.jsx` | Mounts `App` in React `StrictMode`. |
| `frontend/src/App.jsx` | Selects hash-routed pages inside `AppProvider`/dashboard layout. |
| `frontend/src/index.css` | Global Tailwind, theme, and layout styles. |
| `frontend/src/assets/samples/selfie.jpg`, `group.jpg`, `landscape.jpg`, `portrait.jpg`, `street.jpg` | Bundled samples referenced by mock dashboard data. |
| `frontend/src/context/AppContext.jsx` | Central route, settings, history, selection, notification, and browser-persistence state. |
| `frontend/src/data/mockAnalyses.js` | Seeded demo reports, categories, stages, and sample-image references; not backend inference. |
| `frontend/src/hooks/useAnalysisRunner.js` | Simulated/local progress animation helper. |
| `frontend/src/hooks/useCountUp.js` | Animated numeric-counter hook. |
| `frontend/src/hooks/useHashRoute.js` | Hash-route parsing/navigation. |
| `frontend/src/hooks/useLocalStorage.js` | Validated, prefixed `localStorage` state helper. |
| `frontend/src/services/api.js` | Multipart/SSE client for health, upload check, analysis, context, and region routes. |
| `frontend/src/utils/analysisAdapter.js` | Validates and translates FastAPI responses into dashboard records; keeps person display non-identifying. |
| `frontend/src/utils/analysisGenerator.js` | Deterministic mock analysis generator; not the ML pipeline. |
| `frontend/src/utils/imageStorage.js` | IndexedDB save/get/delete of original image blobs by analysis ID. |
| `frontend/src/utils/imageUtils.js` | Client-side file checks (15 MB), reading, thumbnails, image registry, dates, and helpers. |
| `frontend/src/utils/scoreUtils.js` | Score validation, display aggregation, statuses, labels, and formatting. |
| `frontend/src/utils/iconMap.js` | Finding/category-to-Lucide icon map. |

### Frontend pages and components

| Group | Files and purpose |
| --- | --- |
| Pages | `Overview.jsx` dashboard summary; `NewAnalysis.jsx` upload, streamed analysis, adaptation, and saving; `ForensicFindings.jsx` finding review; `AnalysisHistory.jsx` search/filter/reopen/delete history; `Settings.jsx` persisted UI preferences. |
| Common | `AnalysisPicker.jsx`, `Badges.jsx`, `Button.jsx`, `EmptyState.jsx`, `Modal.jsx`, `Panel.jsx`, `Popover.jsx`, `Skeleton.jsx`, `Tabs.jsx` — reusable presentation controls. |
| Upload | `upload/ImageUpload.jsx` — browse/drop input, validation, preview, and file details. |
| Layout | `DashboardLayout.jsx`, `Sidebar.jsx`, `Topbar.jsx`, `CommandPalette.jsx`, `ToastHost.jsx` — shell, navigation, commands, and notifications. |
| Scores | `ScoreGauge.jsx`, `ScoreCard.jsx`, `ScoreDashboard.jsx` — classifier score visualizations. |
| Forensic panels | `AnalysisProgress.jsx`, `ClassificationPanel.jsx`, `ContextPanel.jsx`, `ExplanationPanel.jsx`, `FacialRegionPanel.jsx` — live-stage and result presentation. |
| Inspection | `InspectionWorkspace.jsx`, `ForensicCanvas.jsx`, `BoundingBox.jsx`, `FindingsPanel.jsx` — zoom/pan/overlays, box selection, context requests, and region requests. |

## 6. How It Works

1. **Upload and validation.** The client checks the selected file. FastAPI accepts JPEG/PNG/WEBP only, enforces `MAX_UPLOAD_MB`, verifies the file with Pillow, and converts it to RGB.
2. **Visual examination.** Ollama receives the original image and returns JSON describing visible category, style, people count, subject, and scene. Its prompt explicitly avoids a real/fake judgment.
3. **Real-versus-AI classification.** The CIFAKE and StyleGAN EfficientNet-B0 models each return real/fake percentages. The API averages them, but reports `UNCERTAIN` when their predictions disagree.
4. **CoCoGlide localization.** The U-Net returns a probability map. Pixels at or above 0.30 form connected, ranked candidate boxes. A suspicious box is a lead for inspection; it does not by itself prove manipulation.
5. **Facial-region analysis.** CelebAMask-HQ produces masks for 18 visible facial and adjacent classes (for example hair, skin, eyes, lips, nose, ears, neck, clothing). The pixel percentage is mask coverage — not identity or tampering confidence.
6. **AWS/OpenCV face analysis.** OpenCV creates local boxes. When enabled, AWS adds face confidence, pose, quality, landmarks, and possible celebrity matches. Face detection does not prove who a person is; provider matches are separate results that still need review.
7. **Optional Google context.** `/verify-context` runs whole-image Google Web Detection only on demand, returning full/partial matches, pages, similar images, entities, and labels. Results are cached for 24 hours. This is not face recognition and not an authenticity verdict.
8. **Selected-region review.** The UI sends the original bytes and a selected CoCoGlide box to `/analyze-region`. FastAPI validates and crops it with padding; Ollama writes a contextual note while CoCoGlide remains the numeric source.
9. **Forensic explanation.** Ollama receives constrained supporting evidence — visual findings, classifiers, localization, facial masks, and face/context metadata — and writes the report prose. This is interpretation, not ground truth.
10. **Report and history.** The adapter builds dashboard cards, boxes, and panels. History and settings use `localStorage`; original uploads use IndexedDB so saved analyses can later request context or inspect a region.

## 7. Frontend Application

### 7.1 Overview and data modes

The `frontend/` directory is a React single-page application built with Vite and Tailwind CSS. It provides the VeriSight dashboard: upload an image, run an analysis through an external API boundary, display streamed progress, show forensic results, inspect highlighted regions, save reports locally, and reopen them later.

The frontend has two data modes:

- **Live analysis:** `NewAnalysis.jsx` uploads a real browser `File`, receives streamed API events, adapts the final result, and saves it locally.
- **Demo/support data:** `mockAnalyses.js`, `analysisGenerator.js`, and `useAnalysisRunner.js` provide seeded/sample or simulated UI data. They are not the live analysis request path.

### 7.2 Folder structure

```text
frontend/
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
├── README.md
├── node_modules/                     Installed npm dependencies
└── src/
    ├── main.jsx                      React entry point
    ├── App.jsx                       App provider, page selection, shell
    ├── index.css                     Global styles, theme variables, animations
    ├── assets/samples/               Five bundled demo images
    ├── components/
    │   ├── common/                   Reusable UI controls
    │   ├── forensic/                 Report, canvas, findings, context UI
    │   ├── layout/                   Dashboard shell/navigation/toasts
    │   ├── scores/                   Score gauges and classifier dashboards
    │   └── upload/                   Upload interface
    ├── context/
    │   └── AppContext.jsx            Global app state and browser persistence
    ├── data/
    │   └── mockAnalyses.js           Seed/demo reports and constants
    ├── hooks/
    │   ├── useAnalysisRunner.js      Simulated analysis-progress hook
    │   ├── useCountUp.js             Animated-number hook
    │   ├── useHashRoute.js           Hash-based router
    │   └── useLocalStorage.js        Persistent React-state hook
    ├── pages/
    │   ├── Overview.jsx
    │   ├── NewAnalysis.jsx
    │   ├── AnalysisHistory.jsx
    │   ├── ForensicFindings.jsx
    │   └── Settings.jsx
    ├── services/
    │   └── api.js                    External API request client
    └── utils/
        ├── analysisAdapter.js        Converts API responses to UI records
        ├── analysisGenerator.js      Deterministic mock-report generator
        ├── iconMap.js                Named Lucide icon registry
        ├── imageStorage.js           IndexedDB original-image storage
        ├── imageUtils.js             File/image/thumbnail/date helpers
        └── scoreUtils.js             Score validation and display helpers
```

**Configuration files:**

| File | Responsibility |
| --- | --- |
| `package.json` | Defines `dev`, `build`, and `preview` commands. Uses React, React DOM, Tailwind, Vite, Lucide icons, `clsx`, and `tailwind-merge`. |
| `package-lock.json` | Locks the exact npm dependency tree. |
| `vite.config.js` | Enables React, Tailwind, single-file builds, the `@` source alias, and the development `/backend` proxy. |
| `index.html` | Provides the `#root` element where React mounts. |
| `index.css` | Defines application colors, utility classes, layout styles, animations, panels, theme variables, and reduced-motion behavior. |
| `assets/samples/*.jpg` | `selfie.jpg`, `group.jpg`, `landscape.jpg`, `portrait.jpg`, and `street.jpg` are bundled images used by demo/sample data. |

### 7.3 Entry point and navigation

**Startup sequence:**

1. `index.html` loads `/src/main.jsx`.
2. `main.jsx` imports `index.css`, creates a React root from `#root`, and renders `<App />` inside `StrictMode`.
3. `App.jsx` wraps the application in `AppProvider`.
4. `Shell()` reads the current route from `useApp()`.
5. `Shell()` selects a page from `PAGES` and renders it inside `DashboardLayout`.

```jsx
const PAGES = {
  overview: Overview,
  new: NewAnalysis,
  history: AnalysisHistory,
  findings: ForensicFindings,
  settings: Settings,
};
```

**Routing.** `useHashRoute.js` is a small custom hash router. It reads URLs such as:

```text
#/overview
#/new
#/new?open=analysis-id
#/history
#/findings
#/settings
```

Its main functions are:

- `parseHash()` — converts the browser hash into `{ path, params }`.
- `navigate(path, params)` — updates `window.location.hash`.
- A `hashchange` listener updates React state and scrolls to the top.

`Sidebar.jsx` includes a "Context Verification" navigation item, but `App.jsx` does not map `context` to a separate page. That route therefore falls back to `Overview`.

**Layout.** `DashboardLayout.jsx` surrounds every page with:

- `Topbar`
- Desktop `Sidebar`
- Mobile navigation drawer
- Main page area
- Footer
- `CommandPalette`
- `ToastHost`

It also provides a skip-to-content link and moves focus to the main content when `#main` is targeted.

### 7.4 Pages and responsibilities

| Page | Responsibility |
| --- | --- |
| `Overview.jsx` | Dashboard summary for saved backend analyses: totals, flagged images, localization findings, face counts, recent reports, activity, and category/priority breakdowns. |
| `NewAnalysis.jsx` | The main live workflow: image selection, streamed analysis progress, API result adaptation, persistent storage, report display, report export, and report tabs. |
| `AnalysisHistory.jsx` | Displays saved reports with search, sorting, filters, deletion, confirmation dialogs, and restoration of missing original images. |
| `ForensicFindings.jsx` | Cross-analysis finding browser. It combines localization findings and face-related rows, then lets users filter, search, select, and open the associated analysis. |
| `Settings.jsx` | Changes persisted application preferences, manages local browser storage, restores demo history, clears history, and resets application data. |

**Overview.** `Overview.jsx` uses `history`, `activity`, `navigate`, `openAnalysis`, `resolveImage`, and `settings` from `AppContext`. Important behavior:

- Filters to entries where `analysisEngine === "backend"`.
- Counts localization findings separately from detected faces.
- Shows a loading skeleton briefly when animations are enabled.
- Lets users reopen a report through `openAnalysis(analysis.id)`.
- Uses `resolveImage()` to find a bundled, live, or thumbnail image preview.

**NewAnalysis.** `NewAnalysis.jsx` has four main phases:

| Phase | Meaning |
| --- | --- |
| `select` | User has not started analysis yet. |
| `running` | Streamed progress events are arriving. |
| `revealing` | Short transition while report data is prepared. |
| `results` | A saved analysis is opened through `#/new?open=<id>`. |

Important local state includes:

- `selected` — chosen upload metadata and original `File`.
- `apiStatus` and `apiError` — request status/error.
- `analysisProgress`, `completedStages`, `skippedStages`, `activityLog` — live stage display.
- `tab` — report tab: classification, explanation, or context.
- `originalImageStatus` — whether the original is available from memory or IndexedDB.

Its central function, `startAnalysis()`:

1. Prevents duplicate requests with `analysisRequestRef`.
2. Requires `selected.kind === "upload"` and `selected.file`.
3. Calls `analyzeImageStream(selected.file, handleProgressEvent)`.
4. Converts the final raw response through `adaptAnalysisResult(result, selected)`.
5. Saves the original file using `saveOriginalImage()`.
6. Adds the original to `imageRegistry` and the in-memory file cache.
7. Calls `addAnalysis(entry)` in `AppContext`.
8. Navigates to `#/new?open=<new-id>`.

The component also contains:

- `AnalysisPipeline` — visual streamed-progress screen.
- `Stepper` — three-step upload/analyze/review indicator.
- `ResultsSkeleton` — transition skeleton.
- `AnalysisError` — retry/back state.
- `exportReport()` — downloads a saved report as JSON.

**AnalysisHistory.** `AnalysisHistory.jsx` manages the saved-report list using local state for search text, sorting, status filters, modal/dialog state, and per-page history display preferences. Its helpers normalize differences between data shapes:

- `getFindingCount()`
- `getManipulationStatus()`
- `getFaceDetection()`
- `getFaceCount()`
- `getFaceConfidenceSummary()`
- `getSearchableText()`

Row behavior:

- Clicking a row calls `openAnalysis(id)`.
- If the original image is missing, the user can select it again.
- The reattached file is handled through `restoreImage(id, file)` from `AppContext`.
- Removing a report uses `removeAnalysis()`.
- Clearing all reports uses `clearHistory()`.

**ForensicFindings.** `ForensicFindings.jsx` creates a combined findings table across history:

- Localization findings are built by `buildLocalizationRows()`.
- Face detection rows are built by `buildAwsFaceRows()`.
- Search text is generated by `getLocalizationSearchText()` and `getAwsSearchText()`.

It supports filtering by severity, finding type, AWS face-detection rows, and search text. Selecting an item opens the associated analysis and can pass the finding ID into the report route.

**Settings.** `Settings.jsx` reads and changes global preferences through `useApp()`. It includes controls for:

- Dark/light theme
- Animations
- Overlays
- Heatmap visibility
- Default original/annotated view
- Default zoom behavior
- Auto-focus on selected findings
- Sidebar collapse state
- Demo/prototype options
- Local storage/history reset actions

Supporting local components include `Row` (setting row layout), `Switch` (boolean control), `Segmented` (selection button group), and `storageInfo()` (estimates local browser-storage use).

### 7.5 Component details

**Upload.** `components/upload/ImageUpload.jsx` is the upload/drop-zone component. It receives `value`, `onChange`, `onRemove`, and `onAnalyze`. Its `handleFiles()` function:

1. Takes the first selected file.
2. Calls `validateFile()` from `imageUtils.js`.
3. Calls `readImageFile()` to obtain metadata and a preview URL.
4. Sends an object to `onChange`, including the original `File`, filename, MIME type, dimensions, size, and preview source.

It supports file-input selection, drag-and-drop, preview/removal, and an Analyze button.

**Classification and facial analysis.**

| File | Responsibility |
| --- | --- |
| `ClassificationPanel.jsx` | Shows metadata, classifier outputs, model agreement, combined scores, and facial-region content. |
| `FacialRegionPanel.jsx` | Shows normalized facial-part segmentation and available face metadata. |
| `ScoreDashboard.jsx` | Displays combined real/fake scores as animated circular gauges. |
| `ScoreCard.jsx` | Older reusable score card for legacy real/AI/uncertainty-style scores. |
| `ScoreGauge.jsx` | Generic SVG circular gauge with application animation preference support. |

`ClassificationPanel` receives `analysis`. It reads `analysis.classifiers`, uses `getCombinedClassifierScores()` for a display-only average, shows individual `ClassifierCard` components for CIFAKE and StyleGAN, uses `ModelAgreementCard` to show agreement/disagreement, renders `ScoreDashboard`, renders `FacialRegionPanel`, and displays image dimensions, megapixels, file type, file size, filename, and timestamp.

`FacialRegionPanel` receives `facialRegions`, `people`, `identity`, and `faceDetection`. It normalizes varied property styles, including camelCase and snake_case fields, maps known facial class keys (such as `hair`, `skin`, `l_eye`, `u_lip`) to readable labels, and presents available face position, bounding-box, confidence, pose, quality, landmarks, and descriptive information.

**Explanation and context.**

| File | Responsibility |
| --- | --- |
| `ExplanationPanel.jsx` | Displays the saved explanation summary, classifier evidence, reasons, inconsistencies, unverified items, and limitations. |
| `ContextPanel.jsx` | Displays face/person context and optional whole-image context-verification results. |

`ExplanationPanel` accepts `analysis` and safely formats `analysis.explanation.summary`, `reasons`, `inconsistencies`, `unverified`, `limitations`, and classifier results. It includes a typewriter-style visual presentation helper, but the report text itself comes from the saved analysis record.

`ContextPanel` accepts `analysis`, `contextResult`, `contextLoading`, `contextError`, and `onVerifyContext`. It has two roles:

1. Displays saved face/person-related context from the analysis record.
2. Displays on-demand context results supplied by `InspectionWorkspace`.

Its subcomponents include `FaceDetectionPanel`, `DetectedPersonCard`, `ImageMatchesPanel`, `MatchingPagesPanel`, `WebEntitiesPanel`, `ExternalLinkItem`, and a local `EmptyState`. It does not itself fetch data; it calls the callback passed by `InspectionWorkspace`.

**Findings and canvas.**

| File | Responsibility |
| --- | --- |
| `InspectionWorkspace.jsx` | Connects report data, image recovery, findings selection, canvas, region analysis, and context verification. |
| `ForensicCanvas.jsx` | Interactive image viewer with overlays, pan, zoom, keyboard navigation, fullscreen, heatmap, and restore-image input. |
| `FindingsPanel.jsx` | Searchable/filterable findings sidebar. |
| `BoundingBox.jsx` | Renders one normalized candidate-region overlay. |

`InspectionWorkspace` receives `<InspectionWorkspace analysis={entry} initialSelectedId={...} />` and owns:

- `selectedId`
- `hoveredId`
- `dimmed` finding IDs
- Region explanation/loading/error state
- Context result/loading/error state
- Original-image restoration error state

It passes synchronized selection props to both components:

```text
InspectionWorkspace
  ├─ ForensicCanvas
  │    selectedId, hoveredId, findings, callbacks
  └─ FindingsPanel
       selectedId, hoveredId, findings, callbacks
```

This keeps canvas boxes and sidebar rows in sync.

`FindingsPanel` validates finding data, filters by severity and text, calls `onSelect(id)` when a finding is clicked, calls `onHover(id)` when a finding is hovered/focused, and calls `onDimmedChange()` to tell the canvas which findings should appear less prominent.

`BoundingBox` expects normalized coordinates:

```js
{
  x: 0.2,
  y: 0.3,
  w: 0.25,
  h: 0.2
}
```

It converts them into percentage-based CSS positioning and supports selection, hover, dimming, heat visualization, severity coloring, accessible labels, and numbered badges.

`ForensicCanvas` receives `src`, `fullRes`, `aspect`, `naturalWidth`, `findings`, `selectedId`, `hoveredId`, `dimmedIds`, `onSelect`, `onHover`, `onRestoreImage`, and `fileName`. Its behavior includes:

- Original versus annotated mode.
- Overlay and heatmap toggles.
- Fit/reset/zoom controls.
- Ctrl+wheel zoom.
- Pointer drag panning.
- Touch pinch zoom.
- Fullscreen mode.
- Keyboard navigation between findings.
- Auto-focus on a selected box when `settings.autoFocus` is enabled.
- File input for restoring an unavailable original image.

**Layout components.**

| File | Responsibility |
| --- | --- |
| `DashboardLayout.jsx` | Full application shell, main-content region, footer, skip link, command palette, and toast host. |
| `Sidebar.jsx` | Desktop navigation, collapsed state, mobile drawer, focus trapping, and counts. |
| `Topbar.jsx` | Top application controls, mobile-nav trigger, theme/action controls, notifications, and command-palette access. |
| `CommandPalette.jsx` | Ctrl/Cmd+K searchable command dialog for navigation, settings, and opening analyses. |
| `ToastHost.jsx` | Displays timed success/error/info messages from context. |

`Sidebar` uses `NAV_ITEMS` as the central navigation list and derives badges from saved history and the current active analysis.

`CommandPalette` builds commands from fixed actions, `NAV_ITEMS`, saved analysis history, theme settings, and animation settings. It supports keyboard movement, Enter selection, Escape close, and filtered command groups.

**Common components.**

| File | Responsibility |
| --- | --- |
| `AnalysisPicker.jsx` | Native `<select>` for choosing a saved report, with current preview thumbnail. |
| `Badges.jsx` | `Badge`, `SeverityBadge`, `SimTag`, and `FileTag`. |
| `Button.jsx` | Shared button variants, sizes, icon support, and loading state. |
| `EmptyState.jsx` | Reusable empty/no-data message with optional action. |
| `Modal.jsx` | Accessible dialog with Escape close, focus management, and basic focus trapping. |
| `Panel.jsx` | Shared `Panel`, `PanelHeader`, and `PageHeader` layout wrappers. |
| `Popover.jsx` | Render-prop popover with outside-click and Escape handling. |
| `Skeleton.jsx` | Placeholder blocks and lines for loading states. |
| `Tabs.jsx` | Accessible tab list with click and left/right keyboard switching. |

### 7.6 Context, hooks, and state

**`AppContext.jsx`** is the application's central state layer. It exposes data and functions through `useApp()`.

| Area | Context state/functions |
| --- | --- |
| Navigation | `route`, `navigate` |
| Settings | `settings`, `setSetting` |
| History | `history`, `addAnalysis`, `removeAnalysis`, `clearHistory`, `openAnalysis`, `getAnalysis` |
| Current report | `activeId`, `setActiveId`, `activeAnalysis` |
| Images | `resolveImage`, `registerOriginalFile`, `getOriginalFile`, `loadOriginalFile`, `restoreImage`, `deleteStoredImage` |
| Notifications | `toasts`, `toast`, `dismissToast` |
| Activity | `activity`, `pushActivity` |
| App notifications | `notifications`, `pushNotification`, `markNotificationsRead` |
| UI state | `paletteOpen`, `mobileNavOpen` |
| Reset/demo | `resetAllData`, `restoreDemoHistory` |

The provider persists these values using `useLocalStorage`:

```text
dfx.settings
dfx.history.v1
dfx.activity
dfx.notifications
dfx.active
```

It validates stored data before using it. For example, history entries must have valid IDs, filenames, categories, findings, explanation/context objects, and timestamps.

**Hooks.**

| Hook | Responsibility |
| --- | --- |
| `useHashRoute()` | Maintains the current hash route and exposes `navigate()`. |
| `useLocalStorage()` | React state synchronized with prefixed browser `localStorage`, validation, reset support, and cross-tab storage events. |
| `useCountUp()` | Smoothly animates a numeric display with `requestAnimationFrame`. Used by `ScoreGauge`. |
| `useAnalysisRunner()` | Simulated multi-stage runner for demo/prototype behavior; it is separate from streamed live analysis. |
| `buildLog()` | Creates deterministic mock progress messages for `useAnalysisRunner`. |

**Theme behavior.** `AppContext` watches `settings.theme` and `settings.animations` and applies CSS classes to `<html>`:

```text
dark
light
reduce-motion
```

These classes are consumed by `index.css` and UI components.

### 7.7 API service layer

`services/api.js` is the only frontend API client. It uses `const API_BASE_URL = "/backend";`. In development, Vite rewrites this through the proxy configured in `vite.config.js`.

| Function | Frontend responsibility |
| --- | --- |
| `checkBackendHealth()` | Requests health status. |
| `validateImageUpload(file)` | Sends an image for external validation. |
| `analyzeImage(file)` | Sends a normal non-streaming analysis request. |
| `analyzeImageStream(file, onProgress)` | Sends multipart data, reads SSE chunks, parses `data:` messages, calls `onProgress`, and returns the final `result`. |
| `verifyImageContext(file, forceRefresh)` | Sends the original file and a refresh flag for optional context verification. |
| `analyzeSelectedRegion({...})` | Validates region metadata, converts values into `FormData`, and requests region examination. |

**Stream handling.** `analyzeImageStream()`:

1. Sends the file with `Accept: text/event-stream`.
2. Reads `response.body` through a stream reader.
3. Buffers chunks until it has complete SSE events.
4. Parses lines prefixed with `data:`.
5. Sends normal progress events to `onProgress`.
6. Saves the event with `status === "complete"` as `finalResult`.
7. Converts stream/API failures into readable `Error` objects.

The current `NewAnalysis.jsx` passes a third `publicFigureName` argument, but the active `analyzeImageStream` function accepts only `file` and `onProgress`; JavaScript ignores that extra argument.

### 7.8 Complete user journey

1. **Open VeriSight.** `index.html` loads `main.jsx`; React renders `App`; `AppProvider` restores local state; `useHashRoute()` chooses `overview` if the hash is missing or invalid.
2. **Navigate.** User uses `Sidebar`, `Topbar`, `CommandPalette`, or page buttons; `navigate()` updates the URL hash; `Shell()` selects the appropriate page.
3. **Upload an image.** User interacts with `ImageUpload`; `handleFiles()` calls `validateFile()` and `readImageFile()`; it creates a `selected` object containing preview metadata and the original browser `File`.
4. **Start analysis.** User presses Analyze; `NewAnalysis.startAnalysis()` verifies an upload exists, switches the UI to the `running` phase, and calls `analyzeImageStream()`.
5. **View progress.** SSE events reach `handleProgressEvent()`; it updates `analysisProgress`, completed/skipped stages, and `activityLog`; `AnalysisPipeline` renders these updates.
6. **Receive and process the final response.** `analyzeImageStream()` returns the final object; `adaptAnalysisResult()` validates and reshapes it into a frontend analysis record; it creates normalized findings, display-ready classifier data, face data, explanation data, and context placeholders.
7. **Save report and original image.** `saveOriginalImage()` stores the `File` in IndexedDB; `imageRegistry` receives the live preview URL; `registerOriginalFile()` puts the file in memory; `addAnalysis()` validates and saves the analysis into local history.
8. **Review classification and report.** The route becomes `#/new?open=<id>`; `NewAnalysis` loads the saved report; the Classification tab renders `ClassificationPanel`; the Explanation tab renders `ExplanationPanel`; the Context tab renders `ContextPanel`.
9. **Inspect highlighted regions.** `InspectionWorkspace` renders `ForensicCanvas` and `FindingsPanel`; clicking a canvas box or finding row updates `selectedId`; the selected item is highlighted in both places.
10. **Request region examination.** `InspectionWorkspace` reacts to `selectedId`; it obtains the original file from memory or IndexedDB; it converts normalized box values to image pixels; it calls `analyzeSelectedRegion()`; returned text appears in the AI-assisted region section.
11. **Request context verification.** User selects the context-verification action in `ContextPanel`; `InspectionWorkspace.handleVerifyContext()` restores the original file if needed; it calls `verifyImageContext()`; `ContextPanel` renders loading, error, or returned context data.
12. **Open previous analyses.** `AnalysisHistory`, `Overview`, `ForensicFindings`, and `CommandPalette` call `openAnalysis(id)`; this sets `activeId` and navigates to `#/new?open=<id>`.
13. **Restore an original image.** `NewAnalysis` calls `loadOriginalFile()` when opening a saved report; `loadOriginalFile()` checks memory first, then IndexedDB; if no original exists, the UI warns that region/context actions require re-upload; `restoreImage()` validates the replacement file, saves it to IndexedDB, rebuilds the preview URL, and restores in-memory access.
14. **Change settings.** `Settings` calls `setSetting(key, value)`; `AppContext` validates and persists the value; theme and motion settings immediately affect CSS/application behavior.

### 7.9 Frontend data flow

```text
ImageUpload
  → selected File + preview metadata
  → NewAnalysis.startAnalysis()
  → services/api.js
  → external API boundary
  → raw final result
  → analysisAdapter.adaptAnalysisResult()
  → AppContext.addAnalysis()
  → localStorage history + IndexedDB original image
  → NewAnalysis report / Overview / History / Findings
```

Key relationships:

| Relationship | How it works |
| --- | --- |
| `AppContext` → consumers | Components call `useApp()` to read shared route, history, settings, active analysis, image functions, and toast functions. |
| `NewAnalysis` → `api.js` | `startAnalysis()` calls `analyzeImageStream()` and receives streamed progress through `handleProgressEvent()`. |
| `api.js` → `analysisAdapter.js` | `api.js` returns raw external data; `NewAnalysis` passes it to `adaptAnalysisResult()`. |
| `analysisAdapter.js` → UI | The adapter creates the stable record shape expected by report panels, history, findings, and canvas components. |
| `InspectionWorkspace` → canvas/panel | It owns selected/hovered/dimmed state and passes it to both `ForensicCanvas` and `FindingsPanel`. |
| `ForensicCanvas` ↔ `FindingsPanel` | Shared callbacks keep selection and hover synchronized. |
| `imageStorage.js` → history | IndexedDB persists original blobs while history stores report JSON/thumbnail metadata in localStorage. |

**`analysisAdapter.js`.** `adaptAnalysisResult(result, selected)` is the frontend's translation boundary. It:

- Ensures dimensions are valid.
- Converts pixel boxes into normalized `{x, y, w, h}` boxes.
- Assigns finding IDs and readable titles.
- Preserves localization score, priority, and severity.
- Normalizes facial region information.
- Normalizes face metadata and person records.
- Builds safe context/identity display data.
- Creates an explanation object with fallbacks and limitations.
- Returns a history-ready analysis record with a generated ID and timestamp.

This keeps components from directly depending on every possible external response variation.

### 7.10 Image handling and history

**`imageUtils.js`.**

| Function/value | Responsibility |
| --- | --- |
| `ACCEPTED_TYPES` / `ACCEPTED_EXT` | Defines supported browser-side image formats. |
| `MAX_FILE_BYTES` | Client-side maximum file size: 15 MB. |
| `validateFile(file)` | Returns a human-readable validation error or no error. |
| `readImageFile(file)` | Reads the image, gets dimensions, and creates a browser preview URL. |
| `makeThumbnail()` | Creates thumbnail imagery when needed. |
| `imageRegistry` | In-memory map from analysis ID to preview URL. |
| `formatBytes`, `formatMegapixels`, `prettyType` | File metadata formatting. |
| `formatDate`, `timeAgo` | Date display helpers. |
| `clamp()` | Numeric limit helper used by visual utilities. |

**`imageStorage.js`.** This module stores original image files in IndexedDB:

```text
Database: verisight-image-storage
Object store: original-images
Key: analysisId
```

| Function | Responsibility |
| --- | --- |
| `saveOriginalImage(analysisId, file)` | Stores a browser `Blob`/`File`. |
| `getOriginalImage(analysisId)` | Retrieves a stored record and reconstructs a `File`. |
| `hasOriginalImage(analysisId)` | Checks whether a record exists. |
| `deleteOriginalImage(analysisId)` | Deletes one stored original. |
| `clearOriginalImages()` | Clears all saved originals. |

**Three image locations.** The frontend deliberately separates image data:

1. **In-memory original files** — `originalFiles` inside `AppContext`; fastest access during the current session.
2. **In-memory preview URLs** — `imageRegistry` from `imageUtils.js`; used for browser display.
3. **Persistent originals** — IndexedDB through `imageStorage.js`; used after refresh/reopen.

History records themselves are kept in `localStorage`, not IndexedDB.

### 7.11 Frontend architecture diagram

```mermaid
flowchart TD
    HTML[index.html] --> MAIN[main.jsx]
    MAIN --> APP[App.jsx]
    APP --> CTX[AppProvider / AppContext.jsx]
    APP --> LAYOUT[DashboardLayout.jsx]

    LAYOUT --> TOP[Topbar.jsx]
    LAYOUT --> SIDE[Sidebar.jsx]
    LAYOUT --> PALETTE[CommandPalette.jsx]
    LAYOUT --> TOAST[ToastHost.jsx]
    LAYOUT --> PAGE[Selected page]

    PAGE --> OVERVIEW[Overview.jsx]
    PAGE --> NEW[NewAnalysis.jsx]
    PAGE --> HISTORY[AnalysisHistory.jsx]
    PAGE --> FINDINGS[ForensicFindings.jsx]
    PAGE --> SETTINGS[Settings.jsx]

    NEW --> UPLOAD[ImageUpload.jsx]
    NEW --> API[services/api.js]
    API --> EXTERNAL[External API boundary]
    API --> ADAPTER[analysisAdapter.js]
    ADAPTER --> CTX

    NEW --> WORKSPACE[InspectionWorkspace.jsx]
    WORKSPACE --> CANVAS[ForensicCanvas.jsx]
    WORKSPACE --> FINDINGSPANEL[FindingsPanel.jsx]
    CANVAS --> BOX[BoundingBox.jsx]
    WORKSPACE --> CONTEXT[ContextPanel.jsx]

    NEW --> CLASSIFY[ClassificationPanel.jsx]
    CLASSIFY --> SCORES[ScoreDashboard / ScoreGauge]
    CLASSIFY --> FACIAL[FacialRegionPanel.jsx]
    NEW --> EXPLAIN[ExplanationPanel.jsx]

    CTX --> LOCAL[useLocalStorage / localStorage]
    CTX --> IMAGESTORE[imageStorage.js / IndexedDB]
    CTX --> IMAGEUTILS[imageUtils.js / imageRegistry]
```

## 8. Backend Modules and API Endpoints

Importing `src.inference.model_loader` loads the four required checkpoints, so a missing active model file prevents API startup. API analysis runs the blocking ML and Ollama calls on worker threads.

| Method / route | Request | Behavior |
| --- | --- | --- |
| `GET /` | — | API message and `/docs` link. |
| `GET /health` | — | API status, model/device status, identity availability, context feature state. |
| `POST /upload-check` | multipart `file` | Validates only; returns dimensions, size, and SHA-256. |
| `POST /analyze` | multipart `file` | Complete JSON report after the six normal stages; no Google context call. |
| `POST /analyze-stream` | multipart `file` | SSE stage events, then `status: complete` and the JSON report. The normal frontend route. |
| `POST /verify-context` | multipart `file`, optional `force_refresh` | Google Web Detection result; 503 when disabled, 502 on provider error. |
| `POST /analyze-region` | multipart `file`, `x`, `y`, `width`, `height`, `localization_score`, `priority`, `priority_number` | Validates values and returns an Ollama note for the selected area. |

Interactive endpoint documentation is available at `http://127.0.0.1:8000/docs` once the API is running.

## 9. AI Models and Datasets

| Asset | Implementation |
| --- | --- |
| CIFAKE | Active fine-tuned EfficientNet-B0 classifies RGB 96×96 images as `FAKE` or `REAL`. Its saved metric file records 94.04% test accuracy on the recorded CIFAKE test data; cross-dataset StyleGAN metrics are substantially lower, so results should not be generalized. |
| StyleGAN | Separate 96×96 EfficientNet-B0 signal, averaged with CIFAKE rather than replacing it. The active `group_best` checkpoint has stratified grouped test metrics. |
| CoCoGlide | Single-channel EfficientNet-B0 U-Net. Live code uses 256×256 input, sigmoid output, and a 0.30 mask threshold, then converts candidates to original-image boxes. The CSVs and JSONs are split/evaluation artifacts. |
| CelebAMask-HQ | 18-channel EfficientNet-B0 U-Net at 256×256. It measures semantic facial-part mask occupancy — not identity or manipulation probability. |
| StyleGAN face embeddings CSV | Standalone embedding export with face metadata. No serving module reads it, and the placeholder embedding matcher is unimplemented. |

## 10. Installation and Running

Prerequisites: a Python version compatible with the pinned requirements, Node.js/npm, all active model files present under `models/`, and Ollama for image descriptions and explanations. CUDA is optional; PyTorch selects it when available.

```powershell
# Repository root
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Configured default vision model
ollama pull gemma4:e2b
ollama serve
```

Start the API from the repository root so imports and model paths resolve:

```powershell
.\venv\Scripts\Activate.ps1
uvicorn api.main:app --reload
```

Start the frontend in a second terminal:

```powershell
Set-Location frontend
npm install
npm run dev
```

Open the Vite URL printed in the terminal. The supplied proxy expects FastAPI at `http://127.0.0.1:8000`. Build the frontend artifact with `npm run build` inside `frontend`.

## 11. Configuration and Notes

- Use `.env` for local settings. Never commit or share `.env`, cloud credentials, or the service-account JSON. `config.py` reads `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `DATABASE_PATH`, `MAX_UPLOAD_MB`, `ENABLE_WEB_INVESTIGATION`, `GOOGLE_APPLICATION_CREDENTIALS`, `GOOGLE_CLOUD_PROJECT`, and `WEB_INVESTIGATION_MAX_RESULTS`.
- AWS stays off until `ENABLE_AWS_FACE_DETECTION=true`. Boto3 uses its normal credential provider chain and `AWS_DEFAULT_REGION` (default `ap-south-1`). AWS calls may fail above their 5 MB JPEG-byte limit even when the standard upload is accepted.
- Google context stays off until `ENABLE_WEB_INVESTIGATION` is truthy and valid credentials are available. It never runs inside `/analyze` or `/analyze-stream`; it is an explicit whole-image action.
- The client allows up to 15 MB but the backend default is 10 MB. The backend limit wins; align them if you change the policy.
- No CORS middleware is configured. Use the supplied Vite proxy for development unless you intentionally add deployment CORS handling.
- Preserve originals and corroborate important findings. Model probabilities, masks, face boxes, celebrity matches, web matches, and Ollama prose are not conclusive forensic evidence.

## 12. Summary

The live path through the application is:

```text
Upload file
→ validate/read preview
→ stream analysis request
→ display progress
→ adapt final result
→ save report/history/original image
→ inspect boxes, scores, explanation, and context
→ reopen the same report later
```

The main separation-of-concerns boundaries are:

- `api.js` — transport and SSE parsing.
- `analysisAdapter.js` — converts returned data into a stable UI structure.
- `AppContext.jsx` — shared state and persistence.
- `InspectionWorkspace.jsx` — coordinates report inspection.
- `ForensicCanvas.jsx` — visual interaction.
- `imageStorage.js` — preserves original files independently of report history.
