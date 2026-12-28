# 更新日志

## [0.1.1] - 2026-12-28

### 本次更新

- **macOS** 在调度中心移动鼠标时，圆点和爪印会独立跟随指针，宠物计算动作时也能及时更新位置。修复了从程序坞打开应用后系统箭头可能重新出现的问题。
- **Windows** 优化了桌面指针跟随、设置面板展开与收起、标签切换和开关回弹。拖动音量和不透明度滑块时会保留按下的位置，抓住滑块边缘也不会跳动。高刷新率屏幕上的控件动画最高支持 120 帧。
- **蜘蛛和螃蟹** 转身时两只眼睛一起随头部转动。背向你时能看到两侧眼睛的背面，瞳孔随转身逐渐隐去。

### 开发与发布

- 测试移到本地提交前运行。GitHub Actions 在主分支更新版本号或手动触发时打包并发布。

### 按机型下载

| 电脑 | 系统要求 | 直接下载 |
| --- | --- | --- |
| Mac · Apple 芯片（M 系列） | macOS 14 及以上 | [Apple Silicon · ARM64 DMG](https://github.com/seaeam/CatCursor/releases/download/v0.1.1/CatCursor-macOS-Apple-Silicon-arm64.dmg) |
| Mac · Intel 芯片 | macOS 14 及以上 | [Intel · x86_64 DMG](https://github.com/seaeam/CatCursor/releases/download/v0.1.1/CatCursor-macOS-Intel-x86_64.dmg) |
| Windows · Intel 或 AMD，64 位 | Windows 10 版本 2004 及以上或 Windows 11 | [x64 EXE](https://github.com/seaeam/CatCursor/releases/download/v0.1.1/CatCursor-Windows-x64.exe) |
| Windows · 32 位系统 | Windows 10 版本 2004 及以上 | [x86 EXE](https://github.com/seaeam/CatCursor/releases/download/v0.1.1/CatCursor-Windows-x86.exe) |
| Windows · ARM 处理器（如骁龙） | Windows 11 ARM64 | [ARM64 EXE](https://github.com/seaeam/CatCursor/releases/download/v0.1.1/CatCursor-Windows-arm64.exe) |

在 Mac 上打开苹果菜单里的「关于本机」，查看「芯片」或「处理器」。在 Windows 上打开「设置 → 系统 → 关于」，查看「系统类型」。如果显示「64 位操作系统，基于 x64 的处理器」，请选择 **x64**。

更新前请先退出旧版。macOS 应用使用本地签名，未经 Apple 公证。Windows 程序未签名。可用 [SHA256SUMS](https://github.com/seaeam/CatCursor/releases/download/v0.1.1/SHA256SUMS) 核对下载文件。

- **macOS** 打开 DMG，把「猫猫光标」拖入「应用程序」，推出磁盘映像后从「应用程序」打开。
- **Windows** 将 EXE 保存到常用文件夹，直接双击运行，无需安装。启用登录启动后请保持文件位置不变。

## [0.1.0] - 2026-12-28

### 按机型下载

| 电脑 | 系统要求 | 直接下载 |
| --- | --- | --- |
| Mac · Apple 芯片（M 系列） | macOS 14 及以上 | [Apple Silicon · ARM64 DMG](https://github.com/seaeam/CatCursor/releases/download/v0.1.0/CatCursor-macOS-Apple-Silicon-arm64.dmg) |
| Mac · Intel 芯片 | macOS 14 及以上 | [Intel · x86_64 DMG](https://github.com/seaeam/CatCursor/releases/download/v0.1.0/CatCursor-macOS-Intel-x86_64.dmg) |
| Windows · Intel 或 AMD，64 位 | Windows 10 版本 2004 及以上或 Windows 11 | [x64 EXE](https://github.com/seaeam/CatCursor/releases/download/v0.1.0/CatCursor-Windows-x64.exe) |
| Windows · 32 位系统 | Windows 10 版本 2004 及以上 | [x86 EXE](https://github.com/seaeam/CatCursor/releases/download/v0.1.0/CatCursor-Windows-x86.exe) |
| Windows · ARM 处理器（如骁龙） | Windows 11 ARM64 | [ARM64 EXE](https://github.com/seaeam/CatCursor/releases/download/v0.1.0/CatCursor-Windows-arm64.exe) |

在 Mac 上打开苹果菜单里的「关于本机」，查看「芯片」或「处理器」。在 Windows 上打开「设置 → 系统 → 关于」，查看「系统类型」。如果显示「64 位操作系统，基于 x64 的处理器」，请选择 **x64**。

更新前请先退出旧版。macOS 应用使用本地签名，未经 Apple 公证。Windows 程序未签名。可用 [SHA256SUMS](https://github.com/seaeam/CatCursor/releases/download/v0.1.0/SHA256SUMS) 核对下载文件。

- **macOS** 打开 DMG，把「猫猫光标」拖入「应用程序」，推出磁盘映像后从「应用程序」打开。
- **Windows** 将 EXE 保存到常用文件夹，直接双击运行，无需安装。启用登录启动后请保持文件位置不变。

### 首次发布

- macOS 和 Windows 都可以在中英文设置窗口里切换 12 种宠物、预览 16 个动作，调整颜色、光影、大小、不透明度和音量。
- 支持圆点、爪印、系统指针和保留系统指针的圆点模式。两个平台可以交换本应用导出的 .catcursor 外观预设。
- 移动鼠标时宠物会转头看向指针。侧跑时保留近侧眼睛，转晕跌倒时显示螺旋眼和星星。
- Windows 改用实时骨骼和轮廓绘制，分开处理桌面指针、宠物动画和设置预览。低占用模式上限为 60 帧，睡着后降至 10 帧。
