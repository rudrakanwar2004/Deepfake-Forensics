from pydantic import BaseModel, Field
from typing import Any

class DemoAnalysisRequest(BaseModel):
    photo_type: str = "Unknown image"
    scores: dict[str, float] = Field(default_factory=lambda: {
        "real": 50, "fake": 30, "uncertain": 20
    })
    flags: list[dict[str, Any]] = Field(default_factory=list)
    identity: dict[str, Any] | None = None
    context: dict[str, Any] | None = None

class DemoAnalysisResponse(BaseModel):
    photo_type: str
    scores: dict[str, float]
    flags: list[dict[str, Any]]
    explanation: str
    cache_hit: bool = False
