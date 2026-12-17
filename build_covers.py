"""把 cover_list.txt（YouTube 影片 ID|歌名|演唱者）轉成猜封面用的 covers.json。用法：python build_covers.py

會檢查每部影片有沒有 1280×720 的 maxresdefault 縮圖（hd=1），沒有的網頁改用 640 寬的 sddefault。
"""
import concurrent.futures as cf
import json
import re
import time
import urllib.parse
import urllib.error
import urllib.request


def has_maxres(vid):
    for _ in range(3):
        try:
            req = urllib.request.Request(f"https://i.ytimg.com/vi/{vid}/maxresdefault.jpg", method="HEAD")
            return urllib.request.urlopen(req, timeout=20).status == 200
        except urllib.error.HTTPError:
            return False
        except Exception:
            time.sleep(1)
    return False


covers = []
for line in open("cover_list.txt", encoding="utf-8"):
    line = line.strip()
    if not line or line.startswith("#"):
        continue
    vid, title, by, *alias = (x.strip() for x in line.split("|"))
    c = {"vid": vid, "title": title, "by": by}
    if alias and alias[0]:
        c["alias"] = alias[0]
    covers.append(c)
from build_songs import to_romaji, fetch, norm_title


def apple_us_name(c):
    """iTunes 日本區找同名歌，取 Apple 美國區的歌名（多半是羅馬拼音）。找不到回傳 None。"""
    try:
        q = urllib.parse.urlencode({"term": c["title"], "country": "jp", "media": "music", "entity": "song", "limit": 10})
        for t in fetch("https://itunes.apple.com/search?" + q)["results"]:
            if norm_title(t["trackName"]).startswith(norm_title(c["title"])):
                r = fetch(f"https://itunes.apple.com/lookup?id={t['trackId']}&country=us")["results"]
                return r[0]["trackName"] if r else None
    except Exception:
        pass
    return None


need = [c for c in covers if re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", c["title"])]
with cf.ThreadPoolExecutor(2) as ex:
    us = dict(zip([c["vid"] for c in need], ex.map(apple_us_name, need)))
for c in covers:
    names = [c.pop("alias", None), us.get(c["vid"]), to_romaji(c["title"])]
    names = [re.sub(r"\s*[(\[].*$", "", n).strip() for n in names if n]
    names = list(dict.fromkeys(n for n in names if n and n != c["title"] and not re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", n)))
    if names:
        c["romaji"] = names
with cf.ThreadPoolExecutor(4) as ex:
    for c, hd in zip(covers, ex.map(has_maxres, [c["vid"] for c in covers])):
        if hd:
            c["hd"] = 1
json.dump({"playlist": "啊我就不想聽中文歌咩", "covers": covers},
          open("covers.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
print(len(covers), "部，其中", sum("hd" in c for c in covers), "部有 1280×720 縮圖")
