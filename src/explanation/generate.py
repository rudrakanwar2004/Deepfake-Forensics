
import json
import urllib.error
import urllib.request

from config import OLLAMA_BASE_URL, OLLAMA_MODEL


def generate_explanation(
    scores,
    boxes=None,
    identity=None,
    context=None,
):
    """
    Generate a short explanation from existing analysis results.

    scores: classifier results, such as {"real": 0.2, "fake": 0.8}
    boxes: detected regions or localization findings
    identity: optional identity-match findings
    context: optional external context findings

    Returns a two-sentence explanation.
    """

    findings = {
        "classifier_scores": scores,
        "suspicious_regions": boxes or [],
        "identity_findings": identity,
        "context_findings": context,
    }

    prompt = f"""
You are an assistant explaining image-forensics results.

Use ONLY the supplied findings.
Do not invent scores, identities, regions, evidence, or news.
A high fake score is a model prediction, not proof of manipulation.
Missing metadata or identity matches are not proof of a fake image.
If findings are inconclusive, communicate uncertainty.

Write exactly two short sentences in plain English.
Explain the model's prediction and the most relevant supplied findings.

Analysis findings:
{json.dumps(findings, ensure_ascii=False)}
"""

    payload = {
        "model": OLLAMA_MODEL,
        "prompt": prompt,
        "stream": False,
        "options": {
            "temperature": 0.1,
            "num_predict": 100,
        },
    }

    request = urllib.request.Request(
        url=f"{OLLAMA_BASE_URL}/api/generate",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            result = json.loads(response.read().decode("utf-8"))

        explanation = result.get("response", "").strip()

        if not explanation:
            raise RuntimeError("Ollama returned an empty explanation.")

        return explanation

    except urllib.error.HTTPError as exc:
        details = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(
            f"Ollama HTTP error {exc.code}: {details}"
        ) from exc

    except urllib.error.URLError as exc:
        raise RuntimeError(
            "Cannot connect to Ollama. Make sure Ollama is running "
            "and the model has been downloaded."
        ) from exc
