"""把 cover_list.txt（YouTube 影片 ID|歌名|演唱者）轉成猜封面用的 covers.json。用法：python build_covers.py

會檢查每部影片有沒有 1280×720 的 maxresdefault 縮圖（hd=1），沒有的網頁改用 640 寬的 sddefault。
"""
import concurrent.futures as cf
import json
import time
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
    vid, title, by = (x.strip() for x in line.split("|"))
    covers.append({"vid": vid, "title": title, "by": by})
with cf.ThreadPoolExecutor(4) as ex:
    for c, hd in zip(covers, ex.map(has_maxres, [c["vid"] for c in covers])):
        if hd:
            c["hd"] = 1
json.dump({"playlist": "啊我就不想聽中文歌咩", "covers": covers},
          open("covers.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
print(len(covers), "部，其中", sum("hd" in c for c in covers), "部有 1280×720 縮圖")
