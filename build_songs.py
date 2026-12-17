"""從 iTunes Search API 取得歌曲與 30 秒試聽網址，輸出 songs.json。

只存試聽「網址」，不下載音檔。用法：python build_songs.py
"""
import json
import re
import sys
import unicodedata
import urllib.parse
import urllib.request

COUNTRY = "jp"

ARTISTS = [
    {
        "id": "yorushika", "name": "ヨルシカ", "search": "ヨルシカ",
        "itunes": {1250709916: ""},
        # 純音樂過場曲（沒有歌聲，幾乎猜不出來）與翻唱曲
        "exclude": {
            "4/10", "5/6", "7/13", "8/31",
            "森の教会", "海底、月明かり", "夏陰、ピアノを弾く",
            "青年期、空き巣", "幼年期、思い出の中", "朱夏期、音楽泥棒", "音楽泥棒の自白",
            "DARMA GRAND PRIX", "Make-up Shadow",
        },
    },
    {
        "id": "reona", "name": "ReoNa", "search": "ReoNa",
        # 神崎エルザ starring ReoNa 的歌也是 ReoNa 唱的，一起算
        "itunes": {1401871894: "", 1401871891: "神崎エルザ starring ReoNa"},
        "exclude": set(),
    },
    {
        "id": "mimi", "name": "MIMI", "search": "MIMI",
        "itunes": {1394342594: ""},
        # 曲名裡的 (feat. 歌手)、[Cover]、remake 等標記拿掉，同曲不同歌手版本合併成一首（用最早的）
        "strip": r"\s*\((feat\.|with)[^()]*\)|\s*\[(Cover|vocaloid ver\.)\]|\s+remake",
        # 只有翻唱版、不是 MIMI 自己的歌
        "exclude": {"消えない温度", "透明夜", "おやすみ泣き声、さよなら歌姫"},
    },
    # 自訂歌單：從 YouTube 歌單挑出的初音ミク歌曲，逐首指定要用的原版（見 miku_list.json）
    {"id": "miku", "name": "初音ミク", "list": "miku_list.json"},
    # Chitanda 的 YouTube Music 歌單（見 chitanda_list.json）
    {"id": "chitanda", "name": "Chitanda", "list": "chitanda_list.json"},
]

# 版本標記：會被拿掉，同一首歌的各種版本合併成一首
VERSION_WORDS = (r"re-?recording|instrumental|inst\.?|tv\s*(ver|size)|game\s*size|live|concert|remix|"
                 r"first take|monster siren|english|naked|acoustic|mix|plus unknown|the days|ver\.?|version|edit")
VERSION_TAIL = re.compile(
    rf"(\s+\([^()]*({VERSION_WORDS})[^()]*\)|\s+-[^-]*({VERSION_WORDS})[^-]*-|\s+-\s+From THE FIRST TAKE|"
    rf"\s+-\s+SACRA BEATS Singles|\s+\"[^\"]*\")\s*$", re.I)
# 選試聽時避開的版本
AVOID = re.compile(r"instrumental|live|concert|remix|tv|size|english|naked|acoustic|mix|first take|plus|the days|re-?recording", re.I)


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "song-guess-builder/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def norm_title(s):
    return re.sub(r"[\s・、。!！?？()（）\-'’]", "", unicodedata.normalize("NFKC", s)).lower()


def base_title(name):
    prev = None
    while prev != name:
        prev, name = name, VERSION_TAIL.sub("", name).strip()
    return unicodedata.normalize("NFC", name)


def clean(a, name):
    if a.get("strip"):
        prev = None
        while prev != name:
            prev, name = name, re.sub(rf"({a['strip']})\s*$", "", name, flags=re.I).strip()
    return base_title(name)


def build_artist(a):
    urls = [f"https://itunes.apple.com/lookup?id={i}&country={COUNTRY}&entity=song&limit=200" for i in a["itunes"]]
    urls.append("https://itunes.apple.com/search?" + urllib.parse.urlencode(
        {"term": a["search"], "country": COUNTRY, "media": "music", "entity": "song", "limit": 200}))
    tracks = []
    for u in urls:
        tracks += [r for r in fetch(u)["results"]
                   if r.get("wrapperType") == "track" and r.get("artistId") in a["itunes"]]

    groups = {}
    for t in tracks:
        groups.setdefault(clean(a, t["trackName"]), []).append(t)

    songs, no_preview, excluded = [], [], []
    for title, ts in sorted(groups.items()):
        if title in a["exclude"]:
            excluded.append(title)
            continue
        with_prev = [t for t in ts if t.get("previewUrl")]
        if not with_prev:
            no_preview.append(title)
            continue
        # 優先：原名的錄音室版本 → 不是現場/伴奏/TV 版 → 最早發行
        with_prev.sort(key=lambda t: (clean(a, re.sub(VERSION_TAIL, "", t["trackName"])) != title if a.get("strip") else t["trackName"] != title,
                                      bool(AVOID.search(t["trackName"])) or bool(AVOID.search(t.get("collectionName", ""))),
                                      t.get("releaseDate", "")[:10],
                                      title not in t.get("collectionName", "")))  # 同一天時優先用該曲的單曲
        t = with_prev[0]
        if AVOID.search(t["trackName"]) and re.search("instrumental", t["trackName"], re.I):
            no_preview.append(title)  # 只有伴奏版，沒有歌聲版
            continue
        album = re.sub(r" - (Single|EP)$", "", t.get("collectionName", ""))
        credit = a["itunes"][t["artistId"]]
        songs.append({
            "artist": a["id"],
            "title": title,
            "preview": t["previewUrl"],
            "album": f"{album}（{credit}）" if credit else album,
            "year": t.get("releaseDate", "")[:4],
            "art": t.get("artworkUrl100", "").replace("100x100bb", "300x300bb"),
            "link": t.get("trackViewUrl", ""),
            "tid": t["trackId"],
        })
    return songs, no_preview, excluded


def build_list(a):
    import time
    cfg = json.load(open(a["list"], encoding="utf-8"))
    songs, no_preview = [], []
    for e in cfg["songs"]:
        def search(country):
            time.sleep(0.3)
            return fetch("https://itunes.apple.com/search?" + urllib.parse.urlencode(
                {"term": e["term"], "country": country, "media": "music", "entity": "song", "limit": 50}))["results"]
        def ok(t):
            name = t.get("trackName", "")
            remix = "" if e.get("allowRemix") else "|remix"
            if "track" in e:  # 手動指定的版本：只擋伴奏、現場版
                if re.search(r"instrumental|off vocal|カラオケ|live" + remix, name, re.I):
                    return False
            else:  # 自動找：連翻唱、八音盒、鋼琴版、卡拉 OK 都擋（曲名或專輯名有這些字）
                bad = r"instrumental|off vocal|カラオケ|karaoke|\blive\b|オルゴール|music box|piano|原曲歌手|cover|カバー|8-bit|acoustic|歌ってみた|tv\s*size|tvサイズ|tv\s*ver"
                if re.search(bad + remix, name + " " + t.get("collectionName", ""), re.I):
                    return False
            if "track" in e:
                if e.get("exact") and name != e["track"]:
                    return False
                if not name.startswith(e["track"]):
                    return False
            else:  # 沒指定 track：曲名（拿掉括號標記後）和 title 相同
                core = norm_title(re.sub(r"\s*[(\[（].*?[)\]）]", "", name))
                if core != norm_title(e["title"]) and not (not e.get("exact") and core.startswith(norm_title(e["title"])) and len(core) - len(norm_title(e["title"])) <= 2):
                    return False
            if e.get("artist") and not any(norm_title(x) in norm_title(t.get("artistName", "")) for x in e["artist"].split("|")):
                return False
            if e.get("album") and e["album"] not in t.get("collectionName", ""):
                return False
            return bool(t.get("previewUrl"))
        hits = []
        for country in (COUNTRY, "us"):  # 日本區找不到就找美國區（試聽網址在哪一區都能播）
            hits = sorted([t for t in search(country) if ok(t)], key=lambda t: t.get("releaseDate", ""))
            if hits:
                break
        if not hits:
            no_preview.append(e["title"])
            continue
        t = hits[0]
        album = re.sub(r"(\s+ジャケットイラスト.*| - (Single|EP))$", "", t.get("collectionName", "")).strip()
        songs.append({
            "artist": a["id"],
            "title": e["title"],
            "preview": t["previewUrl"],
            "album": f'{album}（{t.get("artistName", "")}）',
            "year": t.get("releaseDate", "")[:4],
            "art": t.get("artworkUrl100", "").replace("100x100bb", "300x300bb"),
            "link": t.get("trackViewUrl", ""),
            "tid": t["trackId"],
        })
    no_preview += list(cfg.get("noOriginal", {}))
    return songs, no_preview, []


_KAKASI = None


def to_romaji(text):
    """pykakasi 轉羅馬拼音（々 先換成前一個字）。"""
    global _KAKASI
    if _KAKASI is None:
        import pykakasi
        _KAKASI = pykakasi.kakasi()
    text = re.sub(r"(.)々", r"\1\1", text)
    return "".join(x["hepburn"] for x in _KAKASI.convert(text))


def add_romaji(songs):
    """每首歌加 romaji 清單：Apple 美國區的歌名（多半是羅馬拼音）＋ pykakasi 轉的拼音。"""
    us = {}
    ids = [s["tid"] for s in songs]
    for i in range(0, len(ids), 150):
        for r in fetch(f"https://itunes.apple.com/lookup?id={','.join(map(str, ids[i:i + 150]))}&country=us")["results"]:
            us[r["trackId"]] = r["trackName"]
    for s in songs:
        names = []
        u = us.get(s.pop("tid"))
        if u:
            u = base_title(re.sub(r"\s*[(\[](feat\.|with)[^()\[\]]*[)\]]", "", u, flags=re.I))
            if u != s["title"]:
                names.append(u)
        r = to_romaji(s["title"])
        if r != s["title"]:
            names.append(r)
        if names:
            s["romaji"] = names


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    out = {"artists": [], "songs": [], "noPreview": {}}
    for a in ARTISTS:
        songs, no_preview, excluded = build_list(a) if "list" in a else build_artist(a)
        out["artists"].append({"id": a["id"], "name": a["name"]})
        out["songs"] += songs
        out["noPreview"][a["id"]] = no_preview
        print(f"[{a['name']}] 可玩 {len(songs)} 首；沒有試聽 {len(no_preview)} 首：{no_preview}")
        print(f"[{a['name']}] 排除 {len(excluded)} 首：{excluded}")
    add_romaji(out["songs"])
    with open("songs.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
