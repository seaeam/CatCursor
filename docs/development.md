# 构建、测试与发布

[回到首页](../README.md) · [使用指南](guide.md) · [已发布版本](https://github.com/seaeam/CatCursor/releases)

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

将 `x64` 换成 `x86` 或 `arm64` 可分别构建其他架构。脚本会检查 EXE 的架构和版本号，并输出 SHA-256 校验值。增量编译和测试见 [Windows 开发说明](../Windows/native/README.md)。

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

### 调整一只宠物的动作

按 `macOS/Volume.swift` 里的宠物标识，在 `macOS/Motion/` 下找对应的 `pet(...)`。猫咪和狗狗分别放在 `Cats.js` 和 `Dogs.js`，小宠和蜘蛛放在 `Small.js`，野生动物放在 `Wild.js`。同一副骨架可以对应不同的动作，比如黑猫和橘猫。

- `PetMotion.js` 负责步幅、落脚、转身、过渡和点击时机。普通动作的时间是 0 到 1 的进度，叫声使用连续秒数和音量包络。左右爪和双爪共享每只宠物的 `tap`，在进度 0.4 接触指针。
- 伸爪用 `chest.reach`，贴地滑行用 `chest.slide`。两者在 `animals.js` 的 `CatPose.rest()` 中从 0 开始，和肩部一起插值到 1。跟随鼠标时，控制器会拉长步幅、调整落脚位置，因此不能根据脚伸得多远来判断动作。
- `PetModels.js` 在姿态混合后按体型调整关节和接地位置。`PetPatterns.js` 和 `Appearance.js` 处理可见的毛色、肉垫、眼睛和特殊肢体。增加脚本时，同步检查 `scripts/pet-sources.cjs` 和 `macOS/Drawing.swift` 的加载顺序。
- `appearance.resolve` 算出的关节坐标只用于当前帧。屏幕边界、阴影和 `CatRig.draw` 通过 `model` 共用这份结果。若改变姿势或旋转角度，需要重新求解。
- 鼠标停下约半秒后，控制器让宠物走到指针右上方。已经在位的宠物会在停下约 1 秒后坐下，还在绕行的宠物走完再坐下。停下约 2.2 秒后开始趴下。招手、洗脸等较长的动作放在站立或坐姿预览的后半段。
- 大幅晃动时，`spinFall` 沿用 `animals.js` 的三圈转身和交替落脚。最后一圈先确定翻倒侧，进度 0.4 转完后再换支撑脚。`fallClock` 把每只宠物的触地和起身时间对齐到原动作的 0.57 和 0.82。触地关键帧只对尾巴保留撞击效果，肩部继续翻滚，回弹后再停住。
- `PetMotion.js` 的 `rest()` 用第 0 帧作为身体的基础姿势，耳朵按当前进度单独采样。自定义耳形用 `PetModels.js` 的 `petEar` 让耳尖绕耳根转动。复用耳部关节驱动翅膀、鳃、眼睛或钳子的模型由各自动作控制。
- 鼠标轻移时，`wake` 播放完整的 2.8 秒。快速移开时，控制器沿用当前进度，按每只宠物的 `wakeSeconds` 加速播放到最后一帧，再追上指针。测试时检查起身前的落脚位置，并覆盖先轻移再加速的情况。
- `Tail.js` 从 `animals.js` 读取 [Playground](https://play.catcursor.space/) 的尾巴曲线。黑猫和橘猫共用猫骨架，四种狗、金丝熊和灰兔各自使用对应骨架。调整身体动作时保留原曲线的尾根角度、弯曲和接地。金丝熊和灰兔的 `wave` 和 `phase` 控制脸颊、鼻尖或耳朵，随身体动作一起采样。
- 新增宠物在 `source` 中选择尾形相近的骨架。长毛犬、狐狸等按尾长缩放金毛的横摆幅度，尖嘴犬保留绕过后腿的卷尾。水獭、美西螈、鸟类及没有外露尾巴的模型使用各自的动作。
- 桌面上的 `tailDynamics` 只在快速换向和开心转圈起步时做过渡。`landTurn` 在转圈结束前补齐手势中心和指针落点之间的小偏差。预览直接采样动作，可以跳到任意帧。`Tests/motion.test.cjs` 逐帧校验参考站 8 只宠物的尾巴参数。
- 在 `Tests/motion.test.cjs` 中用实际控制器验证两侧停步和轻晃鼠标。再从正面和左右两侧看一遍快慢步、连击、翻滚和起身，确认小尺寸下也能看清肢体。

<details>
<summary>macOS 自测、拖动性能测试和逐帧导出</summary>

构建完成后，退出正在运行的猫猫光标，再分别运行自测和拖动性能测试。

```sh
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --self-test
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --self-test --test-controls
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --self-test --test-color-panel
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --self-test --all-poses
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --benchmark-pointer
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --benchmark-drag
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --benchmark-settings
"dist/猫猫光标.app/Contents/MacOS/CatCursor" --benchmark-pets > dist/benchmark-pets.tsv
```

加上 `--all-poses` 会按设置窗口的实际预览尺寸，逐帧渲染 36 种宠物的 16 个动作，共 16,056 帧。遇到无效数据、空帧或画面碰到预览边缘时，测试会报出宠物、动作和帧序号并退出。尾巴、耳朵和四肢的遮挡关系还需要看动作图确认。

`--benchmark-pets` 逐只测量跟随、拖动毛线球和每个动作，输出制表符分隔的耗时数据。跟随和拖动按 120 Hz 输入，预热后各采样 160 帧。`all_clips` 汇总 16 个动作的 446 帧。耗时包括动作计算、绘图指令传递和原生离屏绘制。最后两列统计超过 8.33 和 16.67 毫秒预算的帧数，实际显示还受窗口合成和屏幕刷新影响。

`--test-controls` 使用临时偏好设置，检查音量、宠物大小和不透明度滑块的拖动数值以及窗口位置。进行性能测试时请保持显示器唤醒。`--benchmark-pointer` 模拟连续移动，分别输出标记窗口的位置更新间隔和宠物帧率，不包含物理鼠标与显示器的输入输出延迟。设置性能测试会在模拟拖动时切换动物、动作、设置和语言，记录主线程显示回调间隔和大图预览的首次绘制时间。回调频率反映主线程的响应情况，单个宠物动画可以采用不同的帧率。

要逐帧查看黑猫的动作，可以在自测时指定输出目录。目录里会生成 446 帧动画和不同倍率的指针样图，还会输出 36 种动物的动作、八方向对照图和中英文设置界面。

```sh
mkdir -p dist/test-images
CAT_TEST_IMAGES=dist/test-images "dist/猫猫光标.app/Contents/MacOS/CatCursor" --self-test
```

</details>

<details>
<summary>重新生成应用图标、DMG 背景和睡猫插图</summary>

仓库已包含应用图标、托盘/菜单栏图标、macOS DMG 背景与自定义卷标以及睡猫插图。修改睡姿或构图后，用以下命令重新生成图片，再构建应用。

```sh
npm ci --prefix Windows/native
node Assets/RenderIcons.cjs
```

</details>

### 两端的外观设置

在有图形桌面的 Mac 上运行 `--self-test --test-color-panel`，会交替打开毛色和条纹选色器并模拟连续选色。日志中的毫秒数只统计预加载后打开和关闭窗口的调用耗时。测试还检查连续选色时的合并刷新、最后一次选择和菜单是否保留。Windows 对应的原生对话框测试见 [Windows 开发说明](../Windows/native/README.md)。

在 `macOS/Preferences.swift` 的 `FurOption` 中维护色卡和中英文名称。`Windows/native/pack.cjs` 打包时读取同一份色卡。外观预设 `.catcursor` 的 `stripes` 可省略，默认保留宠物原有的花纹。写入 `auto` 表示随毛色，`off` 表示关闭，也可用 `#RRGGBB` 指定颜色。大小 `scale` 的有效范围为 0.55 到 1.16。

## 发布新版本

两端都在本地 Mac 打包。推送代码或版本号不会触发云端构建，也不会自动发布。

首次准备时，除了上面的 macOS 工具和 Node.js 24，还需要 [LLVM-MinGW](https://github.com/mstorsjo/llvm-mingw/releases) 的 macOS 工具链。可解压到 `~/.local/opt/llvm-mingw`，或用 `LLVM_MINGW_ROOT` 指向包含 `bin` 的目录。也可以直接将工具链的 `bin` 加入 `PATH`。上传时使用 GitHub CLI，先用 `gh auth status` 检查当前账号能否访问目标仓库，未登录时运行 `gh auth login`。

1. 在 [CHANGELOG.md](../CHANGELOG.md) 顶部添加新版本的日期和说明，沿用上一条记录的下载表格，将下载链接中的标签改为新版本。日期后可加 ` · 标题`，发布时会接在版本号后面。
2. 运行 `node scripts/version.cjs bump 1.2.0`，把示例版本换成目标版本。提交版本、日志和代码，确认所有新增文件都在提交里。
3. 运行 `bash scripts/package-local.sh`。脚本在临时目录解包当前 Git 提交，运行完整本地测试，构建并挂载两份 DMG，用 LLVM-MinGW 交叉编译三份 EXE，检查程序架构、版本和校验值。输出在 `dist/local/v版本号/`。
4. 在 Windows 实机或虚拟机运行这三份 EXE 的[原生自测](../Windows/native/README.md#原生自测)。用 `bash scripts/release.sh --verify` 离线检查本地包与当前提交的文件内容、SHA256SUMS 都一致。验证通过后推送到 `main`。
5. 运行 `bash scripts/release.sh`。脚本再次校验本地文件，读取更新日志，上传五个安装包和 `SHA256SUMS`，再将草稿发布为最新版。上传中断可以重跑这一步，已发布的版本不会被覆盖。

发布后核对标签、公开下载文件的 SHA-256 和客户端更新提示。`SOURCE_TREE` 仅用于本地校验，不上传到 Release。

README 中的动图和图片放在 `docs/media/`。演示视频单独上传到对应版本的 Release，文档链接使用固定版本号，方便回看历史演示。上传后核对文件名和下载内容。
