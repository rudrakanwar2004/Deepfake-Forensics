// Score helpers. All scores in this prototype are MOCK values.

/**
 * Normalises three raw numbers so they are integers that add up to exactly 100
 * (largest-remainder method).
 */
export function normalizeScores({ real = 0, ai = 0, unc = 0 }) {
  const raw = [real, ai, unc].map((n) => (Number.isFinite(n) && n > 0 ? n : 0));
  const total = raw.reduce((a, b) => a + b, 0);
  if (total === 0) return { real: 0, ai: 0, unc: 100 };
  const scaled = raw.map((n) => (n / total) * 100);
  const floors = scaled.map(Math.floor);
  let remainder = 100 - floors.reduce((a, b) => a + b, 0);
  const order = scaled
    .map((n, i) => ({ i, frac: n - Math.floor(n) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; remainder > 0; k = (k + 1) % 3, remainder--) floors[order[k].i] += 1;
  return { real: floors[0], ai: floors[1], unc: floors[2] };
}

export function isValidScores(s) {
  return (
    s &&
    [s.real, s.ai, s.unc].every((n) => Number.isInteger(n) && n >= 0 && n <= 100) &&
    s.real + s.ai + s.unc === 100
  );
}

export const STATUS = {
  authentic: { key: "authentic", label: "Likely Authentic", tone: "accent" },
  review: { key: "review", label: "Needs Review", tone: "warn" },
  manipulated: { key: "manipulated", label: "Likely Manipulated", tone: "danger" },
  inconclusive: { key: "inconclusive", label: "Inconclusive", tone: "violet" },
};

export function deriveStatus({ real, ai, unc }) {
  if (ai >= 50) return STATUS.manipulated;
  if (ai >= 25) return STATUS.review;
  if (unc >= 25) return STATUS.inconclusive;
  if (real >= 55) return STATUS.authentic;
  return STATUS.review;
}

export const TONE_CLASSES = {
  accent: { text: "text-accent", bg: "bg-accent/10", border: "border-accent/30", solid: "bg-accent", hex: "var(--accent)" },
  warn: { text: "text-warn", bg: "bg-warn/10", border: "border-warn/30", solid: "bg-warn", hex: "var(--warn)" },
  danger: { text: "text-danger", bg: "bg-danger/10", border: "border-danger/30", solid: "bg-danger", hex: "var(--danger)" },
  violet: { text: "text-violet", bg: "bg-violet/10", border: "border-violet/30", solid: "bg-violet", hex: "var(--violet)" },
  mute: { text: "text-mute", bg: "bg-surface-3", border: "border-line", solid: "bg-mute", hex: "var(--mute)" },
};

export const SCORE_META = {
  real: {
    label: "Realness",
    short: "Authentic",
    tone: "accent",
    icon: "ShieldCheck",
  },
  ai: {
    label: "AI-Manipulation",
    short: "Manipulated",
    tone: "danger",
    icon: "Bot",
  },
  unc: {
    label: "Uncertainty",
    short: "Inconclusive",
    tone: "warn",
    icon: "HelpCircle",
  },
};

export function interpretScore(kind, value) {
  if (kind === "real") {
    if (value >= 75) return "Most simulated checks look consistent with an unedited photograph.";
    if (value >= 50) return "Mixed picture — several traits look natural, but some need a closer look.";
    if (value >= 30) return "Few natural-looking traits survived the simulated inspection.";
    return "Very little in the simulated inspection supports an authentic capture.";
  }
  if (kind === "ai") {
    if (value >= 60) return "Strong simulated signs of AI generation or heavy manipulation.";
    if (value >= 30) return "Moderate simulated signals of editing or synthetic content.";
    if (value >= 10) return "Weak signals only — probably within normal editing or compression noise.";
    return "Essentially no simulated indicators of synthetic content.";
  }
  if (value >= 30) return "A large share of the assessment is inconclusive — treat any verdict cautiously.";
  if (value >= 15) return "Some evidence could not be verified (e.g. metadata or source context).";
  return "The simulated checks reached a fairly confident conclusion.";
}

export function average(list) {
  if (!list.length) return 0;
  return list.reduce((a, b) => a + b, 0) / list.length;
}
