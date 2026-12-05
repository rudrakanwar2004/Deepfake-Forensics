import base64
import json
import re
import time
import urllib.error
import urllib.request
from io import BytesIO
from PIL import Image
from config import OLLAMA_BASE_URL, OLLAMA_MODEL

# ============================================================
# 1. IMAGE ENCODING
# ============================================================
def encode_image(image: Image.Image) -> str:
    """
    Convert an image into a Base64-encoded JPEG suitable for Ollama vision models.
    """
    image_buffer = BytesIO()
    image.convert("RGB").save(
        image_buffer, format="JPEG", quality=95
    )
    return base64.b64encode(
        image_buffer.getvalue()
    ).decode("utf-8")


# ============================================================
# 2. OLLAMA API
# ============================================================
def call_ollama(
    prompt,
    encoded_image=None,
    timeout=300,
    num_predict=500,
    operation_name="Ollama request"
):
    """
    Send a request to Ollama and return its generated response.
    """
    payload = {
        "model": OLLAMA_MODEL,
        "prompt": prompt,
        "stream": False,
        "think": False,
        # Keep the model loaded between sequential analysis stages.
        "keep_alive": "10m",
        "options": {
            "temperature": 0.2,
            "num_predict": num_predict
        }
    }

    if encoded_image:
        if isinstance(encoded_image, list):
            payload["images"] = encoded_image
        else:
            payload["images"] = [encoded_image]

    request = urllib.request.Request(
        url=f"{OLLAMA_BASE_URL}/api/generate",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json"
        },
        method="POST"
    )

    started_at = time.perf_counter()

    try:
        with urllib.request.urlopen(
            request, timeout=timeout
        ) as response:
            result = json.loads(
                response.read().decode("utf-8")
            )

        answer = result.get("response", "").strip()
        if not answer:
            raise RuntimeError(
                "Ollama returned an empty response. "
                f"Model: {result.get('model', OLLAMA_MODEL)}, "
                f"Done: {result.get('done')}, "
                f"Reason: {result.get('done_reason')}, "
                f"Response keys: {list(result.keys())}"
            )

        if result.get("done_reason") == "length":
            print(
                "Warning: Ollama reached the generation limit. "
                "The response may be incomplete."
            )

        elapsed = time.perf_counter() - started_at
        print(
            f"[Ollama] {operation_name} completed in {elapsed:.2f}s "
            f"(generated tokens: {result.get('eval_count', 'unknown')})."
        )
        return answer

    except TimeoutError as exc:
        elapsed = time.perf_counter() - started_at
        raise TimeoutError(
            f"{operation_name} timed out after {elapsed:.2f}s "
            f"(configured socket timeout: {timeout}s). "
            "Ollama may still be loading the model or generating the response."
        ) from exc

    except urllib.error.HTTPError as exc:
        details = exc.read().decode(
            "utf-8", errors="replace"
        )
        raise RuntimeError(
            f"Ollama HTTP error {exc.code}: {details}"
        ) from exc

    except urllib.error.URLError as exc:
        raise RuntimeError(
            "Cannot connect to Ollama. "
            "Make sure Ollama is running."
        ) from exc


# ============================================================
# 3. JSON EXTRACTION
# ============================================================
def extract_json(response: str) -> dict:
    """
    Extract a JSON object from the model response.
    Handles Markdown code fences and surrounding text.
    """
    cleaned = response.strip()
    cleaned = re.sub(
        r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE
    )
    cleaned = re.sub(
        r"\s*```$", "", cleaned
    )

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end < start:
        raise ValueError(
            f"No valid JSON object found in response: {response}"
        )

    return json.loads(cleaned[start:end + 1])


# ============================================================
# 4. CLASSIFIER SCORE UTILITIES
# ============================================================
def get_score(result: dict, key: str):
    """
    Extract a numeric REAL or FAKE score regardless of key casing.
    """
    if not isinstance(result, dict):
        return None

    matching_key = next(
        (
            item for item in result
            if item.lower() == key.lower()
        ),
        None
    )
    if matching_key is None:
        return None

    try:
        value = float(result[matching_key])
    except (TypeError, ValueError):
        return None

    if not 0 <= value <= 100:
        return None

    return value


def get_classifier_results(scores: dict) -> dict:
    """
    Extract CIFAKE and StyleGAN outputs from the supplied classifier result structure.
    Supported structure:
    {
      "cifake": { "REAL": 80, "FAKE": 20 },
      "stylegan": { "Real": 70, "Fake": 30 }
    }
    """
    if not isinstance(scores, dict):
        return {}

    # Support results wrapped inside a classifiers object.
    classifiers = scores.get("classifiers", scores)
    if not isinstance(classifiers, dict):
        return {}

    cifake = classifiers.get("cifake")
    if cifake is None:
        cifake = classifiers.get("CIFAKE")

    stylegan = classifiers.get("stylegan")
    if stylegan is None:
        stylegan = classifiers.get("StyleGAN")

    return {
        "cifake": cifake,
        "stylegan": stylegan
    }


def calculate_combined_scores(scores: dict) -> dict:
    """
    Calculate the combined Real/Fake assessment using CIFAKE and StyleGAN classifier scores.
    Both classifiers must provide valid REAL and FAKE scores.

    Average REAL = (CIFAKE REAL + StyleGAN REAL) / 2
    Average FAKE = (CIFAKE FAKE + StyleGAN FAKE) / 2

    The averaged scores are normalized to 100 to account for small rounding differences
    in the source outputs.

    Classification rule:
    - REAL > FAKE -> REAL
    - FAKE > REAL -> FAKE
    - REAL == FAKE -> BALANCED

    Strength describes the difference between the scores; it does not change the
    dominant classification.
    """
    classifiers = get_classifier_results(scores)
    cifake = classifiers.get("cifake")
    stylegan = classifiers.get("stylegan")

    cifake_real = get_score(cifake, "REAL")
    cifake_fake = get_score(cifake, "FAKE")
    stylegan_real = get_score(stylegan, "REAL")
    stylegan_fake = get_score(stylegan, "FAKE")

    # Ensure both classifiers provide valid scores.
    classifier_scores = [
        cifake_real,
        cifake_fake,
        stylegan_real,
        stylegan_fake
    ]
    if any(value is None for value in classifier_scores):
        return {
            "available": False,
            "reason": (
                "Both CIFAKE and StyleGAN must provide "
                "valid REAL and FAKE scores."
            )
        }

    # Calculate the average scores from both classifiers.
    average_real = (
        cifake_real + stylegan_real
    ) / 2
    average_fake = (
        cifake_fake + stylegan_fake
    ) / 2

    # Normalize the combined scores to a total of 100.
    total = average_real + average_fake
    if total <= 0:
        return {
            "available": False,
            "reason": "The combined classifier scores are invalid."
        }

    real = (average_real / total) * 100
    fake = (average_fake / total) * 100

    # Round for consistent reporting.
    real = round(real, 2)
    fake = round(fake, 2)
    difference = round(abs(real - fake), 2)

    # Determine the dominant result.
    # Only an exact tie is considered balanced.
    if real == fake:
        dominant_result = "BALANCED"
        strength = "evenly balanced"
    elif real > fake:
        dominant_result = "REAL"
        if difference >= 20:
            strength = "strong"
        elif difference >= 8:
            strength = "moderate"
        else:
            strength = "slight"
    else:
        dominant_result = "FAKE"
        if difference >= 20:
            strength = "strong"
        elif difference >= 8:
            strength = "moderate"
        else:
            strength = "slight"

    return {
        "available": True,
        "cifake": {
            "real": cifake_real,
            "fake": cifake_fake
        },
        "stylegan": {
            "real": stylegan_real,
            "fake": stylegan_fake
        },
        "average": {
            "real": real,
            "fake": fake
        },
        "dominant_result": dominant_result,
        "strength": strength,
        "difference": difference
    }


# ============================================================
# 5. GEMMA VISUAL EXAMINATION
# ============================================================
def examine_image(image: Image.Image) -> dict:
    """
    Examine the original uploaded image using the Ollama vision model.
    This stage describes visible content. It does not independently determine authenticity.
    """
    prompt = """
You are an experienced digital image examination assistant.
Carefully examine the supplied original image.
Your task is to describe what is visibly present. Do not decide whether the image is real,
fake, AI-generated, or manipulated.

Return ONLY one valid JSON object with these exact fields:
{
  "image_category": "Portrait",
  "photo_style": "Studio photograph",
  "people_count": 1,
  "main_subject": "Short description of the main subject",
  "visual_description": "Detailed description of visible image content"
}

RULES:
1. IMAGE CATEGORY: Identify the main category, such as Portrait, Selfie, Group Photo,
   Landscape, Animal, Object, Food, Architecture, CGI, Digital Artwork, or another suitable category.
2. PHOTO STYLE: Describe the visible style, such as Studio Photograph, Outdoor Photograph,
   Casual Selfie, Professional Photograph, Screenshot, or Digital Artwork.
3. PEOPLE COUNT: Count the people visibly present. Return an integer.
4. MAIN SUBJECT: Briefly describe the primary visible subject.
5. VISUAL DESCRIPTION: Describe relevant visible details, including clothing, accessories,
   objects, background, lighting, and composition.
6. ACCURACY: Only describe details that are actually visible. Do not invent objects, people,
   identities, or events. Do not assume the image is authentic or manipulated.
   Write descriptions naturally and clearly.

Return valid JSON only. Do not use Markdown code fences.
"""
    encoded_image = encode_image(image)
    response = call_ollama(
        prompt,
        encoded_image=encoded_image,
        timeout=180,
        num_predict=500,
        operation_name="Initial visual examination"
    )
    findings = extract_json(response)

    required_fields = [
        "image_category",
        "photo_style",
        "people_count",
        "main_subject",
        "visual_description"
    ]
    for field in required_fields:
        if field not in findings:
            raise ValueError(
                f"Missing required visual examination field: {field}"
            )

    try:
        findings["people_count"] = int(
            findings["people_count"]
        )
    except (ValueError, TypeError):
        raise ValueError(
            "The vision model returned an invalid people_count."
        )

    return findings


# ============================================================
# 6. SELECTED REGION EXAMINATION
# ============================================================
def examine_selected_region(
    image: Image.Image,
    region: dict,
    localization_score: float,
    priority: str,
    priority_number: int
) -> str:
    """
    Examine a selected CoCoGlide bounding box.
    The original image provides context, while the crop provides a closer view of the selected region.
    CoCoGlide remains the source of numerical localization evidence.
    """
    original_width, original_height = image.size
    x = int(region["x"])
    y = int(region["y"])
    width = int(region["width"])
    height = int(region["height"])

    if (
        x < 0 or y < 0 or width <= 0 or height <= 0
        or x + width > original_width
        or y + height > original_height
    ):
        raise ValueError(
            "Invalid selected region coordinates."
        )

    padding_x = int(width * 0.15)
    padding_y = int(height * 0.15)
    crop_left = max(0, x - padding_x)
    crop_top = max(0, y - padding_y)
    crop_right = min(
        original_width, x + width + padding_x
    )
    crop_bottom = min(
        original_height, y + height + padding_y
    )
    cropped_region = image.crop((
        crop_left,
        crop_top,
        crop_right,
        crop_bottom
    ))

    original_encoded = encode_image(image)
    region_encoded = encode_image(cropped_region)

    prompt = f"""
You are a senior digital media forensics analyst writing a clear, human-readable note on a flagged image region.

Examine the two supplied images:
- IMAGE 1: The complete image for overall context.
- IMAGE 2: A zoomed-in crop of Region #{priority_number} ({priority} priority, localization score: {localization_score:.4f}, at x={x}, y={y}, width={width}, height={height}).

Write a natural, cohesive 2 to 4 sentence explanation as if you are briefing a colleague:
- Describe what is visibly happening in this specific area and how it sits within the broader scene.
- Note any subtle visual quirks (like edges, lighting, or textures) if they exist, or simply state plainly if the area looks visually consistent to the naked eye.
- Contextualize the {localization_score:.4f} ({priority} priority) score as an automated detection signal warranting closer review rather than definitive proof of tampering.

Keep the tone objective, grounded, and conversational. Avoid robotic boilerplate, bullet points, or headers. Do not invent artifacts or claim the whole image is fake.
"""

    return call_ollama(
        prompt,
        encoded_image=[
            original_encoded,
            region_encoded
        ],
        timeout=180,
        num_predict=250,
        operation_name="Selected-region examination"
    )


# ============================================================
# 7. INDIVIDUAL VISUAL DESCRIPTIONS
# ============================================================
def _get_people_records(identity: dict) -> list:
    """Read face records from the supported identity response shapes."""
    if not isinstance(identity, dict):
        return []

    people = identity.get("people")
    if isinstance(people, list):
        return people

    face_detection = identity.get("face_detection", {})
    if isinstance(face_detection, dict):
        people = face_detection.get("people")
        if isinstance(people, list):
            return people
        faces = face_detection.get("faces")
        if isinstance(faces, list):
            return faces

    return []


def _safe_identity_context(identity: dict) -> dict:
    """
    Keep face-detection metadata and verified celebrity recognition results
    for the explanation prompt while stripping internal IDs and provider names.
    """
    people = _get_people_records(identity)
    safe_people = []
    allowed_fields = (
        "person_id",
        "person_label",
        "face_number",
        "bounding_box",
        "normalized_box",
        "center",
        "relative_position",
        "confidence",
        "aws_analysis",
        "celebrity",
    )

    for person in people[:20]:
        if not isinstance(person, dict):
            continue
        safe_record = {
            key: person[key]
            for key in allowed_fields
            if key in person
        }

        # Keep only descriptive face-analysis attributes.
        aws_analysis = safe_record.get("aws_analysis")
        if isinstance(aws_analysis, dict):
            safe_record["aws_analysis"] = {
                key: aws_analysis[key]
                for key in ("pose", "quality", "landmarks")
                if key in aws_analysis
            }

        # Keep clean celebrity recognition fields without internal catalogue IDs.
        celebrity = safe_record.get("celebrity")
        if isinstance(celebrity, dict):
            safe_record["celebrity"] = {
                key: celebrity[key]
                for key in ("name", "match_confidence", "known_gender", "urls")
                if key in celebrity
            }

        safe_people.append(safe_record)

    summary = identity.get("summary", {}) if isinstance(identity, dict) else {}
    return {
        "status": identity.get("status"),
        "face_count": identity.get("face_count") or summary.get("face_count", len(safe_people)),
        "celebrity_count": identity.get("celebrity_count") or summary.get("celebrity_count", 0),
        "people": safe_people,
    }


def _safe_web_context(context: dict) -> dict:
    """
    Keep whole-image web investigation evidence.
    These results must not be described as face-specific identity matches.
    """
    if not isinstance(context, dict):
        return {}

    result = {}
    allowed_lists = (
        "full_matching_images",
        "partial_matching_images",
        "matching_pages",
        "visually_similar_images",
        "web_entities",
        "best_guess_labels",
    )
    for key in allowed_lists:
        value = context.get(key)
        if isinstance(value, list):
            result[key] = value[:8]

    summary = context.get("summary")
    if isinstance(summary, dict):
        result["summary"] = summary

    if context.get("status") is not None:
        result["status"] = context.get("status")

    if context.get("evidence_note") is not None:
        result["evidence_note"] = context.get("evidence_note")

    return result


def examine_individual_people(
    image: Image.Image,
    identity: dict,
    max_people: int = 8
) -> dict:
    """
    Generate non-identifying descriptions for detected people.
    Describes visible clothing, hairstyle, accessories, pose and image position.
    It does not identify people.
    """
    people = _get_people_records(identity)
    if not people:
        return {
            "status": "no_people",
            "people": [],
            "message": "No individual face records were supplied."
        }

    image_width, image_height = image.size
    crop_images = []
    crop_metadata = []

    for person in people[:max_people]:
        if not isinstance(person, dict):
            continue
        box = person.get("bounding_box")
        if not isinstance(box, dict):
            continue

        try:
            x = int(box["x"])
            y = int(box["y"])
            width = int(box["width"])
            height = int(box["height"])
        except (KeyError, TypeError, ValueError):
            continue

        if width <= 0 or height <= 0:
            continue

        pad_x = int(width * 0.65)
        pad_y = int(height * 0.85)
        left = max(0, x - pad_x)
        top = max(0, y - pad_y)
        right = min(image_width, x + width + pad_x)
        bottom = min(image_height, y + height + pad_y)

        if right <= left or bottom <= top:
            continue

        crop = image.crop((left, top, right, bottom))
        crop_images.append(encode_image(crop))
        crop_metadata.append({
            "person_id": person.get("person_id"),
            "person_label": person.get("person_label"),
            "relative_position": person.get("relative_position"),
        })

    if not crop_images:
        return {
            "status": "unavailable",
            "people": [],
            "message": "Valid face crops could not be prepared."
        }

    prompt = f"""
You are describing visible people in an image for a digital image forensics report.
The supplied images are individual crops in this exact order:
{json.dumps(crop_metadata, ensure_ascii=False)}

For each crop, describe only visible, non-identifying characteristics: clothing, clothing colours,
hairstyle, accessories, visible pose, and distinguishing visible details.
Do not guess names, identities, occupations, relationships, age, ethnicity, or other personal traits.
Do not infer a person's identity from facial appearance.

Return ONLY valid JSON in this exact structure:
{{
  "people": [
    {{
      "person_id": "person_1",
      "person_label": "Person 1",
      "visual_description": "A concise description of visible clothing and appearance."
    }}
  ]
}}

Rules:
• Return one record per supplied crop, in the same order.
• Preserve the supplied person_id and person_label exactly.
• If a detail is not visible, omit it rather than guessing.
• Do not identify anyone by name.
• Do not claim the crops prove whether the image is real or fake.
• Return JSON only, without Markdown fences.
"""

    try:
        response = call_ollama(
            prompt,
            encoded_image=crop_images,
            timeout=180,
            num_predict=500,
            operation_name="Individual-person visual examination"
        )
        parsed = extract_json(response)
        descriptions = parsed.get("people", [])
        if not isinstance(descriptions, list):
            raise ValueError("Invalid people description structure.")

        return {
            "status": "success",
            "people": descriptions[:len(crop_images)],
            "message": "Individual visual descriptions generated."
        }
    except Exception as exc:
        return {
            "status": "error",
            "people": [],
            "message": f"Individual visual descriptions unavailable: {exc}"
        }


# ============================================================
# 8. COMBINED FORENSIC EXPLANATION
# ============================================================
def generate_explanation(
    visual_findings,
    scores,
    boxes=None,
    identity=None,
    context=None,
    facial_regions=None,
    robustness=None,
    image=None
):
    """
    Generate one structured forensic report.
    The trained CIFAKE and StyleGAN classifiers provide the primary REAL/FAKE assessment.
    Visual descriptions, face-detection attributes, celebrity recognition results, localization,
    facial-region findings and whole-image web context are supporting evidence only.

    image is optional for backward compatibility.
    Pass the original PIL image to enable individual person clothing descriptions.
    """
    assessment = calculate_combined_scores(scores)

    # Generate individual non-identifying descriptions when the
    # original image is supplied. Existing callers remain compatible.
    individual_visual_analysis = {
        "status": "not_requested",
        "people": [],
        "message": "Original image was not supplied to generate person crops."
    }
    if isinstance(image, Image.Image) and isinstance(identity, dict):
        individual_visual_analysis = examine_individual_people(
            image=image,
            identity=identity
        )

    # Filter identity information to keep face-detection metadata
    # and structured celebrity recognition matches without internal IDs.
    safe_identity = _safe_identity_context(identity or {})
    safe_context = _safe_web_context(context or {})

    findings = {
        "visual_examination": visual_findings,
        "individual_visual_analysis": individual_visual_analysis,
        "classifier_results": {
            "cifake": assessment.get("cifake"),
            "stylegan": assessment.get("stylegan")
        },
        "combined_assessment": assessment,
        "localization_results": boxes,
        "facial_region_analysis": facial_regions,
        "face_detection_context": safe_identity,
        "whole_image_web_context": safe_context,
        "robustness_test_results": robustness
    }

    if not assessment.get("available"):
        classifier_instruction = """
The combined REAL/FAKE assessment is unavailable because the required CIFAKE and StyleGAN scores were not supplied.
Do not invent a combined percentage or prediction. Explain that the classifier assessment could not be calculated.
You may describe the visible image and other supplied evidence, but do not assign a REAL or FAKE verdict.
"""
    else:
        real = assessment["average"]["real"]
        fake = assessment["average"]["fake"]
        dominant = assessment["dominant_result"]
        strength = assessment["strength"]
        difference = assessment["difference"]

        if dominant == "FAKE":
            direction = "AI-generated or digitally manipulated"
            dominant_label = "FAKE"
        elif dominant == "REAL":
            direction = "authentic photographic"
            dominant_label = "REAL"
        else:
            direction = "neither category clearly dominates"
            dominant_label = "BALANCED"

        if strength == "strong":
            strength_text = "strongly"
        elif strength == "moderate":
            strength_text = "moderately"
        elif strength == "slight":
            strength_text = "slightly"
        else:
            strength_text = "evenly"

        if dominant == "BALANCED":
            classifier_instruction = f"""
The combined assessment is BALANCED.
Average REAL score: {real:.2f}%
Average FAKE score: {fake:.2f}%
Difference: {difference:.2f} percentage points.
Do not force a REAL or FAKE conclusion. State that the classifier results are closely balanced and explain the available supporting evidence without overstating it.
"""
        else:
            classifier_instruction = f"""
The combined assessment favours {dominant_label} imagery.
Average REAL score: {real:.2f}%
Average FAKE score: {fake:.2f}%
Difference: {difference:.2f} percentage points.
Evidence strength: {strength_text}.
The results {strength_text} favour {direction} image characteristics.
Lead the report with this finding. Do not change, recalculate, or invent any scores.
Do not claim absolute proof of authenticity or manipulation.
"""

    prompt = f"""
You are a senior digital media forensics analyst writing the final examination summary for VeriSight.
Your goal is to translate the structured technical findings below into a clear, objective, human-readable forensic narrative—written the way an experienced investigator briefs a client or colleague.

============================================================
CORE ANALYTICAL DIRECTION
============================================================
{classifier_instruction}
- Ground every statement strictly in the provided data. Never invent scores, visual artifacts, identities, or probabilities.
- Treat the combined classifier assessment as the primary indicator, and frame visual observations, face metadata, localization regions, web context, and robustness tests as supporting context.
- Never claim absolute proof of authenticity or manipulation; use measured, professional language ("appears consistent with", "points toward", "warrants closer inspection").

============================================================
WRITING STYLE & STRUCTURE
============================================================
Write smoothly in natural, authoritative prose without robotic template labels (do NOT write "Opening:", "Context:", or "Conclusion:" as literal prefixes). Organize the narrative logically:

1. **Assessment Summary**: Open directly with a clear, well-crafted paragraph summarizing the primary forensic finding (whether the indicators lean toward authentic photography, synthetic/manipulated content, or remain closely balanced, referencing the exact combined scores naturally).
2. **Visual & Subject Overview**: Smoothly describe the scene—its composition, setting, lighting, and overall visual presentation.
   - If individual people were analyzed (`individual_visual_analysis`), integrate clean, concise bullet points describing each person's position in the frame, clothing, hairstyle, and visible accessories.
   - If `face_detection_context` contains a verified celebrity match (where `celebrity` is not null), naturally note the matched public figure's name and match confidence as an automated recognition signal (clarifying that identity recognition does not establish authenticity). Never guess names for unmatched individuals.
3. **Supporting Technical & Contextual Findings** (include only sections where data is present; skip empty ones seamlessly):
   - **Flagged Regions & Facial Analysis**: If localization boxes or facial-region metrics exist, explain which areas were flagged for closer review and note that localized signals highlight anomalies to inspect rather than standalone proof of tampering.
   - **Web & Circulation Context**: If `whole_image_web_context` has matches or web entities, summarize whether similar images or related webpages appear online, framing them strictly as contextual leads rather than proof of origin or identity.
   - **Stability Under Transformation**: If `robustness_test_results` are present, briefly note how consistent the detection signals remained when the image underwent standard transformations.
4. **Final Takeaway**: End with one concise, grounded closing paragraph synthesizing the primary classifier assessment with the supporting visual and contextual evidence.

============================================================
STRICT GUARDRAILS
============================================================
- Never mention internal model names (e.g., CIFAKE, StyleGAN, CoCoGlide, Gemma), API providers, JSON keys, or prompt rules. Refer to them naturally as "detection models", "localization analysis", "facial recognition", or "web search context".
- Do not associate whole-image web results with a specific individual's identity.
- Do not include conversational filler, greetings, or follow-up offers.

============================================================
INPUT FINDINGS
============================================================
{json.dumps(findings, ensure_ascii=False, default=str, separators=(",", ":"))}

Return ONLY the finished forensic report.
"""

    return call_ollama(
        prompt,
        encoded_image=None,
        timeout=180,
        num_predict=700,
        operation_name="Final forensic report generation"
    )







# import base64
# import json
# import re
# import urllib.error
# import urllib.request
# from io import BytesIO

# from PIL import Image

# from config import OLLAMA_BASE_URL, OLLAMA_MODEL


# # ============================================================
# # 1. IMAGE ENCODING
# # ============================================================

# def encode_image(image: Image.Image) -> str:
#     """
#     Convert an image into a Base64-encoded JPEG
#     suitable for Ollama vision models.
#     """

#     image_buffer = BytesIO()

#     image.convert("RGB").save(
#         image_buffer,
#         format="JPEG",
#         quality=95
#     )

#     return base64.b64encode(
#         image_buffer.getvalue()
#     ).decode("utf-8")


# # ============================================================
# # 2. OLLAMA API
# # ============================================================

# def call_ollama(
#     prompt,
#     encoded_image=None,
#     timeout=300,
#     num_predict=500
# ):
#     """
#     Send a request to Ollama and return its generated response.
#     """

#     payload = {
#         "model": OLLAMA_MODEL,
#         "prompt": prompt,
#         "stream": False,
#         "think": False,
#         "options": {
#             "temperature": 0.2,
#             "num_predict": num_predict
#         }
#     }

#     if encoded_image:
#         if isinstance(encoded_image, list):
#             payload["images"] = encoded_image
#         else:
#             payload["images"] = [encoded_image]

#     request = urllib.request.Request(
#         url=f"{OLLAMA_BASE_URL}/api/generate",
#         data=json.dumps(payload).encode("utf-8"),
#         headers={
#             "Content-Type": "application/json"
#         },
#         method="POST"
#     )

#     try:
#         with urllib.request.urlopen(
#             request,
#             timeout=timeout
#         ) as response:

#             result = json.loads(
#                 response.read().decode("utf-8")
#             )

#         answer = result.get("response", "").strip()

#         if not answer:
#             raise RuntimeError(
#                 "Ollama returned an empty response. "
#                 f"Model: {result.get('model', OLLAMA_MODEL)}, "
#                 f"Done: {result.get('done')}, "
#                 f"Reason: {result.get('done_reason')}, "
#                 f"Response keys: {list(result.keys())}"
#             )

#         if result.get("done_reason") == "length":
#             print(
#                 "Warning: Ollama reached the generation limit. "
#                 "The response may be incomplete."
#             )

#         return answer

#     except urllib.error.HTTPError as exc:

#         details = exc.read().decode(
#             "utf-8",
#             errors="replace"
#         )

#         raise RuntimeError(
#             f"Ollama HTTP error {exc.code}: {details}"
#         ) from exc

#     except urllib.error.URLError as exc:

#         raise RuntimeError(
#             "Cannot connect to Ollama. "
#             "Make sure Ollama is running."
#         ) from exc


# # ============================================================
# # 3. JSON EXTRACTION
# # ============================================================

# def extract_json(response: str) -> dict:
#     """
#     Extract a JSON object from the model response.
#     Handles Markdown code fences and surrounding text.
#     """

#     cleaned = response.strip()

#     cleaned = re.sub(
#         r"^```(?:json)?\s*",
#         "",
#         cleaned,
#         flags=re.IGNORECASE
#     )

#     cleaned = re.sub(
#         r"\s*```$",
#         "",
#         cleaned
#     )

#     start = cleaned.find("{")
#     end = cleaned.rfind("}")

#     if start == -1 or end == -1 or end < start:
#         raise ValueError(
#             f"No valid JSON object found in response: {response}"
#         )

#     return json.loads(cleaned[start:end + 1])


# # ============================================================
# # 4. CLASSIFIER SCORE UTILITIES
# # ============================================================

# def get_score(result: dict, key: str):
#     """
#     Extract a numeric REAL or FAKE score regardless of key casing.
#     """

#     if not isinstance(result, dict):
#         return None

#     matching_key = next(
#         (
#             item for item in result
#             if item.lower() == key.lower()
#         ),
#         None
#     )

#     if matching_key is None:
#         return None

#     try:
#         value = float(result[matching_key])
#     except (TypeError, ValueError):
#         return None

#     if not 0 <= value <= 100:
#         return None

#     return value


# def get_classifier_results(scores: dict) -> dict:
#     """
#     Extract CIFAKE and StyleGAN outputs from the supplied
#     classifier result structure.

#     Supported structure:

#     {
#         "cifake": {
#             "REAL": 80,
#             "FAKE": 20
#         },
#         "stylegan": {
#             "Real": 70,
#             "Fake": 30
#         }
#     }
#     """

#     if not isinstance(scores, dict):
#         return {}

#     # Support results wrapped inside a classifiers object.
#     classifiers = scores.get("classifiers", scores)

#     if not isinstance(classifiers, dict):
#         return {}

#     cifake = classifiers.get("cifake")

#     if cifake is None:
#         cifake = classifiers.get("CIFAKE")

#     stylegan = classifiers.get("stylegan")

#     if stylegan is None:
#         stylegan = classifiers.get("StyleGAN")

#     return {
#         "cifake": cifake,
#         "stylegan": stylegan
#     }


# def calculate_combined_scores(scores: dict) -> dict:
#     """
#     Calculate the combined Real/Fake assessment using CIFAKE
#     and StyleGAN classifier scores.

#     Both classifiers must provide valid REAL and FAKE scores.

#     Average REAL = (CIFAKE REAL + StyleGAN REAL) / 2
#     Average FAKE = (CIFAKE FAKE + StyleGAN FAKE) / 2

#     The averaged scores are normalized to 100 to account for
#     small rounding differences in the source outputs.

#     Classification rule:
#     - REAL > FAKE  -> REAL
#     - FAKE > REAL  -> FAKE
#     - REAL == FAKE -> BALANCED

#     Strength describes the difference between the scores;
#     it does not change the dominant classification.
#     """

#     classifiers = get_classifier_results(scores)

#     cifake = classifiers.get("cifake")
#     stylegan = classifiers.get("stylegan")

#     cifake_real = get_score(cifake, "REAL")
#     cifake_fake = get_score(cifake, "FAKE")

#     stylegan_real = get_score(stylegan, "REAL")
#     stylegan_fake = get_score(stylegan, "FAKE")

#     # Ensure both classifiers provide valid scores.
#     classifier_scores = [
#         cifake_real,
#         cifake_fake,
#         stylegan_real,
#         stylegan_fake
#     ]

#     if any(value is None for value in classifier_scores):
#         return {
#             "available": False,
#             "reason": (
#                 "Both CIFAKE and StyleGAN must provide "
#                 "valid REAL and FAKE scores."
#             )
#         }

#     # Calculate the average scores from both classifiers.
#     average_real = (
#         cifake_real + stylegan_real
#     ) / 2

#     average_fake = (
#         cifake_fake + stylegan_fake
#     ) / 2

#     # Normalize the combined scores to a total of 100.
#     total = average_real + average_fake

#     if total <= 0:
#         return {
#             "available": False,
#             "reason": "The combined classifier scores are invalid."
#         }

#     real = (average_real / total) * 100
#     fake = (average_fake / total) * 100

#     # Round for consistent reporting.
#     real = round(real, 2)
#     fake = round(fake, 2)

#     difference = round(abs(real - fake), 2)

#     # Determine the dominant result.
#     # Only an exact tie is considered balanced.
#     if real == fake:
#         dominant_result = "BALANCED"
#         strength = "evenly balanced"

#     elif real > fake:
#         dominant_result = "REAL"

#         if difference >= 20:
#             strength = "strong"
#         elif difference >= 8:
#             strength = "moderate"
#         else:
#             strength = "slight"

#     else:
#         dominant_result = "FAKE"

#         if difference >= 20:
#             strength = "strong"
#         elif difference >= 8:
#             strength = "moderate"
#         else:
#             strength = "slight"

#     return {
#         "available": True,

#         "cifake": {
#             "real": cifake_real,
#             "fake": cifake_fake
#         },

#         "stylegan": {
#             "real": stylegan_real,
#             "fake": stylegan_fake
#         },

#         "average": {
#             "real": real,
#             "fake": fake
#         },

#         "dominant_result": dominant_result,
#         "strength": strength,
#         "difference": difference
#     }


# # ============================================================
# # 5. GEMMA VISUAL EXAMINATION
# # ============================================================

# def examine_image(image: Image.Image) -> dict:
#     """
#     Examine the original uploaded image using the Ollama
#     vision model.

#     This stage describes visible content. It does not
#     independently determine authenticity.
#     """

#     prompt = """
# You are an experienced digital image examination assistant.

# Carefully examine the supplied original image.

# Your task is to describe what is visibly present.
# Do not decide whether the image is real, fake, AI-generated,
# or manipulated.

# Return ONLY one valid JSON object with these exact fields:

# {
#     "image_category": "Portrait",
#     "photo_style": "Studio photograph",
#     "people_count": 1,
#     "main_subject": "Short description of the main subject",
#     "visual_description": "Detailed description of visible image content"
# }

# RULES:

# 1. IMAGE CATEGORY:
# Identify the main category, such as Portrait, Selfie,
# Group Photo, Landscape, Animal, Object, Food,
# Architecture, CGI, Digital Artwork, or another suitable category.

# 2. PHOTO STYLE:
# Describe the visible style, such as Studio Photograph,
# Outdoor Photograph, Casual Selfie, Professional Photograph,
# Screenshot, or Digital Artwork.

# 3. PEOPLE COUNT:
# Count the people visibly present.
# Return an integer.

# 4. MAIN SUBJECT:
# Briefly describe the primary visible subject.

# 5. VISUAL DESCRIPTION:

# Describe relevant visible details, including clothing,
# accessories, objects, background, lighting, and composition.

# 6. ACCURACY:
# Only describe details that are actually visible.
# Do not invent objects, people, identities, or events.
# Do not assume the image is authentic or manipulated.
# Write descriptions naturally and clearly.
# Return valid JSON only.
# Do not use Markdown code fences.
# """

#     encoded_image = encode_image(image)

#     response = call_ollama(
#         prompt,
#         encoded_image=encoded_image,
#         timeout=180,
#         num_predict=500
#     )

#     findings = extract_json(response)

#     required_fields = [
#         "image_category",
#         "photo_style",
#         "people_count",
#         "main_subject",
#         "visual_description"
#     ]

#     for field in required_fields:
#         if field not in findings:
#             raise ValueError(
#                 f"Missing required visual examination field: {field}"
#             )

#     try:
#         findings["people_count"] = int(
#             findings["people_count"]
#         )
#     except (ValueError, TypeError):
#         raise ValueError(
#             "The vision model returned an invalid people_count."
#         )

#     return findings


# # ============================================================
# # 6. SELECTED REGION EXAMINATION
# # ============================================================

# def examine_selected_region(
#     image: Image.Image,
#     region: dict,
#     localization_score: float,
#     priority: str,
#     priority_number: int
# ) -> str:
#     """
#     Examine a selected CoCoGlide bounding box.

#     The original image provides context, while the crop
#     provides a closer view of the selected region.

#     CoCoGlide remains the source of numerical localization evidence.
#     """

#     original_width, original_height = image.size

#     x = int(region["x"])
#     y = int(region["y"])
#     width = int(region["width"])
#     height = int(region["height"])

#     if (
#         x < 0 or y < 0 or
#         width <= 0 or height <= 0 or
#         x + width > original_width or
#         y + height > original_height
#     ):
#         raise ValueError(
#             "Invalid selected region coordinates."
#         )

#     padding_x = int(width * 0.15)
#     padding_y = int(height * 0.15)

#     crop_left = max(0, x - padding_x)
#     crop_top = max(0, y - padding_y)
#     crop_right = min(
#         original_width,
#         x + width + padding_x
#     )
#     crop_bottom = min(
#         original_height,
#         y + height + padding_y
#     )

#     cropped_region = image.crop((
#         crop_left,
#         crop_top,
#         crop_right,
#         crop_bottom
#     ))

#     original_encoded = encode_image(image)
#     region_encoded = encode_image(cropped_region)

#     prompt = f"""
# You are an experienced visual image examination assistant.

# Examine the two supplied images.

# IMAGE 1:
# The complete original image.

# IMAGE 2:
# An enlarged crop showing the selected region from IMAGE 1.

# SELECTED REGION INFORMATION:
# Region number: {priority_number}
# Localization priority: {priority}
# Average CoCoGlide localization score: {localization_score:.4f}
# Bounding box coordinates: x={x}, y={y},
# width={width}, height={height} pixels.

# YOUR TASK:

# 1. Examine the selected region closely.
# 2. Use the complete image to understand its surrounding context.
# 3. Describe visible characteristics that deserve attention.
# 4. Explain the relevance of the supplied localization score.
# 5. Explain how the region contributes to the image examination.
# 6. Separate visual observations from model findings.

# IMPORTANT:

# • Do not invent visual inconsistencies.
# • Do not claim manipulation is confirmed merely because
#   the region was flagged.
# • Do not change the supplied localization score or priority.
# • If no clear visual irregularity is visible, say so naturally.
# • Do not claim that this region proves the entire image is fake.
# • Do not invent the cause of suspected manipulation.

# OUTPUT:

# Write one natural, concise explanation of approximately
# 2-4 sentences.

# Avoid robotic phrases, repetitive disclaimers, headings,
# and bullet points.
# """

#     return call_ollama(
#         prompt,
#         encoded_image=[
#             original_encoded,
#             region_encoded
#         ],
#         timeout=180,
#         num_predict=250
#     )


# # ============================================================
# # 7. INDIVIDUAL VISUAL DESCRIPTIONS
# # ============================================================

# def _get_people_records(identity: dict) -> list:
#     """Read face records from the supported identity response shapes."""

#     if not isinstance(identity, dict):
#         return []

#     people = identity.get("people")

#     if isinstance(people, list):
#         return people

#     face_detection = identity.get("face_detection", {})

#     if isinstance(face_detection, dict):
#         people = face_detection.get("people")

#         if isinstance(people, list):
#             return people

#         faces = face_detection.get("faces")

#         if isinstance(faces, list):
#             return faces

#     return []


# def _safe_identity_context(identity: dict) -> dict:
#     """
#     Keep face-detection metadata and verified celebrity recognition
#     results for the explanation prompt while stripping internal IDs
#     and provider names.
#     """

#     people = _get_people_records(identity)

#     safe_people = []

#     allowed_fields = (
#         "person_id",
#         "person_label",
#         "face_number",
#         "bounding_box",
#         "normalized_box",
#         "center",
#         "relative_position",
#         "confidence",
#         "aws_analysis",
#         "celebrity",
#     )

#     for person in people[:20]:
#         if not isinstance(person, dict):
#             continue

#         safe_record = {
#             key: person[key]
#             for key in allowed_fields
#             if key in person
#         }

#         # Keep only descriptive face-analysis attributes.
#         aws_analysis = safe_record.get("aws_analysis")

#         if isinstance(aws_analysis, dict):
#             safe_record["aws_analysis"] = {
#                 key: aws_analysis[key]
#                 for key in ("pose", "quality", "landmarks")
#                 if key in aws_analysis
#             }

#         # Keep clean celebrity recognition fields without internal catalogue IDs.
#         celebrity = safe_record.get("celebrity")

#         if isinstance(celebrity, dict):
#             safe_record["celebrity"] = {
#                 key: celebrity[key]
#                 for key in ("name", "match_confidence", "known_gender", "urls")
#                 if key in celebrity
#             }

#         safe_people.append(safe_record)

#     summary = identity.get("summary", {}) if isinstance(identity, dict) else {}

#     return {
#         "status": identity.get("status"),
#         "face_count": identity.get("face_count")
#         or summary.get("face_count", len(safe_people)),
#         "celebrity_count": identity.get("celebrity_count")
#         or summary.get("celebrity_count", 0),
#         "people": safe_people,
#     }


# def _safe_web_context(context: dict) -> dict:
#     """
#     Keep whole-image web investigation evidence. These results must
#     not be described as face-specific identity matches.
#     """

#     if not isinstance(context, dict):
#         return {}

#     result = {}

#     allowed_lists = (
#         "full_matching_images",
#         "partial_matching_images",
#         "matching_pages",
#         "visually_similar_images",
#         "web_entities",
#         "best_guess_labels",
#     )

#     for key in allowed_lists:
#         value = context.get(key)

#         if isinstance(value, list):
#             result[key] = value[:8]

#     summary = context.get("summary")

#     if isinstance(summary, dict):
#         result["summary"] = summary

#     if context.get("status") is not None:
#         result["status"] = context.get("status")

#     if context.get("evidence_note") is not None:
#         result["evidence_note"] = context.get("evidence_note")

#     return result


# def examine_individual_people(
#     image: Image.Image,
#     identity: dict,
#     max_people: int = 8
# ) -> dict:
#     """
#     Generate non-identifying descriptions for detected people.

#     Describes visible clothing, hairstyle, accessories, pose and
#     image position. It does not identify people.
#     """

#     people = _get_people_records(identity)

#     if not people:
#         return {
#             "status": "no_people",
#             "people": [],
#             "message": "No individual face records were supplied."
#         }

#     image_width, image_height = image.size

#     crop_images = []
#     crop_metadata = []

#     for person in people[:max_people]:
#         if not isinstance(person, dict):
#             continue

#         box = person.get("bounding_box")

#         if not isinstance(box, dict):
#             continue

#         try:
#             x = int(box["x"])
#             y = int(box["y"])
#             width = int(box["width"])
#             height = int(box["height"])
#         except (KeyError, TypeError, ValueError):
#             continue

#         if width <= 0 or height <= 0:
#             continue

#         pad_x = int(width * 0.65)
#         pad_y = int(height * 0.85)

#         left = max(0, x - pad_x)
#         top = max(0, y - pad_y)
#         right = min(image_width, x + width + pad_x)
#         bottom = min(image_height, y + height + pad_y)

#         if right <= left or bottom <= top:
#             continue

#         crop = image.crop((left, top, right, bottom))

#         crop_images.append(encode_image(crop))
#         crop_metadata.append({
#             "person_id": person.get("person_id"),
#             "person_label": person.get("person_label"),
#             "relative_position": person.get("relative_position"),
#         })

#     if not crop_images:
#         return {
#             "status": "unavailable",
#             "people": [],
#             "message": "Valid face crops could not be prepared."
#         }

#     prompt = f"""
# You are describing visible people in an image for a digital image
# forensics report.

# The supplied images are individual crops in this exact order:

# {json.dumps(crop_metadata, ensure_ascii=False)}

# For each crop, describe only visible, non-identifying characteristics:
# clothing, clothing colours, hairstyle, accessories, visible pose,
# and distinguishing visible details. Do not guess names, identities,
# occupations, relationships, age, ethnicity, or other personal traits.
# Do not infer a person's identity from facial appearance.

# Return ONLY valid JSON in this exact structure:

# {{
#     "people": [
#         {{
#             "person_id": "person_1",
#             "person_label": "Person 1",
#             "visual_description": "A concise description of visible clothing and appearance."
#         }}
#     ]
# }}

# Rules:

# • Return one record per supplied crop, in the same order.
# • Preserve the supplied person_id and person_label exactly.
# • If a detail is not visible, omit it rather than guessing.
# • Do not identify anyone by name.
# • Do not claim the crops prove whether the image is real or fake.
# • Return JSON only, without Markdown fences.
# """

#     try:
#         response = call_ollama(
#             prompt,
#             encoded_image=crop_images,
#             timeout=180,
#             num_predict=500
#         )

#         parsed = extract_json(response)

#         descriptions = parsed.get("people", [])

#         if not isinstance(descriptions, list):
#             raise ValueError("Invalid people description structure.")

#         return {
#             "status": "success",
#             "people": descriptions[:len(crop_images)],
#             "message": "Individual visual descriptions generated."
#         }

#     except Exception as exc:
#         return {
#             "status": "error",
#             "people": [],
#             "message": f"Individual visual descriptions unavailable: {exc}"
#         }


# # ============================================================
# # 8. COMBINED FORENSIC EXPLANATION
# # ============================================================

# def generate_explanation(
#     visual_findings,
#     scores,
#     boxes=None,
#     identity=None,
#     context=None,
#     facial_regions=None,
#     robustness=None,
#     image=None
# ):
#     """
#     Generate one structured forensic report.

#     The trained CIFAKE and StyleGAN classifiers provide the primary
#     REAL/FAKE assessment. Visual descriptions, face-detection
#     attributes, celebrity recognition results, localization,
#     facial-region findings and whole-image web context are
#     supporting evidence only.

#     image is optional for backward compatibility. Pass the original
#     PIL image to enable individual person clothing descriptions.
#     """

#     assessment = calculate_combined_scores(scores)

#     # Generate individual non-identifying descriptions when the
#     # original image is supplied. Existing callers remain compatible.
#     individual_visual_analysis = {
#         "status": "not_requested",
#         "people": [],
#         "message": "Original image was not supplied to generate person crops."
#     }

#     if isinstance(image, Image.Image) and isinstance(identity, dict):
#         individual_visual_analysis = examine_individual_people(
#             image=image,
#             identity=identity
#         )

#     # Filter identity information to keep face-detection metadata
#     # and structured celebrity recognition matches without internal IDs.
#     safe_identity = _safe_identity_context(identity or {})
#     safe_context = _safe_web_context(context or {})

#     findings = {
#         "visual_examination": visual_findings,
#         "individual_visual_analysis": individual_visual_analysis,
#         "classifier_results": {
#             "cifake": assessment.get("cifake"),
#             "stylegan": assessment.get("stylegan")
#         },
#         "combined_assessment": assessment,
#         "localization_results": boxes,
#         "facial_region_analysis": facial_regions,
#         "face_detection_context": safe_identity,
#         "whole_image_web_context": safe_context,
#         "robustness_test_results": robustness
#     }

#     if not assessment.get("available"):
#         classifier_instruction = """
# The combined REAL/FAKE assessment is unavailable because the
# required CIFAKE and StyleGAN scores were not supplied.

# Do not invent a combined percentage or prediction. Explain that
# the classifier assessment could not be calculated. You may describe
# the visible image and other supplied evidence, but do not assign a
# REAL or FAKE verdict.
# """
#     else:
#         real = assessment["average"]["real"]
#         fake = assessment["average"]["fake"]
#         dominant = assessment["dominant_result"]
#         strength = assessment["strength"]
#         difference = assessment["difference"]

#         if dominant == "FAKE":
#             direction = "AI-generated or digitally manipulated"
#             dominant_label = "FAKE"
#         elif dominant == "REAL":
#             direction = "authentic photographic"
#             dominant_label = "REAL"
#         else:
#             direction = "neither category clearly dominates"
#             dominant_label = "BALANCED"

#         if strength == "strong":
#             strength_text = "strongly"
#         elif strength == "moderate":
#             strength_text = "moderately"
#         elif strength == "slight":
#             strength_text = "slightly"
#         else:
#             strength_text = "evenly"

#         if dominant == "BALANCED":
#             classifier_instruction = f"""
# The combined assessment is BALANCED.

# Average REAL score: {real:.2f}%
# Average FAKE score: {fake:.2f}%
# Difference: {difference:.2f} percentage points.

# Do not force a REAL or FAKE conclusion. State that the classifier
# results are closely balanced and explain the available supporting
# evidence without overstating it.
# """
#         else:
#             classifier_instruction = f"""
# The combined assessment favours {dominant_label} imagery.

# Average REAL score: {real:.2f}%
# Average FAKE score: {fake:.2f}%
# Difference: {difference:.2f} percentage points.
# Evidence strength: {strength_text}.

# The results {strength_text} favour {direction} image characteristics.
# Lead the report with this finding. Do not change, recalculate,
# or invent any scores. Do not claim absolute proof of authenticity
# or manipulation.
# """

#     prompt = f"""
# You are writing the final forensic examination report for VeriSight.

# Your report must be grounded in the supplied structured evidence.

# The trained CIFAKE and StyleGAN results are the primary source for
# the REAL/FAKE direction. The visual examination, face attributes,
# celebrity recognition matches, localization, facial-region analysis
# and web context are supporting evidence and must never override the
# supplied classifier assessment.

# ============================================================
# 1. PRIMARY FORENSIC ASSESSMENT
# ============================================================

# {classifier_instruction}

# Do not invent scores, probabilities, model findings or certainty.
# Do not call a classifier score a verified probability of authenticity.

# ============================================================
# 2. IMAGE DESCRIPTION
# ============================================================

# Use the supplied visual examination to describe the actual image:
# its category, composition, subjects, setting, objects, lighting
# and visible details.

# ============================================================
# 3. INDIVIDUAL PEOPLE
# ============================================================

# If individual_visual_analysis contains person descriptions:

# • Describe each person separately.
# • Use the supplied Person label and relative position where available.
# • If face_detection_context includes a celebrity match for a person
#   (where celebrity is not null), you may state their matched name
#   and match confidence.
# • Describe visible clothing, colours, hairstyle and accessories.
# • Do not invent details that are not visible.
# • For any person without a supplied celebrity match, do not guess
#   or infer their name or identity.
# • Do not imply that a web result independently verifies a person's identity.

# If no individual descriptions are available, use the overall
# visual description instead. Do not invent person-by-person details.

# ============================================================
# 4. FACE DETECTION AND CELEBRITY RECOGNITION
# ============================================================

# Use face_detection_context for face-analysis details such as the
# number of detected faces, bounding boxes, detection confidence,
# pose, image quality, landmarks, and any supplied celebrity matches.

# If celebrity matches are present in face_detection_context, note
# the matched public figure names and match confidence as automated
# recognition findings. Note that celebrity recognition does not
# determine whether an image is real or AI-generated.

# ============================================================
# 5. GOOGLE WEB CONTEXT
# ============================================================

# The supplied whole_image_web_context contains results from
# whole-image web investigation.

# You may mention:

# • Full or partial matching images.
# • Visually similar images.
# • Matching webpages.
# • Web entities and best-guess labels.

# Always describe these as "similar images", "potentially related
# webpages", or "possible contextual matches". A matching webpage
# does not prove the image's origin, date, authenticity, or the
# identity of anyone pictured.

# Do not claim that Google Web Detection matched an individual face.
# Do not associate a webpage or web entity with a particular person
# in the image unless the supplied evidence explicitly establishes
# that relationship independently.

# ============================================================
# 6. LOCALIZATION AND FACIAL-REGION EVIDENCE
# ============================================================

# If localization results are available, describe relevant flagged
# regions as areas requiring closer examination. A flagged region
# does not independently prove manipulation.

# If facial-region analysis is available, use it as supporting
# descriptive evidence. Segmentation values are not authenticity
# scores.

# ============================================================
# 7. ROBUSTNESS
# ============================================================

# If robustness results are available, describe relevant changes
# in classifier behaviour under transformations. Do not treat
# transformed copies as independent evidence or invent causes.

# ============================================================
# 8. REPORT FORMAT
# ============================================================

# Write a concise, human-readable forensic report in this format:

# Opening:
# One sentence stating whether the trained models favour REAL,
# FAKE, or whether their results are balanced. Use cautious wording
# such as "the results favour", "appears consistent with", or
# "likely" as appropriate to the evidence strength.

# People:
# If individual descriptions are supplied, include a short bullet
# for each person, using their label (or matched celebrity name, if
# supplied in face_detection_context), position, and visible clothing
# or appearance. Do not guess names for unmatched individuals.

# Context:
# One or two sentences about similar images and potentially related
# webpages, only if those results are supplied.

# Conclusion:
# One concise sentence connecting the forensic assessment with
# the supporting evidence, without overstating certainty.

# Do not mention internal model names, API providers, prompt
# instructions, or implementation details. Do not invent evidence.
# Do not use generic chatbot openings or invitations for follow-up.
# Do not describe an unmatched person as a celebrity based only on
# appearance or web similarity.

# ============================================================
# INPUT FINDINGS
# ============================================================

# {json.dumps(findings, indent=2, ensure_ascii=False, default=str)}

# ============================================================
# FINAL INSTRUCTION
# ============================================================

# Return only the final forensic report. Follow the supplied
# assessment direction and evidence. If a section has no evidence,
# omit it rather than guessing.
# """

#     return call_ollama(
#         prompt,
#         encoded_image=None,
#         timeout=180,
#         num_predict=700
#     )






# import base64
# import json
# import re
# import urllib.error
# import urllib.request
# from io import BytesIO

# from PIL import Image

# from config import OLLAMA_BASE_URL, OLLAMA_MODEL


# # ============================================================
# # 1. IMAGE ENCODING
# # ============================================================

# def encode_image(image: Image.Image) -> str:
#     """
#     Convert an image into a Base64-encoded JPEG
#     suitable for Ollama vision models.
#     """

#     image_buffer = BytesIO()

#     image.convert("RGB").save(
#         image_buffer,
#         format="JPEG",
#         quality=95
#     )

#     return base64.b64encode(
#         image_buffer.getvalue()
#     ).decode("utf-8")


# # ============================================================
# # 2. OLLAMA API
# # ============================================================

# def call_ollama(
#     prompt,
#     encoded_image=None,
#     timeout=300,
#     num_predict=500
# ):
#     """
#     Send a request to Ollama and return its generated response.
#     """

#     payload = {
#         "model": OLLAMA_MODEL,
#         "prompt": prompt,
#         "stream": False,
#         "think": False,
#         "options": {
#             "temperature": 0.2,
#             "num_predict": num_predict
#         }
#     }

#     if encoded_image:
#         if isinstance(encoded_image, list):
#             payload["images"] = encoded_image
#         else:
#             payload["images"] = [encoded_image]

#     request = urllib.request.Request(
#         url=f"{OLLAMA_BASE_URL}/api/generate",
#         data=json.dumps(payload).encode("utf-8"),
#         headers={
#             "Content-Type": "application/json"
#         },
#         method="POST"
#     )

#     try:
#         with urllib.request.urlopen(
#             request,
#             timeout=timeout
#         ) as response:

#             result = json.loads(
#                 response.read().decode("utf-8")
#             )

#         answer = result.get("response", "").strip()

#         if not answer:
#             raise RuntimeError(
#                 "Ollama returned an empty response. "
#                 f"Model: {result.get('model', OLLAMA_MODEL)}, "
#                 f"Done: {result.get('done')}, "
#                 f"Reason: {result.get('done_reason')}, "
#                 f"Response keys: {list(result.keys())}"
#             )

#         if result.get("done_reason") == "length":
#             print(
#                 "Warning: Ollama reached the generation limit. "
#                 "The response may be incomplete."
#             )

#         return answer

#     except urllib.error.HTTPError as exc:

#         details = exc.read().decode(
#             "utf-8",
#             errors="replace"
#         )

#         raise RuntimeError(
#             f"Ollama HTTP error {exc.code}: {details}"
#         ) from exc

#     except urllib.error.URLError as exc:

#         raise RuntimeError(
#             "Cannot connect to Ollama. "
#             "Make sure Ollama is running."
#         ) from exc


# # ============================================================
# # 3. JSON EXTRACTION
# # ============================================================

# def extract_json(response: str) -> dict:
#     """
#     Extract a JSON object from the model response.
#     Handles Markdown code fences and surrounding text.
#     """

#     cleaned = response.strip()

#     cleaned = re.sub(
#         r"^```(?:json)?\s*",
#         "",
#         cleaned,
#         flags=re.IGNORECASE
#     )

#     cleaned = re.sub(
#         r"\s*```$",
#         "",
#         cleaned
#     )

#     start = cleaned.find("{")
#     end = cleaned.rfind("}")

#     if start == -1 or end == -1 or end < start:
#         raise ValueError(
#             f"No valid JSON object found in response: {response}"
#         )

#     return json.loads(cleaned[start:end + 1])


# # ============================================================
# # 4. CLASSIFIER SCORE UTILITIES
# # ============================================================

# def get_score(result: dict, key: str):
#     """
#     Extract a numeric REAL or FAKE score regardless of key casing.
#     """

#     if not isinstance(result, dict):
#         return None

#     matching_key = next(
#         (
#             item for item in result
#             if item.lower() == key.lower()
#         ),
#         None
#     )

#     if matching_key is None:
#         return None

#     try:
#         value = float(result[matching_key])
#     except (TypeError, ValueError):
#         return None

#     if not 0 <= value <= 100:
#         return None

#     return value


# def get_classifier_results(scores: dict) -> dict:
#     """
#     Extract CIFAKE and StyleGAN outputs from the supplied
#     classifier result structure.

#     Supported structure:

#     {
#         "cifake": {
#             "REAL": 80,
#             "FAKE": 20
#         },
#         "stylegan": {
#             "Real": 70,
#             "Fake": 30
#         }
#     }
#     """

#     if not isinstance(scores, dict):
#         return {}

#     # Support results wrapped inside a classifiers object.
#     classifiers = scores.get("classifiers", scores)

#     if not isinstance(classifiers, dict):
#         return {}

#     cifake = classifiers.get("cifake")

#     if cifake is None:
#         cifake = classifiers.get("CIFAKE")

#     stylegan = classifiers.get("stylegan")

#     if stylegan is None:
#         stylegan = classifiers.get("StyleGAN")

#     return {
#         "cifake": cifake,
#         "stylegan": stylegan
#     }


# def calculate_combined_scores(scores: dict) -> dict:
#     """
#     Calculate the combined Real/Fake assessment using CIFAKE
#     and StyleGAN classifier scores.

#     Both classifiers must provide valid REAL and FAKE scores.

#     Average REAL = (CIFAKE REAL + StyleGAN REAL) / 2
#     Average FAKE = (CIFAKE FAKE + StyleGAN FAKE) / 2

#     The averaged scores are normalized to 100 to account for
#     small rounding differences in the source outputs.

#     Classification rule:
#     - REAL > FAKE  -> REAL
#     - FAKE > REAL  -> FAKE
#     - REAL == FAKE -> BALANCED

#     Strength describes the difference between the scores;
#     it does not change the dominant classification.
#     """

#     classifiers = get_classifier_results(scores)

#     cifake = classifiers.get("cifake")
#     stylegan = classifiers.get("stylegan")

#     cifake_real = get_score(cifake, "REAL")
#     cifake_fake = get_score(cifake, "FAKE")

#     stylegan_real = get_score(stylegan, "REAL")
#     stylegan_fake = get_score(stylegan, "FAKE")

#     # Ensure both classifiers provide valid scores.
#     classifier_scores = [
#         cifake_real,
#         cifake_fake,
#         stylegan_real,
#         stylegan_fake
#     ]

#     if any(value is None for value in classifier_scores):
#         return {
#             "available": False,
#             "reason": (
#                 "Both CIFAKE and StyleGAN must provide "
#                 "valid REAL and FAKE scores."
#             )
#         }

#     # Calculate the average scores from both classifiers.
#     average_real = (
#         cifake_real + stylegan_real
#     ) / 2

#     average_fake = (
#         cifake_fake + stylegan_fake
#     ) / 2

#     # Normalize the combined scores to a total of 100.
#     total = average_real + average_fake

#     if total <= 0:
#         return {
#             "available": False,
#             "reason": "The combined classifier scores are invalid."
#         }

#     real = (average_real / total) * 100
#     fake = (average_fake / total) * 100

#     # Round for consistent reporting.
#     real = round(real, 2)
#     fake = round(fake, 2)

#     difference = round(abs(real - fake), 2)

#     # Determine the dominant result.
#     # Only an exact tie is considered balanced.
#     if real == fake:
#         dominant_result = "BALANCED"
#         strength = "evenly balanced"

#     elif real > fake:
#         dominant_result = "REAL"

#         if difference >= 20:
#             strength = "strong"
#         elif difference >= 8:
#             strength = "moderate"
#         else:
#             strength = "slight"

#     else:
#         dominant_result = "FAKE"

#         if difference >= 20:
#             strength = "strong"
#         elif difference >= 8:
#             strength = "moderate"
#         else:
#             strength = "slight"

#     return {
#         "available": True,

#         "cifake": {
#             "real": cifake_real,
#             "fake": cifake_fake
#         },

#         "stylegan": {
#             "real": stylegan_real,
#             "fake": stylegan_fake
#         },

#         "average": {
#             "real": real,
#             "fake": fake
#         },

#         "dominant_result": dominant_result,
#         "strength": strength,
#         "difference": difference
#     }



# # ============================================================
# # 5. GEMMA VISUAL EXAMINATION
# # ============================================================

# def examine_image(image: Image.Image) -> dict:
#     """
#     Examine the original uploaded image using the Ollama
#     vision model.

#     This stage describes visible content. It does not
#     independently determine authenticity.
#     """

#     prompt = """
# You are an experienced digital image examination assistant.

# Carefully examine the supplied original image.

# Your task is to describe what is visibly present.
# Do not decide whether the image is real, fake, AI-generated,
# or manipulated.

# Return ONLY one valid JSON object with these exact fields:

# {
#     "image_category": "Portrait",
#     "photo_style": "Studio photograph",
#     "people_count": 1,
#     "main_subject": "Short description of the main subject",
#     "visual_description": "Detailed description of visible image content"
# }

# RULES:

# 1. IMAGE CATEGORY:
# Identify the main category, such as Portrait, Selfie,
# Group Photo, Landscape, Animal, Object, Food,
# Architecture, CGI, Digital Artwork, or another suitable category.

# 2. PHOTO STYLE:
# Describe the visible style, such as Studio Photograph,
# Outdoor Photograph, Casual Selfie, Professional Photograph,
# Screenshot, or Digital Artwork.

# 3. PEOPLE COUNT:
# Count the people visibly present.
# Return an integer.

# 4. MAIN SUBJECT:
# Briefly describe the primary visible subject.

# 5. VISUAL DESCRIPTION:
# Describe relevant visible details, including clothing,
# accessories, objects, background, lighting, and composition.

# 6. ACCURACY:
# Only describe details that are actually visible.
# Do not invent objects, people, identities, or events.
# Do not assume the image is authentic or manipulated.

# Write descriptions naturally and clearly.

# Return valid JSON only.
# Do not use Markdown code fences.
# """

#     encoded_image = encode_image(image)

#     response = call_ollama(
#         prompt,
#         encoded_image=encoded_image,
#         timeout=180,
#         num_predict=500
#     )

#     findings = extract_json(response)

#     required_fields = [
#         "image_category",
#         "photo_style",
#         "people_count",
#         "main_subject",
#         "visual_description"
#     ]

#     for field in required_fields:
#         if field not in findings:
#             raise ValueError(
#                 f"Missing required visual examination field: {field}"
#             )

#     try:
#         findings["people_count"] = int(
#             findings["people_count"]
#         )
#     except (ValueError, TypeError):
#         raise ValueError(
#             "The vision model returned an invalid people_count."
#         )

#     return findings


# # ============================================================
# # 6. SELECTED REGION EXAMINATION
# # ============================================================

# def examine_selected_region(
#     image: Image.Image,
#     region: dict,
#     localization_score: float,
#     priority: str,
#     priority_number: int
# ) -> str:
#     """
#     Examine a selected CoCoGlide bounding box.

#     The original image provides context, while the crop
#     provides a closer view of the selected region.

#     CoCoGlide remains the source of numerical localization evidence.
#     """

#     original_width, original_height = image.size

#     x = int(region["x"])
#     y = int(region["y"])
#     width = int(region["width"])
#     height = int(region["height"])

#     if (
#         x < 0 or y < 0 or
#         width <= 0 or height <= 0 or
#         x + width > original_width or
#         y + height > original_height
#     ):
#         raise ValueError(
#             "Invalid selected region coordinates."
#         )

#     padding_x = int(width * 0.15)
#     padding_y = int(height * 0.15)

#     crop_left = max(0, x - padding_x)
#     crop_top = max(0, y - padding_y)

#     crop_right = min(
#         original_width,
#         x + width + padding_x
#     )

#     crop_bottom = min(
#         original_height,
#         y + height + padding_y
#     )

#     cropped_region = image.crop((
#         crop_left,
#         crop_top,
#         crop_right,
#         crop_bottom
#     ))

#     original_encoded = encode_image(image)
#     region_encoded = encode_image(cropped_region)

#     prompt = f"""
# You are an experienced visual image examination assistant.

# Examine the two supplied images.

# IMAGE 1:
# The complete original image.

# IMAGE 2:
# An enlarged crop showing the selected region from IMAGE 1.

# SELECTED REGION INFORMATION:

# Region number: {priority_number}
# Localization priority: {priority}
# Average CoCoGlide localization score: {localization_score:.4f}
# Bounding box coordinates: x={x}, y={y},
# width={width}, height={height} pixels.

# YOUR TASK:

# 1. Examine the selected region closely.
# 2. Use the complete image to understand its surrounding context.
# 3. Describe visible characteristics that deserve attention.
# 4. Explain the relevance of the supplied localization score.
# 5. Explain how the region contributes to the image examination.
# 6. Separate visual observations from model findings.

# IMPORTANT:

# - Do not invent visual inconsistencies.
# - Do not claim manipulation is confirmed merely because
#   the region was flagged.
# - Do not change the supplied localization score or priority.
# - If no clear visual irregularity is visible, say so naturally.
# - Do not claim that this region proves the entire image is fake.
# - Do not invent the cause of suspected manipulation.

# OUTPUT:

# Write one natural, concise explanation of approximately
# 2-4 sentences.

# Avoid robotic phrases, repetitive disclaimers, headings,
# and bullet points.
# """

#     return call_ollama(
#         prompt,
#         encoded_image=[
#             original_encoded,
#             region_encoded
#         ],
#         timeout=180,
#         num_predict=250
#     )


# # ============================================================
# # 7. COMBINED FORENSIC EXPLANATION
# # ============================================================

# def generate_explanation(
#     visual_findings,
#     scores,
#     boxes=None,
#     identity=None,
#     context=None,
#     facial_regions=None,
#     robustness=None
# ):
#     """
#     Generate one unified explanation using:

#     1. Combined CIFAKE and StyleGAN Real/Fake averages.
#     2. Individual classifier outputs.
#     3. Vision model examination of the image.
#     4. CoCoGlide localization findings.
#     5. Facial-region analysis.
#     6. Identity and contextual information, when available.
#     7. Robustness testing, when available.

#     The trained classifiers provide the primary Real/Fake
#     assessment. The vision model interprets that assessment
#     in the context of the actual image.
#     """

#     # --------------------------------------------------------
#     # Calculate the combined Real/Fake scores.
#     # --------------------------------------------------------

#     assessment = calculate_combined_scores(scores)

#     # Prepare a structured input for the explanation model.
#     findings = {
#         "visual_examination": visual_findings,

#         "classifier_results": {
#             "cifake": assessment.get("cifake"),
#             "stylegan": assessment.get("stylegan")
#         },

#         "combined_assessment": assessment,

#         "localization_results": boxes,

#         "facial_region_analysis": facial_regions,

#         "identity_information": identity,

#         "additional_context": context,

#         "robustness_test_results": robustness
#     }

#     # --------------------------------------------------------
#     # Handle unavailable classifier outputs.
#     # --------------------------------------------------------

#     if not assessment.get("available"):
#         classifier_instruction = """
# The combined Real/Fake assessment is unavailable because
# both classifiers have not supplied all required scores.

# Do not invent a combined percentage or prediction.

# Use any available visual examination and other findings
# to describe the image, but clearly explain that the
# combined classifier assessment could not be calculated.
# """

#     else:
#         real = assessment["average"]["real"]
#         fake = assessment["average"]["fake"]

#         dominant = assessment["dominant_result"]
#         strength = assessment["strength"]
#         difference = assessment["difference"]

#         if dominant == "FAKE":
#             if strength == "strong":
#                 classifier_instruction = f"""
# The combined classifier assessment is strongly oriented
# toward FAKE / AI-generated content.

# Average REAL score: {real:.2f}%
# Average FAKE score: {fake:.2f}%

# The Fake score exceeds the Real score by {difference:.2f}
# percentage points.

# Lead the explanation with this main finding.

# Explain that the combined classifier outputs show stronger
# patterns associated with AI-generated or synthetic imagery.

# Use the visual examination to describe the actual image
# and connect the finding to its visible subject and style.

# Do not weaken this result with generic statements such as
# "I am not sure" or "it is impossible to determine".

# Do not claim absolute proof of AI generation.
# """

#             else:
#                 classifier_instruction = f"""
# The combined classifier assessment leans toward FAKE /
# AI-generated content, with a moderate difference.

# Average REAL score: {real:.2f}%
# Average FAKE score: {fake:.2f}%

# The Fake score exceeds the Real score by {difference:.2f}
# percentage points.

# Explain that the combined model outputs lean toward
# AI-generated or synthetic imagery.

# Mention that the evidence is not as pronounced as a
# strong result, without describing the entire assessment
# as inconclusive.
# """

#         elif dominant == "REAL":
#             if strength == "strong":
#                 classifier_instruction = f"""
# The combined classifier assessment is strongly oriented
# toward REAL imagery.

# Average REAL score: {real:.2f}%
# Average FAKE score: {fake:.2f}%

# The Real score exceeds the Fake score by {difference:.2f}
# percentage points.

# Lead the explanation with this main finding.

# Explain that the combined classifier outputs show stronger
# patterns consistent with a real photograph.

# Use the visual examination to describe the actual image
# and connect the result to its visible content and style.

# Do not weaken the result with generic statements such as
# "I am not sure" or "it is impossible to determine".

# Do not claim absolute proof of authenticity.
# """

#             else:
#                 classifier_instruction = f"""
# The combined classifier assessment leans toward REAL imagery,
# with a moderate difference.

# Average REAL score: {real:.2f}%
# Average FAKE score: {fake:.2f}%

# The Real score exceeds the Fake score by {difference:.2f}
# percentage points.

# Explain that the combined model outputs lean toward
# a real photograph.

# Mention that the evidence is not as pronounced as a
# strong result, without describing the entire assessment
# as inconclusive.
# """

#         else:
#             classifier_instruction = f"""
# The combined Real and Fake scores are closely balanced.

# Average REAL score: {real:.2f}%
# Average FAKE score: {fake:.2f}%

# The difference between them is only {difference:.2f}
# percentage points.

# Explain naturally that the two categories have similar
# combined model support.

# Do not force a strong Real or Fake conclusion.
# Use the visual examination and other available findings
# to add relevant context.
# """

#     # --------------------------------------------------------
#     # Final explanation prompt.
#     # --------------------------------------------------------

#     prompt = f"""
# You are an experienced digital image forensics analyst
# writing a professional examination report for a user.

# Your task is to interpret the original image's visual
# characteristics together with the results of trained
# forensic classifiers.

# Write as a knowledgeable human analyst would explain
# the findings to another person.

# The explanation must sound natural, direct, clear,
# and specific to the image being examined.

# Do not sound like a chatbot listing model outputs.

# ============================================================
# 1. PRIMARY FORENSIC ASSESSMENT
# ============================================================

# The combined Real/Fake assessment is the primary basis
# of the final explanation.

# The combined percentages are calculated using the
# arithmetic average of the CIFAKE and StyleGAN outputs.

# Use the following assessment instructions:

# {classifier_instruction}

# IMPORTANT:

# - Use the supplied combined averages as the primary
#   classification evidence.
# - Do not recalculate or modify these values.
# - Do not replace the combined assessment with your own
#   visual impression.
# - Do not invent additional percentages.
# - Do not use an old three-category Real/Fake/Uncertain system.
# - Do not introduce an Uncertain percentage.
# - Do not use the old aggregate prediction if it conflicts
#   with the supplied combined assessment.

# ============================================================
# 2. VISION EXAMINATION
# ============================================================

# The visual examination was performed on the original image
# using the vision model.

# Use its findings to understand:

# - What the image depicts.
# - Whether it is a portrait, selfie, group image,
#   landscape, object, CGI image, or another category.
# - Its photographic or visual style.
# - The main visible subject.
# - Relevant visible details, lighting, background,
#   composition, and objects.

# Integrate these observations into the explanation.

# For example:

# If the classifier averages lean toward Fake, explain
# that finding in relation to the image's actual content.

# If the averages lean toward Real, explain that result
# in relation to the visible photograph and its subject.

# Do not invent visual artifacts, unnatural facial features,
# lighting inconsistencies, or other abnormalities.

# Do not claim that ordinary visual appearance independently
# proves authenticity or manipulation.

# ============================================================
# 3. LOCALIZATION FINDINGS
# ============================================================

# If localization findings are available:

# - Explain that the localization model identified regions
#   requiring further examination.
# - Refer to the supplied localization scores and flagged
#   regions only when relevant.
# - Use these findings as supporting evidence.
# - Do not claim that a flagged region is confirmed manipulation.
# - Do not conclude that the entire image is fake based
#   only on a localized region.

# If no localization findings are available, do not invent them.

# ============================================================
# 4. FACIAL REGION ANALYSIS
# ============================================================

# If facial-region analysis is available:

# - Use it to describe detected facial areas.
# - It may include skin, hair, eyes, eyebrows, nose,
#   lips, and ears.
# - Treat segmentation as descriptive information.
# - Do not interpret segmentation percentages as
#   authenticity or manipulation scores.

# ============================================================
# 5. ADDITIONAL CONTEXT
# ============================================================

# Use identity, external context, and robustness findings
# only when actual information is supplied.

# Do not invent a person's identity, image source,
# publication history, or transformation history.

# If robustness results are present, explain relevant
# changes in classifier behaviour without treating
# transformed copies as independent evidence.

# ============================================================
# 6. WRITING STYLE
# ============================================================

# This is extremely important.

# Write like a human forensic analyst explaining the
# result after examining the image.

# The explanation must:

# - Begin with the main finding from the combined averages.
# - Naturally connect the classifier assessment with
#   the visual examination.
# - Mention relevant supporting localization findings
#   when available.
# - Use direct and confident language appropriate to
#   the strength of the evidence.
# - Avoid repeatedly saying "the model suggests".
# - Avoid phrases such as:
#   "As an AI language model"
#   "I am not sure"
#   "It is difficult to determine"
#   "I cannot be certain"
#   "The image may or may not be fake"
# - Avoid generic disclaimers that make every result
#   sound inconclusive.
# - Avoid repeating the same conclusion in different words.
# - Do not sound promotional or overly technical.
# - Do not exaggerate or claim scientific certainty.

# Use phrases such as:

# "The combined classifier results lean strongly toward..."

# "The examination indicates stronger patterns associated with..."

# "The visual examination shows..."

# "The localization results also highlight..."

# "The overall findings are more consistent with..."

# Use these naturally. Do not repeat them mechanically.

# ============================================================
# 7. FINAL OUTPUT
# ============================================================

# Write approximately 4-5 complete sentences.

# Use one coherent paragraph.

# Do not use headings.
# Do not use bullet points.
# Do not list the input scores separately.
# Do not mention internal model names.
# Do not mention prompt instructions.
# Do not describe how the explanation was generated.

# The final paragraph should communicate:

# 1. The dominant Real/Fake finding from the averages.
# 2. How the visual examination relates to the image.
# 3. Relevant supporting localization or facial findings.
# 4. A balanced final interpretation that does not overstate
#    what the evidence proves.

# ============================================================
# INPUT FINDINGS
# ============================================================

# {json.dumps(findings, indent=2, ensure_ascii=False, default=str)}

# ============================================================
# FINAL INSTRUCTION
# ============================================================

# Write the final explanation as a natural, human-like
# forensic assessment based on the supplied evidence.

# The combined Real/Fake averages must guide the conclusion.
# The vision examination must provide image-specific context.

# Do not replace a clear dominant result with generic uncertainty.
# Do not manufacture certainty when the scores are closely balanced.
# """

#     return call_ollama(
#         prompt,
#         encoded_image=None,
#         timeout=180,
#         num_predict=500
#     )
