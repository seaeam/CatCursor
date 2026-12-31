# CatCursor Windows 开发说明

发布版使用 C++17、Win32、GDI+ 和 Windows 系统的 Chakra JSRT。下载与系统架构匹配的 EXE 即可运行，无需安装 Node.js、WebView2 或 .NET。安装和恢复系统指针的方法见[使用指南](../../docs/guide.md)。

## 构建

安装 Node.js 24、Visual Studio 的「使用 C++ 的桌面开发」组件和 Windows SDK。构建 ARM64 版还需要安装对应的 MSVC ARM64 工具。在仓库根目录打开 PowerShell，按目标架构选择一条命令。

```powershell
.\Windows\build.ps1 -Architecture x64
.\Windows\build.ps1 -Architecture x86
.\Windows\build.ps1 -Architecture arm64
```

脚本执行 `npm ci`，运行 `pack.cjs` 打包共享模型和音效，然后生成独立的 `dist/CatCursor-Windows-x64.exe`、`dist/CatCursor-Windows-x86.exe` 或 `dist/CatCursor-Windows-arm64.exe`。每次构建都会校验程序的版本和 PE 架构。只修改 C++ 时可用 `.\Windows\native\build.cmd quick x64` 复用生成的脚本、目录和音效。

使用 LLVM-MinGW 可以在 macOS 或 Linux 下运行 `bash Windows/native/cross.sh full x64`，最后一个参数也可换成 `x86` 或 `arm64`。正式发布时用 [Mac 本地打包脚本](../../docs/development.md#发布新版本) 一次生成三份 EXE，再把 `dist/local/v版本号/` 下的文件复制到 Windows 进行原生自测。

## 运行与排查

- `pack.cjs` 从 macOS 读取同一套模型、控制器、动作和动物名称。运行时只执行内嵌脚本，导入文件只按 JSON 预设解析。
- `kernels.js` 把每帧的轮廓、遮挡和光照计算交给 `kernels.h`，直接读写 JSRT 的类型化数组。桌面和设置预览共用这条路径。修改共享模型的距离场或采样规则时，同步更新 `field.h`、`contours.h` 或 `lighting.h` 中的对应算法。
- `desktop.h` 单独计算宠物和毛线球。在下一帧准备好之前，输入线程仍可更新点击标记。
- `animation.h` 和 macOS 的 `CursorPresence.swift` 保持相同的全屏计时。前台窗口覆盖指针所在显示器时才启用退场，普通桌面仍播放待机和睡眠动作。每只宠物的进退场姿势在共享的 `macOS/PetPresence.js` 中定义。
- `preview.h` 合并预览请求，优先绘制最新视线，缓存缩略图。设置窗口隐藏或最小化后停止刷新。
- 旧版 WPF 工程和预烘焙图集脚本不参与发布构建。

## 原生自测

在项目根目录运行以下命令。示例使用 x64，测试其他架构时请替换文件名。诊断程序使用测试窗口，无需替换系统指针或写入用户偏好。

```powershell
foreach ($mode in 'self-test','render-settings','benchmark','benchmark-desktop','benchmark-pets') {
  $p = Start-Process .\dist\CatCursor-Windows-x64.exe -ArgumentList "--$mode" -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "$mode failed" }
}
```

| 产物 | 检查内容 |
| --- | --- |
| `self-test.txt` | 36 种宠物的动作和预览边界，1×、2×、4× 采样下原生和脚本绘图指令的一致性，眨眼时的虹膜颜色、旧配置兼容性、预设往返、Win32 控件和桌面图层 |
| `windows-settings/` | 28 张中文和英文设置预览图，包含毛色、条纹、大小、四组新增宠物和「通用」里的软件更新控件 |
| `benchmark.txt` | 桌面交付与设置合成共用消息循环的压力测试，另测设置预览、切换、模型计算与绘制耗时 |
| `benchmark-desktop.txt` | 按应用的线程分工，分开驱动 120 Hz 桌面与 60 Hz 设置面板。首秒预热后统计桌面图层交付间隔、提交和设置合成耗时 |
| `benchmark-pets.txt` | 逐只测量跟随和拖动毛线球各 160 帧、16 个动作共 446 帧。按动作报告中位数、P95、最大耗时和超过 120 Hz、60 Hz 帧预算的次数 |
| `benchmark-stages.tsv` | 同一轮实测逐帧记录动作和绘图指令生成、读取共享缓冲区、原生绘制及总耗时，单位为毫秒。预热帧和 `all_clips` 汇总行不计入此表 |

在有图形桌面的 Windows 会话中，可在 PowerShell 执行 `$env:CAT_TEST_COLOR_PANEL = "1"` 后运行 `--self-test`。测试会自动打开、取消毛色与条纹对话框，检查预览是否持续更新以及取消时是否保留原配色。结束后用 `Remove-Item Env:CAT_TEST_COLOR_PANEL` 关闭这项测试。

性能测试使用离屏窗口，不包含显示器实际刷新延迟。请在同一台设备和相同缩放设置下比较不同构建。在项目根目录运行 `.\scripts\test-windows.ps1` 可以构建本机版本并把日志和截图保留在 `dist/` 下。提交钩子使用临时目录，结束时会清理这些产物。
