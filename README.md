# 夜音 Yorune — ヨルシカ 猜歌

聽一小段 ヨルシカ 的歌，猜歌名。單人玩，不需要登入。

- 每首從 0.1 秒開始，可以加長：0.1 → 0.5 → 1 → 2 → 4 → 8 → 15 → 30 秒
- 每首只能猜一次，猜錯或跳過就換下一首；最後顯示答對幾首
- 音樂是 Apple iTunes Search API 提供的官方 30 秒試聽網址，網頁直接串流播放，repo 裡不存音檔

## 更新歌單

```
python build_songs.py
```

會重新查 iTunes，覆寫 `songs.json`。純音樂過場曲與翻唱曲在 `build_songs.py` 的 `INSTRUMENTALS`、`COVERS` 裡排除。

非官方粉絲作品。
