"""Colours per visual style of the backend (render/domain/visual-style.ts),
kept in step with uxideoar-motion so both sidecars look alike."""

from __future__ import annotations

from dataclasses import dataclass, replace


@dataclass(frozen=True)
class Palette:
    background: str = "#0f172a"
    surface: str = "#1e293b"
    ink: str = "#f8fafc"
    ink_soft: str = "#cbd5e1"
    accent: str = "#38bdf8"
    accent_alt: str = "#f472b6"
    series: tuple[str, ...] = ("#38bdf8", "#f472b6", "#facc15", "#4ade80", "#a78bfa", "#fb923c", "#2dd4bf", "#f87171")


BASE = Palette()

PALETTES: dict[str, Palette] = {
    "neon-hologram": replace(BASE, background="#050816", surface="#0b1a3a", accent="#22d3ee", accent_alt="#a855f7"),
    "neon-cyberpunk": replace(BASE, background="#12001f", surface="#2a0845", accent="#ff2bd6", accent_alt="#00f0ff",
                              series=("#ff2bd6", "#00f0ff", "#fde047", "#ff6b00", "#7c3aed", "#22c55e")),
    "paper-cutout": replace(BASE, background="#f4e9d8", surface="#e8d5b7", ink="#3b2f2f", ink_soft="#6b5b4f", accent="#e4572e",
                            accent_alt="#17bebb", series=("#e4572e", "#17bebb", "#ffc914", "#76b041", "#2e282a", "#a05195")),
    "paper-isometric": replace(BASE, background="#eef2f7", surface="#dbe4ef", ink="#1f2937", ink_soft="#4b5563", accent="#6366f1",
                               accent_alt="#f59e0b", series=("#6366f1", "#f59e0b", "#10b981", "#ef4444", "#06b6d4", "#8b5cf6")),
    "blueprint": replace(BASE, background="#0b3d91", surface="#0a2f6e", ink="#e6f0ff", ink_soft="#a9c4f5", accent="#ffffff",
                         accent_alt="#7dd3fc", series=("#ffffff", "#7dd3fc", "#bae6fd", "#93c5fd", "#e0f2fe", "#60a5fa")),
    "thermal": replace(BASE, background="#14002b", surface="#3b0764", accent="#f97316", accent_alt="#facc15",
                       series=("#f97316", "#facc15", "#ef4444", "#a855f7", "#fde68a", "#dc2626")),
    "anime": replace(BASE, background="#1e1b4b", surface="#312e81", accent="#fb7185", accent_alt="#fde047"),
    "digital-rain": replace(BASE, background="#020a02", surface="#062006", ink="#d1fae5", ink_soft="#6ee7b7", accent="#22c55e",
                            accent_alt="#a3e635", series=("#22c55e", "#a3e635", "#4ade80", "#86efac", "#16a34a", "#bef264")),
    "watercolor": replace(BASE, background="#fdf6ec", surface="#f3e3cf", ink="#33415c", ink_soft="#5c677d", accent="#5fa8d3",
                          accent_alt="#e07a5f", series=("#5fa8d3", "#e07a5f", "#81b29a", "#f2cc8f", "#9d8189", "#3d405b")),
    "claymation": replace(BASE, background="#ffe8d6", surface="#ffd7ba", ink="#3d2c2e", ink_soft="#6d4c41", accent="#ff7f50",
                          accent_alt="#2a9d8f", series=("#ff7f50", "#2a9d8f", "#e9c46a", "#264653", "#f4a261", "#e76f51")),
}

FONT = "Lato"
MONO_FONT = "DejaVu Sans Mono"


def palette_for(visual_style_id: str | None) -> Palette:
    return PALETTES.get(visual_style_id or "", BASE)
