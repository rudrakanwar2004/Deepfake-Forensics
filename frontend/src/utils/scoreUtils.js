
/**
 * VeriSight - Forensic Score Utilities
 *
 * Handles:
 * - Real/Fake classifier score extraction
 * - Combined classifier score calculation
 * - Score validation
 * - Score interpretation
 * - Visual tone configuration
 * - Legacy score compatibility
 *
 * Combined Real/Fake scores are calculated from the
 * CIFAKE and StyleGAN classifier outputs.
 *
 * Important:
 * These scores represent model outputs and should not
 * be interpreted as independently calibrated probabilities.
 */

/* ---------- Individual score validation ---------- */

export function isValidScore(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  );
}

/* ---------- Binary score validation ---------- */

/**
 * Validates a Real/Fake score pair.
 *
 * Expected format:
 * {
 *   real: 70,
 *   fake: 30
 * }
 *
 * Both values must be percentages and total approximately 100.
 */
export function isValidBinaryScores(scores) {
  if (
    !scores ||
    typeof scores !== "object" ||
    Array.isArray(scores)
  ) {
    return false;
  }

  if (
    !isValidScore(scores.real) ||
    !isValidScore(scores.fake)
  ) {
    return false;
  }

  return Math.abs(scores.real + scores.fake - 100) < 0.01;
}

/* ---------- Classifier score extraction ---------- */

/**
 * Reads Real/Fake scores regardless of key casing.
 *
 * Supports:
 * { REAL: 70, FAKE: 30 }
 * { Real: 70, Fake: 30 }
 * { real: 70, fake: 30 }
 *
 * Only direct numerical percentage values are accepted.
 */
function getClassifierScore(result, key) {
  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result)
  ) {
    return null;
  }

  const matchingKey = Object.keys(result).find(
    (item) => item.toLowerCase() === key.toLowerCase()
  );

  if (!matchingKey) {
    return null;
  }

  const value = result[matchingKey];

  return isValidScore(value) ? value : null;
}

/* ---------- Combined Real/Fake calculation ---------- */

/**
 * Calculates the combined Real/Fake assessment.
 *
 * Both classifiers must provide valid Real and Fake scores.
 *
 * Calculation:
 *
 * Average Real = (CIFAKE Real + StyleGAN Real) / 2
 * Average Fake = (CIFAKE Fake + StyleGAN Fake) / 2
 *
 * The resulting pair is normalized to total 100 to account
 * for minor rounding differences in the input totals.
 *
 * Missing model results are never replaced with invented values.
 */
export function getCombinedClassifierScores(cifake, stylegan) {
  const cifakeReal = getClassifierScore(cifake, "REAL");
  const cifakeFake = getClassifierScore(cifake, "FAKE");

  const styleganReal = getClassifierScore(stylegan, "REAL");
  const styleganFake = getClassifierScore(stylegan, "FAKE");

  const allAvailable = [
    cifakeReal,
    cifakeFake,
    styleganReal,
    styleganFake,
  ].every((value) => value !== null);

  if (!allAvailable) {
    return null;
  }

  // Average the two classifier outputs.
  const averageReal = (cifakeReal + styleganReal) / 2;
  const averageFake = (cifakeFake + styleganFake) / 2;

  const combinedTotal = averageReal + averageFake;

  if (
    !Number.isFinite(combinedTotal) ||
    combinedTotal <= 0
  ) {
    return null;
  }

  // Normalize the combined scores to total 100.
  const real = Number(
    ((averageReal / combinedTotal) * 100).toFixed(2)
  );

  // Derive Fake from Real to maintain an exact total of 100.
  const fake = Number((100 - real).toFixed(2));

  const combinedScores = {
    real,
    fake,
  };

  return isValidBinaryScores(combinedScores)
    ? combinedScores
    : null;
}

/* ---------- Legacy three-score validation ---------- */

/**
 * Retained for compatibility with existing components.
 * Not used by the new Real/Fake dashboard.
 */
export function isValidScores(scores) {
  if (
    !scores ||
    typeof scores !== "object" ||
    Array.isArray(scores)
  ) {
    return false;
  }

  const values = [
    scores.real,
    scores.ai,
    scores.unc,
  ];

  if (
    !values.every(
      (value) =>
        typeof value === "number" &&
        Number.isFinite(value) &&
        Number.isInteger(value) &&
        value >= 0 &&
        value <= 100
    )
  ) {
    return false;
  }

  return scores.real + scores.ai + scores.unc === 100;
}

/* ---------- Legacy status definitions ---------- */

export const STATUS = {
  authentic: {
    key: "authentic",
    label: "Likely Authentic",
    tone: "accent",
  },

  review: {
    key: "review",
    label: "Needs Review",
    tone: "warn",
  },

  manipulated: {
    key: "manipulated",
    label: "Likely Manipulated",
    tone: "danger",
  },

  inconclusive: {
    key: "inconclusive",
    label: "Inconclusive",
    tone: "violet",
  },

  unavailable: {
    key: "unavailable",
    label: "Not Yet Calculated",
    tone: "mute",
  },
};

/**
 * Retained for compatibility with existing components.
 * Not used by the new Real/Fake dashboard.
 */
export function deriveStatus(scores) {
  if (!isValidScores(scores)) {
    return STATUS.unavailable;
  }

  const { real, ai, unc } = scores;

  if (unc >= 30) {
    return STATUS.inconclusive;
  }

  if (ai >= 60) {
    return STATUS.manipulated;
  }

  if (ai >= 30) {
    return STATUS.review;
  }

  if (real >= 60 && unc < 20) {
    return STATUS.authentic;
  }

  return STATUS.review;
}

/* ---------- Visual tone configuration ---------- */

export const TONE_CLASSES = {
  accent: {
    text: "text-accent",
    bg: "bg-accent/10",
    border: "border-accent/30",
    solid: "bg-accent",
    hex: "var(--accent)",
  },

  warn: {
    text: "text-warn",
    bg: "bg-warn/10",
    border: "border-warn/30",
    solid: "bg-warn",
    hex: "var(--warn)",
  },

  danger: {
    text: "text-danger",
    bg: "bg-danger/10",
    border: "border-danger/30",
    solid: "bg-danger",
    hex: "var(--danger)",
  },

  violet: {
    text: "text-violet",
    bg: "bg-violet/10",
    border: "border-violet/30",
    solid: "bg-violet",
    hex: "var(--violet)",
  },

  mute: {
    text: "text-mute",
    bg: "bg-surface-3",
    border: "border-line",
    solid: "bg-mute",
    hex: "var(--mute)",
  },
};

/* ---------- Legacy score metadata ---------- */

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

/* ---------- Score interpretation ---------- */

/**
 * Retained for compatibility with existing ScoreCard components.
 *
 * Interpretations describe classifier signals, not proof
 * that an image is authentic or artificially generated.
 */
export function interpretScore(kind, value) {
  if (!isValidScore(value)) {
    return "A valid score is not available for this assessment.";
  }

  switch (kind) {
    case "real":
      if (value >= 75) {
        return "The classifier reports stronger signals associated with real-image characteristics.";
      }

      if (value >= 50) {
        return "The classifier reports mixed signals. Additional forensic examination may be necessary.";
      }

      if (value >= 25) {
        return "The classifier reports limited signals associated with real-image characteristics.";
      }

      return "The classifier reports relatively few signals associated with real-image characteristics.";

    case "ai":
      if (value >= 75) {
        return "The classifier reports stronger signals associated with AI-generated or manipulated content.";
      }

      if (value >= 50) {
        return "The classifier identifies notable signals associated with synthetic or manipulated content.";
      }

      if (value >= 25) {
        return "Some signals associated with AI generation or manipulation were identified.";
      }

      return "The classifier identifies relatively few signals associated with AI generation or manipulation.";

    case "unc":
      if (value >= 75) {
        return "A substantial portion of the assessment remains inconclusive.";
      }

      if (value >= 50) {
        return "Considerable uncertainty remains in the available forensic evidence.";
      }

      if (value >= 25) {
        return "Some aspects of the forensic assessment remain uncertain.";
      }

      return "The assessment reports a relatively low uncertainty score.";

    default:
      return "No interpretation is available for this score type.";
  }
}

/* ---------- General numerical utilities ---------- */

/**
 * Calculates the average of valid numerical values.
 *
 * Returns 0 for an empty or entirely invalid list
 * for compatibility with existing callers.
 */
export function average(list) {
  if (!Array.isArray(list) || list.length === 0) {
    return 0;
  }

  const validValues = list.filter(
    (value) =>
      typeof value === "number" &&
      Number.isFinite(value)
  );

  if (validValues.length === 0) {
    return 0;
  }

  return (
    validValues.reduce((sum, value) => sum + value, 0) /
    validValues.length
  );
}
