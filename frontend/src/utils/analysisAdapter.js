
/**
 * VeriSight - Analysis Result Adapter
 *
 * Converts the FastAPI analysis response into the frontend
 * analysis format used by the dashboard, history and findings.
 *
 * Preserves classifier, localization, facial-region,
 * face-detection and external context evidence.
 *
 * Does not expose face-to-person identity matches.
 */

/* ---------- Image category normalization ---------- */

const CATEGORY_MAP = Object.freeze({
  selfie: "selfie",
  "close-up selfie": "selfie",
  "casual selfie": "selfie",

  portrait: "portrait",
  "studio portrait": "portrait",
  "professional portrait": "portrait",

  group: "group",
  "group photo": "group",
  "group photograph": "group",
  "group portrait": "group",

  landscape: "landscape",
  scenery: "landscape",
  architecture: "landscape",
  environment: "landscape",

  cgi: "cgi",
  "cgi/rendered image": "cgi",
  "cgi / rendered image": "cgi",
  "rendered image": "cgi",
  "3d render": "cgi",
});

function normalizeCategory(value) {
  if (typeof value !== "string" || !value.trim()) {
    return "unknown";
  }

  return CATEGORY_MAP[value.toLowerCase().trim()] || "unknown";
}

/* ---------- General validation helpers ---------- */

function isObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function hasObjectValues(value) {
  return isObject(value) && Object.keys(value).length > 0;
}

function getPositiveDimension(value, fallback = null) {
  if (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0
  ) {
    return value;
  }

  if (
    typeof fallback === "number" &&
    Number.isFinite(fallback) &&
    fallback > 0
  ) {
    return fallback;
  }

  return null;
}

function getPriorityNumber(value, fallback) {
  return Number.isInteger(value) && value > 0
    ? value
    : fallback;
}

function getFindingTitle(index) {
  return `Potentially manipulated region ${index}`;
}

function getValidPercentage(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  )
    ? value
    : null;
}

function getValidScore(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  )
    ? value
    : null;
}

function getValidConfidence(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  // AWS Rekognition confidence is generally 0–100.
  // Some other detectors may provide normalized 0–1 scores.
  if (value < 0 || value > 100) {
    return null;
  }

  return value;
}

function getString(value, fallback = null) {
  return typeof value === "string" && value.trim()
    ? value.trim()
    : fallback;
}

function getStringArray(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(
      (item) =>
        typeof item === "string" && item.trim()
    )
    .map((item) => item.trim());
}

function getFiniteNumber(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value)
  )
    ? value
    : null;
}

/* ---------- Localization mapping ---------- */

function adaptBoundingBox(box, width, height, index) {
  if (!isObject(box) || !width || !height) {
    return null;
  }

  const x = Number(box.x);
  const y = Number(box.y);
  const boxWidth = Number(box.width);
  const boxHeight = Number(box.height);

  if (
    ![x, y, boxWidth, boxHeight].every(Number.isFinite) ||
    x < 0 ||
    y < 0 ||
    boxWidth <= 0 ||
    boxHeight <= 0 ||
    x + boxWidth > width ||
    y + boxHeight > height
  ) {
    return null;
  }

  const priorityNumber = getPriorityNumber(
    box.priority_number,
    index + 1
  );

  const localizationScore = getValidScore(
    box.localization_score
  );

  return {
    id: `backend-f${index + 1}`,
    type: "localization",
    title: getFindingTitle(priorityNumber),

    severity: getString(box.priority),

    localizationScore,

    priorityNumber,

    // Localization score is not classifier confidence.
    confidence: null,

    box: {
      x: x / width,
      y: y / height,
      w: boxWidth / width,
      h: boxHeight / height,
    },

    description:
      localizationScore !== null
        ? `CoCoGlide assigned this region an average localization score of ${(localizationScore * 100).toFixed(2)}%.`
        : "No valid localization score was provided for this region.",

    detail:
      "This region was identified by the localization model. It is not definitive confirmation of manipulation.",
  };
}

/* ---------- Facial region mapping ---------- */

/**
 * Preserves facial segmentation classes and validates
 * detected flags and pixel percentages.
 *
 * Pixel percentages are not confidence scores.
 */

function adaptFacialRegions(regions) {
  if (!isObject(regions)) {
    return {};
  }

  const adapted = {};

  Object.entries(regions).forEach(([key, data]) => {
    if (!isObject(data)) {
      return;
    }

    const percentage = getValidPercentage(
      data.pixel_percentage
    );

    adapted[key] = {
      ...data,

      detected: data.detected === true,

      ...(percentage !== null
        ? { pixel_percentage: percentage }
        : {}),
    };
  });

  return adapted;
}

/* ---------- Face metadata mapping ---------- */

/**
 * Preserves non-identifying AWS/OpenCV face metadata.
 *
 * Supports:
 * - Confidence
 * - Bounding boxes
 * - Head pose
 * - Image quality
 * - Visual descriptions
 *
 * Does not preserve face-to-person identity matches.
 */

function adaptFacePose(pose) {
  if (!isObject(pose)) {
    return null;
  }

  const adapted = {
    Roll: getFiniteNumber(pose.Roll ?? pose.roll),
    Yaw: getFiniteNumber(pose.Yaw ?? pose.yaw),
    Pitch: getFiniteNumber(pose.Pitch ?? pose.pitch),
  };

  return Object.values(adapted).some(
    (value) => value !== null
  )
    ? adapted
    : null;
}

function adaptFaceQuality(quality) {
  if (!isObject(quality)) {
    return null;
  }

  const adapted = {
    Brightness: getFiniteNumber(
      quality.Brightness ?? quality.brightness
    ),

    Sharpness: getFiniteNumber(
      quality.Sharpness ?? quality.sharpness
    ),
  };

  return Object.values(adapted).some(
    (value) => value !== null
  )
    ? adapted
    : null;
}

function adaptFaceBoundingBox(box) {
  if (!isObject(box)) {
    return null;
  }

  const x = getFiniteNumber(box.x);
  const y = getFiniteNumber(box.y);
  const width = getFiniteNumber(box.width);
  const height = getFiniteNumber(box.height);

  if (
    x === null ||
    y === null ||
    width === null ||
    height === null ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }

  return {
    x,
    y,
    width,
    height,
  };
}

/* ---------- Individual face mapping ---------- */

function adaptDetectedFace(face, index) {
  if (!isObject(face)) {
    return null;
  }

  const normalized = isObject(face.normalized_box)
    ? face.normalized_box
    : isObject(face.normalizedBox)
      ? face.normalizedBox
      : null;

  const source = normalized || face;

  const x = Number(source.x);
  const y = Number(source.y);

  const boxWidth = Number(
    source.width ?? source.w
  );

  const boxHeight = Number(
    source.height ?? source.h
  );

  if (
    ![x, y, boxWidth, boxHeight].every(Number.isFinite) ||
    x < 0 ||
    y < 0 ||
    boxWidth <= 0 ||
    boxHeight <= 0 ||
    x + boxWidth > 1.001 ||
    y + boxHeight > 1.001
  ) {
    return null;
  }

  const awsAnalysis = isObject(face.aws_analysis)
    ? face.aws_analysis
    : isObject(face.awsAnalysis)
      ? face.awsAnalysis
      : {};

  const pixelBox = adaptFaceBoundingBox(
    face.bounding_box ||
    face.boundingBox
  );

  const pose = adaptFacePose(
    face.pose || awsAnalysis.pose
  );

  const quality = adaptFaceQuality(
    face.quality || awsAnalysis.quality
  );

  return {
    id: `detected-face-${index + 1}`,

    faceNumber:
      Number.isInteger(face.face_number) &&
      face.face_number > 0
        ? face.face_number
        : Number.isInteger(face.faceNumber) &&
          face.faceNumber > 0
          ? face.faceNumber
          : index + 1,

    box: {
      x,
      y,
      w: boxWidth,
      h: boxHeight,
    },

    normalizedBox: {
      x,
      y,
      width: boxWidth,
      height: boxHeight,
    },

    boundingBox: pixelBox,

    // Retain the original scale (0–100 or 0–1).
    // The UI formats either scale appropriately.
    confidence: getValidConfidence(face.confidence),

    pose,

    quality,

    relativePosition: getString(
      face.relative_position ||
      face.relativePosition
    ),

    visualDescription: getString(
      face.visual_description ||
      face.visualDescription
    ),
  };
}

/* ---------- Individual people mapping ---------- */

/**
 * Person records may contain additional visual descriptions
 * generated by the vision model.
 *
 * Only non-identifying fields are passed to the frontend.
 */

function adaptPersonRecord(person, index) {
  if (!isObject(person)) {
    return null;
  }

  const rawBox =
    person.normalized_box ||
    person.normalizedBox ||
    person.bounding_box ||
    person.boundingBox ||
    person.box;

  let normalizedBox = null;

  if (isObject(rawBox)) {
    const x = getFiniteNumber(rawBox.x);
    const y = getFiniteNumber(rawBox.y);
    const width = getFiniteNumber(
      rawBox.width ?? rawBox.w
    );
    const height = getFiniteNumber(
      rawBox.height ?? rawBox.h
    );

    if (
      x !== null &&
      y !== null &&
      width !== null &&
      height !== null &&
      x >= 0 &&
      y >= 0 &&
      width > 0 &&
      height > 0 &&
      x + width <= 1.001 &&
      y + height <= 1.001
    ) {
      normalizedBox = {
        x,
        y,
        width,
        height,
      };
    }
  }

  const awsAnalysis = isObject(person.aws_analysis)
    ? person.aws_analysis
    : isObject(person.awsAnalysis)
      ? person.awsAnalysis
      : {};

  const pixelBox = adaptFaceBoundingBox(
    person.bounding_box ||
    person.boundingBox
  );

  return {
    personId: getString(
      person.person_id || person.personId,
      `person-${index + 1}`
    ),

    personLabel: `Person ${index + 1}`,

    faceNumber:
      Number.isInteger(person.face_number) &&
      person.face_number > 0
        ? person.face_number
        : index + 1,

    box: normalizedBox
      ? {
          x: normalizedBox.x,
          y: normalizedBox.y,
          w: normalizedBox.width,
          h: normalizedBox.height,
        }
      : null,

    normalizedBox,

    boundingBox: pixelBox,

    relativePosition: getString(
      person.relative_position ||
      person.relativePosition
    ),

    confidence: getValidConfidence(
      person.confidence
    ),

    pose: adaptFacePose(
      person.pose || awsAnalysis.pose
    ),

    quality: adaptFaceQuality(
      person.quality || awsAnalysis.quality
    ),

    visualDescription: getString(
      person.visual_description ||
      person.visualDescription
    ),
  };
}

/* ---------- Face detection summary ---------- */

function adaptFaceDetection(identity) {
  const faceDetection = isObject(identity.face_detection)
    ? identity.face_detection
    : isObject(identity.faceDetection)
      ? identity.faceDetection
      : {};

  const rawFaces = Array.isArray(faceDetection.faces)
    ? faceDetection.faces
    : [];

  const faces = rawFaces
    .map((face, index) => adaptDetectedFace(face, index))
    .filter(Boolean);

  const rawCount =
    faceDetection.face_count ??
    faceDetection.faceCount;

  const faceCount =
    Number.isInteger(rawCount) && rawCount >= 0
      ? rawCount
      : faces.length;

  const dimensions =
    faceDetection.image_dimensions ||
    faceDetection.imageDimensions;

  return {
    status: getString(
      faceDetection.status,
      "unavailable"
    ),

    faceCount,

    faces,

    imageDimensions: isObject(dimensions)
      ? {
          width: getPositiveDimension(
            dimensions.width
          ),
          height: getPositiveDimension(
            dimensions.height
          ),
        }
      : null,

    detector: getString(faceDetection.detector),

    message: getString(faceDetection.message),

    limitations: getStringArray(
      faceDetection.limitations
    ),

    available: Array.isArray(faceDetection.faces),
  };
}

/* ---------- Public information mapping ---------- */

function adaptWikipediaInformation(wikipedia) {
  if (!isObject(wikipedia)) {
    return null;
  }

  return {
    title: getString(wikipedia.title),

    description: getString(wikipedia.description),

    extract: getString(wikipedia.extract),

    url: getString(wikipedia.url),

    thumbnail: getString(wikipedia.thumbnail),
  };
}

function adaptNewsResults(news) {
  if (!Array.isArray(news)) {
    return [];
  }

  return news
    .filter(isObject)
    .map((item, index) => ({
      id: `public-news-${index + 1}`,

      title: getString(item.title, "Untitled article"),

      source: getString(item.source),

      date: getString(item.date),

      url: getString(item.url),

      summary: getString(item.summary),
    }));
}

function adaptPublicInformation(information) {
  if (!isObject(information)) {
    return {
      status: "insufficient",
      query: null,
      identityVerified: false,
      wikipedia: null,
      news: [],
      sources: [],
      message:
        "No public information was provided by the backend.",
    };
  }

  return {
    status: getString(
      information.status,
      "unavailable"
    ),

    query: getString(information.query),

    identityVerified: false,

    wikipedia: adaptWikipediaInformation(
      information.wikipedia
    ),

    news: adaptNewsResults(information.news),

    sources: Array.isArray(information.sources)
      ? information.sources
          .filter(isObject)
          .map((source) => ({
            title: getString(source.title),
            url: getString(source.url),
            type: getString(source.type),
          }))
      : [],

    message: getString(information.message),
  };
}

/* ---------- Identity and context mapping ---------- */

function adaptIdentityContext(identity, backendContext) {
  const publicFigure = isObject(identity.public_figure)
    ? identity.public_figure
    : {};

  const information = hasObjectValues(backendContext)
    ? backendContext
    : isObject(publicFigure.information)
      ? publicFigure.information
      : {};

  const recognition = isObject(identity.identity_recognition)
    ? identity.identity_recognition
    : {};

  const summary = isObject(identity.summary)
    ? identity.summary
    : {};

  const publicInformation =
    adaptPublicInformation(information);

  const faceDetection = adaptFaceDetection(identity);

  // Adapt the individual people returned by identity_matcher.
  const rawPeople = Array.isArray(identity.people)
    ? identity.people
    : Array.isArray(faceDetection.faces)
      ? faceDetection.faces
      : [];

  const people = rawPeople
    .map((person, index) =>
      adaptPersonRecord(person, index)
    )
    .filter(Boolean);

  const nameSupplied = Boolean(
    getString(publicFigure.name) ||
    getString(information.query) ||
    summary.name_supplied === true
  );

  return {
    status: getString(
      identity.status,
      nameSupplied
        ? "context_unavailable"
        : "name_not_supplied"
    ),

    feature: getString(identity.feature),

    faceDetection,

    // Person records contain only non-identifying information.
    people,

    publicFigure: {
      name:
        getString(publicFigure.name) ||
        publicInformation.query,

      information: publicInformation,
    },

    identityRecognition: {
      performed: false,
      verified: false,
      match: null,

      message: getString(
        recognition.message,
        "VeriSight provides face detection and non-identifying visual analysis."
      ),
    },

    summary: {
      faceCount: faceDetection.faceCount,

      peopleCount: people.length,

      nameSupplied:
        typeof summary.name_supplied === "boolean"
          ? summary.name_supplied
          : nameSupplied,

      publicInformationAvailable:
        typeof summary.public_information_available === "boolean"
          ? summary.public_information_available
          : publicInformation.status === "available",

      identityVerified: false,
    },

    provider: getString(identity.provider),
  };
}

/* ---------- Explanation mapping ---------- */

function adaptExplanation(explanation) {
  const text =
    typeof explanation.text === "string"
      ? explanation.text.trim()
      : "";

  const reasons = getStringArray(explanation.reasons);

  const inconsistencies = getStringArray(
    explanation.inconsistencies
  );

  const unverified = getStringArray(
    explanation.unverified
  );

  const limitations =
    getString(explanation.limitations) ||
    "Classifier and localization outputs are model-generated findings, not scientifically calibrated probabilities or definitive confirmation of manipulation. Face detection does not establish a person's identity.";

  return {
    summary: text,

    provider: getString(explanation.provider),

    status: getString(
      explanation.status,
      text ? "available" : "unavailable"
    ),

    reasons,

    inconsistencies,

    unverified:
      unverified.length > 0
        ? unverified
        : [
            "Original image source and provenance.",
            "Public identity of people in the image.",
          ],

    limitations,
  };
}

/* ---------- Main analysis adapter ---------- */

export function adaptAnalysisResult(result, selected) {
  if (!isObject(result)) {
    throw new Error(
      "The backend returned an invalid analysis response."
    );
  }

  if (!isObject(selected)) {
    throw new Error(
      "The selected image information is unavailable."
    );
  }

  const imageDimensions = isObject(result.image_dimensions)
    ? result.image_dimensions
    : {};

  const width = getPositiveDimension(
    imageDimensions.width,
    selected.width
  );

  const height = getPositiveDimension(
    imageDimensions.height,
    selected.height
  );

  const localization = isObject(result.localization)
    ? result.localization
    : {};

  const visual = isObject(result.image_type)
    ? result.image_type
    : {};

  const classifiers = isObject(result.classifiers)
    ? result.classifiers
    : {};

  const explanation = isObject(result.explanation)
    ? result.explanation
    : {};

  const identity = isObject(result.identity)
    ? result.identity
    : {};

  const backendContext = isObject(result.context)
    ? result.context
    : {};

  /* ---------- Manipulation findings ---------- */

  const boundingBoxes = Array.isArray(
    localization.bounding_boxes
  )
    ? localization.bounding_boxes
    : [];

  const findings = boundingBoxes
    .map((box, index) =>
      adaptBoundingBox(box, width, height, index)
    )
    .filter(Boolean);

  /* ---------- Explanation ---------- */

  const adaptedExplanation =
    adaptExplanation(explanation);

  /* ---------- Identity and public context ---------- */

  const adaptedIdentity = adaptIdentityContext(
    identity,
    backendContext
  );

  const adaptedContext =
    adaptedIdentity.publicFigure.information;

  /* ---------- Facial region analysis ---------- */

  const facialRegions = adaptFacialRegions(
    result.facial_regions
  );

  /* ---------- Analysis record ---------- */

  return {
    id: `an-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 7)}`,

    source: "upload",

    analysisEngine: "backend",

    sampleId: null,

    fileName:
      getString(result.filename) ||
      getString(selected.fileName) ||
      "Unknown image",

    fileType: getString(selected.fileType),

    fileSize:
      typeof selected.fileSize === "number" &&
      Number.isFinite(selected.fileSize) &&
      selected.fileSize >= 0
        ? selected.fileSize
        : null,

    width,
    height,

    category: normalizeCategory(
      visual.image_category
    ),

    classificationConfidence: null,

    alternatives: [],

    // Combined scores are calculated by scoreUtils.js
    // from the individual CIFAKE and StyleGAN outputs.
    scores: null,

    /* ---------- Individual classifiers ---------- */

    classifiers: {
      cifake: classifiers.cifake ?? null,
      stylegan: classifiers.stylegan ?? null,
      aggregate: classifiers.aggregate ?? null,
    },

    /* ---------- Manipulation localization ---------- */

    localization: {
      manipulationDetected:
        typeof localization.manipulation_detected === "boolean"
          ? localization.manipulation_detected
          : null,

      flaggedAreaPercentage: getValidPercentage(
        localization.manipulated_percentage
      ),

      boundingBoxCount: findings.length,
    },

    findings,

    /* ---------- Facial region analysis ---------- */

    facialRegions,

    /* ---------- Face detection ---------- */

    faceDetection: adaptedIdentity.faceDetection,

    /* ---------- Individual people ---------- */

    people: adaptedIdentity.people,

    /* ---------- Identity context ---------- */

    identity: adaptedIdentity,

    /* ---------- Visual examination ---------- */

    visualExamination: {
      photoStyle: getString(visual.photo_style),

      peopleCount:
        Number.isInteger(visual.people_count) &&
        visual.people_count >= 0
          ? visual.people_count
          : null,

      mainSubject: getString(visual.main_subject),

      visualDescription: getString(
        visual.visual_description
      ),
    },

    /* ---------- AI explanation ---------- */

    explanation: adaptedExplanation,

    /* ---------- External context ---------- */

    context: {
      status: adaptedContext.status,

      query: adaptedContext.query,

      identityVerified: false,

      wikipedia: adaptedContext.wikipedia,

      news: adaptedContext.news,

      sources: adaptedContext.sources,

      note:
        adaptedContext.message ||
        (
          adaptedContext.status === "available"
            ? "Public information is supplementary whole-image context and does not verify anyone's identity."
            : "No usable public information was retrieved for this analysis."
        ),
    },

    /* ---------- Image preview and timestamp ---------- */

    thumb: getString(selected.src),

    createdAt: new Date().toISOString(),
  };
}
