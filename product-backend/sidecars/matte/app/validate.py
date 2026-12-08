"""Automatic check that a shot has no background, no frame and no outline
(plan, step 5). Returns the reasons a shot is refused; empty means valid."""

from __future__ import annotations

import numpy as np
from scipy import ndimage

from .cleanup import BOTTOM_ANCHORED

BORDER_PX = 2
FRAME_BAND = 0.12
FRAME_COVERAGE = 0.7
DEBRIS_DISTANCE = 0.03


def _border_reasons(alpha: np.ndarray, framing: str) -> list[str]:
    edges = {
        "top": alpha[:BORDER_PX, :],
        "left": alpha[:, :BORDER_PX],
        "right": alpha[:, -BORDER_PX:],
        "bottom": alpha[-BORDER_PX:, :],
    }
    reasons = []
    for side, strip in edges.items():
        if side == "bottom" and framing in BOTTOM_ANCHORED:
            continue
        if np.any(strip > 0):
            reasons.append(f"border_not_transparent:{side}")
    return reasons


def _frame_reasons(alpha: np.ndarray, framing: str) -> list[str]:
    """A straight opaque line spanning most of a side, near that side, reads as a frame."""
    opaque = alpha > 200
    height, width = opaque.shape
    band_h, band_w = max(3, int(height * FRAME_BAND)), max(3, int(width * FRAME_BAND))
    rows = opaque.mean(axis=1)
    cols = opaque.mean(axis=0)
    hits = []
    if np.any(rows[:band_h] > FRAME_COVERAGE):
        hits.append("top")
    if framing not in BOTTOM_ANCHORED and np.any(rows[-band_h:] > FRAME_COVERAGE):
        hits.append("bottom")
    if np.any(cols[:band_w] > FRAME_COVERAGE):
        hits.append("left")
    if np.any(cols[-band_w:] > FRAME_COVERAGE):
        hits.append("right")
    return [f"frame_line:{side}" for side in hits]


def _debris_reasons(alpha: np.ndarray) -> list[str]:
    """Small loose specks away from the main subject are background leftovers."""
    labels, count = ndimage.label(alpha > 0)
    if count <= 1:
        return []
    sizes = ndimage.sum(np.ones_like(labels), labels, index=range(1, count + 1))
    main = int(np.argmax(sizes)) + 1
    ys, xs = np.nonzero(labels == main)
    top, bottom, left, right = ys.min(), ys.max(), xs.min(), xs.max()
    margin = DEBRIS_DISTANCE * max(alpha.shape)
    main_size = float(sizes[main - 1])
    for index, size in enumerate(sizes, start=1):
        # A big second part (a prop held apart) is content, not a leftover.
        if index == main or size > main_size * 0.25:
            continue
        cy, cx = ndimage.center_of_mass(labels == index)
        outside = cy < top - margin or cy > bottom + margin or cx < left - margin or cx > right + margin
        if outside:
            return ["background_leftovers"]
    return []


def subject_cut_reasons(source_alpha: np.ndarray, framing: str) -> list[str]:
    """Before framing: the matte touching a side of the source means the subject was cut there."""
    reasons = []
    # Bust and half-body shots end at the chest or waist: shoulders and arms may leave the
    # picture low on the sides, so only the upper part of each side counts there.
    side_rows = int(source_alpha.shape[0] * 0.6) if framing in BOTTOM_ANCHORED else source_alpha.shape[0]
    sides = {"top": source_alpha[0, :], "left": source_alpha[:side_rows, 0], "right": source_alpha[:side_rows, -1]}
    if framing not in BOTTOM_ANCHORED:
        sides["bottom"] = source_alpha[-1, :]
    for side, line in sides.items():
        if (line > 128).mean() > 0.04:
            reasons.append(f"subject_cut:{side}")
    return reasons


def validate_shot(rgba: np.ndarray, framing: str) -> list[str]:
    alpha = rgba[..., 3]
    if not np.any(alpha > 0):
        return ["empty"]
    return _border_reasons(alpha, framing) + _frame_reasons(alpha, framing) + _debris_reasons(alpha)
