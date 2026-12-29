import Cocoa
import CryptoKit
import JavaScriptCore

// Accept only the repository's API response and HTTPS release asset redirects.
private final class ReleaseRedirects: NSObject, URLSessionTaskDelegate {
  func urlSession(
    _ session: URLSession, task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void
  ) {
    let allowed = ["release-assets.githubusercontent.com", "objects.githubusercontent.com"]
    let url = request.url
    completionHandler(
      task.originalRequest?.url?.host == "github.com" && url?.scheme == "https"
        && allowed.contains(url?.host ?? "") ? request : nil)
  }
}

struct UpdatePackage {
  static let current =
    Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
  static let releases = "https://github.com/seaeam/CatCursor/releases"
  #if arch(arm64)
    static let filename = "CatCursor-macOS-Apple-Silicon-arm64.dmg"
    static let cpu = NSBundleExecutableArchitectureARM64
  #else
    static let filename = "CatCursor-macOS-Intel-x86_64.dmg"
    static let cpu = NSBundleExecutableArchitectureX86_64
  #endif
  let version: String
  let size: Int
  let digest: String

  static func select(_ data: Data, installed: String = current) throws -> UpdatePackage? {
    guard let json = String(data: data, encoding: .utf8),
      let resource = Bundle.main.url(forResource: "updates", withExtension: "js"),
      let context = JSContext()
    else { throw URLError(.cannotParseResponse) }
    context.evaluateScript(try String(contentsOf: resource, encoding: .utf8))
    guard
      let value = context.objectForKeyedSubscript("selectUpdate")?
        .call(withArguments: [json, installed, filename]), value.isString,
      let result = value.toString()
    else { throw URLError(.cannotParseResponse) }
    if result == "current" { return nil }
    let fields = result.split(separator: " ")
    guard fields.count == 3, let size = Int(fields[1]) else { throw URLError(.cannotParseResponse) }
    return UpdatePackage(version: String(fields[0]), size: size, digest: String(fields[2]))
  }

  private static func fetch(_ address: String, limit: Int) async throws -> Data {
    let config = URLSessionConfiguration.ephemeral
    config.timeoutIntervalForRequest = 15
    config.timeoutIntervalForResource = 90
    config.httpShouldSetCookies = false
    let session = URLSession(configuration: config)
    defer { session.finishTasksAndInvalidate() }
    var request = URLRequest(url: URL(string: address)!)
    request.setValue("CatCursor", forHTTPHeaderField: "User-Agent")
    let (file, response) = try await session.download(for: request, delegate: ReleaseRedirects())
    defer { try? FileManager.default.removeItem(at: file) }
    guard (response as? HTTPURLResponse)?.statusCode == 200,
      let length = try file.resourceValues(forKeys: [.fileSizeKey]).fileSize, length <= limit
    else { throw URLError(.badServerResponse) }
    return try Data(contentsOf: file)
  }

  static func latest(installed: String = current) async throws -> UpdatePackage? {
    let data = try await fetch(
      "https://api.github.com/repos/seaeam/CatCursor/releases/latest", limit: 1024 * 1024)
    return try select(data, installed: installed)
  }

  func verify(_ data: Data) throws {
    guard data.count == size,
      SHA256.hash(data: data).map({ String(format: "%02x", $0) }).joined() == digest
    else { throw URLError(.cannotDecodeContentData) }
  }

  func download() async throws -> Data {
    let bytes = try await Self.fetch(
      "\(Self.releases)/download/v\(version)/\(Self.filename)", limit: size)
    try verify(bytes)
    return bytes
  }

  private func run(_ tool: String, _ arguments: [String]) throws {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: tool)
    process.arguments = arguments
    process.standardInput = FileHandle.nullDevice
    try process.run()
    process.waitUntilExit()
    guard process.terminationStatus == 0 else { throw CocoaError(.fileReadCorruptFile) }
  }

  // The mounted image is read-only. Copy to a private directory on the
  // destination volume so the final swap cannot leave a half-written app.
  func stage(_ image: Data, for destination: URL) throws -> URL {
    let fm = FileManager.default
    let work = try fm.url(
      for: .itemReplacementDirectory, in: .userDomainMask,
      appropriateFor: destination, create: true)
    let dmg = work.appendingPathComponent("update.dmg")
    let volume = work.appendingPathComponent("volume")
    let staged = work.appendingPathComponent("CatCursor.app")
    var mounted = false
    do {
      try image.write(to: dmg)
      try fm.createDirectory(at: volume, withIntermediateDirectories: false)
      try run(
        "/usr/bin/hdiutil",
        [
          "attach", "-quiet", "-readonly", "-nobrowse", "-noautoopen",
          "-mountpoint", volume.path, dmg.path,
        ])
      mounted = true
      let source = volume.appendingPathComponent("猫猫光标.app")
      guard try source.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink == false
      else { throw CocoaError(.fileReadCorruptFile) }
      try fm.copyItem(at: source, to: staged)
      try run("/usr/bin/hdiutil", ["detach", "-quiet", volume.path])
      mounted = false
      guard let app = Bundle(url: staged), app.bundleIdentifier == "io.github.catcursor.macos",
        app.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String == version,
        app.executableURL?.lastPathComponent == "CatCursor",
        app.executableArchitectures?.contains(NSNumber(value: Self.cpu)) == true
      else { throw CocoaError(.fileReadCorruptFile) }
      try run("/usr/bin/codesign", ["--verify", "--strict", staged.path])
      return staged
    } catch {
      if mounted { try? run("/usr/bin/hdiutil", ["detach", "-quiet", "-force", volume.path]) }
      try? fm.removeItem(at: work)
      throw error
    }
  }

  static func swap(_ installed: URL, _ staged: URL) throws {
    guard renamex_np(installed.path, staged.path, UInt32(RENAME_SWAP)) == 0
    else { throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO) }
  }
}
