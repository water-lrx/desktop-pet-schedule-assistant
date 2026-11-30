#!/bin/zsh
# 双击本文件 = 把桌宠打包成可双击运行的 Mac 应用（.app / .dmg）
# 只需要跑这一次。打包完成后，以后直接双击 .app 即可，不用终端、不用装环境。
cd "$(dirname "$0")" || exit 1

# 让双击启动时也能找到 cargo / node（GUI 启动不读 .zshrc）
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -f "$HOME/.cargo/env" ] && source "$HOME/.cargo/env"

echo "==> 安装前端依赖…"
npm install || { echo "npm install 失败，按回车关闭"; read -r; exit 1; }

echo "==> 打包中（第一次会久一点）…"
npm run tauri build || { echo "打包失败，按回车关闭"; read -r; exit 1; }

BUNDLE="src-tauri/target/release/bundle"
echo ""
echo "==> 打包完成！"
echo "App 在:  $BUNDLE/macos/"
echo "安装包:  $BUNDLE/dmg/"
echo "把 .app 拖进「应用程序」文件夹，以后双击就能开；.dmg 可以直接发给别人。"
open "$BUNDLE/macos" 2>/dev/null
echo "按回车关闭本窗口"
read -r
