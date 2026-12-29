import CryptoKit
import Foundation

@main
struct UpdatePackageTest {
  static func main() async throws {
    let fm = FileManager.default
    let temp = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try fm.createDirectory(at: temp, withIntermediateDirectories: false)
    defer { try? fm.removeItem(at: temp) }
    let app = temp.appendingPathComponent("猫猫光标.app")
    try fm.createDirectory(at: app, withIntermediateDirectories: false)
    let marker = app.appendingPathComponent("original")
    try Data("old".utf8).write(to: marker)
    let package: UpdatePackage
    let bytes: Data
    if CommandLine.arguments.contains("--live") {
      let next = try await UpdatePackage.latest(installed: "0.0.0")
      package = next!
      bytes = try await package.download()
    } else {
      let version = try String(contentsOfFile: "VERSION", encoding: .utf8).trimmingCharacters(
        in: .whitespacesAndNewlines)
      let name = UpdatePackage.filename
      bytes = try Data(contentsOf: URL(fileURLWithPath: "dist/" + name))
      let hash = SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined()
      let json = Data(
        """
        {"tag_name":"v\(version)","draft":false,"prerelease":false,"assets":[
        {"name":"\(name)","size":\(bytes.count),"state":"uploaded","digest":"sha256:\(hash)",
        "browser_download_url":"\(UpdatePackage.releases)/download/v\(version)/\(name)"}]}
        """.utf8)
      let current = try UpdatePackage.select(json, installed: version)
      precondition(current == nil)
      package = try UpdatePackage.select(json, installed: "0.0.0")!
    }
    try package.verify(bytes)
    var corrupt = bytes
    corrupt[0] ^= 1
    do {
      try package.verify(corrupt)
      fatalError("Corrupt image accepted")
    } catch {}
    let staged = try package.stage(bytes, for: app)
    defer { try? fm.removeItem(at: staged.deletingLastPathComponent()) }
    try UpdatePackage.swap(app, staged)
    precondition(
      fm.isExecutableFile(atPath: app.appendingPathComponent("Contents/MacOS/CatCursor").path))
    try UpdatePackage.swap(app, staged)
    precondition(fm.fileExists(atPath: marker.path))
    print("macOS update v\(package.version) verification, staging, replacement and rollback OK")
  }
}
