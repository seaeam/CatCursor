# CatCursor 双端开发约定

默认同步处理 macOS 和 Windows 的功能、修复、界面文案与测试。macOS 入口在 `main.swift` 和 `macOS/`，Windows 发布版在 `Windows/native/`。

交付前分别验证两端的行为，说明各自的测试结果。若只能交叉编译或通过 Wine 测试，注明仍需在 Windows 上验证的部分。
