import re
from typing import Any

NOISE_WORDS = {
    "PUNJAB",
    "ISLAMABAD",
    "SINDH",
    "BALOCHISTAN",
    "KHYBER",
    "PAKHTUNKHWA",
    "PAKISTAN",
    "PAK",
    "GOVT",
    "GOVERNMENT",
    "EXCISE",
    "TAXATION",
    "ETNC",
    "MODEL",
    "SYNTHETIC",
    "DEMO",
    "TRUCK",
    "KANTA",
    "VEHICLE",
    "WEIGHT",
    "HEAVY",
    "PRIVATE",
    "PUBLIC",
    "MOTOR",
    "CAR",
    "COMMERCIAL",
    "NORTH",
    "SOUTH",
    "CAPITAL",
    "TERRITORY",
}

SERIES_RE = re.compile(r"\b([A-Z]{2,4})[\s\-]*([0-9]{1,2})[\s\-]+([0-9]{3,4})\b")
STD_RE = re.compile(r"\b([A-Z]{2,4})[\s\-]*([0-9]{1,4})\b")
PURE_LETTERS_RE = re.compile(r"^[A-Z]{2,4}$")
PURE_DIGITS_RE = re.compile(r"^(?:[0-9]{1,4}|[0-9]{1,2}[\s\-]+[0-9]{3,4})$")


def normalize_plate(raw: str) -> tuple[str, str]:
    cleaned = re.sub(r"[^A-Z0-9\-\s]", " ", (raw or "").upper()).strip()
    tokens = [t for t in re.split(r"\s+", cleaned) if t and t not in NOISE_WORDS]
    joined = " ".join(tokens)

    m_series = SERIES_RE.search(joined)
    if m_series:
        a, b, c = m_series.groups()
        return f"{a}{b}{c}", f"{a}-{b}-{c}"

    m_std = STD_RE.search(joined)
    if m_std:
        letters, digits = m_std.groups()
        return f"{letters}{digits}", f"{letters}-{digits}"

    compact = re.sub(r"[^A-Z0-9]", "", joined)
    return compact, cleaned or compact


def _clean_text_strip_noise(text: str) -> str:
    cleaned = re.sub(r"[^A-Z0-9\-\s]", " ", (text or "").upper()).strip()
    kept = []
    for part in re.split(r"\s+", cleaned):
        sub = part.strip("-")
        if not sub or sub in NOISE_WORDS:
            continue
        kept.append(sub)
    return " ".join(kept)


def _merge_bbox(b1: dict[str, float] | None, b2: dict[str, float] | None) -> dict[str, float] | None:
    if not b1:
        return b2
    if not b2:
        return b1
    left = min(b1["left"], b2["left"])
    top = min(b1["top"], b2["top"])
    right = max(b1["left"] + b1["width"], b2["left"] + b2["width"])
    bottom = max(b1["top"] + b1["height"], b2["top"] + b2["height"])
    return {
        "left": round(left, 4),
        "top": round(top, 4),
        "width": round(right - left, 4),
        "height": round(bottom - top, 4),
    }


def _bbox_area(bbox: dict[str, float] | None) -> float:
    if not bbox:
        return 0.0
    return max(0.0, float(bbox.get("width", 0.0)) * float(bbox.get("height", 0.0)))


def parse_plate_detections(
    detections: dict[str, Any],
    known_plate_keys: set[str] | None = None,
) -> dict[str, Any]:
    lines = detections.get("lines", []) or []
    words = detections.get("words", []) or []
    known = {k.upper() for k in (known_plate_keys or set()) if k}

    items = lines + words
    candidates: list[dict[str, Any]] = []

    for item in items:
        cleaned = _clean_text_strip_noise(item.get("text", ""))
        if not cleaned:
            continue
        conf = float(item.get("confidence", 0.0))
        bbox = item.get("bbox")

        for m in SERIES_RE.finditer(cleaned):
            a, b, c = m.groups()
            candidates.append(
                {
                    "plate_key": f"{a}{b}{c}",
                    "display_plate": f"{a}-{b}-{c}",
                    "confidence": conf,
                    "bbox": bbox,
                    "raw_text": item.get("text", ""),
                }
            )

        for m in STD_RE.finditer(cleaned):
            letters, digits = m.groups()
            if letters in NOISE_WORDS:
                continue
            candidates.append(
                {
                    "plate_key": f"{letters}{digits}",
                    "display_plate": f"{letters}-{digits}",
                    "confidence": conf,
                    "bbox": bbox,
                    "raw_text": item.get("text", ""),
                }
            )

    # Stacked two-line Pakistani plate assembly (e.g. "ICT" over "902")
    cleaned_items = []
    for item in items:
        cleaned = _clean_text_strip_noise(item.get("text", ""))
        bbox = item.get("bbox")
        if cleaned and bbox:
            cleaned_items.append((cleaned, float(item.get("confidence", 0.0)), bbox, item.get("text", "")))

    for idx_a, (txt_a, conf_a, box_a, raw_a) in enumerate(cleaned_items):
        if not PURE_LETTERS_RE.match(txt_a) or txt_a in NOISE_WORDS:
            continue
        cx_a = box_a["left"] + box_a["width"] / 2.0
        bottom_a = box_a["top"] + box_a["height"]
        for idx_b, (txt_b, conf_b, box_b, raw_b) in enumerate(cleaned_items):
            if idx_a == idx_b or not PURE_DIGITS_RE.match(txt_b):
                continue
            cx_b = box_b["left"] + box_b["width"] / 2.0
            v_gap = box_b["top"] - bottom_a
            max_h = max(box_a["height"], box_b["height"], 0.02)
            max_w = max(box_a["width"], box_b["width"], 0.05)
            if -0.02 <= v_gap <= max_h * 2.2 and abs(cx_a - cx_b) <= max_w * 1.4 + 0.08:
                digits_clean = re.sub(r"\s+", "-", txt_b.strip())
                digits_key = re.sub(r"[^0-9]", "", digits_clean)
                candidates.append(
                    {
                        "plate_key": f"{txt_a}{digits_key}",
                        "display_plate": f"{txt_a}-{digits_clean}",
                        "confidence": round(min(conf_a, conf_b), 2),
                        "bbox": _merge_bbox(box_a, box_b),
                        "raw_text": f"{raw_a} / {raw_b}",
                    }
                )

    best_by_key: dict[str, dict[str, Any]] = {}
    for cand in candidates:
        key = cand["plate_key"]
        area = _bbox_area(cand.get("bbox"))
        score = cand["confidence"] * (0.7 + 0.3 * min(area * 25.0, 1.0))
        if key in known:
            score += 1000.0
        cand["score"] = round(score, 2)
        prev = best_by_key.get(key)
        if prev is None or cand["score"] > prev["score"]:
            best_by_key[key] = cand

    raw_lines = [l.get("text", "") for l in lines if l.get("text")]

    if not best_by_key:
        return {
            "plate_key": "",
            "display_plate": "UNREADABLE",
            "confidence": 0.0,
            "bbox": None,
            "raw_text": " | ".join(raw_lines),
            "raw_lines": raw_lines,
            "tokens": lines[:12],
        }

    winner = max(best_by_key.values(), key=lambda c: c["score"])
    return {
        "plate_key": winner["plate_key"],
        "display_plate": winner["display_plate"],
        "confidence": round(float(winner["confidence"]), 2),
        "bbox": winner.get("bbox"),
        "raw_text": winner.get("raw_text", ""),
        "raw_lines": raw_lines,
        "tokens": lines[:12],
    }
