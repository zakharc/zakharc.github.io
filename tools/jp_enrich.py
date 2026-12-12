#!/usr/bin/env python3
"""Enrich japan/data/trip.json in place (idempotent — re-running yields the same file).

Adds
  days[]:   code  (station badge, e.g. "OS05"), scene (art/3D scene id), focus (ordered 3D camera focus keys)
  items[] and options[]:  open = {d:[["HH:MM","HH:MM"],…], last?:"HH:MM", closedDays?:[0-6 Sun=0],
                                  closedHolidays?:true, byDay?:{"0":[[…]]} (weekday overrides),
                                  hol?:[[…]] (national-holiday hours), holidayNote?:"…"}
            parsed from the free-text `hours` / `closed` — conservatively: approximate ("≈", "check", "varies",
            "roughly"), multi-venue or irregular texts get no `open` (→ isOpenAt says 'unknown').
  stays[]:  jaName, addrJa (Japanese postal address, booked stays only)
Usage: python3 tools/jp_enrich.py [path/to/trip.json]
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "japan", "data", "trip.json")

HM = r"(?:[01]\d|2[0-4]):[0-5]\d"
DASH = r"\s*[–-]\s*"
WD = {"sun": 0, "mon": 1, "tue": 2, "wed": 3, "thu": 4, "fri": 5, "sat": 6}
MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
TRIP_MONTHS = {4, 5}  # 29 Apr – 13 May

# ---------- stations / scenes / focus -------------------------------------------------------------
CITY_CODE = {"Tokyo": "TK", "Osaka": "OS", "Kyoto": "KY", "Munich": "MU"}
CITY_SCENE = {"Tokyo": "tokyo", "Osaka": "osaka", "Kyoto": "kyoto"}
# candidate focus keys per day (3D camera), ordered below by where they first appear in the day's stops
FOCUS = {
    "j0": ["muc", "hnd"], "j1": ["tsukiji", "ginza"], "j2": ["sensoji", "skytree"], "j3": ["meiji", "shibuya"],
    "j4": ["dotonbori"], "j5": ["castle", "tsutenkaku", "umeda"], "j6": ["himeji", "kobe"], "j7": ["todaiji", "deer"],
    "j8": ["gion", "pontocho"], "j9": ["kiyomizu", "yasaka"], "j10": ["arashiyama", "kinkakuji"], "j11": ["inari"],
    "j12": ["bay", "teamlab"], "j13": ["nezu", "tower"], "j14": ["hnd", "muc"],
}
FOCUS_RX = {
    "tsukiji": r"Tsukiji", "ginza": r"Ginza", "sensoji": r"Sensō-ji|Kaminarimon", "skytree": r"Skytree",
    "meiji": r"Meiji", "shibuya": r"Shibuya", "bay": r"Toyosu|Rainbow|Odaiba", "teamlab": r"teamLab",
    "nezu": r"Nezu", "tower": r"Tokyo Tower", "dotonbori": r"Dōtonbori", "castle": r"Osaka Castle",
    "tsutenkaku": r"Tsūtenkaku", "umeda": r"Umeda", "himeji": r"Himeji", "kobe": r"Kobe|Kitano|Meriken",
    "todaiji": r"Tōdai-ji", "deer": r"deer", "gion": r"Gion|Yasaka Shrine|Hanamikōji", "pontocho": r"Pontochō",
    "kiyomizu": r"Kiyomizu-dera", "yasaka": r"Sannenzaka|Yasaka-dōri|Yasaka pagoda", "arashiyama": r"Arashiyama|Bamboo",
    "kinkakuji": r"Kinkaku", "inari": r"Inari",
}

def day_trip(d):
    stops = [it for it in d["items"] if it.get("kind") != "transit"]
    if not stops:
        return None
    n = lambda rx: sum(1 for it in stops if re.search(rx, (it.get("area") or "") + " " + (it.get("title") or ""), re.I))
    if n(r"himeji|kobe") * 2 >= len(stops):
        return "himeji"
    if n(r"\bnara\b") * 2 >= len(stops):
        return "nara"
    return None

def enrich_day(d, i, last):
    flight = any(it.get("kind") == "flight" for it in d["items"])
    trip = day_trip(d)
    if flight and i in (0, last):
        code, scene = "MU", ("flight-out" if i == 0 else "flight-home")
    elif trip == "himeji":
        code, scene = "HM", "himeji-kobe"
    elif trip == "nara":
        code, scene = "NR", "nara"
    else:
        code, scene = CITY_CODE.get(d["city"], d["city"][:2].upper()), CITY_SCENE.get(d["city"], "tokyo")
        if d["city"] == "Tokyo" and re.search(r"\bbay\b", d.get("title", ""), re.I):
            scene = "tokyo-bay"
    d["code"] = f"{code}{i:02d}"
    d["scene"] = scene
    keys = FOCUS.get(d["id"], [])
    stops = [it for it in d["items"] if it.get("kind") not in ("transit", "stay")]
    def first(k):
        rx = FOCUS_RX.get(k)
        for n, it in enumerate(stops):
            if rx and re.search(rx, it.get("title", "")):
                return n
        return 999 + keys.index(k)
    d["focus"] = sorted(keys, key=first)

# ---------- opening hours ----------------------------------------------------------------------------
def months_cover_trip(a, b):
    """'Mar–Nov' style season (inclusive, may wrap) covers the whole trip."""
    ia, ib = MONTHS.index(a[:3].lower()) + 1, MONTHS.index(b[:3].lower()) + 1
    rng = set(range(ia, ib + 1)) if ia <= ib else set(range(ia, 13)) | set(range(1, ib + 1))
    return TRIP_MONTHS <= rng

def parse_closed(text):
    """→ (closedDays, closedHolidays) or None if not a clean weekly closure. Annual closures (Dec/Jan) are ignored."""
    if not text:
        return [], False
    t = text.strip()
    if re.fullmatch(r"(?:\d{1,2}\s*)?(?:[–-]\s*)?\d{1,2}\s*(?:Dec|Jan)(?:\s*[–-]\s*\d{1,2}\s*(?:Dec|Jan))?", t):
        return [], False  # New-Year closure, outside the trip
    m = re.fullmatch(r"(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[a-z]*days?(?:\s*\((?:open daily only [^)]*)\))?", t, re.I)
    if m:
        return [WD[m.group(1).lower()]], False
    return None

def parse_range_text(s):
    """'09:00–17:00 (last entry 16:30)' (+ optional season covering the trip) → (ranges, last) or None."""
    s = s.strip()
    s = re.sub(r"^(?:Main tower|Museum|Garden|Grounds|Park|Main Hall)\s+", "", s)
    m = re.fullmatch(rf"(?:(?P<sa>[A-Z][a-z]{{2}})[–-](?P<sb>[A-Z][a-z]{{2}})\s+)?(?P<a>{HM}){DASH}(?P<b>{HM})"
                     rf"(?:\s*\((?:(?P<pa>[A-Z][a-z]{{2}})[–-](?P<pb>[A-Z][a-z]{{2}})(?:;\s*)?)?(?:last (?:entry|order) (?P<last>{HM}))?\))?", s)
    if not m:
        return None
    for a, b in ((m.group("sa"), m.group("sb")), (m.group("pa"), m.group("pb"))):
        if a and not months_cover_trip(a, b):
            return None
    return [[m.group("a"), m.group("b")]], m.group("last")

def parse_open(hours, closed):
    if not hours or re.search(r"≈|check|var(?:y|ies)|roughly|irregular|most |late|hours vary|by reservation|sessions", hours, re.I):
        return None
    if closed and re.search(r"irregular|check|some |:", closed, re.I):
        return None
    cd = parse_closed(closed)
    if cd is None:
        return None
    closed_days, closed_hol = cd
    h = hours.strip()
    # an inline weekly closure: "…; closed Mon" / "…; closed Wednesdays"
    m = re.search(r";\s*closed (Sun|Mon|Tue|Wed|Thu|Fri|Sat)[a-z]*$", h, re.I)
    if m:
        closed_days = sorted(set(closed_days) | {WD[m.group(1).lower()]})
        h = h[:m.start()].strip()
    if re.fullmatch(r"(?:(?:Park|Shrine|Grounds)\s+)?(?:always(?: open)?|24 h)(?:; [A-Z][\w-]* always open)?", h, re.I):
        o = {"d": [["00:00", "24:00"]]}
    else:
        bare = re.sub(r"\([^)]*\)", "", h)
        if ";" in bare or "," in bare:
            return None
        r = parse_range_text(h)
        if not r:
            return None
        o = {"d": r[0]}
        if r[1]:
            o["last"] = r[1]
    if closed_days:
        o["closedDays"] = closed_days
    if closed_hol:
        o["closedHolidays"] = True
    return o

# Texts the generic parser rightly refuses but that are unambiguous to a human; applied only while the source
# text is unchanged (so an edited `hours` never keeps stale structure).
OVERRIDES = {
    ("Fri–Sun & holidays 08:00–23:00; Mon–Thu 08:00–21:00", None):
        {"d": [["08:00", "21:00"]], "byDay": {"0": [["08:00", "23:00"]], "5": [["08:00", "23:00"]], "6": [["08:00", "23:00"]]},
         "hol": [["08:00", "23:00"]]},
    ("Weekdays 11:00–19:00; weekends & holidays 10:30–19:00", None):
        {"d": [["11:00", "19:00"]], "byDay": {"0": [["10:30", "19:00"]], "6": [["10:30", "19:00"]]}, "hol": [["10:30", "19:00"]]},
    ("09:00–18:00 (last entry 17:30) from 15 Mar to 10 Jun", "Mondays (open daily only 25 Mar–24 Apr & 1–15 Nov)"):
        {"d": [["09:00", "18:00"]], "last": "17:30", "closedDays": [1]},
    ("South observatory 09:30–22:00 (last entry 21:30); North to 17:30", "South: 1st & 3rd Tuesdays; North: 2nd & 4th Mondays"):
        None,  # monthly-nth closures — leave unknown
    ("09:00–17:00 (last entry 16:00); may be extended in Golden Week", "29–30 Dec"):
        {"d": [["09:00", "17:00"]], "last": "16:00", "holidayNote": "May stay open later in Golden Week"},
    ("Mar–Oct 06:30–17:30; special worship 09:00–16:00", None): {"d": [["06:30", "17:30"]]},
    ("May: 05:00–18:10 (gates follow sunrise/sunset)", None): {"d": [["05:00", "18:10"]]},
    ("06:00–18:00 (until 18:30 Jul–Aug; longer during night illuminations)", None): {"d": [["06:00", "18:00"]]},
    ("11:00–15:30 (last order 14:30), 17:00–21:30", "Irregular (check the monthly calendar)"): None,
    ("Garden 08:45–17:30 (last entry 17:15); interior tours 09:30–16:10", None): {"d": [["08:45", "17:30"]], "last": "17:15"},
    ("10:00–17:30 (café last entry 16:00)", None): {"d": [["10:00", "17:30"]]},
    ("08:00–22:00 (last entry 21:00); runs until end of 2027", None): {"d": [["08:00", "22:00"]], "last": "21:00"},
    ("11:00–22:00 (last order 21:00); no weekly closing day since 2026", None): {"d": [["11:00", "22:00"]], "last": "21:00"},
    ("Always; Hōzen-ji always open", None): {"d": [["00:00", "24:00"]]},
    ("07:00–17:00 (Sun 08:00–16:00); closed Wednesdays", None): {"d": [["07:00", "17:00"]], "byDay": {"0": [["08:00", "16:00"]]}, "closedDays": [3]},
    ("11:00–22:00 (Sat–Sun to 21:30); queue, online waitlist", None): {"d": [["11:00", "22:00"]], "byDay": {"0": [["11:00", "21:30"]], "6": [["11:00", "21:30"]]}},
    ("11:00–22:00 (Sat–Sun to 21:30)", None): {"d": [["11:00", "22:00"]], "byDay": {"0": [["11:00", "21:30"]], "6": [["11:00", "21:30"]]}},
    ("09:30–17:00 (Fri & Sat to 20:00); closed Mon", None): {"d": [["09:30", "17:00"]], "byDay": {"5": [["09:30", "20:00"]], "6": [["09:30", "20:00"]]}, "closedDays": [1]},
    ("Roughly 05:00–14:00; most shops 07:00–14:00", "Sundays, national holidays and most Toyosu market holidays (many shops)"):
        {"d": [["07:00", "14:00"]], "closedDays": [0], "closedHolidays": True},
    ("05:00–17:00 on market days (tuna auction ≈05:30–06:30); rooftop 05:00–23:00",
     "Sundays, national holidays and most Wednesdays (12 May 2027 is a Wednesday closure); open today (Tue)"):
        {"d": [["05:00", "17:00"]], "closedDays": [0, 3], "closedHolidays": True},
    ("Yoshikien 09:00–17:00; Isuien 09:30–16:30", "Isuien: Tuesdays"): None,
    ("Shop 09:30–18:00; tea room 10:00–18:00 (last order 17:30)", "Mondays"):
        {"d": [["09:30", "18:00"]], "closedDays": [1]},
    ("Weekdays 11:00–15:00, 17:00–22:00 (last order 21:00)", None): None,  # weekend hours unknown
}

def open_for(x):
    key = (x.get("hours"), x.get("closed"))
    if key in OVERRIDES:
        o = OVERRIDES[key]
    else:
        o = parse_open(x.get("hours"), x.get("closed"))
    if o is None:
        x.pop("open", None)
    else:
        x["open"] = json.loads(json.dumps(o))
    return o is not None

# ---------- stays ---------------------------------------------------------------------------------
STAY_JA = {  # booked stays only; postal addresses verified against the hotels' Japanese listings
    "stay-osaka": {"jaName": "ホテルフォルツァ大阪北浜", "addrJa": "〒541-0042 大阪府大阪市中央区今橋2-2-21"},
    "stay-kyoto": {"jaName": "ホテルSUI京都清水", "addrJa": "〒605-0901 京都府京都市東山区朱雀町423"},
    "stay-tokyo-2": {"jaName": "ホテルJALシティ東京 豊洲", "addrJa": "〒135-0061 東京都江東区豊洲6-4-20"},
}

def main():
    raw = open(PATH, encoding="utf-8").read()
    trip = json.loads(raw)
    days = trip["days"]
    n_open = n_total = 0
    for i, d in enumerate(days):
        enrich_day(d, i, len(days) - 1)
        for it in d["items"]:
            if it.get("hours") or it.get("closed"):
                n_total += 1
                n_open += open_for(it)
            for o in it.get("options", []):
                if o.get("hours"):
                    n_total += 1
                    n_open += open_for(o)
    for s in trip.get("stays", []):
        extra = STAY_JA.get(s["id"])
        if extra and s.get("booked"):
            s.update(extra)
    out = json.dumps(trip, ensure_ascii=False, indent=1) + "\n"
    if out != raw:
        open(PATH, "w", encoding="utf-8").write(out)
    print(f"trip.json: {len(days)} days coded · open hours structured for {n_open}/{n_total} items+options · "
          f"{'updated' if out != raw else 'unchanged'}")

if __name__ == "__main__":
    main()
