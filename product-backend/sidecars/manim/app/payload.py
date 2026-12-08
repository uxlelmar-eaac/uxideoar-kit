"""Job body sent by the Uxideoar backend (SidecarSceneEngine), validated
without importing Manim so the API process stays light."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from typing import Any

TASKS = ("diagram",)
CHARTS = ("bars", "line", "pie", "flow", "timeline", "formula", "compare")


class PayloadError(ValueError):
    pass


@dataclass(frozen=True)
class DiagramData:
    chart: str
    title: str
    labels: list[str] = field(default_factory=list)
    values: list[float] = field(default_factory=list)
    steps: list[str] = field(default_factory=list)
    formula: str | None = None
    unit: str = ""


@dataclass(frozen=True)
class DiagramJob:
    width: int
    height: int
    seconds: float
    frames_per_second: int
    visual_style_id: str | None
    data: DiagramData

    def to_json(self) -> dict[str, Any]:
        return asdict(self)

    @staticmethod
    def from_json(raw: dict[str, Any]) -> "DiagramJob":
        return DiagramJob(**{**raw, "data": DiagramData(**raw["data"])})


def _number_in(value: Any, low: float, high: float, name: str) -> float:
    try:
        parsed = float(value)
    except (TypeError, ValueError) as error:
        raise PayloadError(f"{name} must be a number.") from error
    if not (low <= parsed <= high):
        raise PayloadError(f"{name} must be between {low:g} and {high:g}.")
    return parsed


def _even_side(value: Any, name: str) -> int:
    side = round(_number_in(value, 64, 3840, name))
    return side - side % 2


def _texts(value: Any, max_items: int, max_len: int) -> list[str]:
    if not isinstance(value, list):
        return []
    items = [item.strip()[:max_len] for item in value if isinstance(item, str) and item.strip()]
    return items[:max_items]


def _numbers(value: Any, max_items: int = 8) -> list[float]:
    if not isinstance(value, list):
        return []
    return [float(item) for item in value if isinstance(item, (int, float)) and not isinstance(item, bool) and abs(item) < 1e12][:max_items]


def first_sentence(text: str, max_len: int = 90) -> str:
    sentence = re.split(r"(?<=[.!?])\s+", text.strip())[0] if text.strip() else ""
    return sentence if len(sentence) <= max_len else sentence[: max_len - 1].rstrip() + "…"


def _is_year(raw: str, percent: bool) -> bool:
    return not percent and re.fullmatch(r"\d{4}", raw) is not None and 1900 <= int(raw) <= 2100


def figures_in_text(text: str) -> tuple[list[float], list[str]]:
    """Values and their labels: a year names the figure next to it ("40% en 2024") instead of becoming a bar."""
    hits = [(raw, bool(percent)) for raw, percent in re.findall(r"(\d+(?:[.,]\d+)?)\s*(%)?", text)]
    years = [raw for raw, percent in hits if _is_year(raw, percent)]
    figures = [float(raw.replace(",", ".")) for raw, percent in hits if not _is_year(raw, percent)][:8]
    if not figures:
        return [float(year) for year in years][:8], []
    return figures, years[: len(figures)] if len(years) == len(figures) else []


def clauses_in_text(text: str) -> list[str]:
    parts = re.split(r"[,;:.]|\s(?:y|luego|después|entonces)\s", text)
    clauses = [part.strip() for part in parts if len(part.strip()) >= 3]
    return [clause if len(clause) <= 60 else clause[:59] + "…" for clause in clauses[:6]]


def parse_payload(body: Any) -> DiagramJob:
    if not isinstance(body, dict):
        raise PayloadError("The job body must be an object.")
    if body.get("task") not in TASKS:
        raise PayloadError(f"Unknown task. Known tasks: {', '.join(TASKS)}.")
    spec = body.get("spec") if isinstance(body.get("spec"), dict) else {}
    text = body.get("text").strip()[:2000] if isinstance(body.get("text"), str) else ""
    chart = spec.get("chart") if spec.get("chart") in CHARTS else "bars"
    text_values, text_labels = figures_in_text(text)
    values = _numbers(spec.get("values")) or text_values
    labels = _texts(spec.get("labels"), 8, 40) or (text_labels if not spec.get("values") else [])
    steps = _texts(spec.get("steps"), 6, 60) or clauses_in_text(text)
    title = spec.get("title").strip()[:90] if isinstance(spec.get("title"), str) and spec.get("title").strip() else first_sentence(text)
    formula = spec.get("formula").strip()[:120] if isinstance(spec.get("formula"), str) and spec.get("formula").strip() else None
    unit = spec.get("unit").strip()[:12] if isinstance(spec.get("unit"), str) else ("%" if "%" in text else "")
    return DiagramJob(
        width=_even_side(body.get("width"), "width"),
        height=_even_side(body.get("height"), "height"),
        seconds=_number_in(body.get("seconds"), 0.5, 120, "seconds"),
        frames_per_second=round(_number_in(body.get("framesPerSecond", 30), 12, 60, "framesPerSecond")),
        visual_style_id=body.get("visualStyleId") if isinstance(body.get("visualStyleId"), str) else None,
        data=DiagramData(
            chart=chart,
            title=title,
            labels=labels,
            values=values,
            steps=steps,
            formula=formula,
            unit=unit,
        ),
    )
