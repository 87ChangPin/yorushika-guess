# 夜音 Yorune — 聽片段猜歌

聽一小段歌，猜歌名。單人玩，不需要登入。左邊選單可選 ヨルシカ、ReoNa、初音ミク 或全部混合。

- 每首從 0.1 秒開始，可以加長：0.1 → 0.5 → 1 → 2 → 4 → 8 → 15 → 30 秒
- 每首只能猜一次，猜錯或跳過就換下一首；最後顯示答對幾首
- 音樂是 Apple iTunes Search API 提供的官方 30 秒試聽網址，網頁直接串流播放，repo 裡不存音檔

## 更新歌單

```
python build_songs.py
```

會重新查 iTunes，覆寫 `songs.json`。歌手清單與要排除的歌（純音樂過場曲、翻唱）在 `build_songs.py` 的 `ARTISTS` 裡設定。同一首歌的現場版、伴奏版、TV 尺寸版等會合併成一首，只用錄音室版本的試聽。ReoNa 的歌包含「神崎エルザ starring ReoNa」名義的作品。

初音ミク 這組是從一份 YouTube 歌單挑出來的，逐首寫在 `miku_list.json`（指定用哪個原版）；iTunes 沒有 ミク 原版的歌列在 `noOriginal`。

非官方粉絲作品。
