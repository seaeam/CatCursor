# CatCursor 双端开发约定

默认同步处理 macOS 和 Windows 的功能、修复、界面文案与测试。macOS 入口在 `main.swift` 和 `macOS/`，Windows 发布版在 `Windows/native/`。

交付前分别验证两端的行为，说明各自的测试结果。若只能交叉编译或通过 Wine 测试，注明仍需在 Windows 上验证的部分。

发布版统一在本地打包。提交版本改动后，在 Mac 上运行 `bash scripts/package-local.sh`，验证两份 DMG 和三份 EXE。推送通过测试的提交后，用 `bash scripts/release.sh` 上传这些文件和 SHA256SUMS。不要用 GitHub Actions 或其他云端机器打包。
