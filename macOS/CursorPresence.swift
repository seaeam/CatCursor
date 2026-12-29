import AppKit

// The body follows the same timeline on both platforms (Windows/native/animation.h).
// Input restores the exact click marker synchronously, even while the body is waking.
struct CursorPresence {
  private(set) var progress = 0.0
  private var deadline = 0.0, start = 0.0, from = 0.0
  private var wasFullScreen = false, exiting = false
  var hidden: Bool { exiting && progress == 1 }

  private func smooth(_ fraction: Double) -> Double {
    let t = min(1, max(0, fraction))
    return t * t * (3 - 2 * t)
  }

  var marker: Double { exiting ? 1 - smooth((progress - 0.42) / 0.58) : 1 }

  mutating func activity(at time: Double) {
    deadline = time + 2
    guard exiting else { return }
    from = progress
    start = time
    exiting = false
  }

  mutating func step(at time: Double, fullScreen: Bool, active: Bool, reduced: Bool) {
    if !fullScreen || !wasFullScreen || active { activity(at: time) }
    wasFullScreen = fullScreen
    if fullScreen && !exiting && time >= deadline {
      from = progress
      start = deadline
      exiting = true
    }
    let duration = reduced ? 0.14 : exiting ? 0.42 : 0.36
    progress = from + ((exiting ? 1 : 0) - from) * smooth((time - start) / duration)
  }
}

struct DesktopScene: Equatable {
  // All overlays share one external level. Only their order *within* it
  // changes when the user toggles marker priority.
  static let overlayLevel = Int(CGWindowLevelForKey(.cursorWindow)) - 1
  var fullScreen = false
  var nativeOnly = false
  var needsRaise = false

  static func screen(at point: NSPoint) -> NSScreen? {
    // AppKit's mouse coordinates include the upper edge of a display.
    let screens = NSScreen.screens
    return screens.first { NSMouseInRect(point, $0.frame, false) }
      ?? screens.first { $0.frame.contains(point) }
  }

  static func needsNativePointer(_ id: String?) -> Bool {
    switch id {
    case "com.apple.SecurityAgent", "com.apple.LocalAuthentication.UIAgent",
         "com.apple.tcc.AuthorizationPromptService", "com.apple.loginwindow":
      return true
    default: return false
    }
  }

  static func fillsDisplay(_ window: CGRect, _ display: CGRect) -> Bool {
    abs(window.minX - display.minX) < 1 && abs(window.minY - display.minY) < 1
      && abs(window.maxX - display.maxX) < 1 && abs(window.maxY - display.maxY) < 1
  }

  // A normal zoomed window fits the work area. For native full screen the
  // system may reserve a camera housing strip on this particular display.
  static func isFullScreen(
    _ window: CGRect, display: CGRect, workArea: CGRect, native: Bool, safeTop: CGFloat
  ) -> Bool {
    if fillsDisplay(window, display) { return native || !fillsDisplay(window, workArea) }
    guard native, safeTop > 0 else { return false }
    var safe = display
    safe.origin.y += safeTop
    safe.size.height -= safeTop
    return fillsDisplay(window, safe)
  }

  // Window geometry is in global Quartz points. Never read titles, capture
  // pixels or request Accessibility access to decide which cursor to show.
  static func read(at point: NSPoint, on screen: NSScreen, layers: [NSPanel]) -> Self {
    let front = NSWorkspace.shared.frontmostApplication
    if needsNativePointer(front?.bundleIdentifier) { return Self(nativeOnly: true) }
    guard let top = NSScreen.screens.first?.frame.maxY,
      let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], 0)
        as? [[String: Any]]
    else { return Self() }
    func global(_ rect: CGRect) -> CGRect {
      CGRect(x: rect.minX, y: top - rect.maxY, width: rect.width, height: rect.height)
    }
    return classify(
      windows, at: CGPoint(x: point.x, y: top - point.y), display: global(screen.frame),
      workArea: global(screen.visibleFrame), safeTop: screen.safeAreaInsets.top,
      native: NSApp.currentSystemPresentationOptions.contains(.fullScreen),
      frontPID: front?.processIdentifier, layers: layers.filter(\.isVisible))
  }

  // WindowServer orders these front to back. Until the last visible cursor
  // layer, a peer overlay may be above the body, marker or yarn independently.
  static func classify(
    _ windows: [[String: Any]], at hotspot: CGPoint, display: CGRect, workArea: CGRect,
    safeTop: CGFloat, native: Bool, frontPID: pid_t?, layers: [NSPanel]
  ) -> Self {
    let pid = ProcessInfo.processInfo.processIdentifier
    var pending = Set(layers.map(\.windowNumber))
    var result = Self()
    for w in windows {
      guard let owner = w[kCGWindowOwnerPID as String] as? pid_t,
        let layer = w[kCGWindowLayer as String] as? Int,
        (w[kCGWindowAlpha as String] as? CGFloat ?? 1) > 0
      else { continue }
      if owner == pid && layer != 0 {
        if let number = w[kCGWindowNumber as String] as? Int { pending.remove(number) }
        continue
      }
      let name = w[kCGWindowOwnerName as String] as? String
      if name == "SecurityAgent" || name == "coreautha" || name == "AuthorizationPromptService" {
        return Self(nativeOnly: true)
      }
      guard layer == 0 || layer >= overlayLevel,
        let b = w[kCGWindowBounds as String] as? [String: CGFloat],
        let x = b["X"], let y = b["Y"], let width = b["Width"], let height = b["Height"]
      else { continue }
      let rect = CGRect(x: x, y: y, width: width, height: height)
      if layer == overlayLevel {
        if !pending.isEmpty && rect.intersects(display) { result.needsRaise = true }
        continue
      }
      guard rect.contains(hotspot) else { continue }
      if layer > 0 {
        // WindowServer's own cursor is never an obstruction.
        if name != "Window Server" && name != "WindowServer" { return Self(nativeOnly: true) }
        continue
      }
      guard owner == frontPID, owner != pid else { return result }
      result.fullScreen = isFullScreen(
        rect, display: display, workArea: workArea, native: native, safeTop: safeTop)
      return result
    }
    return result
  }
}
