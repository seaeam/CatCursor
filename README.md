<p align="center">
  <img src="Assets/SleepingCat.png" width="420" alt="趴在黄色垫子上睡觉的黑猫">
</p>

<h1 align="center">猫猫光标 · CatCursor</h1>

CatCursor 是一只跟着鼠标跑的桌面猫，支持 macOS 和 Windows。慢慢挪动鼠标，猫也会放慢脚步。鼠标放着不动，它会先坐一会儿，然后趴下睡觉。

默认的鼠标指针是一个带白边的小黑点。**黑点的中心就是点击位置**，哪怕猫还在半路，也可以照常点按钮、选文字、拖窗口。

[下载最新版本](https://github.com/seaeam/CatCursor/releases/latest) · [更新日志](CHANGELOG.md) · [打包和发布](https://github.com/seaeam/CatCursor/actions/workflows/ci.yml)

## 安装

| 电脑 | 系统要求 | 直接下载 |
| --- | --- | --- |
| Mac · Apple 芯片（M 系列） | macOS 14 及以上 | [Apple Silicon · ARM64 DMG](https://github.com/seaeam/CatCursor/releases/latest/download/CatCursor-macOS-Apple-Silicon-arm64.dmg) |
| Mac · Intel 芯片 | macOS 14 及以上 | [Intel · x86_64 DMG](https://github.com/seaeam/CatCursor/releases/latest/download/CatCursor-macOS-Intel-x86_64.dmg) |
| Windows · Intel 或 AMD，64 位 | Windows 10 版本 2004 及以上或 Windows 11 | [x64 EXE](https://github.com/seaeam/CatCursor/releases/latest/download/CatCursor-Windows-x64.exe) |
| Windows · 32 位系统 | Windows 10 版本 2004 及以上 | [x86 EXE](https://github.com/seaeam/CatCursor/releases/latest/download/CatCursor-Windows-x86.exe) |
| Windows · ARM 处理器（如骁龙） | Windows 11 ARM64 | [ARM64 EXE](https://github.com/seaeam/CatCursor/releases/latest/download/CatCursor-Windows-arm64.exe) |

在 Mac 上打开苹果菜单里的「关于本机」，查看「芯片」或「处理器」。在 Windows 上打开「设置 → 系统 → 关于」，查看「系统类型」。如果显示「64 位操作系统，基于 x64 的处理器」，请选择 **x64**。

手动替换应用前请先退出旧版。macOS 应用使用本地签名，未经 Apple 公证。Windows 程序未签名。可用 [SHA256SUMS](https://github.com/seaeam/CatCursor/releases/latest/download/SHA256SUMS) 核对下载文件。

### macOS 14 及以上

打开对应芯片的 DMG，把「猫猫光标.app」拖到「应用程序」。推出磁盘映像后，从「应用程序」打开猫猫光标。

猫猫光标常驻菜单栏，不占用 Dock。点击菜单栏里的黑猫，选择「设置…」打开预览窗口。

- 点击右上角的头像换宠物。向下滚动可以调整配色、大小和不透明度，也可以导出或载入本应用的 `.catcursor` 外观预设。
- 点击齿轮，在「指针」里选圆点、爪印或系统指针，在「动作」里调整互动。进入「通用」可以切换中文和英文，设置音量、登录启动和暂停快捷键。默认快捷键为 `⌥ ⇧ C`。
- 点击下方的动作可以预览。按 Esc 收起面板，按 ⌘W 关闭窗口。左上角保留 macOS 的关闭、最小化和缩放按钮。
- 移动鼠标，坐着的预览宠物会看向指针。拖动顶部标题或旁边的空白区域可以移动窗口。开启系统的「减少动态效果」会停用待机跟随和控件回弹。

### Windows

将对应架构的 EXE 保存到常用文件夹，双击运行，无需安装。启用登录启动后请保持文件位置不变。

单击系统托盘里的黑猫打开设置。点击右上角头像换宠物、导入或导出外观预设，点击齿轮调整指针、动作和通用选项。默认暂停和恢复快捷键为 Alt + Shift + C。右键点击托盘图标也可以预览动作、暂停或退出。隐藏图标后，重新运行下载的 EXE 即可打开设置。

关闭设置窗口后宠物会继续跟随鼠标。在「通用」里可以切换中文和英文。

### 软件更新

在「设置 → 通用」里可以查看当前版本，点「检查更新」即可查询新版。也可以点击 Mac 菜单栏图标，或右键点击 Windows 托盘图标，选择「检查更新…」。发现新版后，点「立即更新」，猫猫光标会下载对应架构的安装包，校验后在原位置替换应用并重启。宠物和偏好设置会保留。

- **自动检查更新** 默认开启。应用运行时每天检查一次，有新版时设置齿轮上会出现黄点。关闭后仍可手动检查。
- **自动安装更新** 默认关闭。开启后，后台检查到新版就会自动下载、安装并重启猫猫光标。关闭自动检查也会关闭自动安装。

如果应用还在 DMG 里，或所在目录没有写入权限，请先把应用移到可写的位置。更新失败时可以重试，也可以从「软件更新」里的链接手动下载。没有更新入口的旧版需要先手动升级一次。

## 鼠标操作

在菜单里勾选「拖动时推毛线球」，再拖一下窗口，小猫就会推着毛线球跑。松开鼠标，窗口停了，球还会往前滚一段。

连接多台显示器时，小猫会在同一片桌面上追着鼠标跑。如果它正晕倒在一块屏幕上，把鼠标移到另一块屏幕，圆点会立即跟上，小猫则会等动作结束后再跑过去。

| 鼠标操作 | 小猫的反应 |
| --- | --- |
| 点击左键或右键 | 用对应的爪子拍一下 |
| 点击中键 | 两只爪子一起拍 |
| 按住左键拖动 | 伸爪去够黑点，开启毛线球后改为推球 |
| 用滚轮或触控板滚动页面 | 打个滚 |
| 小幅来回晃动鼠标 | 转一圈，身边冒出爱心 |
| 快速大幅晃动鼠标 | 转晕后摔倒，头顶冒出星星，随后爬起来 |
| 调节系统音量 | 张嘴，头顶显示叫声气泡。可以开启「动物音效」 |

两个平台的设置窗口都可以预览全部 16 个动作。桌面上的加载动画由系统指针自动触发。

系统指针变成等待或忙碌状态时，小猫额头上会出现一个转动的小圈，指针恢复后小圈就会消失。如果只是浏览器标签页在转圈，鼠标还是普通箭头，就不会触发加载动画。

## 两个平台的功能

macOS 和 Windows 共用 12 种宠物的模型、动作和手势逻辑。设置窗口保留各自系统的标题栏、窗口按钮和字体。

| 项目 | macOS 和 Windows |
| --- | --- |
| 动物 | 黑猫、橘猫、棕狗、巴哥犬、腊肠犬、金毛、蜘蛛、仓鼠、兔子、狐狸、小熊猫、螃蟹 |
| 外观 | 自定义配色、光影、大小、不透明度和外观预设 |
| 指针 | 圆点、爪印、系统指针，或同时显示系统指针和圆点 |
| 动画 | 活动时目标上限 120 FPS，低占用模式 60 FPS，睡着后 10 FPS |

实际帧率取决于设备、显示设置和系统负载。将鼠标停在菜单栏或托盘图标上可以查看当前帧率。

## 常见问题

**截图时怎么隐藏小猫？**

在 macOS 和 Windows 上，打开设置，点齿轮，进入「指针」，关闭「截图时显示宠物光标」。这个开关默认关闭，升级时会保留已保存的设置。打开后，截图里会带上宠物、圆点或爪印，以及拖动时的毛线球。系统箭头是否入镜由截图工具决定。

部分截图、录屏或屏幕共享工具会忽略这个开关。如果截图里还有小猫，可以先按默认快捷键 `⌥ ⇧ C`（Mac）或 `Alt + Shift + C`（Windows）暂停，截完再按一次恢复。

**怎么换回系统指针？**

在菜单里暂停猫猫光标就行。也可以在齿轮菜单的「指针」里选「系统指针」，或选择「圆点」并打开「保留系统指针」。这样既能保留小猫，也能看清选文字时的工字形光标和缩放窗口时的双向箭头。远程桌面没有自动切换指针时也可以用这个办法。

**隐藏了 Mac 菜单栏图标，怎么再打开设置？**

从「应用程序」里再打开一次「猫猫光标.app」就能进入设置，重新打开菜单栏图标。

**Windows 任务管理器里为什么有两个 CatCursor 进程？**

其中一个进程负责在主程序意外退出时恢复系统指针。如果两个进程都已结束，指针还没恢复，在 EXE 所在目录打开 PowerShell。下面以 x64 为例，其他机型请换成下载的文件名。

```powershell
.\CatCursor-Windows-x64.exe --restore
```

## 从源码构建

以下命令都在仓库根目录执行。

### macOS

安装 Xcode 或带 Swift 的命令行工具。运行 `zsh build.sh` 会在 `dist/` 下生成本机架构的应用和 DMG。发布时运行 `zsh build.sh --release` 分别生成 Apple 芯片和 Intel 两份 DMG，再运行 `bash scripts/test-macos.sh` 挂载两份镜像，检查签名、架构和版本，并运行本机架构的应用自测。

```sh
zsh build.sh
open "dist/猫猫光标.app"
```

### Windows

安装 Visual Studio 2022，勾选「使用 C++ 的桌面开发」和 Windows SDK。装好 Node.js 和 npm 后，在 PowerShell 中运行以下命令。

```powershell
.\Windows\build.ps1 -Architecture x64
.\dist\CatCursor-Windows-x64.exe
```

将 `x64` 换成 `x86` 或 `arm64` 可分别构建其他架构。脚本会检查 EXE 的架构和版本号，并输出 SHA-256 校验值。增量编译和测试见 [Windows 开发说明](Windows/native/README.md)。

### 提交前测试

安装 Node.js 24 和本机的构建工具。每次克隆仓库后，在仓库根目录启用一次 Git 钩子。

```sh
git config --local core.hooksPath .githooks
```

正常执行 `git commit` 时，钩子会把暂存区导出到临时目录，测试失败就中止提交。未暂存的修改和工作区里的 `dist/` 不受影响。要手动检查整个工作区，可运行 `sh scripts/test-local.sh`，Windows 上使用 Git Bash。

- 所有平台运行版本、动画、两端绘图一致性和 Windows 控件时序测试。Linux 需要支持 C++17 的编译器。
- macOS 另行构建并挂载两份 DMG，运行本机应用的控件和完整动作自测。
- Windows 另行构建本机架构的 EXE，运行原生自测、设置截图和性能基准。

本地钩子只覆盖当前机器能运行的原生程序。双端改动发布前，应在两个系统上各运行一次。Git 允许跳过钩子，GitHub 不会补跑测试。

只运行跨平台动画测试可用以下命令。

```sh
npm ci --prefix Windows/native
node Windows/native/pack.cjs
node scripts/version.cjs check
node --test Tests/motion.test.cjs Tests/windows-parity.cjs Tests/version.test.cjs
```

测试覆盖动作、手势、加载状态、侧跑和眩晕表情。还会在 30、60、120 Hz 下检查尾巴和四爪的运动轨迹，并对比两端在相同输入和采样密度下的绘图指令。运行 `node --test Tests/updates.test.cjs` 可单独检查版本比较和安装包选择。macOS 构建自测还会用本地 DMG 验证校验失败、原位替换和回滚。

<details>
<summary>macOS 自测、拖动性能测试和逐帧导出</summary>

构建完成后，退出正在运行的猫猫光标，再分别运行自测和拖动性能测试。

```sh
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --self-test
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --self-test --test-controls
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --self-test --all-poses
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --benchmark-pointer
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --benchmark-drag
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --benchmark-settings
```

加上 `--all-poses` 会逐帧渲染 12 种宠物的 16 个动作，检查 5,352 帧是否包含无效数据或空帧。若画面接触预览边缘，日志中会列出宠物、动作和帧序号。尾巴、耳朵和四肢的遮挡关系还需要看动作图确认。

`--test-controls` 使用临时偏好设置，检查音量和不透明度滑块的拖动数值以及窗口位置。进行性能测试时请保持显示器唤醒。`--benchmark-pointer` 模拟连续移动，分别输出标记窗口的位置更新间隔和宠物帧率，不包含物理鼠标与显示器的输入输出延迟。设置性能测试会在模拟拖动时切换动物、动作、设置和语言，记录主线程显示回调间隔和大图预览的首次绘制时间。回调频率反映主线程的响应情况，单个宠物动画可以采用不同的帧率。

要逐帧查看黑猫的动作，可以在自测时指定输出目录。目录里会生成 446 帧动画和不同倍率的指针样图，还会输出 12 种动物的动作、八方向对照图和中英文设置界面。

```sh
mkdir -p dist/test-images
CAT_TEST_IMAGES=dist/test-images "dist/猫猫光标.app/Contents/MacOS/CatCursor" --self-test
```

</details>

<details>
<summary>重新生成应用图标、DMG 背景和 README 插图</summary>

仓库已包含应用图标、托盘/菜单栏图标、macOS DMG 背景与自定义卷标以及页首插图。修改睡姿或构图后，用以下命令重新生成图片，再构建应用。

```sh
npm ci --prefix Windows/native
node Assets/RenderIcons.cjs
```

</details>

## 发布新版本

1. 在 [CHANGELOG.md](CHANGELOG.md) 顶部添加新版本的日期和说明，沿用上一条记录的下载表格，将下载链接中的标签改为新版本。
2. 运行 `node scripts/version.cjs bump 1.0.2`，把示例版本换成目标版本。脚本同步 `VERSION`、macOS 和 Windows 版本信息。
3. 运行上面的测试和受影响平台的构建自测。将版本、日志和代码一起合入 `main`。

Pull Request 和普通推送不占用打包机器。更新 `main` 的 `VERSION` 后，GitHub Actions 直接打包并发布两份 macOS DMG、三份 Windows EXE 和 `SHA256SUMS`。发布说明取自更新日志中对应版本的内容。已发布的版本不会被覆盖。发布中断后，可在 Actions 中选择 `main` 手动运行打包工作流。

## 隐私与许可

CatCursor 在本机读取鼠标事件、指针状态和默认输出设备的音量，macOS 版还会读取静音状态。设置保存在本机。应用不会录音，也不会保存或上传鼠标轨迹。

检查更新时，应用会访问本项目的 GitHub Releases，读取最新正式版信息。版本比较在本机完成，检查请求不包含宠物设置或鼠标数据。更新时使用 GitHub 提供的 SHA-256 摘要核对下载内容。

本项目采用 [MIT 许可证](LICENSE)。
