<p align="center">
  <img src="Assets/AppIcon.png" width="88" alt="睡着的黑猫">
</p>

<h1 align="center">猫猫光标 CatCursor</h1>

<p align="center">一只追着鼠标跑的猫。左键伸左爪，右键伸右爪，中键就两只爪子一起上。</p>

<p align="center">
  <a href="#下载">下载 macOS / Windows 版</a> ·
  <a href="https://github.com/seaeam/CatCursor/releases/download/v1.1.0/CatCursor-pets.mp4">动作演示（MP4，40 秒）</a> ·
  <a href="https://github.com/seaeam/CatCursor/releases/tag/v1.1.0">更新记录</a>
</p>

![黑猫拍鼠标，橘猫转圈，布偶猫睡觉](docs/media/cursor.gif)

## 下载

| 系统 | 安装包 | 暂停 / 恢复 |
| --- | --- | --- |
| macOS 14 及以上 | [Apple 芯片](https://github.com/seaeam/CatCursor/releases/latest/download/CatCursor-macOS-Apple-Silicon-arm64.dmg) · [Intel](https://github.com/seaeam/CatCursor/releases/latest/download/CatCursor-macOS-Intel-x86_64.dmg) | `⌥ ⇧ C` |
| Windows 10（2004 起）或 11 | [x64](https://github.com/seaeam/CatCursor/releases/latest/download/CatCursor-Windows-x64.exe) · [x86（Win 10）](https://github.com/seaeam/CatCursor/releases/latest/download/CatCursor-Windows-x86.exe) · [ARM64（Win 11）](https://github.com/seaeam/CatCursor/releases/latest/download/CatCursor-Windows-arm64.exe) | `Alt + Shift + C` |

Mac 上打开 DMG，把猫猫光标拖进「应用程序」。Windows 下载 EXE 双击运行就行，大多数电脑选 x64。装过旧版的可以在「设置 → 通用」里检查更新。

<details>
<summary>系统要求、签名和文件校验</summary>

[查看自己的芯片和系统版本](docs/guide.md#安装)。macOS 版使用本地签名，未经 Apple 公证。Windows 版未签名。手动替换前请先退出旧版。

[下载 SHA256SUMS](https://github.com/seaeam/CatCursor/releases/latest/download/SHA256SUMS)

</details>

## 鼠标

黑点的圆心就是点击位置。哪怕猫还在上一块屏幕上，也不用等它跑过来。

![黑猫追圆点，橘猫用爪印，边牧跟着系统箭头，布偶猫推毛线球](docs/media/pointers.gif)

圆点可以换成爪印，也可以保留系统指针。最右边的毛线球默认是关的。勾上「动作 → 拖动时推毛线球」，拖一下窗口再松手，窗口停了，球还在滚。

| 点击 | 全屏 |
| :---: | :---: |
| ![橘猫伸爪拍在按钮上](docs/media/click.gif) | ![全屏静止两秒后橘猫退场，移动鼠标后圆点先回来](docs/media/fullscreen.gif) |

猫和圆点一起浮在应用窗口上方。爪子拍下去会盖住圆点，打开[「指针 → 始终置顶」](docs/media/marker-order.png)就能让圆点露在外面。

鼠标放着不动，猫会就地睡着。只有全屏时，鼠标停下约 2 秒，猫和圆点才会一起消失。再动一下，圆点先回来。[完整演示（MP4，14 秒）](https://github.com/seaeam/CatCursor/releases/download/v1.1.0/CatCursor-cursor.mp4)

## 截图

点菜单栏或系统托盘里的黑猫打开设置。下面是 macOS 版。

| 主窗口 | 全部 16 个动作 |
| :---: | :---: |
| ![默认的黑猫和圆点](docs/media/home.png) | ![点动作缩略图可以在左侧预览](docs/media/states.png) |
| **指针** | **动作设置** |
| ![切换爪印、圆点和系统指针](docs/media/cursor.png) | ![点击、滚动、拖动和音量键的反应](docs/media/actions.png) |

## 换只猫

点右上角的头像就能换，每只宠物的配色会分开保存。名字虽然叫猫猫光标，36 只里面其实只有 10 只是猫。

![布偶猫、边境牧羊犬、美西螈、寄居蟹、水獭和企鹅跑步](docs/media/pets.gif)

| 日本短尾猫 | 美西螈 |
| :---: | :---: |
| ![猫咪列表，选中日本短尾猫](docs/media/settings.png) | ![小宠列表，选中美西螈](docs/media/axolotl.png) |

<details>
<summary>边牧、老虎和 1.1.0 新增的 24 只宠物图鉴</summary>

| 边境牧羊犬 | 老虎 |
| :---: | :---: |
| ![狗狗列表，选中边境牧羊犬](docs/media/borderCollie.png) | ![野生动物列表，选中老虎](docs/media/tiger.png) |

![1.1.0 新增的 24 只宠物图鉴](docs/media/new-pets.png)

</details>

鼠标事件在本机处理，不保存或上传轨迹。[隐私说明](docs/guide.md#隐私与许可)

[使用指南](docs/guide.md) · [更新日志](CHANGELOG.md) · [构建与测试](docs/development.md) · [MIT](LICENSE)
