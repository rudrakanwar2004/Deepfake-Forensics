// Deterministic MOCK analysis generator for user-uploaded images.
// No real detection happens: results are derived from a hash of the file name/size/dimensions,
// so the same file always produces the same (fictional) report.
import { CATEGORIES, FINDING_TYPES, CONTEXT_STATUS, SAMPLE_BY_ID, entryFromSample } from "../data/mockAnalyses.js";
import { normalizeScores, deriveStatus } from "./scoreUtils.js";
import { clamp } from "./imageUtils.js";

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FACE_TYPES = ["eye", "hair", "skin", "lighting", "edges", "facial"];
const SCENE_TYPES = ["geometry", "lighting", "edges"];
const CGI_TYPES = ["skin", "edges", "lighting", "geometry"];

// Typical normalised locations for face-centric categories
const FACE_BOXES = {
  eye: { x: 0.33, y: 0.26, w: 0.34, h: 0.1 },
  hair: { x: 0.2, y: 0.04, w: 0.32, h: 0.24 },
  skin: { x: 0.36, y: 0.32, w: 0.28, h: 0.28 },
  lighting: { x: 0.56, y: 0.2, w: 0.24, h: 0.34 },
  edges: { x: 0.66, y: 0.56, w: 0.24, h: 0.3 },
  facial: { x: 0.4, y: 0.52, w: 0.2, h: 0.12 },
  geometry: { x: 0.03, y: 0.12, w: 0.24, h: 0.5 },
};

function pickCategory(rng, w, h) {
  const ar = w / h;
  const roll = rng();
  if (ar > 1.45) return roll < 0.55 ? "landscape" : roll < 0.75 ? "group" : roll < 0.9 ? "portrait" : "cgi";
  if (ar < 0.85) return roll < 0.5 ? "selfie" : roll < 0.85 ? "portrait" : "cgi";
  return roll < 0.3 ? "selfie" : roll < 0.55 ? "portrait" : roll < 0.7 ? "group" : roll < 0.85 ? "landscape" : "cgi";
}

function makeBox(rng, type, category, taken) {
  const faceCat = category === "selfie" || category === "portrait" || category === "group";
  let box;
  for (let attempt = 0; attempt < 12; attempt++) {
    if (faceCat) {
      const t = FACE_BOXES[type];
      const spreadX = category === "group" ? (rng() - 0.5) * 0.5 : (rng() - 0.5) * 0.08;
      const spreadY = (rng() - 0.5) * 0.08;
      const scale = category === "group" ? 0.55 : 1;
      box = { x: t.x + spreadX, y: t.y + spreadY, w: t.w * scale, h: t.h * scale };
    } else {
      const w = 0.14 + rng() * 0.18;
      const h = 0.12 + rng() * 0.18;
      box = { x: 0.05 + rng() * (0.9 - w), y: 0.08 + rng() * (0.84 - h), w, h };
    }
    box = {
      w: clamp(box.w, 0.05, 0.6),
      h: clamp(box.h, 0.05, 0.6),
      x: box.x,
      y: box.y,
    };
    box.x = clamp(box.x, 0.01, 0.99 - box.w);
    box.y = clamp(box.y, 0.01, 0.99 - box.h);
    const overlaps = taken.some((o) => {
      const ix = Math.max(0, Math.min(o.x + o.w, box.x + box.w) - Math.max(o.x, box.x));
      const iy = Math.max(0, Math.min(o.y + o.h, box.y + box.h) - Math.max(o.y, box.y));
      return ix * iy > 0.4 * Math.min(o.w * o.h, box.w * box.h);
    });
    if (!overlaps) break;
  }
  return box;
}

const SEVERITY_FOR = (confidence) => (confidence >= 80 ? "High" : confidence >= 60 ? "Medium" : "Low");

const CONTEXT_TEMPLATES = {
  consistent: [
    ["Local event coverage matches the scene described", "Northgate Courier (fictional)", "Coverage describes a scene and time of year similar to the image."],
    ["Archive entry with a matching caption", "Vantage Image Archive (fictional)", "A mock archive entry carries a caption that fits the visual content."],
  ],
  insufficient: [
    ["Similar imagery appears without a clear origin", "Harbor & Pine Gazette (fictional)", "A similar image appears in a mock article, but the source and date are unclear."],
    ["No earlier copy found in mock archive scan", "Open Lens Fact Desk (fictional)", "The mock archive scan returned no earlier publication, so provenance cannot be established."],
  ],
  mismatch: [
    ["Caption location conflicts with visible scene", "Meridian Daily Wire (fictional)", "A fictional article attaches a caption that does not agree with what is visible in the image."],
    ["Fact desk questions the image's claimed origin", "Open Lens Fact Desk (fictional)", "A fictional fact-check notes inconsistencies between the claimed origin and the image content."],
  ],
};

function buildContext(rng, category, findingCount, dateIso) {
  let key;
  const r = rng();
  if (category === "selfie") key = "na";
  else if (findingCount === 0) key = r < 0.6 ? "consistent" : "insufficient";
  else if (findingCount >= 4) key = r < 0.6 ? "mismatch" : "insufficient";
  else key = r < 0.5 ? "insufficient" : r < 0.75 ? "mismatch" : "consistent";

  const date = dateIso.slice(0, 10);
  if (key === "na") {
    return {
      status: "na",
      note: "No public figure or newsworthy claim was detected, so context checks were skipped.",
      sources: [
        { id: "c1", headline: "No news context expected for personal imagery", source: "Veritas Demo Index", date, status: "na", summary: "Everyday personal photos rarely have news coverage. Context verification is not applicable." },
      ],
    };
  }
  const tpl = CONTEXT_TEMPLATES[key];
  return {
    status: key,
    note: `${CONTEXT_STATUS[key].label}: mock sources were generated for demonstration only.`,
    sources: tpl.map(([headline, source, summary], i) => ({ id: `c${i + 1}`, headline, source, date, status: key, summary })),
  };
}

export function buildExplanation({ category, findings, scores }) {
  const cat = CATEGORIES[category].label.toLowerCase();
  const status = deriveStatus(scores);
  const n = findings.length;
  const top = [...findings].sort((a, b) => b.confidence - a.confidence).slice(0, 3);
  const summary =
    n === 0
      ? `This ${cat} produced no findings above the simulated reporting threshold, so the demo leans toward an authentic photograph. ${scores.unc}% of the assessment is still uncertain because metadata and origin cannot be verified in a prototype.`
      : `The simulated inspection classified this image as a ${cat} and flagged ${n} anomal${n === 1 ? "y" : "ies"}, giving a "${status.label}" status with ${scores.ai}% AI-manipulation. These indicators are mock values meant to demonstrate how an explainable report would look.`;
  return {
    summary,
    reasons:
      n === 0
        ? [
            "No module reported anomalies with meaningful confidence.",
            "Texture, edge and lighting statistics stayed within the simulated 'natural' range.",
            `The image fits the “${CATEGORIES[category].label}” profile.`,
          ]
        : [
            `${n} localised region${n === 1 ? "" : "s"} diverged from the simulated 'natural' range.`,
            ...top.map((x) => `${x.title} flagged with ${x.confidence}% simulated confidence.`),
          ].slice(0, 4),
    inconsistencies:
      n === 0 ? ["None above the simulated reporting threshold."] : findings.map((x) => `${x.title}: ${x.description}`),
    unverified: [
      "Original camera EXIF metadata and editing history.",
      "Earlier copies or the original publication source of the image.",
      "Real-world identity of any person — this prototype never identifies people.",
    ],
    limitations:
      "Everything shown is generated by a front-end simulation. Boxes for uploaded images are placed procedurally and do not correspond to real detected regions. The scores are not scientifically validated and are not forensic evidence.",
  };
}

/** Builds a full history entry for an uploaded file. */
export function analysisFromUpload({ id, fileName, fileType, fileSize, width, height, thumb }) {
  const seed = hashString(`${fileName}|${fileSize}|${width}x${height}`);
  const rng = mulberry32(seed);
  const category = pickCategory(rng, width, height);

  const pool = category === "landscape" ? SCENE_TYPES : category === "cgi" ? CGI_TYPES : FACE_TYPES;
  const count = Math.floor(rng() * 6); // 0–5
  const types = [...pool].sort(() => rng() - 0.5);
  const taken = [];
  const findings = Array.from({ length: Math.min(count, 5) }, (_, i) => {
    const type = types[i % types.length];
    const confidence = Math.round(46 + rng() * 47);
    const box = makeBox(rng, type, category, taken);
    taken.push(box);
    const info = FINDING_TYPES[type];
    return {
      id: `f${i + 1}`,
      type,
      title: info.title,
      severity: SEVERITY_FOR(confidence),
      confidence,
      box,
      description: info.short,
      detail: `${info.detail} (Simulated region ${i + 1} — the overlay position for uploaded images is procedural, not detected.)`,
    };
  });

  const n = findings.length;
  const ai = n === 0 ? 3 + rng() * 9 : 12 + n * 9 + rng() * 14;
  const unc = n === 0 ? 24 + rng() * 10 : 8 + rng() * 14;
  const scores = normalizeScores({ real: 100 - ai - unc, ai, unc });

  const alts = Object.keys(CATEGORIES).filter((k) => k !== category).sort(() => rng() - 0.5).slice(0, 2);
  const createdAt = new Date().toISOString();

  return {
    id,
    sampleId: null,
    source: "upload",
    fileName,
    fileType,
    fileSize,
    width,
    height,
    category,
    classificationConfidence: Math.round(78 + rng() * 19),
    alternatives: alts.map((c) => ({ category: c, p: Math.round(1 + rng() * 7) })),
    scores,
    findings,
    explanation: buildExplanation({ category, findings, scores }),
    context: buildContext(rng, category, n, createdAt),
    thumb: thumb || null,
    createdAt,
  };
}

/** Creates a fresh history entry from a bundled sample. */
export function analysisFromSample(sampleId, id) {
  const sample = SAMPLE_BY_ID[sampleId];
  return entryFromSample(sample, { id, createdAt: new Date().toISOString() });
}
