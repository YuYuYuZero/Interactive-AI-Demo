# 游戏清单

18 款能直接在浏览器里玩的小游戏，手机和电脑都可以。

**在线游玩：** https://yuyuyuzero.github.io/Interactive-AI-Demo/

| 分类 | 游戏 | 风格 | 链接 |
|---|---|---|---|
| 休闲解谜 | 锔 · 碎瓷重圆 | 大漆暗金 · 博物馆展柜 | [kintsugi](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/kintsugi.html) |
| 休闲解谜 | 月下红线 | 剪纸 · 靛蓝夜空 · 古筝配乐 · 中英双语 | [red-thread](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/red-thread.html)（[设计思路](docs/red-thread/月下红线-设计思路文档.md) · [迭代过程](docs/red-thread/月下红线-迭代优化过程文档.md)） |
| 休闲解谜 | 中国色 · 调色铺 | 宣纸水彩 · 明亮通透 | [color-shop](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/color-shop.html) |
| 休闲解谜 | 雨落青瓦 | 江南水墨 · 青灰雨雾 | [rain-tiles](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/rain-tiles.html) |
| 休闲解谜 | 灯会 · 光路 | 国潮夜市 · 酒红暖金 | [lantern-light](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/lantern-light.html) |
| 休闲解谜 | Star Slide | 夜空 · 软萌星星 · 中英双语 | [star-slide](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/star-slide.html)（[设计思路](docs/star-slide/StarSlide-设计思路文档.md) · [迭代过程](docs/star-slide/StarSlide-迭代优化过程文档.md)） |
| 休闲解谜 | 昨日之我 | 几何极简 · 石墨冷暖 | [echo](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/echo.html) |
| 休闲解谜 | 胡闹装修 | 玩具屋 3D · 暖木深蓝 | [hunao-zhuangxiu](https://yuyuyuzero.github.io/hunao-zhuangxiu/)（[仓库](https://github.com/YuYuYuZero/hunao-zhuangxiu)） |
| 互动故事 | 第二十五帧 | 黑白默片 · Art Deco | [25th-frame](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/25th-frame.html) |
| 互动故事 | 夜航电台 | 雨夜窗景 · 冷蓝暖橙 | [night-radio](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/night-radio.html) |
| 互动故事 | 末班车失物招领 | 扁平插画 · 90 年代地铁 | [lost-and-found](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/lost-and-found.html) |
| 互动故事 | 外婆的菜谱 | 暖黄手绘 · 彩铅老厨房 | [grandma-recipes](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/grandma-recipes.html) |
| 互动故事 | 梦境当铺 | 超现实梦境 · 民国当铺 | [dream-pawnshop](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/dream-pawnshop.html) |
| 互动体验 | 无限说书人 | 木刻版画 · 黑朱米黄 | [storyteller](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/storyteller.html) |
| 互动体验 | 城市回信 | 邮政凸版 · 牛皮纸邮戳 | [city-letters](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/city-letters.html) |
| 互动体验 | 方言守夜人 | 岭南骑楼 · 满洲窗夜色 | [dialect-night](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/dialect-night.html) |
| 互动体验 | 掌中皮影 | 背光幕布 · 彩色牛皮 | [shadow-play](https://yuyuyuzero.github.io/Interactive-AI-Demo/demos/shadow-play.html) |
| 互动体验 | 鼓手修炼场 | 红色烤漆 · 黄铜镲片 | [drummer-bootcamp](https://yuyuyuzero.github.io/drummer-bootcamp/)（[仓库](https://github.com/YuYuYuZero/drummer-bootcamp)） |

本仓库里的 16 款游戏都是独立的 HTML 文件，没有构建步骤，画面全部由 Canvas / CSS / SVG 绘制，只从 Google Fonts 加载字体，本地双击就能打开。例外：掌中皮影的摄像头模式会在点击后从 jsDelivr 加载手势识别模型；不开摄像头时用指尖模式也能完整体验。

胡闹装修（three.js 3D）和鼓手修炼场在各自的仓库里开发和部署，清单页直接链接它们的线上地址。

夜航电台、梦境当铺、无限说书人、城市回信、方言守夜人、掌中皮影默认用本地剧本或规则运行，代码里留有接入大模型、语音识别的接口。

## 目录

```
index.html      游戏清单
demos/          本仓库的 16 款游戏，每款一个 HTML 文件
```
