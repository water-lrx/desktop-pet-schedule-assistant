# 桌宠日程助手（Desktop Pet Schedule Assistant）

随手投喂文本 / 图片 → 自动识别成任务 → 按艾森豪威尔矩阵分类 → 到点提醒。
产品与技术方案见同目录上级的《桌宠日程助手产品与技术方案》PDF。

技术栈：Tauri 2 + React + TypeScript（前端）/ Rust（原生壳）/ SQLite（M2 接入）

## 当前进度：v9（发布闭环，应用版本 0.9.0）

v9 新增：
- 自动更新：Tauri Updater + GitHub Releases，设置页显示当前版本、
  「检查更新」、发现新版可一键下载安装并重启；签名公钥与仓库地址
  是配置占位符，发布者按 RELEASE.md 填入后生效，未配置时检查更新
  会如实提示
- 双平台发布流水线：.github/workflows/release.yml，打 v* tag 自动
  构建 macOS（Apple 芯片 + Intel）与 Windows 安装包并生成带签名的
  latest.json 更新清单，发布为草稿 Release
- Windows 安装包定为 NSIS 简体中文安装器；全套柴犬图标已就位
- 发布指南 RELEASE.md：建仓、签名密钥生成与 Secrets 配置、打 tag
  发版、本地构建、苹果/微软签名未办时的用户提示，都写清了

## v8（历史）

v8 新增：
- 桌宠换成用户选定的柴犬造型（扁平矢量 SVG，奶油色口鼻/胸口/眉点、
  粉腮红、卷尾），占位猫退役
- 五种状态：待机（浮动）/ 识别中（快速浮动 + 思考气泡点）/ 紧急
  （瞪眼 + 红色感叹号 + 左右晃动，Q1 角标脉冲）/ 睡觉（勿扰时段，
  闭眼 + Z 字 + 呼吸缩放）/ 庆祝（完成任务后跳跃 2.6 秒 + 星星眼）
- 应用图标换成同造型柴犬脸，已用 tauri icon 生成全套
  （icon.icns / icon.ico / 各尺寸 png / Android / iOS）

## v7（历史）

v7 新增：
- 开机自启：设置页「应用」区开关（tauri-plugin-autostart，macOS 走
  LaunchAgent），电脑重启后桌宠自动回来值班，提醒不再依赖手动打开
- 重复任务：解析识别 每天 / 工作日 / 每周X / 每月N号（离线与模型路径
  都支持），确认卡可改周期，卡片显示「循环 · 每周三」；勾选完成不
  消失，自动滚动到下一轮并提示下一次日期；周期随任务存入 SQLite
  （recurrence 列，v6 旧库启动时自动加列）

## v6（历史）

v6 新增：
- SQLite 落地：任务存应用数据目录的 pet.db（rusqlite），启动时自动把
  旧版 localStorage 里的任务迁移进数据库，数据库不可用时回退本地存储
- 提醒引擎：每 20 秒检查提醒点，到点弹应用内提醒卡 + 系统通知，
  强提醒（准点/逾期）会把桌宠窗口唤到前台；提醒卡可「完成了 /
  晚 30 分钟 / 知道了」；勿扰时段（默认 23:00-08:00）内轻中级提醒推迟，
  已触发记录持久化，重启不重复弹
- 确认卡：所有识别结果（文本、拖放、图片）先进入确认卡，可改标题、
  时间、象限，可单条丢弃，确认后才入库
- 任务编辑：矩阵卡片可直接改标题和时间，保存后按新时间重算象限分数

## M1 脚手架（历史）

已跑通（前端）：
- 桌宠模式：CSS/SVG 桌宠、待办气泡、Q1 紧急数角标，单击展开面板
- 矩阵面板：2x2 艾森豪威尔矩阵，任务卡可拖拽改象限（纠正）、勾选完成
- 快速投喂：文本输入（Ctrl+Enter 提交）、图片拖入入口
- 解析管线：配置了模型走 OpenAI 兼容接口抽取 JSON；没配置 / 调用失败时
  自动降级为离线中文时间规则解析（`src/lib/agent.ts`）
- 分类：可解释打分函数（`src/lib/eisenhower.ts`），模型只抽事实、不做分类；
  紧急度随时间每分钟自动重算
- 提醒点计算：`src/lib/reminder.ts`（事件型 / 截止型两套梯度，纯函数）
- 设置页：Base URL / API Key / 对话模型 / 视觉模型 + 测试连接
  （Ollama `http://localhost:11434/v1`、LM Studio `http://localhost:1234/v1`）
- 存储：M1 用 localStorage 跑通前端，接口在 `src/lib/storage.ts`，
  M2 在同一接口后换 SQLite（表结构见 `src-tauri/schema.sql`）

新增（v4，拖放识别）：
- 把文件直接拖到桌宠身上（任意窗口状态）即可识别：.txt/.md 走文本解析，
  .ics 走日历解析（已实测测试文件 2 条全中），图片走视觉模型识别
- 识别过程有反馈：识别中气泡 + 桌宠加速浮动；完成后气泡汇报条数与标题；
  失败汇报原因（如未配置视觉模型、文件类型不支持），不静默吞文件
- 实现：Tauri webview 原生拖放事件拿路径 -> Rust 命令 `read_dropped_files`
  读文件（文本直读、图片转 data URL）-> 前端 agent 管线识别

已写好（原生壳，`src-tauri/`）：
- 透明、无边框、置顶、跳过任务栏的桌宠窗口（`tauri.conf.json`）
- 系统托盘：显示 / 隐藏 / 退出菜单，左键点击切换显隐
- 全局快捷键 `Ctrl+Shift+Space` 呼出 / 隐藏
- 关窗 = 隐藏到托盘（保证提醒进程常驻）

待办（按方案路线图）：
- M2：图片识别管线（视觉模型 / OCR）、确认卡、SQLite 落地、纠正学习计数
- M3：Rust 侧提醒定时器 + 系统通知、智能晚点、勿扰 / 全屏降级
- M4：桌宠动画素材替换、打包签名、GitHub Releases 自动更新

## 运行

前端单独预览（任意机器，只看界面和逻辑）：

```bash
npm install
npm run dev        # http://localhost:1420
```

桌面应用（需要 Rust 工具链）：

```bash
# 先装 Rust：https://rustup.rs ，Windows 还需 WebView2（Win10/11 一般自带）
npm install
npm run tauri dev    # 开发运行
npm run tauri build  # 打安装包（Windows .exe/.msi，macOS .dmg）
```

## 目录

```
src/
  App.tsx                 桌宠 / 面板 / 设置 三态切换
  components/             Pet / MatrixPanel / QuickAdd / SettingsPanel
  lib/
    agent.ts              解析管线：模型抽取 + 离线降级 + 提示词契约
    eisenhower.ts         艾森豪威尔打分与分类（阈值 50）
    modelProvider.ts      OpenAI 兼容模型接口（本地 / 云端统一）
    reminder.ts           提醒点计算
    storage.ts            存储抽象（M1 localStorage -> M2 SQLite）
  types/task.ts           Task / Quadrant / ModelSettings
src-tauri/
  tauri.conf.json         窗口：透明、置顶、无边框
  schema.sql              M2 数据库表结构
  src/lib.rs              托盘、快捷键、关窗隐藏
```
