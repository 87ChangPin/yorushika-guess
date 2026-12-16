"""從 iTunes Search API 取得 ヨルシカ 的歌曲與 30 秒試聽網址，輸出 songs.json。

只存試聽「網址」，不下載音檔。用法：python build_songs.py
"""
import json
import re
import sys
import unicodedata
import urllib.parse
import urllib.request

ARTIST_ID = 1250709916  # ヨルシカ
COUNTRY = "jp"

# 純音樂的過場曲（沒有歌聲，幾乎猜不出來）
INSTRUMENTALS = {
    "4/10", "5/6", "7/13", "8/31",
    "森の教会", "海底、月明かり",
    "夏陰、ピアノを弾く",
    "青年期、空き巣", "幼年期、思い出の中", "朱夏期、音楽泥棒", "音楽泥棒の自白",
}
# 翻唱別人的歌（致敬專輯）
COVERS = {"DARMA GRAND PRIX", "Make-up Shadow"}

VERSION_RE = re.compile(r"\s*[\(（\[]([^)）\]]*(re-?recording|ver\.?|version|remix|live|edit|instrumental|inst\.?)[^)）\]]*)[\)）\]]\s*$", re.I)


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "song-guess-builder/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def base_title(name):
    return VERSION_RE.sub("", name).strip()


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    urls = [
        f"https://itunes.apple.com/lookup?id={ARTIST_ID}&country={COUNTRY}&entity=song&limit=200",
        "https://itunes.apple.com/search?" + urllib.parse.urlencode(
            {"term": "ヨルシカ", "country": COUNTRY, "media": "music", "entity": "song", "limit": 200}),
    ]
    tracks = []
    for u in urls:
        tracks += [r for r in fetch(u)["results"]
                   if r.get("wrapperType") == "track" and r.get("artistId") == ARTIST_ID]

    groups = {}
    for t in tracks:
        title = unicodedata.normalize("NFC", base_title(t["trackName"]))
        groups.setdefault(title, []).append(t)

    songs, no_preview, excluded = [], [], []
    for title, ts in sorted(groups.items()):
        if title in INSTRUMENTALS or title in COVERS:
            excluded.append(title)
            continue
        with_prev = [t for t in ts if t.get("previewUrl")]
        if not with_prev:
            no_preview.append(title)
            continue
        # 優先用原始版本（不是 Re-Recording），再挑最早發行的
        with_prev.sort(key=lambda t: (t["trackName"] != title, t.get("releaseDate", "")))
        t = with_prev[0]
        songs.append({
            "title": title,
            "preview": t["previewUrl"],
            "album": re.sub(r" - (Single|EP)$", "", t.get("collectionName", "")),
            "year": t.get("releaseDate", "")[:4],
            "art": t.get("artworkUrl100", "").replace("100x100bb", "300x300bb"),
            "link": t.get("trackViewUrl", ""),
        })

    out = {"songs": songs, "noPreview": no_preview}
    with open("songs.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(f"可玩 {len(songs)} 首；沒有試聽 {len(no_preview)} 首：{no_preview}")
    print(f"排除（純音樂/翻唱）{len(excluded)} 首：{excluded}")


if __name__ == "__main__":
    main()
