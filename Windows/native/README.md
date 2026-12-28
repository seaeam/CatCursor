# CatCursor Windows 版开发说明

Windows 版用 C++17 和 Win32 编写。运行时只需要 `CatCursor.exe` 这一个文件，无需安装 Node.js、WebView2 或 .NET。安装和恢复系统指针的方法见[项目说明](../../README.md)。

Node.js 只在构建时用到。`bake.cjs` 用 macOS 版的动画模型，提前算好各个朝向的动画帧和步态数据。程序运行时再按需调用 Windows 图像处理组件（WIC）解码。

## 编译和打包

安装 Visual Studio 2022 时，选中「使用 C++ 的桌面开发」和 Windows SDK。装好 Node.js 和 npm 后，在仓库根目录打开 PowerShell。

```powershell
.\Windows\build.ps1
```

脚本会自动运行 `npm ci`，生成动画资源，编译程序并打包。

| 文件 | 用途 |
| --- | --- |
| `dist/native/frames.bin` | 编译时嵌入应用的动画帧 |
| `dist/native/clips.h` | 动作时长、步态参数和切换帧索引 |
| `dist/native/CatCursor.exe` | 可直接运行的应用 |
| `dist/CatCursor-Windows-x64.zip` | 发布包，含程序、说明文档、插图和许可证 |

第一次编译完成后，如果只改了 C++ 代码，可以跳过生成动画的步骤。

```powershell
.\Windows\native\build.cmd quick
```

快速编译会复用 `frames.bin` 和 `clips.h`，不会更新压缩包。改过动画模型、毛线球脚本或 `bake.cjs`，或者需要重新打包时，运行 `.\Windows\build.ps1`。

## 步态测试

测试用到上一步生成的 `clips.h`。在 Visual Studio 开发者 PowerShell 中切到仓库根目录，编译并运行测试，检查步频、落脚帧和走路与奔跑之间的切换。

```powershell
cl /std:c++17 /EHsc /Idist\native /Fodist\native\gait.obj /Fedist\native\gait.exe Tests\gait.cpp
.\dist\native\gait.exe
```

## 性能测试

先退出猫猫光标，在仓库根目录运行测试。

```powershell
Start-Process .\dist\native\CatCursor.exe -ArgumentList '--benchmark' -Wait
Get-Content .\benchmark.txt
```

测试持续约 10 秒，模拟移动、拖动和翻滚，期间保留系统指针。`benchmark.txt` 会记录运行时间、帧数、平均帧率和最短调度间隔。屏幕上的实际帧率还取决于系统负载和显示器刷新率。
