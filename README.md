# TomatoWidget

macOS 桌面番茄钟插件，基于 [Übersicht](http://tracesof.net/uebersicht/) 构建。

## 功能

- **快捷计时**：15 / 30 / 45 分钟一键开始，或自定义输入分钟数
- **两种模式**：
  - **运行一次**：专注结束后停止
  - **一直运行**：专注结束后进入休息，休息结束后再进入下一轮专注
- **自定义休息时长**：选择「一直运行」后，可输入休息分钟数（默认 5 分钟）
- **倒计时控制**：暂停 / 继续、+5 分钟、停止
- **醒目提醒**：倒计时结束时播放提示音、卡片红色闪烁、弹出 macOS 通知
- **手动确认**：提醒持续存在，点击按钮后才进入下一阶段或停止
- **鼠标拖动**：按住标题区可拖动 widget 位置，位置自动记忆

## 文件说明

| 文件 | 说明 |
|------|------|
| `pomodoro.widget.jsx` | 番茄钟主插件 |
| `ip-address.widget/index.coffee` | 附带示例：显示 en0 IP 地址，支持拖动 |

## 安装

1. 安装并启动 [Übersicht](http://tracesof.net/uebersicht/)
2. 打开 Übersicht 的 widgets 文件夹（菜单栏 → Open Widgets Folder）
3. 将本仓库中的 `pomodoro.widget.jsx` 和 `ip-address.widget` 文件夹复制到该目录
4. 在 Übersicht 菜单中点击 **Refresh All Widgets**

## 使用

1. 选择专注时长（15 / 30 / 45 分钟或自定义）
2. 选择「运行一次」或「一直运行」
3. 点击「开始」进入倒计时
4. 倒计时界面可暂停、+5 分钟、停止
5. 倒计时结束后会有声音 + 闪烁 + 系统通知提醒，点击按钮继续或停止

## 通知权限

第一次触发提醒时，macOS 可能会询问是否允许 Übersicht 发送通知。请点击「允许」，或在 **系统设置 → 通知 → Übersicht** 中开启通知权限。

## 位置记忆

番茄钟和 IP 地址 widget 都支持鼠标拖动。拖动后的位置会自动保存到浏览器的 `localStorage`，重启 Übersicht 后恢复。

## 位置调整

如需手动修改初始位置，可编辑对应 widget 文件中的 `className` / `style` 部分的 `top` / `right` 值。
