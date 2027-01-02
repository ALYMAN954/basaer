"""يحدّث data/videos.json من يوتيوب ويبني صفحات المشاركة v/<id>.html

بدون مفاتيح ولا مكتبات إضافية. يشتغل يومياً من GitHub Actions،
ويشتغل على الجهاز أيضاً:  python tools/update.py
لتعديل عنوان أو قسم أو إضافة نص حديث: عدّل data/extra.json
"""
import html, json, re, sys, time, urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHANNEL = "UCKnmfp56vCuFPEZdIBH6ybg"
FEEDS = {  # الكل، القصيرة، الطويلة (آخر 15 من كل نوع)
    "all": "channel_id=" + CHANNEL,
    "short": "playlist_id=UUSH" + CHANNEL[2:],
    "long": "playlist_id=UULF" + CHANNEL[2:],
}
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015",
      "m": "http://search.yahoo.com/mrss/"}

SURAHS = ("الفاتحة البقرة آل_عمران النساء المائدة الأنعام الأعراف الأنفال التوبة يونس هود يوسف الرعد إبراهيم الحجر "
          "النحل الإسراء الكهف مريم طه الأنبياء الحج المؤمنون النور الفرقان الشعراء النمل القصص العنكبوت الروم لقمان "
          "السجدة الأحزاب سبأ فاطر يس الصافات ص الزمر غافر فصلت الشورى الزخرف الدخان الجاثية الأحقاف محمد الفتح "
          "الحجرات ق الذاريات الطور النجم القمر الرحمن الواقعة الحديد المجادلة الحشر الممتحنة الصف الجمعة المنافقون "
          "التغابن الطلاق التحريم الملك القلم الحاقة المعارج نوح الجن المزمل المدثر القيامة الإنسان المرسلات النبأ "
          "النازعات عبس التكوير الانفطار المطففين الانشقاق البروج الطارق الأعلى الغاشية الفجر البلد الشمس الليل الضحى "
          "الشرح التين العلق القدر البينة الزلزلة العاديات القارعة التكاثر العصر الهمزة الفيل قريش الماعون الكوثر "
          "الكافرون النصر المسد الإخلاص الفلق الناس").replace("_", "\u00a0").split(" ")
SURAHS = [s.replace("\u00a0", " ") for s in SURAHS]
assert len(SURAHS) == 114


def norm(s):
    s = re.sub(r"[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed]", "", s)
    s = re.sub("[أإآٱ]", "ا", s).replace("ة", "ه").replace("ى", "ي").replace("ؤ", "و").replace("ئ", "ي").replace("ء", "")
    return " ".join(re.sub(r"[^\w\s]", " ", s).split())


SURAH_NORM = [norm(s) for s in SURAHS]


def get(url):
    for i in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            return urllib.request.urlopen(req, timeout=20).read()
        except Exception as e:
            print("retry", url, e, file=sys.stderr)
            time.sleep(2 * (i + 1))
    return None


def read_feed(q):
    raw = get("https://www.youtube.com/feeds/videos.xml?" + q)
    if not raw:
        return []
    try:
        root = ET.fromstring(raw)
    except ET.ParseError:
        return []
    out = []
    for e in root.findall("a:entry", NS):
        st = e.find(".//m:statistics", NS)
        out.append({"id": e.findtext("yt:videoId", "", NS), "raw": e.findtext("a:title", "", NS).strip(),
                    "date": e.findtext("a:published", "", NS)[:19] + "Z",
                    "views": int(st.get("views", 0)) if st is not None else 0,
                    "short": "/shorts/" in e.find("a:link", NS).get("href", "")})
    return [v for v in out if re.fullmatch(r"[\w-]{11}", v["id"])]


def duration(vid):
    raw = get("https://www.youtube.com/watch?v=" + vid)
    m = re.search(rb'"lengthSeconds":"(\d+)"', raw or b"")
    return int(m.group(1)) if m else None


def clean_title(t):
    t = re.sub(r"\s*\|\s*سورة\s.*$", "", re.sub(r"#\S+", " ", t))  # «الآية | سورة كذا»
    return " ".join(re.sub(r"\s[:_]\s", " ", t).split()) or t


def guess(v, quran):
    """يخمّن القسم والآية من العنوان. إذا لم تتحدد آية واحدة بيقين تُترك فارغة."""
    n, raw = norm(clean_title(v["raw"])), norm(v["raw"])
    r = {}
    m = re.match(r"سوره (.+)", n)
    if m:
        hits = [i for i, s in enumerate(SURAH_NORM) if (m.group(1) + " ").startswith(s + " ")]
        if hits:
            r["surah"] = max(hits, key=lambda i: len(SURAH_NORM[i])) + 1
    m = re.search(r"بصوت الشيخ\s*:?\s*(.+)", clean_title(v["raw"]))
    if m:
        r["reciter"] = m.group(1).strip(" _:")
    if "قصه" in n or "قصص_دينيه" in raw or "قصص دينيه" in raw:
        r["cat"] = "stories"
    elif r.get("surah") and not v["short"]:
        r["cat"] = "surahs"
    elif n.startswith("اللهم") or re.search(r"\b(دعاء|اذكار|فضل)\b", raw):
        r["cat"] = "duas"
    else:
        hits = [q for q in quran if n in q[2]] if len(n.split()) >= 3 else []
        if len(hits) == 1:
            r.update(cat="verses", surah=hits[0][0], ayah=[hits[0][1], hits[0][1]])
        elif hits or r.get("surah"):
            r["cat"] = "verses"
        elif "الشيخ" in n:
            r["cat"] = "reciters"
        elif "المصحف" in raw or "موعظ" in raw or "مواعظ" in raw:
            r["cat"] = "advice"
        else:
            r["cat"] = "other"
    return r


def main():
    data_file = ROOT / "data/videos.json"
    old = json.loads(data_file.read_text("utf-8"))
    extra = json.loads((ROOT / "data/extra.json").read_text("utf-8"))
    quran = [(s, a, norm(c), u) for s, a, c, u in json.loads((ROOT / "tools/quran.json").read_text("utf-8"))]
    text = {(s, a): u for s, a, _, u in quran}
    vids = {v["id"]: v for v in old["videos"]}

    if "--offline" not in sys.argv:
        feeds = {k: read_feed(q) for k, q in FEEDS.items()}
        short_ids = {v["id"] for v in feeds["short"]}
        for v in feeds["all"] + feeds["short"] + feeds["long"]:
            cur = vids.get(v["id"])
            if cur:
                cur.update(raw=v["raw"], views=max(v["views"], cur.get("views", 0)))
            else:
                v["short"] = v["short"] or v["id"] in short_ids
                v["dur"] = duration(v["id"])
                vids[v["id"]] = v
                print("new:", v["raw"])
        # مقطع أحدث من أقدم مقطع في القائمة وغير موجود فيها = انحذف أو صار خاصاً
        if feeds["all"]:
            live, oldest = {v["id"] for v in feeds["all"]}, min(v["date"] for v in feeds["all"])
            for i in [i for i, v in vids.items() if v["date"] > oldest and i not in live]:
                print("removed:", vids.pop(i)["raw"])

    out = []
    for v in vids.values():
        o = {k: v.get(k) for k in ("id", "raw", "date", "views", "short", "dur")}
        o["title"] = clean_title(v["raw"])
        o.update(guess(v, quran))
        o.update(extra.get(v["id"], {}))
        if o.get("surah"):
            o["surahName"] = SURAHS[o["surah"] - 1]
        if o.get("ayah"):
            a, b = o["ayah"]
            o["verse"] = [[n, text[(o["surah"], n)]] for n in range(a, b + 1)]
        out.append(o)
    out.sort(key=lambda v: v["date"], reverse=True)
    if out != old["videos"]:
        data_file.write_text(json.dumps({"updated": time.strftime("%Y-%m-%d", time.gmtime()), "videos": out},
                                        ensure_ascii=False, indent=1), "utf-8")
        print("saved", len(out))

    # صفحة صغيرة لكل مقطع حتى تطلع الصورة والعنوان في واتساب
    (ROOT / "v").mkdir(exist_ok=True)
    for o in out:
        t, i = html.escape(o["title"]), o["id"]
        img = f"https://i.ytimg.com/vi/{i}/hqdefault.jpg"
        (ROOT / f"v/{i}.html").write_text(
            f'<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>{t}</title>'
            f'<meta property="og:title" content="{t}"><meta property="og:site_name" content="بصائر وهداية">'
            f'<meta property="og:description" content="شاهد المقطع في تطبيق بصائر وهداية">'
            f'<meta property="og:image" content="{img}"><meta name="twitter:card" content="summary_large_image">'
            f'<meta http-equiv="refresh" content="0;url=../#/v/{i}"><a href="../#/v/{i}">{t}</a></html>', "utf-8")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
