# 游戏清单

10 款能直接在浏览器里玩的小游戏，手机和电脑都可以。

**在线游玩：** https://yuyuyuzero.github.io/Interactive-AI-Demo/

| 游戏 | 风格 | 链接 |
|---|---|---|
| 昨日之我 | 几何极简 · 石墨冷暖 | [echo](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/echo.html) |
| 胡闹装修 | 玩具屋 3D · 暖木深蓝 | [hunao-zhuangxiu](https://yuyuyuzero.github.io/hunao-zhuangxiu/)（[仓库](https://github.com/YuYuYuZero/hunao-zhuangxiu)） |
| Star Slide | 夜空 · 软萌星星 · 中英双语 | [star-slide](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/star-slide.html)（[设计思路](docs/star-slide/StarSlide-设计思路文档.md) · [迭代过程](docs/star-slide/StarSlide-迭代优化过程文档.md)） |
| 月下红线 | 剪纸 · 靛蓝夜空 · 古筝配乐 · 中英双语 | [red-thread](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/red-thread.html)（[设计思路](docs/red-thread/月下红线-设计思路文档.md) · [迭代过程](docs/red-thread/月下红线-迭代优化过程文档.md)） |
| 鼓点闯关 | 红色烤漆 · 黄铜镲片 | [drum-quest-band](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/drum-quest-band/)（[鼓谱识别提示词](docs/drum-quest-band/鼓谱识别提示词.md)） |
| 乐队空间 | 深夜排练室 · 五色音轨 · 金色播放线 | [band-space](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/band-space/)（[乐谱识别提示词](docs/band-space/乐队谱识别提示词.md)） |
| 灯会 · 光路 | 国潮夜市 · 酒红暖金 | [lantern-light](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/lantern-light.html) |
| 锔 · 碎瓷重圆 | 大漆暗金 · 博物馆展柜 | [kintsugi](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/kintsugi.html) |
| 雨落青瓦 | 江南水墨 · 青灰雨雾 | [rain-tiles](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/rain-tiles.html) |
| 中国色 · 调色铺 | 宣纸水彩 · 明亮通透 | [color-shop](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/color-shop.html) |

本仓库里的游戏大多是独立的 HTML 文件（鼓点闯关和乐队空间各是一个文件夹），没有构建步骤，画面全部由 Canvas / CSS / SVG 绘制，只从 Google Fonts 加载字体，本地双击就能打开。

胡闹装修（three.js 3D）在自己的仓库里开发和部署，清单页直接链接它的线上地址。鼓点闯关融合了原来单独部署的「鼓手修炼场」：它的 7 首流行歌、风格练习曲、律动与过门、五线谱和分段 / 分声部 / 逐遍提速的练法都并进了鼓点闯关的「曲库」。原来鼓点闯关里的「乐队房间」独立成了乐队空间：主旋律、吉他、键盘、贝斯、架子鼓五件乐器合练、教学、写歌和乐谱导入。

## 暂时隐藏的游戏

下面 9 款还在打磨，先从清单页隐藏了。文件仍在 `demos/` 里，直接打开链接也能玩；要放回清单，删掉 `index.html` 里对应 `<article>` 上的 `hidden` 属性，再把它挪回列表里想放的位置。

| 游戏 | 文件 |
|---|---|
| 第二十五帧 | `demos/25th-frame.html` |
| 夜航电台 | `demos/night-radio.html` |
| 末班车失物招领 | `demos/lost-and-found.html` |
| 外婆的菜谱 | `demos/grandma-recipes.html` |
| 梦境当铺 | `demos/dream-pawnshop.html` |
| 无限说书人 | `demos/storyteller.html` |
| 城市回信 | `demos/city-letters.html` |
| 方言守夜人 | `demos/dialect-night.html` |
| 掌中皮影 | `demos/shadow-play.html` |

## 目录

```
index.html      游戏清单
demos/          本仓库的 19 款游戏（清单页显示其中 9 款），大多是单个 HTML 文件；
                drum-quest-band/ 是鼓点闯关（index.html + app.js + songs.js）；
                band-space/ 是乐队空间（index.html + theory.js 乐理与文本谱 + sound.js 音色 + content.js 曲库与课程 + app.js 合练台 + writer.js 写歌）
docs/           部分游戏的设计思路和迭代过程文档
```
