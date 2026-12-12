#!/usr/bin/env python3
"""Inject trip data into korea.html, version its assets and the review URL, stamp the build
into korea.html, the hub (index.html) and japan/index.html (if present), and write the KML."""
import json, os, re, html, hashlib

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
DATA = os.path.join(ROOT, "data")

meta = json.load(open(os.path.join(DATA, "meta.json")))
days = json.load(open(os.path.join(DATA, "days-a.json"))) + json.load(open(os.path.join(DATA, "days-b.json")))
commutes = json.load(open(os.path.join(DATA, "commutes.json")))
quiz = json.load(open(os.path.join(DATA, "quiz.json")))
for i, q in enumerate(quiz): q["id"] = f"q{i}"
explore_path = os.path.join(DATA, "explore.json")
explore = json.load(open(explore_path)) if os.path.exists(explore_path) else []
trip = dict(meta, days=days, commutes=commutes, quiz=quiz, explore=explore)

# ---- inject into korea.html (the Korea app; the root index.html is the trip hub)
idx_path = os.path.join(ROOT, "korea.html")
src = open(idx_path, encoding="utf-8").read()
blob = json.dumps(trip, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
new = re.sub(r'(<script type="application/json" id="trip-data">).*?(</script>)', lambda m: m.group(1) + blob + m.group(2), src, count=1, flags=re.S)
assert new != src or blob in src, "trip-data block not found in korea.html"
import datetime as _dt
stamp = _dt.datetime.now(_dt.timezone.utc).strftime("%Y%m%d-%H%M%S")
new = re.sub(r'<meta name="build" content="[^"]*">', f'<meta name="build" content="{stamp}">', new, count=1)
scene_path = os.path.join(ROOT, "place-scenes.js")
scene_version = hashlib.sha256(open(scene_path, "rb").read()).hexdigest()[:12]
new, imports = re.subn(
    r"(import \{createPlaceScenes\} from '\./place-scenes\.js)(?:\?v=[^']*)?(';)",
    lambda m: m.group(1) + "?v=" + scene_version + m.group(2), new, count=1)
assert imports == 1, "place-scenes import not found in korea.html"
for asset, attr in (("experience.css", "href"), ("experience.js", "src"), ("novartis-game.js", "src"), ("trip-map.js", "src")):
    version = hashlib.sha256(open(os.path.join(ROOT, asset), "rb").read()).hexdigest()[:12]
    new, tags = re.subn(
        r'(' + attr + r'="' + re.escape(asset) + r')(?:\?v=[^"]*)?(")',
        lambda m: m.group(1) + "?v=" + version + m.group(2), new, count=1)
    assert tags == 1, asset + " tag not found in korea.html"
motion_path = os.path.join(ROOT, "scene-motion.js")
motion_version = hashlib.sha256(open(motion_path, "rb").read()).hexdigest()[:12]
new, motion_imports = re.subn(
    r"(from '\./scene-motion\.js)(?:\?v=[^']*)?(';)",
    lambda m: m.group(1) + "?v=" + motion_version + m.group(2), new, count=1)
assert motion_imports == 1, "scene-motion import not found in korea.html"
open(idx_path, "w", encoding="utf-8").write(new)
# ---- Japan asset versioning (content hashes; idempotent — re-running only replaces existing ?v=)
JAPAN = os.path.normpath(os.path.join(ROOT, "japan"))
def _sha(path):
    return hashlib.sha256(open(path, "rb").read()).hexdigest()[:12]
def _local(spec):
    return not re.match(r'^(?:[a-z][\w+.-]*:|//|/)', spec, re.I)
_IMPORT_RES = (
    re.compile(r'''\b(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]'''),   # import x from '…' / export … from '…'
    re.compile(r'''\bimport\s*['"]([^'"]+)['"]'''),                                 # import '…'
    re.compile(r'''\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)'''),                       # import('…')
)
def _module_specs(src):
    out = []
    for rx in _IMPORT_RES:
        out += rx.findall(src)
    return out
ROOT_N = os.path.normpath(ROOT)
def _japan_key(abs_path):
    rel = os.path.relpath(abs_path, JAPAN).replace(os.sep, "/")
    return rel if rel.startswith("../") else "./" + rel
def version_japan(page):
    def _attr(m):
        asset = os.path.join(JAPAN, m.group(2))
        if not os.path.exists(asset):
            return m.group(0)
        return m.group(1) + m.group(2) + "?v=" + _sha(asset) + m.group(3)
    page = re.sub(r'((?:src|href)=")((?:[\w-]+/)*[\w.-]+\.(?:js|mjs|css))(?:\?v=[^"]*)?(")', _attr, page)
    im = re.search(r'(<script type="importmap"[^>]*>)(.*?)(</script>)', page, re.S)
    if not im:
        return page
    imports = (json.loads(im.group(2) or "{}") or {}).get("imports", {})
    # roots: module scripts / modulepreloads of the page + local importmap targets
    todo = [os.path.join(JAPAN, p) for p in re.findall(r'<(?:script type="module" src|link rel="modulepreload" href)="([^"?]+)', page)]
    out = {}
    for key, val in imports.items():
        path = val.split("?")[0]
        if _local(path) and os.path.exists(os.path.join(JAPAN, path)):
            out[key] = path + "?v=" + _sha(os.path.join(JAPAN, path))
            todo.append(os.path.normpath(os.path.join(JAPAN, path)))
        elif _local(path):
            print("note: importmap entry", key, "points at a missing file — dropped from the built map")
        else:
            out[key] = val
    seen = set()
    while todo:
        f = os.path.normpath(todo.pop())
        # shared modules outside japan/ (e.g. ../scene-motion.js) are versioned too, but never anything outside the repo
        if f in seen or not os.path.isfile(f) or not f.startswith(ROOT_N + os.sep) or os.sep + ".git" + os.sep in f:
            continue
        seen.add(f)
        key = _japan_key(f)
        if key not in out:
            out[key] = key + "?v=" + _sha(f)
        for spec in _module_specs(open(f, encoding="utf-8").read()):
            spec = spec.split("?")[0]
            if spec.startswith("./") or spec.startswith("../"):
                todo.append(os.path.join(os.path.dirname(f), spec))
            elif spec in imports:
                pass  # bare specifier, already versioned above
    blob = json.dumps({"imports": dict(sorted(out.items()))}, ensure_ascii=False, separators=(",", ":"))
    page = page[:im.start()] + im.group(1) + blob + im.group(3) + page[im.end():]
    # modulepreload exactly the static import graph of the entry module(s): no waterfall, nothing lazy (3D, art for
    # posters, scenes, vendor) on the critical path. Existing modulepreload links are replaced, so re-runs are stable.
    entries = re.findall(r'<script type="module" src="([^"?]+)', page)
    static, stack = [], [os.path.normpath(os.path.join(JAPAN, e)) for e in entries]
    while stack:
        f = stack.pop(0)
        if f in static or not os.path.isfile(f) or not f.startswith(ROOT_N + os.sep):
            continue
        static.append(f)
        src = open(f, encoding="utf-8").read()
        for spec in _IMPORT_RES[0].findall(src) + _IMPORT_RES[1].findall(src):
            spec = spec.split("?")[0]
            if spec.startswith(("./", "../")):
                stack.append(os.path.normpath(os.path.join(os.path.dirname(f), spec)))
    links = "".join(f'<link rel="modulepreload" href="{out.get(_japan_key(f), _japan_key(f))}">\n' for f in static)
    page = re.sub(r'<link rel="modulepreload" href="[^"]*">\n?', "", page)
    im = re.search(r'<script type="importmap"[^>]*>.*?</script>\n?', page, re.S)
    return page[:im.end()] + links + page[im.end():]

def write_japan_sw(page, build):
    """Fill japan/sw.js: BUILD (cache name) + ASSETS (precache list = the page's hashed URLs, importmap targets,
    icons, manifest, data, vendor files). Replaces the two declarations, so re-running never appends."""
    sw_path = os.path.join(JAPAN, "sw.js")
    if not os.path.exists(sw_path):
        return
    assets = re.findall(r'(?:src|href)="((?:[\w-]+/)*[\w.-]+\.(?:js|mjs|css)\?v=[\w]+)"', page)
    im = re.search(r'<script type="importmap"[^>]*>(.*?)</script>', page, re.S)
    if im:
        assets += [v for v in json.loads(im.group(1) or "{}").get("imports", {}).values() if _local(v)]
    for sub in ("icons", "vendor"):
        d = os.path.join(JAPAN, sub)
        if os.path.isdir(d):
            for f in sorted(os.listdir(d)):
                if f.startswith(".") or f == "og.png":  # og.png is for link previews only
                    continue
                key = "./" + sub + "/" + f
                if not any(a.split("?")[0] in (key, key[2:]) for a in assets):
                    assets.append(key)
    # web fonts: <link rel=preload as=font> in the page and url(…woff2) inside the linked stylesheets
    fonts = re.findall(r'<link rel="preload" href="([^"?]+\.woff2)"', page)
    for css in re.findall(r'<link rel="stylesheet" href="([^"?]+\.css)', page):
        cp = os.path.join(JAPAN, css)
        if os.path.isfile(cp):
            for u in re.findall(r'url\(["\']?([^"\')?]+\.woff2)', open(cp, encoding="utf-8").read()):
                fonts.append(os.path.relpath(os.path.normpath(os.path.join(os.path.dirname(cp), u)), JAPAN).replace(os.sep, "/"))
    for ft in fonts:
        if os.path.isfile(os.path.normpath(os.path.join(JAPAN, ft))):
            assets.append(ft if ft.startswith("../") else "./" + ft.lstrip("./"))
    assets += ["./manifest.webmanifest", "./data/trip.json"]
    norm = sorted({a if a.startswith(("./", "../")) else "./" + a for a in assets})
    src = open(sw_path, encoding="utf-8").read()
    new, n1 = re.subn(r"^const BUILD = '[^']*';", f"const BUILD = '{build}';", src, count=1, flags=re.M)
    new, n2 = re.subn(r"^const ASSETS = \[.*?\];", "const ASSETS = " + json.dumps(norm, separators=(",", ":")).replace('"', "'") + ";", new, count=1, flags=re.M | re.S)
    assert n1 == 1 and n2 == 1, "BUILD / ASSETS declarations not found in japan/sw.js"
    if new != src:
        open(sw_path, "w", encoding="utf-8").write(new)

# ---- same build stamp in the hub and (once it exists) the Japan app; deploy.sh waits for the hub's stamp
# ROAMEO_SKIP_JAPAN_STAMP=1 leaves japan/index.html alone (e.g. while another session is editing it)
stamped = [("index.html", True)] + ([] if os.environ.get("ROAMEO_SKIP_JAPAN_STAMP") else [(os.path.join("japan", "index.html"), False)])
for rel, required in stamped:
    page_path = os.path.join(ROOT, rel)
    if not os.path.exists(page_path):
        assert not required, rel + " is missing"
        continue
    page = open(page_path, encoding="utf-8").read()
    page, stamps = re.subn(r'<meta name="build" content="[^"]*">', f'<meta name="build" content="{stamp}">', page, count=1)
    # Japan's own assets get a content hash so phones never keep a stale copy:
    #   src="app.js" / href="ui.css" attributes directly, and every ES module reachable from the page
    #   (static `import … from './x.js'`, `import './x.js'`, dynamic `import('./x.js')`, importmap entries)
    #   through the page's <script type="importmap"> — so module files themselves are never rewritten.
    if rel.startswith("japan"):
        page = version_japan(page)
        write_japan_sw(page, stamp)
    if stamps:
        open(page_path, "w", encoding="utf-8").write(page)
    else:
        assert not required, 'build meta tag not found in ' + rel
        print("note:", rel, "has no <meta name=\"build\"> yet — not stamped")
review_path = os.path.join(ROOT, "visual-review", "index.html")
review = open(review_path, encoding="utf-8").read()
review, frames = re.subn(
    r'(\.\./korea\.html\?visual-preview=1)(?:&v=[^"]*)?',
    lambda m: m.group(1) + "&v=" + stamp, review, count=1)
assert frames == 1, "visual review iframe not found"
open(review_path, "w", encoding="utf-8").write(review)
open(os.path.join(ROOT, ".build-stamp"), "w").write(stamp)
print("korea.html:", len(new), "bytes · build", stamp)

# ---- KML
hotels = meta["hotels"]
def resolve(o):
    if "place" in o:
        return dict(hotels[o["place"]], **{k: v for k, v in o.items() if k != "place"})
    return o
def fmt_day(d):
    import datetime
    return datetime.date.fromisoformat(d).strftime("%a %d %b")
COL = {"Seoul": "ff e6 5f 4f".replace(" ", ""), "Busan": "ffa79a0e"}  # aabbggrr
def esc(s): return html.escape(str(s or ""), quote=False)

stays = []  # group consecutive days by base
for d in days:
    if stays and stays[-1]["base"] == d["base"]:
        stays[-1]["days"].append(d)
    else:
        stays.append({"base": d["base"], "days": [d]})

out = ['<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>',
       f'<name>{esc(meta["title"])} for two, 28 Oct – 7 Nov 2026</name>',
       f'<description>{esc(meta["budgetLine"])} Options are marked "(option)" / "(food option)".</description>']
for city, col in COL.items():
    out.append(f'<Style id="{city}"><IconStyle><color>{col}</color><scale>1.1</scale><Icon><href>https://maps.google.com/mapfiles/kml/paddle/wht-blank.png</href></Icon></IconStyle></Style>')
    out.append(f'<Style id="{city}-opt"><IconStyle><color>{col}</color><scale>0.9</scale><Icon><href>https://maps.google.com/mapfiles/kml/paddle/wht-circle.png</href></Icon></IconStyle></Style>')
    out.append(f'<Style id="{city}-food"><IconStyle><color>ff179ad5</color><scale>0.9</scale><Icon><href>https://maps.google.com/mapfiles/kml/paddle/wht-circle.png</href></Icon></IconStyle></Style>')
out.append('<Style id="hotel"><IconStyle><color>ff2a2a2a</color><scale>1.2</scale><Icon><href>https://maps.google.com/mapfiles/kml/paddle/wht-stars.png</href></Icon></IconStyle></Style>')

def placemark(p, name, style, desc):
    return (f'<Placemark><name>{esc(name)}</name><styleUrl>#{style}</styleUrl>'
            f'<description><![CDATA[{desc}]]></description>'
            f'<Point><coordinates>{p["lng"]},{p["lat"]},0</coordinates></Point></Placemark>')

for st in stays:
    h = hotels[st["base"]]
    d0, d1 = st["days"][0], st["days"][-1]
    out.append(f'<Folder><name>{esc(h["city"])} · {esc(h["title"])} ({esc(h["nights"])})</name>')
    out.append(placemark(h, f'Hotel: {h["title"]}', "hotel", f'<b>{esc(h["nights"])}</b><br>{esc(h.get("about"))}<br>{esc(h.get("hours"))}' + (f'<br><i>{esc(h.get("warn"))}</i>' if h.get("warn") else "")))
    for d in st["days"]:
        for it in d["items"]:
            opts = it.get("options")
            for o in (opts or [it]):
                p = resolve(o)
                if "lat" not in p: continue
                is_food = (it.get("kind") == "food") or (o.get("type", "").split("·")[0].strip().lower() in ("korean", "seafood", "busan", "street food", "bakery-café", "food hall", "food court", "market food", "korean bbq", "korean pub food", "picnic", "chinese-korean", "korean bistro", "instant noodles"))
                suffix = "" if not opts else (" (food option)" if is_food else " (option)")
                name = f'{fmt_day(d["date"])} {it["t"]} · {p.get("title", it["title"])}{suffix}'
                style = ("Seoul" if d["city"] == "Seoul" else "Busan") + ("" if not opts else ("-food" if is_food else "-opt"))
                desc = []
                if opts: desc.append(f'<b>Choice:</b> {esc(it["title"])}')
                if p.get("type"): desc.append(f'<b>{esc(p["type"])}</b>')
                if p.get("price"): desc.append(f'<b>Price:</b> {esc(p["price"])}')
                if p.get("about"): desc.append(esc(p["about"]))
                if p.get("cool"): desc.append(f'<i>{esc(p["cool"])}</i>')
                if p.get("booking"): desc.append(f'<b>Booking:</b> {esc(p["booking"])}')
                if p.get("hours"): desc.append(f'<b>Hours:</b> {esc(p["hours"])}' + (f' · <b>Closed:</b> {esc(p["closed"])}' if p.get("closed") else ""))
                if p.get("tips"): desc.append("<br>".join("• " + esc(t) for t in p["tips"]))
                if p.get("ko"): desc.append(f'Naver: {esc(p["ko"])}')
                out.append(placemark(p, name, style, "<br>".join(desc)))
    out.append("</Folder>")
# ---- more ideas, not in the plan (the explore pages)
if explore:
    out.append('<Style id="idea"><IconStyle><color>ff2f3bd2</color><scale>0.9</scale><Icon><href>https://maps.google.com/mapfiles/kml/paddle/wht-diamond.png</href></Icon></IconStyle></Style>')
    EFF = {"easy": "Easy add-on", "half": "Half day", "day": "Day trip"}
    for city in ("Seoul", "Busan"):
        items = [p for p in explore if p["city"] == city]
        if not items: continue
        out.append(f'<Folder><name>More ideas · {city} (not in the plan yet)</name>')
        for p in items:
            go = p.get("go")
            go_txt = go if isinstance(go, str) else (f'Taxi ≈{go["t"]} min from {hotels[go["h"]]["title"]}' if go else "")
            desc = [f'<b>{esc(EFF.get(p.get("effort"), ""))}</b>', esc(p["cool"]), f'<b>The catch:</b> {esc(p["catch"])}', f'<b>Fits:</b> {esc(p["swap"])}']
            if p.get("need"): desc.append(f'<b>Time:</b> {esc(p["need"])}')
            if p.get("price"): desc.append(f'<b>Cost:</b> {esc(p["price"])}')
            if go_txt: desc.append(f'<b>Getting there:</b> {esc(go_txt)}')
            if p.get("metro"): desc.append(esc(p["metro"]))
            if p.get("ko"): desc.append(f'Naver: {esc(p["ko"])}')
            out.append(placemark(p, f'Idea · {p["title"]}', "idea", "<br>".join(desc)))
        out.append("</Folder>")
out.append("</Document></kml>")
kml_path = os.path.join(ROOT, "seoul-busan-trip.kml")
open(kml_path, "w", encoding="utf-8").write("\n".join(out))
print("kml:", kml_path, sum(1 for l in out if l.startswith("<Placemark")), "placemarks")
