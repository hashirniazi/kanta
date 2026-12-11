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
    "ALLAH",
    "MASHALLAH",
    "MASHAALLAH",
    "INSHALLAH",
    "SUBHANALLAH",
    "ALHAMDULILLAH",
}

ENGLISH_STOP_PREFIXES = {
    "IN", "ON", "AT", "TO", "OF", "OR", "IS", "IT", "NO", "BY", "AS",
    "WE", "HE", "IF", "GO", "SO", "MY", "UP", "DO", "AN", "BE", "ME",
    "US", "AM", "THE", "AND", "FOR", "NOT", "ARE", "YOU", "CAN", "ALL",
}

SERIES_RE = re.compile(r"\b([A-Z]{2,4})[\s\-]*([0-9]{1,2})[\s\-]+([0-9]{3,4}[A-Z]?)\b")
STD_RE = re.compile(r"\b([A-Z]{1,4})[\s\-]*([0-9]{2,4}[A-Z]?)\b")
SINGLE_HYPHEN_RE = re.compile(r"\b([A-Z]{1,4})\-([0-9]{1,4}[A-Z]?)\b")
PURE_LETTERS_RE = re.compile(r"^[A-Z]{1,4}$")
LETTERS_YEAR_RE = re.compile(r"^([A-Z]{2,4})[\s\-]+([0-9]{2})$")
SERIAL_BOTTOM_RE = re.compile(r"^([0-9]{2,4}[A-Z]?)$")


def normalize_plate(raw: str) -> tuple[str, str]:
    cleaned = _clean_text_strip_noise(raw)

    m_series = SERIES_RE.search(cleaned)
    if m_series:
        a, b, c = m_series.groups()
        return f"{a}{b}{c}", f"{a}-{b}-{c}"

    m_std = STD_RE.search(cleaned)
    if m_std:
        letters, digits = m_std.groups()
        return f"{letters}{digits}", f"{letters}-{digits}"

    m_hyph = SINGLE_HYPHEN_RE.search(cleaned)
    if m_hyph:
        letters, digits = m_hyph.groups()
        return f"{letters}{digits}", f"{letters}-{digits}"

    compact = re.sub(r"[^A-Z0-9]", "", cleaned)
    return compact, cleaned or compact


def _clean_text_strip_noise(text: str) -> str:
    cleaned = re.sub(r"[^A-Z0-9\-\s]", " ", (text or "").upper()).strip()
    kept = []
    for part in re.split(r"\s+", cleaned):
        sub = part.strip("-")
        if not sub or sub in NOISE_WORDS:
            continue
        if "-" in sub:
            pieces = [p for p in sub.split("-") if p and p not in NOISE_WORDS]
            if not pieces:
                continue
            sub = "-".join(pieces)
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
        raw_orig = item.get("text", "")
        cleaned = _clean_text_strip_noise(raw_orig)
        if not cleaned:
            continue
        conf = float(item.get("confidence", 0.0))
        bbox = item.get("bbox")

        for m in SERIES_RE.finditer(cleaned):
            a, b, c = m.groups()
            if a in NOISE_WORDS or a in ENGLISH_STOP_PREFIXES:
                continue
            candidates.append(
                {
                    "plate_key": f"{a}{b}{c}",
                    "display_plate": f"{a}-{b}-{c}",
                    "confidence": conf,
                    "bbox": bbox,
                    "raw_text": raw_orig,
                    "bonus": 15.0,
                }
            )

        for m in STD_RE.finditer(cleaned):
            letters, digits = m.groups()
            if letters in NOISE_WORDS:
                continue
            key = f"{letters}{digits}"
            if letters in ENGLISH_STOP_PREFIXES and key not in known:
                continue
            candidates.append(
                {
                    "plate_key": key,
                    "display_plate": f"{letters}-{digits}",
                    "confidence": conf,
                    "bbox": bbox,
                    "raw_text": raw_orig,
                    "bonus": 0.0,
                }
            )

        for m in SINGLE_HYPHEN_RE.finditer(cleaned):
            letters, digits = m.groups()
            if letters in NOISE_WORDS or letters in ENGLISH_STOP_PREFIXES:
                continue
            candidates.append(
                {
                    "plate_key": f"{letters}{digits}",
                    "display_plate": f"{letters}-{digits}",
                    "confidence": conf,
                    "bbox": bbox,
                    "raw_text": raw_orig,
                    "bonus": 5.0,
                }
            )

    # Stacked two-line Pakistani plate assembly:
    # 1) "ICT" above "902" -> "ICT-902"
    # 2) Punjab two-line "LEB-09" or "LEF 12" above "6635" / "3503" -> "LEB-6635" (and "LEB-09-6635" if known)
    cleaned_items = []
    for item in items:
        cleaned = _clean_text_strip_noise(item.get("text", ""))
        bbox = item.get("bbox")
        if cleaned and bbox:
            cleaned_items.append((cleaned, float(item.get("confidence", 0.0)), bbox, item.get("text", "")))

    for idx_a, (txt_a, conf_a, box_a, raw_a) in enumerate(cleaned_items):
        m_ly = LETTERS_YEAR_RE.match(txt_a)
        is_pure_letters = bool(PURE_LETTERS_RE.match(txt_a))
        if not is_pure_letters and not m_ly:
            continue
        letters_a = m_ly.group(1) if m_ly else txt_a
        year_a = m_ly.group(2) if m_ly else None
        if letters_a in NOISE_WORDS or (letters_a in ENGLISH_STOP_PREFIXES) or not raw_a.strip().isupper():
            continue

        cx_a = box_a["left"] + box_a["width"] / 2.0
        bottom_a = box_a["top"] + box_a["height"]

        for idx_b, (txt_b, conf_b, box_b, raw_b) in enumerate(cleaned_items):
            if idx_a == idx_b or not SERIAL_BOTTOM_RE.match(txt_b):
                continue
            cx_b = box_b["left"] + box_b["width"] / 2.0
            v_gap = box_b["top"] - bottom_a
            max_h = max(box_a["height"], box_b["height"], 0.02)
            max_w = max(box_a["width"], box_b["width"], 0.05)

            if -0.02 <= v_gap <= max_h * 2.2 and abs(cx_a - cx_b) <= max_w * 1.4 + 0.08:
                serial = txt_b.strip()
                merged = _merge_bbox(box_a, box_b)
                min_conf = round(min(conf_a, conf_b), 2)

                # Primary stacked plate (drops small Punjab registration year stamp like LEB-09 -> LEB-6635)
                if not (letters_a in ENGLISH_STOP_PREFIXES and f"{letters_a}{serial}" not in known):
                    candidates.append(
                        {
                            "plate_key": f"{letters_a}{serial}",
                            "display_plate": f"{letters_a}-{serial}",
                            "confidence": min_conf,
                            "bbox": merged,
                            "raw_text": f"{raw_a} / {raw_b}",
                            "bonus": 30.0 if year_a else 18.0,
                        }
                    )
                if year_a:
                    candidates.append(
                        {
                            "plate_key": f"{letters_a}{year_a}{serial}",
                            "display_plate": f"{letters_a}-{year_a}-{serial}",
                            "confidence": min_conf,
                            "bbox": merged,
                            "raw_text": f"{raw_a} / {raw_b}",
                            "bonus": 22.0,
                        }
                    )

    # Also support side-by-side horizontal assembly ("ICT" next to "DK 520" or "LEF" next to "3503")
    for idx_a, (txt_a, conf_a, box_a, raw_a) in enumerate(cleaned_items):
        if not PURE_LETTERS_RE.match(txt_a) or txt_a in NOISE_WORDS or txt_a in ENGLISH_STOP_PREFIXES:
            continue
        cy_a = box_a["top"] + box_a["height"] / 2.0
        right_a = box_a["left"] + box_a["width"]
        for idx_b, (txt_b, conf_b, box_b, raw_b) in enumerate(cleaned_items):
            if idx_a == idx_b or not SERIAL_BOTTOM_RE.match(txt_b):
                continue
            cy_b = box_b["top"] + box_b["height"] / 2.0
            h_gap = box_b["left"] - right_a
            max_h = max(box_a["height"], box_b["height"], 0.02)
            if -0.01 <= h_gap <= max_h * 2.5 and abs(cy_a - cy_b) <= max_h * 0.7:
                serial = txt_b.strip()
                candidates.append(
                    {
                        "plate_key": f"{txt_a}{serial}",
                        "display_plate": f"{txt_a}-{serial}",
                        "confidence": round(min(conf_a, conf_b), 2),
                        "bbox": _merge_bbox(box_a, box_b),
                        "raw_text": f"{raw_a} {raw_b}",
                        "bonus": 12.0,
                    }
                )

    best_by_key: dict[str, dict[str, Any]] = {}
    for cand in candidates:
        key = cand["plate_key"]
        area = _bbox_area(cand.get("bbox"))
        score = cand["confidence"] * (0.7 + 0.3 * min(area * 25.0, 1.0)) + cand.get("bonus", 0.0)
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
