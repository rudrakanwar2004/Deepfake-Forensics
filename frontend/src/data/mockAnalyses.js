// ---------------------------------------------------------------------------
//  MOCK DATA — every score, finding, context result and headline in this file
//  is fictional demonstration content. Nothing here is real forensic evidence.
// ---------------------------------------------------------------------------
import selfieImg from "../assets/samples/selfie.jpg";
import groupImg from "../assets/samples/group.jpg";
import landscapeImg from "../assets/samples/landscape.jpg";
import portraitImg from "../assets/samples/portrait.jpg";
import streetImg from "../assets/samples/street.jpg";

export const CATEGORIES = {
  selfie: { key: "selfie", label: "Close-up Selfie", icon: "ScanFace", blurb: "Single face, arm-length framing" },
  portrait: { key: "portrait", label: "Portrait", icon: "UserRound", blurb: "Posed subject, controlled lighting" },
  group: { key: "group", label: "Group Photograph", icon: "Users", blurb: "Multiple faces in one frame" },
  landscape: { key: "landscape", label: "Landscape", icon: "Mountain", blurb: "Scenery, architecture or environment" },
  cgi: { key: "cgi", label: "CGI / Rendered Image", icon: "Box", blurb: "Synthetic or 3D-rendered content" },
};

export const FINDING_TYPES = {
  eye: {
    key: "eye",
    title: "Eye Reflection Mismatch",
    icon: "Eye",
    short: "Catchlights in the eyes don't agree with each other.",
    detail:
      "In real photographs both eyes reflect the same light sources, so catchlights match in shape and position. The simulated corneal analysis found reflections that differ between the two eyes, a pattern often seen in synthetic faces.",
  },
  hair: {
    key: "hair",
    title: "Irregular Hair Boundary",
    icon: "Waves",
    short: "Hair strands blend unnaturally into the background.",
    detail:
      "The simulated matting analysis found hair strands that fade into the background with a soft, smeared edge instead of individual fine strands. Compositing and generative fill commonly produce this kind of boundary.",
  },
  geometry: {
    key: "geometry",
    title: "Distorted Background Geometry",
    icon: "Boxes",
    short: "Straight lines and shapes drift out of perspective.",
    detail:
      "Vanishing lines in this region do not converge consistently with the rest of the scene. The simulated geometry module flags warped structures that are typical of generative in-painting or stitched content.",
  },
  lighting: {
    key: "lighting",
    title: "Inconsistent Lighting",
    icon: "SunDim",
    short: "Shadows and highlights point in different directions.",
    detail:
      "Light direction estimated from highlights here disagrees with the dominant light direction elsewhere in the frame. Real scenes usually share one coherent light model; mismatches can indicate composited or synthesised elements.",
  },
  skin: {
    key: "skin",
    title: "Unnatural Skin Texture",
    icon: "Fingerprint",
    short: "Skin looks overly smooth or oddly repetitive.",
    detail:
      "The simulated texture-frequency scan found an unusually uniform high-frequency pattern with very little pore-level variation. Over-smoothed or repetitive texture is a common trace of generative models and aggressive retouching.",
  },
  edges: {
    key: "edges",
    title: "Suspicious Object Edges",
    icon: "Scan",
    short: "Fine objects show halos, blur or melted outlines.",
    detail:
      "Edge-gradient analysis found halos or melted outlines around small objects. Genuine optics usually blur edges uniformly with depth, while synthesised objects often show localised softness or sharpening halos.",
  },
  facial: {
    key: "facial",
    title: "Facial Detail Inconsistency",
    icon: "Smile",
    short: "Teeth, ears or accessories look slightly off.",
    detail:
      "Fine facial structures such as teeth, ears or jewellery were compared against learned anatomical patterns. The simulated module found details that are merged, mirrored or asymmetric in ways rarely seen in unedited photographs.",
  },
};

export const SEVERITIES = ["High", "Medium", "Low"];

export const CONTEXT_STATUS = {
  consistent: { key: "consistent", label: "Contextually Consistent", tone: "accent", icon: "CheckCircle2" },
  insufficient: { key: "insufficient", label: "Insufficient Evidence", tone: "warn", icon: "CircleHelp" },
  mismatch: { key: "mismatch", label: "Contextual Mismatch", tone: "danger", icon: "AlertTriangle" },
  na: { key: "na", label: "Not Applicable", tone: "mute", icon: "MinusCircle" },
};

export const STAGES = [
  {
    id: "classify",
    title: "Image classification",
    icon: "ScanSearch",
    checks: [
      "Reading file signature & colour profile",
      "Extracting visual feature embeddings",
      "Comparing against category prototypes",
      "Selecting best-fit image category",
    ],
  },
  {
    id: "facial",
    title: "Facial consistency inspection",
    icon: "ScanFace",
    checks: [
      "Eye alignment & gaze vectors",
      "Corneal reflections / catchlights",
      "Facial geometry & symmetry",
      "Hair & skin boundary masks",
    ],
  },
  {
    id: "lighting",
    title: "Lighting & physics analysis",
    icon: "SunDim",
    checks: [
      "Shadow direction vectors",
      "Reflection & specular coherence",
      "Perspective & vanishing points",
      "Object geometry integrity",
    ],
  },
  {
    id: "artifacts",
    title: "Visual artifact inspection",
    icon: "Layers",
    checks: [
      "Edge sharpness & halo detection",
      "Background warp analysis",
      "Texture frequency spectrum",
      "Fine-detail irregularity scan",
    ],
  },
  {
    id: "context",
    title: "Context verification",
    icon: "Newspaper",
    checks: [
      "Public-figure heuristics (mock)",
      "Caption / claim cross-check (mock)",
      "Source-archive lookup (mock)",
      "Timeline plausibility check",
    ],
  },
  {
    id: "report",
    title: "Final report generation",
    icon: "FileCheck2",
    checks: [
      "Fusing module outputs",
      "Calibrating mock scores",
      "Compiling findings & boxes",
      "Rendering forensic report",
    ],
  },
];

const f = (id, type, severity, confidence, box, description, detail, title) => ({
  id,
  type,
  title: title || FINDING_TYPES[type].title,
  severity,
  confidence,
  box,
  description: description || FINDING_TYPES[type].short,
  detail: detail || FINDING_TYPES[type].detail,
});

export const SAMPLES = [
  {
    id: "demo-selfie",
    image: selfieImg,
    fileName: "selfie_window_light.jpg",
    label: "Close-up selfie",
    tagline: "Eye reflection & hair boundary",
    fileType: "image/jpeg",
    fileSize: 108948,
    width: 1200,
    height: 800,
    category: "selfie",
    classificationConfidence: 94,
    alternatives: [
      { category: "portrait", p: 5 },
      { category: "cgi", p: 1 },
    ],
    scores: { real: 58, ai: 29, unc: 13 },
    findings: [
      f("f1", "eye", "High", 87, { x: 0.4, y: 0.29, w: 0.21, h: 0.1 }, "Catchlights differ between the left and right eye.",
        "The window-shaped catchlight in the left eye is a sharp rectangle, while the right eye shows a soft round highlight at a different angle. For a single window light source, both reflections should have the same shape and sit in the same relative position. This mismatch is one of the strongest simulated signals in this image."),
      f("f2", "hair", "Medium", 74, { x: 0.17, y: 0.36, w: 0.16, h: 0.28 }, "Strands on the left side melt into the background.",
        "Several flyaway strands on the left side of the head fade out instead of crossing the blurred background cleanly. The simulated matting mask shows a feathered halo around the hair that is wider than the camera's depth-of-field would explain."),
      f("f3", "edges", "Low", 52, { x: 0.83, y: 0.45, w: 0.17, h: 0.53 }, "Phone and hand edges are slightly smeared.",
        "The edge of the phone and the thumb nearest the lens show mild smearing. This is also consistent with motion blur and the very shallow focus of a selfie, so the simulated confidence stays low."),
      f("f4", "lighting", "Medium", 63, { x: 0.36, y: 0.38, w: 0.26, h: 0.27 }, "Cheek highlights suggest a second light direction.",
        "The window sits to the left, yet highlights on the right cheek and nose bridge are as strong as on the left. A simulated light-vector estimate disagrees by roughly 25° between the two sides of the face."),
    ],
    explanation: {
      summary:
        "This close-up selfie looks mostly natural, but two facial traits — mismatched eye reflections and a smeared hair boundary — keep the simulated assessment from being confident. The image is best treated as 'authentic with open questions' until the original file or its metadata can be reviewed.",
      reasons: [
        "Skin shows realistic pore-level variation and sensor-like noise across most of the face.",
        "Depth-of-field falloff is consistent with a phone camera at arm's length.",
        "Clothing texture and background blur follow a plausible optical model.",
      ],
      inconsistencies: [
        "Left and right eye catchlights have different shapes and positions.",
        "Hair boundary on the left side looks feathered rather than strand-by-strand.",
        "Light direction on the right cheek is weaker evidence for a single window light.",
      ],
      unverified: [
        "Original camera EXIF metadata is not available in this prototype.",
        "No earlier copies of the image could be compared.",
        "Whether the photo was beautified by a built-in phone filter is unknown.",
      ],
      limitations:
        "These results come from a front-end simulation using pre-written mock data. They are not scientifically validated and must never be used as evidence about a real photograph.",
    },
    context: {
      status: "na",
      note: "No public figure or newsworthy claim was detected for this image, so context checks were skipped.",
      sources: [
        { id: "c1", headline: "Reverse-image lookup: no earlier publication found", source: "Open Lens Fact Desk (fictional)", date: "2025-09-14", status: "na", summary: "The mock archive returned no earlier public appearances of this photo. This neither supports nor undermines authenticity." },
        { id: "c2", headline: "Personal photo — no news context expected", source: "Veritas Demo Index", date: "2025-09-14", status: "na", summary: "Everyday selfies rarely have news coverage. Context verification is not applicable here." },
      ],
    },
  },
  {
    id: "demo-group",
    image: groupImg,
    fileName: "friends_park_sunset.jpg",
    label: "Group photograph",
    tagline: "Facial-detail inconsistencies",
    fileType: "image/jpeg",
    fileSize: 160487,
    width: 1200,
    height: 800,
    category: "group",
    classificationConfidence: 97,
    alternatives: [
      { category: "portrait", p: 2 },
      { category: "selfie", p: 1 },
    ],
    scores: { real: 46, ai: 38, unc: 16 },
    findings: [
      f("f1", "facial", "High", 82, { x: 0.78, y: 0.52, w: 0.11, h: 0.09 }, "Teeth on the far-right subject look merged.",
        "Individual teeth are poorly separated and the upper row appears as a continuous bright band. The simulated dental-structure model expects visible gaps and variation in tooth height; this region lacks both.",
        "Teeth Detail Inconsistency"),
      f("f2", "facial", "Medium", 66, { x: 0.05, y: 0.47, w: 0.07, h: 0.09 }, "Earrings on the left subject don't match each other.",
        "The hoop on the visible ear and the stud on the opposite side differ in size and brightness in a way the simulated symmetry check considers unlikely, though a deliberately mismatched pair is possible.",
        "Asymmetric Accessories"),
      f("f3", "eye", "Medium", 71, { x: 0.27, y: 0.43, w: 0.14, h: 0.1 }, "Glasses reflections look pasted-in.",
        "Reflections inside the glasses repeat a nearly identical sunset gradient in both lenses and don't show the photographer or surrounding trees. Real lenses usually reflect the environment with subtle differences.",
        "Eyewear Reflection Mismatch"),
      f("f4", "edges", "Low", 48, { x: 0.61, y: 0.19, w: 0.09, h: 0.08 }, "Hat emblem lettering is slightly warped.",
        "Fine lines in the cap emblem look slightly melted. Compression and small print can explain this, so the simulated confidence is low.",
        "Distorted Hat Emblem"),
      f("f5", "hair", "Medium", 59, { x: 0.78, y: 0.27, w: 0.16, h: 0.14 }, "The hair bun blends into the tree line.",
        "Fine hairs on the bun and fringe are smoothed into the background foliage. The simulated matting mask shows no clear separation between strands and leaves."),
    ],
    explanation: {
      summary:
        "This group photograph shows several small facial-detail inconsistencies — merged teeth, mismatched accessories and unusually uniform lens reflections — that raise the simulated manipulation score. The overall scene lighting is coherent, so the assessment stays 'needs review' rather than conclusive.",
      reasons: [
        "Warm sunset lighting is consistent across all five subjects and the background.",
        "Clothing textures and overlapping arms show believable occlusion.",
        "Background bokeh is plausible for a wide-aperture lens.",
      ],
      inconsistencies: [
        "Teeth on the rightmost subject lack individual separation.",
        "Earrings on the leftmost subject are asymmetric.",
        "Both lenses of the glasses repeat the same reflection.",
        "Hair boundary on the right is smoothed into foliage.",
      ],
      unverified: [
        "Whether all five people were photographed at the same moment.",
        "Original capture device and any retouching applied before upload.",
        "Identity or role of any person — this prototype never identifies people.",
      ],
      limitations:
        "Group photographs are hard for any detector because faces are small and often retouched. These figures are mock values for demonstration and are not statistically validated.",
    },
    context: {
      status: "insufficient",
      note: "A generic caption was found in the mock archive, but nothing that confirms where or when the photo was taken.",
      sources: [
        { id: "c1", headline: "“Friends gather for sunset picnic” — community photo roundup", source: "Harbor & Pine Gazette (fictional)", date: "2025-10-02", status: "insufficient", summary: "A similar-looking group image appears in a mock roundup, but the caption names no location, and the crop differs." },
        { id: "c2", headline: "Park events calendar — autumn meet-ups", source: "Northgate Courier (fictional)", date: "2025-09-28", status: "insufficient", summary: "Lists several public gatherings in the same week. None can be matched to this photo with any confidence." },
        { id: "c3", headline: "No public figures detected in frame", source: "Veritas Demo Index", date: "2025-10-05", status: "na", summary: "No face matched any entry in the mock public-figure list. No real face recognition is performed by this prototype." },
      ],
    },
  },
  {
    id: "demo-landscape",
    image: landscapeImg,
    fileName: "alpine_cabin_storm.jpg",
    label: "Alpine landscape",
    tagline: "Perspective & background geometry",
    fileType: "image/jpeg",
    fileSize: 202353,
    width: 1200,
    height: 900,
    category: "landscape",
    classificationConfidence: 96,
    alternatives: [
      { category: "cgi", p: 3 },
      { category: "portrait", p: 1 },
    ],
    scores: { real: 52, ai: 31, unc: 17 },
    findings: [
      f("f1", "geometry", "High", 79, { x: 0.38, y: 0.37, w: 0.25, h: 0.18 }, "Distant ridgelines don't follow a single vanishing line.",
        "The central ridges slope toward two different vanishing points, and snow-line contours repeat in a pattern that looks tiled. Real mountain ranges rarely produce this kind of repeated structure."),
      f("f2", "lighting", "Medium", 68, { x: 0.18, y: 0.63, w: 0.48, h: 0.26 }, "Water reflection doesn't match the stormy sky.",
        "The lake reflects a brighter sky patch than the one directly above it, and the reflected cloud shapes don't mirror the originals. The simulated physics module expects a close mirror of the upper scene."),
      f("f3", "edges", "Medium", 61, { x: 0.72, y: 0.83, w: 0.15, h: 0.1 }, "Axe and woodpile outlines look melted.",
        "Small tools near the cabin lose their edge definition, and the stacked logs merge into one textured shape. Fine man-made objects are a known weakness of generative models.",
        "Melted Tool & Woodpile Edges"),
      f("f4", "geometry", "Low", 55, { x: 0.58, y: 0.65, w: 0.22, h: 0.2 }, "Cabin roof and porch rail meet at odd angles.",
        "Roof ridge, porch rail and chimney are slightly inconsistent in perspective. Wide-angle lens distortion could explain part of this.",
        "Perspective Mismatch on Cabin"),
    ],
    explanation: {
      summary:
        "This alpine scene has a convincing overall atmosphere, but the simulated physics checks found a mismatched lake reflection and inconsistent perspective around the cabin and ridgelines. These point toward partial synthesis or heavy compositing, though HDR processing could explain some of it.",
      reasons: [
        "Cloud structure and haze give a plausible sense of atmospheric depth.",
        "Vegetation and rock textures show natural variation in most of the frame.",
        "Colour grading is dramatic but internally consistent.",
      ],
      inconsistencies: [
        "Ridgeline vanishing lines diverge between the left and right of the valley.",
        "Lake reflection shows a different sky than the one overhead.",
        "Small tools and the woodpile have melted edges.",
        "Cabin roof and porch have inconsistent perspective.",
      ],
      unverified: [
        "GPS and capture metadata could not be checked.",
        "Whether the scene exists at the claimed location.",
        "Whether the dramatic look comes from legitimate HDR editing.",
      ],
      limitations:
        "Landscape images are often heavily edited for artistic reasons, which makes manipulation hard to tell from style. All results here are mock demonstration values.",
    },
    context: {
      status: "mismatch",
      note: "The image is circulating in mock sources with a location claim that conflicts with the visible scene.",
      sources: [
        { id: "c1", headline: "“Cabin survives flash storm in the Norra Valley” — viral photo", source: "Meridian Daily Wire (fictional)", date: "2025-08-19", status: "mismatch", summary: "The caption describes a coastal region, but the image shows high alpine terrain. The mismatch suggests the caption may be misattributed." },
        { id: "c2", headline: "Photographer says image is an AI-assisted composite", source: "Open Lens Fact Desk (fictional)", date: "2025-08-22", status: "mismatch", summary: "A fictional fact-check cites the creator describing the work as 'assisted by generative tools', conflicting with a 'straight photo' claim." },
        { id: "c3", headline: "Alpine weather bulletin — storm fronts, week 33", source: "Northgate Courier (fictional)", date: "2025-08-17", status: "insufficient", summary: "Confirms stormy weather in alpine regions that week, but cannot place it at this specific lake." },
      ],
    },
  },
  {
    id: "demo-portrait",
    image: portraitImg,
    fileName: "studio_portrait_dark.jpg",
    label: "AI-style portrait",
    tagline: "Texture & lighting anomalies",
    fileType: "image/jpeg",
    fileSize: 85063,
    width: 1200,
    height: 800,
    category: "portrait",
    classificationConfidence: 91,
    alternatives: [
      { category: "cgi", p: 7 },
      { category: "selfie", p: 2 },
    ],
    scores: { real: 14, ai: 71, unc: 15 },
    findings: [
      f("f1", "eye", "High", 91, { x: 0.39, y: 0.32, w: 0.22, h: 0.09 }, "Both eyes share an identical, too-perfect highlight.",
        "The catchlights are the same size and sit at the exact same relative position in both eyes, and the iris detail shows a radial pattern that repeats symmetrically. The simulated corneal model scores this as highly synthetic."),
      f("f2", "skin", "High", 88, { x: 0.36, y: 0.19, w: 0.17, h: 0.3 }, "Forehead and cheek look waxy and over-smooth.",
        "Pore-level texture is nearly absent and a glossy sheen covers the forehead and cheek uniformly. Generative portraits often show this plastic-like finish."),
      f("f3", "hair", "Medium", 73, { x: 0.33, y: 0.03, w: 0.31, h: 0.14 }, "Hairline fades into the dark background.",
        "The buzz-cut edge has a soft glow with no individual hairs crossing the boundary. The rim light seems painted onto the outline rather than lighting it."),
      f("f4", "skin", "Medium", 69, { x: 0.37, y: 0.5, w: 0.26, h: 0.17 }, "Beard hairs repeat in a tiled pattern.",
        "Beard texture repeats at regular intervals and strands curl in the same direction across large areas, which is rare in real facial hair.",
        "Unnatural Beard Texture"),
      f("f5", "lighting", "Medium", 64, { x: 0.58, y: 0.3, w: 0.09, h: 0.22 }, "Rim light on the ear has no matching source.",
        "A bright rim light traces the right ear, but there is no corresponding light on the left side of the head. The simulated light model finds only a single source, yet detects two."),
      f("f6", "lighting", "Low", 51, { x: 0.47, y: 0.78, w: 0.16, h: 0.14 }, "Wet-looking sheen on the neck.",
        "A glossy specular patch on the neck is brighter than the surrounding skin and lacks a plausible light reflection.",
        "Unexplained Specular Sheen"),
    ],
    explanation: {
      summary:
        "This portrait shows many converging simulated signs of AI generation — identical eye highlights, waxy skin, painted-on rim light and tiled beard texture — which push the manipulation score high. Even so, the figure is a mock value; a real investigation would need source files and independent analysis.",
      reasons: [
        "Multiple independent modules (eyes, skin, lighting) flag the same image.",
        "Texture statistics are far smoother than typical camera sensor noise.",
        "Studio lighting contains more highlights than the visible lights could create.",
      ],
      inconsistencies: [
        "Eye catchlights are mirror-identical.",
        "Skin surface is glossy and nearly pore-free.",
        "Rim light appears on one ear but not the other.",
        "Beard texture appears tiled.",
      ],
      unverified: [
        "Whether the image was produced by a generative model or heavily retouched.",
        "Original file, capture device and editing history.",
        "Who the person is — this prototype performs no facial recognition.",
      ],
      limitations:
        "Studio portraits are often retouched, which can mimic synthetic traits. These scores are mock values and not validated probabilities.",
    },
    context: {
      status: "mismatch",
      note: "A mock profile claim attached to this portrait does not agree with the mock archive.",
      sources: [
        { id: "c1", headline: "“Councillor Dana Whitfield unveils transport plan” — press photo", source: "Meridian Daily Wire (fictional)", date: "2025-07-11", status: "mismatch", summary: "A fictional article uses a headshot that the mock index could not match to its official photo set. The person named is entirely fictional." },
        { id: "c2", headline: "Press office says no new portrait was issued", source: "Harbor & Pine Gazette (fictional)", date: "2025-07-12", status: "mismatch", summary: "A fictional statement contradicts the claim that this portrait is an official release." },
        { id: "c3", headline: "Image-archive scan: no earlier copy of the portrait", source: "Vantage Image Archive (fictional)", date: "2025-07-13", status: "insufficient", summary: "No earlier or higher-resolution copy was found, so the origin of the image cannot be traced." },
      ],
    },
  },
  {
    id: "demo-street",
    image: streetImg,
    fileName: "old_town_evening.jpg",
    label: "Clean street photo",
    tagline: "No significant anomalies",
    fileType: "image/jpeg",
    fileSize: 217317,
    width: 1200,
    height: 900,
    category: "landscape",
    classificationConfidence: 89,
    alternatives: [
      { category: "cgi", p: 8 },
      { category: "portrait", p: 3 },
    ],
    scores: { real: 67, ai: 4, unc: 29 },
    findings: [],
    explanation: {
      summary:
        "No significant anomalies were found in this street scene, and the simulated checks lean toward an authentic photograph. However, a large share of the assessment stays uncertain because the prototype cannot verify metadata, origin or earlier copies.",
      reasons: [
        "Light from the evening sky and warm lamps is consistent across the street.",
        "Cobblestones, shutters and foliage show natural, non-repeating variation.",
        "Perspective lines converge cleanly toward one vanishing point.",
      ],
      inconsistencies: [
        "None above the simulated reporting threshold.",
        "Minor shop-sign and chalkboard text is small enough that it could not be assessed in detail.",
      ],
      unverified: [
        "Camera metadata, lens and capture time.",
        "Whether any subtle retouching or cloning was applied.",
        "Whether the location matches any caption that accompanies the image.",
      ],
      limitations:
        "A clean result does not prove authenticity — high-quality synthetic images can pass automated checks. These numbers are mock demonstration values.",
    },
    context: {
      status: "consistent",
      note: "Mock sources describe a matching street scene and date range. This supports the story, but does not prove the image is genuine.",
      sources: [
        { id: "c1", headline: "Old-town cafés reopen terraces for the evening season", source: "Northgate Courier (fictional)", date: "2025-06-03", status: "consistent", summary: "Describes cobbled lanes and café terraces matching the scene's mood and time of year." },
        { id: "c2", headline: "Heritage walk: shuttered facades of the old quarter", source: "Harbor & Pine Gazette (fictional)", date: "2025-05-21", status: "consistent", summary: "Mentions green-shuttered facades and a bookshop sign similar to those in the image." },
        { id: "c3", headline: "Photo credit could not be confirmed", source: "Vantage Image Archive (fictional)", date: "2025-06-04", status: "insufficient", summary: "The archive has no record of the photographer, so authorship remains unverified." },
      ],
    },
  },
];

export const SAMPLE_BY_ID = Object.fromEntries(SAMPLES.map((s) => [s.id, s]));
export const SAMPLE_IMAGES = Object.fromEntries(SAMPLES.map((s) => [s.id, s.image]));

/** Builds a persistable history entry from a sample definition. */
export function entryFromSample(sample, overrides = {}) {
  return {
    id: overrides.id || `an-${sample.id}-${Date.now().toString(36)}`,
    sampleId: sample.id,
    source: "sample",
    fileName: sample.fileName,
    fileType: sample.fileType,
    fileSize: sample.fileSize,
    width: sample.width,
    height: sample.height,
    category: sample.category,
    classificationConfidence: sample.classificationConfidence,
    alternatives: sample.alternatives,
    scores: sample.scores,
    findings: sample.findings,
    explanation: sample.explanation,
    context: sample.context,
    thumb: null,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

const HOUR = 3600 * 1000;

/** Seeded history so the dashboard looks populated on first launch. */
export function buildSeedHistory(now = Date.now()) {
  const at = (hoursAgo) => new Date(now - hoursAgo * HOUR).toISOString();
  const [selfie, group, landscape, portrait, street] = SAMPLES;
  return [
    entryFromSample(portrait, { id: "seed-1", createdAt: at(3) }),
    entryFromSample(street, { id: "seed-2", createdAt: at(20) }),
    entryFromSample(selfie, { id: "seed-3", createdAt: at(31) }),
    entryFromSample(landscape, { id: "seed-4", createdAt: at(55) }),
    entryFromSample(group, { id: "seed-5", createdAt: at(80) }),
    entryFromSample(selfie, {
      id: "seed-6",
      fileName: "profile_update_0412.png",
      fileType: "image/png",
      fileSize: 412880,
      scores: { real: 71, ai: 17, unc: 12 },
      findings: selfie.findings.slice(0, 2).map((x) => ({ ...x, severity: "Low", confidence: x.confidence - 22 })),
      createdAt: at(128),
    }),
    entryFromSample(group, {
      id: "seed-7",
      fileName: "team_offsite_group.webp",
      fileType: "image/webp",
      fileSize: 98210,
      scores: { real: 38, ai: 46, unc: 16 },
      findings: group.findings.slice(0, 3),
      createdAt: at(170),
    }),
    entryFromSample(portrait, {
      id: "seed-8",
      fileName: "press_headshot_final.webp",
      fileType: "image/webp",
      fileSize: 74320,
      scores: { real: 22, ai: 63, unc: 15 },
      findings: portrait.findings.slice(0, 4),
      createdAt: at(240),
    }),
  ];
}

export const SEED_ACTIVITY = [
  { id: "a1", type: "analysis", text: "Analysis completed: studio_portrait_dark.jpg", hoursAgo: 3 },
  { id: "a2", type: "context", text: "Mock context check flagged a mismatch for alpine_cabin_storm.jpg", hoursAgo: 17 },
  { id: "a3", type: "analysis", text: "Analysis completed: old_town_evening.jpg", hoursAgo: 20 },
  { id: "a4", type: "export", text: "Forensic report exported for selfie_window_light.jpg", hoursAgo: 30 },
  { id: "a5", type: "analysis", text: "Analysis completed: friends_park_sunset.jpg", hoursAgo: 80 },
  { id: "a6", type: "system", text: "Demo workspace initialised with seeded mock data", hoursAgo: 82 },
];

export const SEED_NOTIFICATIONS = [
  { id: "n1", title: "High manipulation score", body: "studio_portrait_dark.jpg scored 71% AI-manipulation (mock).", hoursAgo: 3, read: false },
  { id: "n2", title: "Context mismatch", body: "alpine_cabin_storm.jpg: caption location conflicts with the scene (mock).", hoursAgo: 17, read: false },
  { id: "n3", title: "Welcome to VERITAS Lab", body: "All results are simulated. Try the sample gallery in New Analysis.", hoursAgo: 82, read: true },
];
