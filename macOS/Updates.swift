import Cocoa

final class AppUpdater {
  enum State {
    case idle, checking, current, available, downloading, installing, checkFailed, installFailed
    var busy: Bool { self == .checking || self == .downloading || self == .installing }
    var canInstall: Bool { self == .available || self == .installFailed }
    var failed: Bool { self == .checkFailed || self == .installFailed }
  }

  unowned let app: App
  init(_ app: App) { self.app = app }
  private var defaults: UserDefaults { app.defaults }
  private var timer: Timer?
  private var package: UpdatePackage?
  private(set) var state = State.idle {
    didSet { app.menu() }
  }
  var version: String { package?.version ?? "" }
  var detail: String {
    let l = app.language
    let current = "v" + UpdatePackage.current
    switch state {
    case .current: return l("\(current) · 已是最新", "\(current) · Up to date")
    case .available, .downloading, .installing: return "\(current) → v\(version)"
    case .checkFailed: return l("检查失败", "Check failed")
    case .installFailed: return l("更新失败", "Update failed")
    default: return current
    }
  }
  var button: String {
    let l = app.language
    switch state {
    case .checking: return l("检查中…", "Checking…")
    case .available: return l("立即更新", "Update now")
    case .downloading: return l("下载中…", "Downloading…")
    case .installing: return l("安装中…", "Installing…")
    case .installFailed, .checkFailed: return l("重试", "Retry")
    default: return l("检查更新", "Check now")
    }
  }

  func schedule() {
    timer?.invalidate()
    guard !app.testing, defaults.bool(forKey: "checkUpdates") else { return }
    let delay =
      state.canInstall || state.busy
      ? 86400 : defaults.double(forKey: "nextUpdateCheck") - Date().timeIntervalSince1970
    timer = Timer.scheduledTimer(withTimeInterval: min(86400, max(10, delay)), repeats: false) {
      [weak self] _ in self?.perform(automatic: true)
    }
  }

  func received(_ next: UpdatePackage?) {
    package = next
    state = next == nil ? .current : .available
  }

  func perform(automatic: Bool = false) {
    guard !app.testing, !state.busy else { return }
    if !automatic, state.canInstall, let package {
      install(package, automatic: false)
      return
    }
    state = .checking
    Task { @MainActor in
      do {
        let next = try await UpdatePackage.latest()
        guard !automatic || defaults.bool(forKey: "checkUpdates") else {
          state = .idle
          return
        }
        received(next)
        // A pending offer lives in memory. Recheck it after a relaunch.
        defaults.set(
          next == nil ? Date().timeIntervalSince1970 + 86400 : 0, forKey: "nextUpdateCheck")
        if let next, automatic && defaults.bool(forKey: "installUpdates") {
          install(next, automatic: true)
        }
      } catch {
        state = .checkFailed
        defaults.set(Date().timeIntervalSince1970 + 3600, forKey: "nextUpdateCheck")
      }
      schedule()
    }
  }

  private func install(_ package: UpdatePackage, automatic: Bool) {
    state = .downloading
    Task { @MainActor in
      let destination = Bundle.main.bundleURL
      do {
        let bytes = try await package.download()
        state = .installing
        let staged = try await Task.detached(priority: .utility) {
          try package.stage(bytes, for: destination)
        }.value
        let work = staged.deletingLastPathComponent()
        var cleanup = true
        defer { if cleanup { try? FileManager.default.removeItem(at: work) } }
        guard !automatic || defaults.bool(forKey: "installUpdates") else {
          state = .available
          return
        }
        let config = NSWorkspace.OpenConfiguration()
        config.createsNewApplicationInstance = true
        config.activates = false
        config.arguments = ["--updated"] + (app.paused ? ["--paused"] : [])
        try UpdatePackage.swap(destination, staged)
        app.shortcut.register(-1)
        do {
          _ = try await NSWorkspace.shared.openApplication(at: destination, configuration: config)
        } catch {
          app.shortcut.register(defaults.integer(forKey: "hotkey"))
          // Do not delete the original if the filesystem also refuses rollback.
          cleanup = false
          try UpdatePackage.swap(destination, staged)
          cleanup = true
          throw error
        }
        try? FileManager.default.removeItem(at: work)
        cleanup = false
        app.quit()
      } catch {
        state = .installFailed
      }
    }
  }
}

extension App {
  @objc func showUpdates() {
    openSettings()
    if preferences.drawer != .settings { preferences.open(.settings) }
    preferences.tab = .general
    preferences.showUpdateRow += 1
    updates.perform()
  }
}
