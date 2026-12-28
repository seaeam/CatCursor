# CatCursor Windows 开发说明

发布版使用 C++17、Win32、GDI+ 和 Windows 系统的 Chakra JSRT。单独运行 CatCursor.exe 即可，无需安装 Node.js、WebView2 或 .NET。安装和恢复系统指针的方法见[项目说明](../../README.md)。

## 构建

安装 Node.js 24、Visual Studio 2022 的「使用 C++ 的桌面开发」组件和 Windows SDK。在仓库根目录打开 PowerShell。

```powershell
.\Windows\build.ps1
```

脚本执行 `npm ci`，运行 `pack.cjs` 打包共享模型和音效，然后编译 `dist/native/CatCursor.exe`，生成 `dist/CatCursor-Windows-x64.zip`。只修改 C++ 时可用 `.\Windows\native\build.cmd quick` 复用生成的脚本、目录和音效。快速编译不会更新 ZIP。

使用 LLVM-MinGW 的开发者也可以在 macOS 或 Linux 下运行 `bash Windows/native/cross.sh`。GitHub Release 使用 Windows 原生 MSVC 构建。

## 运行与排查

- `pack.cjs` 从 macOS 读取同一套模型、控制器、动作和动物名称。运行时只执行内嵌脚本，导入文件只按 JSON 预设解析。
- `desktop.h` 单独计算宠物和毛线球。在下一帧准备好之前，输入线程仍可更新点击标记。
- `preview.h` 合并预览请求，优先绘制最新视线，缓存缩略图。设置窗口隐藏或最小化后停止刷新。
- 旧版 WPF 工程和预烘焙图集脚本不参与发布构建。

## 原生自测

在项目根目录运行以下命令。诊断程序使用测试窗口，无需替换系统指针或写入用户偏好。

```powershell
foreach ($mode in 'self-test','render-settings','benchmark') {
  $p = Start-Process .\dist\native\CatCursor.exe -ArgumentList "--$mode" -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "$mode failed" }
}
```

| 产物 | 检查内容 |
| --- | --- |
| `self-test.txt` | 12 种宠物、预设往返、实际 Win32 控件、拖动滑块时窗口位置、100% 和 200% 缩放下的桌面图层 |
| `windows-settings/` | 14 张中文和英文设置预览图 |
| `benchmark.txt` | 桌面与设置并发时的交付间隔、输入线程耗时、模型计算与绘制耗时的中位数和 P95 |

性能测试使用离屏窗口，不包含显示器实际刷新延迟。请在同一台设备和相同缩放设置下比较不同构建。CI 把测试日志和截图保存在 Windows-diagnostics 中，保留 7 天。
