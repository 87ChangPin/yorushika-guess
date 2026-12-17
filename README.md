# 夜音 Yorune — 聽片段猜歌

聽一小段歌，猜歌名。單人玩，不需要登入。左邊選單可選 ヨルシカ、ReoNa、MIMI、初音ミク、Chitanda（朋友的 YouTube Music 歌單，見 `chitanda_list.json`）或全部混合。

- 每首從 0.1 秒開始，可以加長：0.1 → 0.5 → 1 → 2 → 4 → 8 → 15 → 30 秒
- 每首只能猜一次，猜錯或跳過就換下一首；最後顯示答對幾首
- 音樂是 Apple iTunes Search API 提供的官方 30 秒試聽網址，網頁直接串流播放，repo 裡不存音檔

## 更新歌單

```
python build_songs.py
```

會重新查 iTunes，覆寫 `songs.json`。歌手清單與要排除的歌（純音樂過場曲、翻唱）在 `build_songs.py` 的 `ARTISTS` 裡設定。同一首歌的現場版、伴奏版、TV 尺寸版等會合併成一首，只用錄音室版本的試聽。ReoNa 的歌包含「神崎エルザ starring ReoNa」名義的作品。MIMI 的歌曲名裡的 (feat. 歌手) 會拿掉，同一首不同歌手的版本合併成一首、用最早發行的版本。

初音ミク 這組是從一份 YouTube 歌單挑出來的，逐首寫在 `miku_list.json`（指定用哪個版本）；iTunes 沒有 ミク 原版的歌改用翻唱版（例如 メルト、ブラック★ロックシューター、命に嫌われている。）。

非官方粉絲作品。

## 猜封面

左邊「玩法」選「猜封面」：看 YouTube 歌單「啊我就不想聽中文歌咩」的影片縮圖猜歌名。一開始放大 5 倍只看一小塊，可以一步步拉遠到整張。歌名對照手動整理在 `cover_list.txt`（影片 ID|歌名|演唱者），改完執行 `python build_covers.py` 產生 `covers.json`。
