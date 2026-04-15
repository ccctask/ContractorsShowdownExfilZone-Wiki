# 任务树页面调研（参考 `web_205`）

更新日期：2026-04-14

## 1) 参考页结构结论（https://www.eftarkov.com/news/web_205.html）

- 核心渲染方式：
  - 使用超大 `SVG` 画布（`<line>` 连线 + `<foreignObject>` 卡片）进行任务树展示。
  - 坐标为人工排布，不是运行时自动布局。
- 交互方式：
  - 支持鼠标拖拽平移（`mousedown/mousemove`）
  - 支持滚轮缩放（`wheel`）
  - 支持任务名搜索并自动定位到结果节点
- 任务状态存储：
  - 通过 `localStorage` 存储任务完成状态（无账号系统）
- 卡片内容：
  - 卡片内包含任务名、任务标签、攻略跳转按钮、完成按钮
- 适配性：
  - 页面强调桌面大画布浏览，移动端通过缩放与拖拽浏览

## 2) 本项目实现取舍

- 保留：
  - 任务树视觉（商人根节点 + 任务卡 + 连线）
  - 卡片完成状态本地存储
  - 搜索高亮
  - 点击卡片进入任务详情页
- 简化：
  - 不复制原站的超大静态坐标，而采用按前置关系自动分层布局
  - 暂不接入账号系统与云端同步
  - 任务关系按商人线性链建模（每个商人任务顺序推进）

## 3) 商人任务数据来源

- Regiment: https://csez.miraheze.org/wiki/Regiment
- NTG: https://csez.miraheze.org/wiki/NTG
- TRUPIK'S: https://csez.miraheze.org/wiki/TRUPIK%27S
- ARK: https://csez.miraheze.org/wiki/ARK
- Boulder Forge: https://csez.miraheze.org/wiki/Boulder_Forge

数据已通过 MediaWiki API 抽取并统一整理为 `data/traders.json`。

## 4) 当前数据统计

见 `docs/data-sync-report.md`（自动生成）。

## 5) 已知数据问题（来自源表本身）

- 大部分任务前置字段为 `TBD` 或空，导致可自动识别的依赖边很少。
- 部分任务名称存在罗马数字/拼写不一致（例如 `l` / `I`、`then` / `than`），影响自动匹配前置关系。
- 个别任务为活动任务（`NOT AVAILABLE`），已在结构中标记。
