"""Manim scene for the diagram kind. Every chart is built from plain
shapes and Pango Text, so nothing but the formula needs LaTeX. Run times are
whole frames that add up to the scene's seconds, so the clip is exact."""

from __future__ import annotations

import shutil
from typing import Callable

from manim import (
    DOWN, LEFT, ORIGIN, RIGHT, UP, AnnularSector, Arrow, Circumscribe, Create, Dot, FadeIn, GrowArrow, GrowFromCenter,
    GrowFromEdge, Indicate, LaggedStart, Line, MathTex, Rectangle, RoundedRectangle, Scene, SurroundingRectangle, Text,
    VGroup, Write, config,
)

from .payload import DiagramData, DiagramJob
from .theme import FONT, MONO_FONT, Palette, palette_for


class Budget:
    """Splits the scene into animation time (about 72 %) and a final hold."""

    def __init__(self, seconds: float, fps: int) -> None:
        self.fps = fps
        self.total_frames = max(2, round(seconds * fps))
        self.spent = 0
        self.animation_frames = int(self.total_frames * 0.72)

    def take(self, share: float) -> float:
        frames = max(2, round(self.animation_frames * share))
        frames = min(frames, self.total_frames - self.spent - 1)
        frames = max(1, frames)
        self.spent += frames
        return (frames - 0.5) / self.fps

    def rest(self) -> float:
        frames = self.total_frames - self.spent
        self.spent = self.total_frames
        return (frames - 0.5) / self.fps if frames > 0 else 0.0


def label(text: str, palette: Palette, size: float, max_width: float, colour: str | None = None, mono: bool = False) -> Text:
    mob = Text(text or " ", font=MONO_FONT if mono else FONT, color=colour or palette.ink, font_size=size)
    if mob.width > max_width:
        mob.scale_to_fit_width(max_width)
    return mob


def fmt(value: float, unit: str) -> str:
    shown = f"{round(value)}" if abs(value) >= 100 or float(value).is_integer() else f"{value:.1f}"
    return f"{shown}{'' if unit in ('', '%') else ' '}{unit}"


Area = tuple[float, float, float, float]  # left, bottom, width, height


def bars(scene: Scene, data: DiagramData, area: Area, palette: Palette, budget: Budget) -> None:
    left, bottom, width, height = area
    values = data.values or [3.0, 5.0, 4.0]
    top = max(abs(value) for value in values) or 1
    gap = width / len(values)
    base_y = bottom + height * 0.14
    axis = Line([left, base_y, 0], [left + width, base_y, 0], color=palette.ink_soft, stroke_width=3)
    scene.play(Create(axis), run_time=budget.take(0.12))
    groups, grows = [], []
    for index, value in enumerate(values):
        bar_height = max(0.02, abs(value) / top * height * 0.7)
        x = left + gap * (index + 0.5)
        bar = Rectangle(width=gap * 0.6, height=bar_height, fill_color=palette.series[index % len(palette.series)], fill_opacity=1, stroke_width=0)
        bar.move_to([x, base_y + bar_height / 2, 0])
        number = label(fmt(value, data.unit), palette, 30, gap * 0.9).next_to(bar, UP, buff=0.12)
        name = label(data.labels[index] if index < len(data.labels) else f"#{index + 1}", palette, 24, gap * 0.95, palette.ink_soft)
        name.move_to([x, base_y - 0.35, 0])
        groups.append((bar, number, name))
        grows.append(LaggedStart(GrowFromEdge(bar, DOWN), FadeIn(number, shift=UP * 0.2), FadeIn(name), lag_ratio=0.3))
    scene.play(LaggedStart(*grows, lag_ratio=0.25), run_time=budget.take(0.6))
    best = max(range(len(values)), key=lambda index: values[index])
    scene.play(Indicate(groups[best][0], color=palette.accent, scale_factor=1.06), run_time=budget.take(0.28))


def line(scene: Scene, data: DiagramData, area: Area, palette: Palette, budget: Budget) -> None:
    left, bottom, width, height = area
    values = data.values if len(data.values) > 1 else [2.0, 4.0, 3.0, 6.0]
    low, high = min(min(values), 0), max(values) or 1
    base_y = bottom + height * 0.14
    plot_h = height * 0.7
    inset = width * 0.08
    step = (width - inset * 2) / (len(values) - 1)
    points = [[left + inset + step * index, base_y + (value - low) / ((high - low) or 1) * plot_h, 0] for index, value in enumerate(values)]
    grid = VGroup(*[Line([left, base_y + plot_h * row / 3, 0], [left + width, base_y + plot_h * row / 3, 0],
                         color=palette.ink_soft, stroke_width=1.5, stroke_opacity=0.4) for row in range(4)])
    scene.play(Create(grid), run_time=budget.take(0.12))
    path = VGroup(*[Line(points[index], points[index + 1], color=palette.accent, stroke_width=7) for index in range(len(points) - 1)])
    dots = [Dot(point, radius=0.09, color=palette.accent_alt) for point in points]
    numbers = [label(fmt(value, data.unit), palette, 26, step * 0.9).next_to(dot, UP, buff=0.15) for value, dot in zip(values, dots)]
    names = [label(data.labels[index], palette, 22, step * 0.95, palette.ink_soft).move_to([points[index][0], base_y - 0.35, 0])
             for index in range(min(len(values), len(data.labels)))]
    scene.play(LaggedStart(*[Create(segment) for segment in path], lag_ratio=1), LaggedStart(*[GrowFromCenter(dot) for dot in dots], lag_ratio=0.9),
               run_time=budget.take(0.55))
    scene.play(LaggedStart(*[FadeIn(mob, shift=UP * 0.15) for mob in numbers + names], lag_ratio=0.15), run_time=budget.take(0.33))


def pie(scene: Scene, data: DiagramData, area: Area, palette: Palette, budget: Budget) -> None:
    left, bottom, width, height = area
    values = [abs(value) for value in (data.values or [50.0, 30.0, 20.0])]
    total = sum(values) or 1
    portrait = height > width
    radius = min(width * (0.45 if portrait else 0.26), height * (0.3 if portrait else 0.45))
    centre = [left + width / 2, bottom + height - radius * 1.15, 0] if portrait else [left + width * 0.3, bottom + height / 2, 0]
    sectors, start = [], 1.5708
    for index, value in enumerate(values):
        angle = -value / total * 6.28318
        sectors.append(AnnularSector(inner_radius=radius * 0.55, outer_radius=radius, angle=angle, start_angle=start,
                                     fill_color=palette.series[index % len(palette.series)], fill_opacity=1, stroke_width=0, arc_center=centre))
        start += angle
    legend = VGroup()
    for index, value in enumerate(values):
        swatch = Rectangle(width=0.3, height=0.3, fill_color=palette.series[index % len(palette.series)], fill_opacity=1, stroke_width=0)
        name = data.labels[index] if index < len(data.labels) else ""
        text = label(f"{round(value / total * 100)} %  {name}".strip(), palette, 26, (width * 0.8 if portrait else width * 0.36))
        legend.add(VGroup(swatch, text.next_to(swatch, RIGHT, buff=0.2)))
    legend.arrange(DOWN, aligned_edge=LEFT, buff=0.25)
    if portrait:
        legend.next_to(centre[1] * UP + centre[0] * RIGHT, DOWN, buff=radius * 1.2)
    else:
        legend.move_to([left + width * 0.75, centre[1], 0])
    scene.play(LaggedStart(*[Create(sector) for sector in sectors], lag_ratio=0.8), run_time=budget.take(0.55))
    scene.play(LaggedStart(*[FadeIn(item, shift=LEFT * 0.2) for item in legend], lag_ratio=0.3), run_time=budget.take(0.3))
    scene.play(Indicate(sectors[max(range(len(values)), key=lambda index: values[index])], scale_factor=1.05), run_time=budget.take(0.15))


def flow(scene: Scene, data: DiagramData, area: Area, palette: Palette, budget: Budget) -> None:
    left, bottom, width, height = area
    steps = data.steps or data.labels or ["Inicio", "Proceso", "Resultado"]
    vertical = height > width * 1.1
    slot = (height if vertical else width) / len(steps)
    box_w = width * 0.7 if vertical else slot * 0.74
    box_h = slot * 0.6 if vertical else min(height * 0.45, box_w * 0.75)
    boxes, appear = [], []
    for index, step in enumerate(steps):
        centre = [left + width / 2, bottom + height - slot * (index + 0.5), 0] if vertical else [left + slot * (index + 0.5), bottom + height / 2, 0]
        colour = palette.series[index % len(palette.series)]
        box = RoundedRectangle(corner_radius=min(box_w, box_h) * 0.18, width=box_w, height=box_h, stroke_color=colour, stroke_width=5,
                               fill_color=colour, fill_opacity=0.2).move_to(centre)
        text = label(step, palette, 30, box_w * 0.86).move_to(centre)
        boxes.append(box)
        appear.append(LaggedStart(Create(box), Write(text), lag_ratio=0.4))
        if index > 0:
            previous = boxes[index - 1]
            start, end = (previous.get_bottom(), box.get_top()) if vertical else (previous.get_right(), box.get_left())
            appear.insert(len(appear) - 1, GrowArrow(Arrow(start, end, buff=0.1, color=palette.ink_soft, stroke_width=5)))
    scene.play(LaggedStart(*appear, lag_ratio=0.7), run_time=budget.take(0.8))
    scene.play(LaggedStart(*[Indicate(box, color=palette.accent, scale_factor=1.04) for box in boxes], lag_ratio=0.5), run_time=budget.take(0.2))


def timeline(scene: Scene, data: DiagramData, area: Area, palette: Palette, budget: Budget) -> None:
    left, bottom, width, height = area
    marks = data.steps or data.labels or ["Antes", "Ahora", "Después"]
    y = bottom + height / 2
    axis = Line([left, y, 0], [left + width, y, 0], color=palette.ink_soft, stroke_width=5)
    scene.play(Create(axis), run_time=budget.take(0.2))
    gap = width / len(marks)
    pops = []
    for index, mark in enumerate(marks):
        x = left + gap * (index + 0.5)
        up = 1 if index % 2 == 0 else -1
        colour = palette.series[index % len(palette.series)]
        dot = Dot([x, y, 0], radius=0.13, color=colour)
        stem = Line([x, y + up * 0.18, 0], [x, y + up * height * 0.16, 0], color=colour, stroke_width=4)
        name = label(mark, palette, 26, gap * 0.92).move_to([x, y + up * (height * 0.16 + 0.35), 0])
        group = [GrowFromCenter(dot), Create(stem), FadeIn(name, shift=UP * up * 0.2)]
        if index < len(data.values):
            year = label(fmt(data.values[index], ""), palette, 36, gap * 0.9, colour).next_to(name, UP if up > 0 else DOWN, buff=0.15)
            group.append(FadeIn(year, shift=UP * up * 0.2))
        pops.append(LaggedStart(*group, lag_ratio=0.3))
    scene.play(LaggedStart(*pops, lag_ratio=0.6), run_time=budget.take(0.8))


def _latex(formula: str) -> str:
    replacements = {"·": r" \cdot ", "×": r" \times ", "÷": r" \div ", "²": "^2", "³": "^3", "√": r"\sqrt", "π": r"\pi ",
                    "≤": r" \leq ", "≥": r" \geq ", "≠": r" \neq ", "≈": r" \approx ", "∞": r"\infty "}
    return "".join(replacements.get(char, char) for char in formula)


def formula(scene: Scene, data: DiagramData, area: Area, palette: Palette, budget: Budget) -> None:
    left, bottom, width, height = area
    source = data.formula or (data.steps[0] if data.steps else data.title)
    mob = None
    if shutil.which("latex"):
        try:
            mob = MathTex(_latex(source), color=palette.ink, font_size=96)
        except Exception:  # noqa: BLE001 - an invalid formula falls back to plain text
            mob = None
    if mob is None:
        mob = label(source, palette, 80, width * 0.9, mono=True)
    if mob.width > width * 0.9:
        mob.scale_to_fit_width(width * 0.9)
    mob.move_to([left + width / 2, bottom + height / 2, 0])
    scene.play(Write(mob), run_time=budget.take(0.65))
    box = SurroundingRectangle(mob, color=palette.accent, buff=0.35, corner_radius=0.2, stroke_width=5)
    scene.play(Create(box), run_time=budget.take(0.2))
    scene.play(Circumscribe(mob, color=palette.accent_alt, fade_out=True), run_time=budget.take(0.15))


def compare(scene: Scene, data: DiagramData, area: Area, palette: Palette, budget: Budget) -> None:
    left, bottom, width, height = area
    column_w = width / 2
    top_value = max([abs(value) for value in data.values[:2]] or [1]) or 1
    columns = []
    for index in range(2):
        colour = palette.accent if index == 0 else palette.accent_alt
        x = left + column_w * (index + 0.5)
        panel = RoundedRectangle(corner_radius=0.25, width=column_w * 0.86, height=height, fill_color=palette.surface, fill_opacity=1,
                                 stroke_width=0).move_to([x, bottom + height / 2, 0])
        name = data.labels[index] if index < len(data.labels) else ("A" if index == 0 else "B")
        head = label(name, palette, 40, column_w * 0.78, colour).move_to([x, bottom + height - 0.5, 0])
        items: list = [FadeIn(panel), Write(head)]
        if index < len(data.values):
            bar_h = max(0.05, abs(data.values[index]) / top_value * height * 0.45)
            bar = Rectangle(width=column_w * 0.3, height=bar_h, fill_color=colour, fill_opacity=1, stroke_width=0)
            bar.move_to([x, bottom + 0.3 + bar_h / 2, 0])
            value = label(fmt(data.values[index], data.unit), palette, 40, column_w * 0.7).next_to(bar, UP, buff=0.15)
            items += [GrowFromEdge(bar, DOWN), FadeIn(value, shift=UP * 0.2)]
        points = [step for position, step in enumerate(data.steps) if position % 2 == index][:3]
        for row, point in enumerate(points):
            items.append(FadeIn(label(f"• {point}", palette, 24, column_w * 0.76).move_to([x, bottom + height - 1.3 - row * 0.6, 0])))
        columns.append(LaggedStart(*items, lag_ratio=0.35))
    scene.play(LaggedStart(*columns, lag_ratio=0.5), run_time=budget.take(1.0))


BUILDERS: dict[str, Callable[[Scene, DiagramData, Area, Palette, Budget], None]] = {
    "bars": bars, "line": line, "pie": pie, "flow": flow, "timeline": timeline, "formula": formula, "compare": compare,
}


class DiagramScene(Scene):
    def __init__(self, job: DiagramJob, **kwargs) -> None:
        self.job = job
        super().__init__(**kwargs)

    def construct(self) -> None:
        job = self.job
        palette = palette_for(job.visual_style_id)
        budget = Budget(job.seconds, job.frames_per_second)
        frame_w, frame_h = config.frame_width, config.frame_height
        margin = min(frame_w, frame_h) * 0.07
        title = label(job.data.title, palette, 44, frame_w - margin * 2)
        title.move_to(ORIGIN).to_edge(UP, buff=margin)
        self.play(FadeIn(title, shift=DOWN * 0.2), run_time=budget.take(0.12))
        top = title.get_bottom()[1] - margin * 0.8
        area = (-frame_w / 2 + margin, -frame_h / 2 + margin, frame_w - margin * 2, top - (-frame_h / 2 + margin))
        BUILDERS[job.data.chart](self, job.data, area, palette, budget)
        rest = budget.rest()
        if rest > 0:
            self.wait(rest)
