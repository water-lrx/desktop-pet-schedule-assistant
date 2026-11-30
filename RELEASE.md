# 发布指南（发布者看这一份就够）

应用内自动更新、Windows 版、macOS 版都从 GitHub Releases 分发。
代码里已经接好全部机制，你只需要做一次性的发布者设置，之后每次
发版就是改版本号 + 打一个 tag。

## 一次性设置（约 15 分钟）

1. **建仓库并推送代码**
   在 GitHub 新建仓库 `desktop-pet-schedule-assistant`，把本项目推上去
   （`.github/workflows/release.yml` 会一起上去）。

2. **把仓库地址填进配置**
   打开 `src-tauri/tauri.conf.json`，把 `plugins.updater.endpoints`
   里的 `YOUR_GITHUB_NAME` 换成你的 GitHub 用户名。

3. **生成更新签名密钥**（自动更新的安装包必须签名，不是苹果那个签名，
   是 Tauri 自己的，免费）
   ```bash
   npm run tauri signer generate -- -w ~/.tauri/pet-updater.key
   ```
   - 命令会输出一串 **public key**：把它填进 `tauri.conf.json` 的
     `plugins.updater.pubkey`（替换掉 `REPLACE_WITH_YOUR_UPDATER_PUBKEY`）。
   - **private key 文件**（`~/.tauri/pet-updater.key`）和生成时设的密码：
     分别存进 GitHub 仓库的 Settings → Secrets and variables → Actions：
     - `TAURI_SIGNING_PRIVATE_KEY`：私钥文件的全部内容
     - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`：生成时设的密码
   - 私钥不要提交进仓库，不要发给任何人。丢了就再也发不了能被旧版本
     接受的更新，只能换新钥匙让用户手动重装一次。

4. 提交以上配置改动并推送。

## 每次发版

1. 改版本号（三处保持一致）：`package.json`、`src-tauri/Cargo.toml`、
   `src-tauri/tauri.conf.json` 里的 `version`，例如 `0.9.0` → `0.9.1`。
2. 提交、打 tag 并推送：
   ```bash
   git tag v0.9.1 && git push origin v0.9.1
   ```
3. 等 GitHub Actions 跑完（约 10-20 分钟），它会建一个 **草稿** Release，
   里面有 macOS 两个架构的 .dmg、Windows 的 .exe 安装包，以及自动更新
   用的 `latest.json` 和各安装包的 `.sig` 签名文件。
4. 到仓库 Releases 页打开草稿，确认文件齐全后点 Publish。
5. 已安装的用户在设置页点「检查更新」就能升级（之后也可以留意，
   应用有新版时会通过 latest.json 发现）。

## 本地构建（可选）

- macOS 本地打包：双击项目根目录的 `打包成Mac应用.command`，
  或 `npm run tauri build`。注意：本地构建的安装包没有 CI 的签名
  环境变量时不会生成更新签名文件，正式发版请走上面的 tag 流程。
- Windows 本地打包：需要一台 Windows 机器装 Node 20 + Rust，
  `npm install && npm run tauri build`，产物是 NSIS 中文安装 .exe。
  没有 Windows 机器也没关系，CI 会构建。

## 还没做的（需要花钱/账号时再办）

- **苹果开发者签名与公证**（99 美元/年）：没办之前，别人第一次打开
  Mac 版要右键点应用选「打开」绕过 Gatekeeper。办了之后把证书配进
  CI 的环境变量即可，流程见 Tauri 官方 macOS 签名文档。
- **Windows 代码签名证书**：没办之前 SmartScreen 会提示「未知发布者」，
  点「更多信息 → 仍要运行」可安装。
