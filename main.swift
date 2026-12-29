import Cocoa
import ServiceManagement

// A background menu bar app otherwise gets success even while the arrow stays visible.
func enableBackgroundCursor() -> Bool {
  let handle = dlopen(nil, 0)
  guard let get = dlsym(handle, "CGSMainConnectionID"),
    let set = dlsym(handle, "CGSSetConnectionProperty")
  else { return false }
  let id = unsafeBitCast(get, to: (@convention(c) () -> Int32).self)()
  let property = unsafeBitCast(
    set, to: (@convention(c) (Int32, Int32, CFString, CFTypeRef) -> Int32).self)
  return property(id, id, "SetsCursorInBackground" as CFString, kCFBooleanTrue) == 0
}

// Inspect only the sender of mouse input. A running remote application by
// itself is not evidence that a person is controlling this Mac.
struct RemoteInput {
  private var lastPID: pid_t = -1
  private var lastName = ""
  private var remoteSender = false
  private(set) var awaitingInput = true
  private var lastRemote = -Double.infinity
  private var uuOverlay = false
  private(set) var active = false

  static func isRemote(_ name: String) -> Bool {
    let source = name.lowercased()
    let names = [
      "uuremoteserver", "uuremoteservice", "uuremote", "sunlogin", "rustdesk",
      "todesk", "teamviewer", "anydesk", "screensharingd", "screensharingagent",
      "ardagent", "remoting_host", "parsecd", "splashtop", "srserver", "jumpdesktopconnect",
    ]
    return names.contains { source.hasPrefix($0) }
  }

  mutating func inspect(_ event: NSEvent) {
    guard let cg = event.cgEvent else { return }
    let pid = pid_t(truncatingIfNeeded: cg.getIntegerValueField(.eventSourceUnixProcessID))
    if lastPID != pid {
      lastPID = pid
      lastName = ""
      if pid > 0 {
        var buffer = [CChar](repeating: 0, count: 1024)
        let count = proc_name(pid, &buffer, UInt32(buffer.count))
        if count > 0 {
          lastName = String(cString: buffer)
        } else {
          lastName =
            NSRunningApplication(processIdentifier: pid)?.executableURL?.lastPathComponent ?? ""
        }
      }
      remoteSender = pid > 0 && Self.isRemote(lastName)
    }
    let hardware =
      !remoteSender && (active || awaitingInput)
      && (pid == 0 || lastName == "WindowServer"
        || CGEventSource.secondsSinceLastEventType(.hidSystemState, eventType: .mouseMoved) < 0.1)
      && (event.type == .mouseMoved || event.type == .leftMouseDragged)
      && (event.deltaX != 0 || event.deltaY != 0)
    input(remote: remoteSender, local: hardware, now: event.timestamp)
  }

  mutating func input(remote: Bool, local: Bool, now: TimeInterval) {
    if remote || local { awaitingInput = false }
    if remote {
      active = true
      lastRemote = now
    } else if local && now - lastRemote > 0.5 {
      active = false
    }
  }

  // UU's host overlay appears on connection, even before the first mouse event.
  // Only react to its rising edge so a physical mouse can take over again.
  mutating func checkUU() {
    guard
      let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], 0)
        as? [[String: Any]]
    else { return }
    let present = windows.contains { w in
      guard w[kCGWindowOwnerName as String] as? String == "UURemoteServer",
        let level = w[kCGWindowLayer as String] as? Int,
        level >= Int(CGWindowLevelForKey(.cursorWindow)),
        let bounds = w[kCGWindowBounds as String] as? [String: CGFloat],
        let width = bounds["Width"], let height = bounds["Height"]
      else { return false }
      return NSScreen.screens.contains {
        width >= $0.frame.width - 1 && height >= $0.frame.height - 1
      }
    }
    if present && !uuOverlay { active = true }
    uuOverlay = present
  }
}

func overlay(_ rect: NSRect, level: Int) -> NSPanel {
  let panel = NSPanel(
    contentRect: rect, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered,
    defer: false)
  panel.backgroundColor = .clear
  panel.isOpaque = false
  panel.hasShadow = false
  panel.hidesOnDeactivate = false
  panel.canHide = false
  panel.ignoresMouseEvents = true
  panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
  panel.level = .init(rawValue: Int(CGWindowLevelForKey(.cursorWindow)) + level)
  panel.animationBehavior = .none
  return panel
}

final class CursorDot: NSView {
  static let diameter: CGFloat = 16
  static let rim: CGFloat = 3
  static let ink = NSColor(srgbRed: 5 / 255, green: 5 / 255, blue: 5 / 255, alpha: 1)

  var paw = false
  var tint = ink
  override var isFlipped: Bool { true }
  override func draw(_ dirtyRect: NSRect) {
    guard let g = NSGraphicsContext.current?.cgContext else { return }
    g.clear(dirtyRect)
    if paw {
      Marker.drawPaw(g, in: bounds, color: tint.cgColor, outlined: true)
      return
    }
    g.setFillColor(NSColor.white.cgColor)
    g.fillEllipse(in: bounds)
    g.setFillColor(tint.cgColor)
    g.fillEllipse(in: bounds.insetBy(dx: Self.rim, dy: Self.rim))
  }
}

enum Pointer: String, CaseIterable {
  case paw = "爪印"
  case dot = "小黑点"
  case system = "系统指针"
  case both = "系统指针和黑点"
}

// Quartz counts hides. Balance our one outstanding hide on every renewal
// and never issue a show for a cursor hidden by another application.
struct CursorVisibility {
  var hide: () -> Bool = { CGDisplayHideCursor(0) == .success }
  var show: () -> Void = { CGDisplayShowCursor(0) }
  var hidden = false

  mutating func update(replace: Bool, refresh: Bool = false) {
    if !replace {
      if hidden { show() }
      hidden = false
    } else if !hidden {
      hidden = hide()
    } else if refresh && hide() {
      // Acquire first so a normal activation never flashes the system arrow.
      show()
    }
  }
}

final class App: NSObject, NSApplicationDelegate {
  private lazy var benchmark = SettingsBenchmark(app: self)
  let testSuite =
    (CommandLine.arguments.contains("--self-test")
      || CommandLine.arguments.contains("--benchmark-pointer")
      || CommandLine.arguments.contains("--benchmark-settings"))
    ? "CatCursor.Tests." + UUID().uuidString : nil
  lazy var defaults: UserDefaults = testSuite.flatMap { UserDefaults(suiteName: $0) } ?? .standard
  let status = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
  // The paw and its shadow pass over the dot while the hotspot stays centered.
  let dot = overlay(
    NSRect(x: 0, y: 0, width: CursorDot.diameter, height: CursorDot.diameter), level: -3)
  let panel = overlay(NSRect(x: 0, y: 0, width: 300, height: 300), level: -2)
  let ball = overlay(NSRect(x: 0, y: 0, width: 300, height: 300), level: -1)
  let body = Drawing(frame: NSRect(x: 0, y: 0, width: 300, height: 300))
  let wool = Drawing(frame: NSRect(x: 0, y: 0, width: 300, height: 300))
  // Keep all desktop JavaScript on one serial queue. The main thread owns
  // windows, input and completion state and never waits on a display tick.
  private let motion = Motion()
  private let poseQueue = DispatchQueue(label: "CatCursor.motion", qos: .userInteractive)
  private(set) var generation = 0
  private var missedTick = false
  private(set) var pendingPoses = 0

  func clipInfo(_ name: String) throws -> (frames: Int, duration: Double, loop: Bool) {
    try poseQueue.sync { try motion.clipInfo(name) }
  }

  func resetMotion() {
    generation += 1
    missedTick = false
    poseQueue.async { [motion] in motion.reset() }
  }
  let volume = OutputVolume()
  let sounds = PetSounds()
  var remote = RemoteInput()
  lazy var supported = enableBackgroundCursor()
  let visible = dlsym(dlopen(nil, 0), "CGCursorIsVisible").map {
    unsafeBitCast($0, to: (@convention(c) () -> boolean_t).self)
  }
  private var cursor = CursorVisibility()
  var hidden: Bool { cursor.hidden }
  var paused = false, sleeping = false, turning = false
  var dragging = false, blocked = false
  private var interactingWithSettings = false
  var pressOrigin: NSPoint?
  // The controller has one top-left origin for the entire desktop, even
  // when another screen has a negative origin or a different refresh rate.
  private(set) var desktopFrame: NSRect?
  static func bounds(of screens: [NSRect]) -> NSRect {
    screens.reduce(.null) { $0.union($1) }
  }
  var monitors = [Any]()
  var clock: CADisplayLink?
  private(set) var clockScreen: NSScreen?
  var sleepTimer: Timer?, sessionTimer: Timer?
  var settings: NSWindow?
  lazy var preferences = SettingsModel(self)
  lazy var updates = AppUpdater(self)
  let shortcut = Shortcut()
  var textInput = false
  var lastFrame = 0.0, statsStart = 0.0, worst = 0.0
  var frames = 0
  var lastPosition: NSPoint?
  var selfTestPoint: NSPoint?
  var selfTestLeft = false
  var busyCursor = BusyCursor()
  var carryingYarn = false
  var dragYarn: Bool { defaults.bool(forKey: "dragYarn") }
  var pixelRatio: CGFloat = 1
  var activeUntil = 0.0
  func mouseActivity() {
    activeUntil = now + 0.5
    wake()
  }
  var pet: Pet {
    let key = defaults.string(forKey: "coat")
    return Pet.all.first { $0.key == key } ?? Pet.all[0]
  }
  var pointer: Pointer { Pointer(rawValue: defaults.string(forKey: "pointer") ?? "") ?? .dot }
  var lowPower: Bool { defaults.bool(forKey: "lowPower") || args.contains("--low-power") }
  var keepPointer: Bool {
    pointer == .both || pointer == .system || textInput || remote.active || remote.awaitingInput
      || blocked
  }
  var soundEnabled: Bool { defaults.bool(forKey: "sounds") && !testing }
  let args = CommandLine.arguments
  var testing: Bool {
    args.contains("--self-test") || args.contains("--benchmark-drag") || pointerBenchmark
      || args.contains("--benchmark") || args.contains("--benchmark-settings")
  }
  var now: Double { ProcessInfo.processInfo.systemUptime }

  func applicationDidFinishLaunching(_ note: Notification) {
    // Older builds stored picker labels and the medium scale directly.
    switch defaults.string(forKey: "pointer") {
    case "激光红点": defaults.set(Pointer.dot.rawValue, forKey: "pointer")
    case "系统指针和红点": defaults.set(Pointer.both.rawValue, forKey: "pointer")
    default: break
    }
    if defaults.double(forKey: "scale") == 0.78 { defaults.set(Pet.mediumScale, forKey: "scale") }
    defaults.register(defaults: [
      "coat": "black", "scale": Pet.mediumScale, "sounds": true, "opacity": 1.0,
      "showIcon": true, "soundVolume": 0.6, "shading": true, "checkUpdates": true,
      "reactClicks": true, "reactScroll": true, "reactVolume": true,
      "showInCaptures": false, "showEverywhere": true,
      "pointer": defaults.bool(forKey: "keepPointer")
        ? Pointer.both.rawValue : Pointer.dot.rawValue,
    ])
    // Compile the hot geometry paths before the first display tick, including
    // pressure on the paws and yarn. Discard these synthetic samples entirely.
    let initialCoat = pet.key, initialScale = defaults.double(forKey: "scale")
    poseQueue.async { [motion] in motion.prepare(coat: initialCoat, scale: initialScale) }
    let menuIcon =
      (Bundle.main.url(forResource: "MenuBarIcon", withExtension: "png").flatMap(
        NSImage.init(contentsOf:))
      ?? NSImage(named: "AppIcon"))?.copy() as? NSImage
    menuIcon?.size = NSSize(width: 21, height: 21)
    menuIcon?.accessibilityDescription = "猫猫光标"
    status.button?.image = menuIcon
    dot.contentView = CursorDot(frame: dot.contentView!.bounds)
    panel.contentView = body
    ball.contentView = wool
    remote.checkUU()
    for window in [panel, dot] {
      NotificationCenter.default.addObserver(
        self, selector: #selector(visibilityChanged),
        name: NSWindow.didChangeOcclusionStateNotification, object: window)
    }
    // A separate guard runs even when the display link is asleep or suppressed.
    sessionTimer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
      self?.guardSession()
    }
    let mask: NSEvent.EventTypeMask = [
      .mouseMoved, .leftMouseDown, .leftMouseDragged, .leftMouseUp,
      .rightMouseDown, .otherMouseDown, .scrollWheel, .rightMouseDragged, .otherMouseDragged,
    ]
    if let global = NSEvent.addGlobalMonitorForEvents(
      matching: mask, handler: { [weak self] e in self?.event(e) })
    {
      monitors.append(global)
    }
    if let local = NSEvent.addLocalMonitorForEvents(
      matching: mask,
      handler: { [weak self] e in
        self?.event(e)
        return e
      })
    {
      monitors.append(local)
    }
    shortcut.toggle = { [weak self] in self?.toggle() }
    volume.silence = { [weak self] in self?.sounds.stop() }
    volume.changed = { [weak self] up in
      guard let self, !self.paused, !self.dragging, !self.testing,
        self.defaults.bool(forKey: "reactVolume")
      else { return }
      self.wake()
      self.drawFrame(up ? "up" : "down")
    }
    volume.start()
    for name in [NSWorkspace.didActivateApplicationNotification,
                 NSWorkspace.activeSpaceDidChangeNotification] {
      NSWorkspace.shared.notificationCenter.addObserver(
        self, selector: #selector(workspaceChanged), name: name, object: nil)
    }
    paused = args.contains("--updated") && args.contains("--paused")
    apply()
    updates.schedule()
    if (!status.isVisible || args.contains("--settings")) && !testing && !openedAtLogin
      && !args.contains("--updated") {
      openSettings()
    }
    if args.contains("--benchmark-settings") { benchmark.run() }
    if args.contains("--self-test") {
      Timer.scheduledTimer(withTimeInterval: 0.4, repeats: false) { _ in self.selfTest() }
    }
  }

  var openedAtLogin: Bool {
    let event = NSAppleEventManager.shared().currentAppleEvent
    return event?.paramDescriptor(forKeyword: keyAEPropData)?.enumCodeValue
      == keyAELaunchedAsLogInItem
  }

  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool
  {
    openSettings()
    return true
  }

  func applicationDidChangeScreenParameters(_ notification: Notification) {
    if desktopFrame != Self.bounds(of: NSScreen.screens.map(\.frame)) {
      desktopFrame = nil
    }
    clockScreen = nil
    if !paused {
      wake()
      drawFrame()
    }
  }

  func applicationWillTerminate(_ note: Notification) {
    paused = true
    NotificationCenter.default.removeObserver(self)
    NSWorkspace.shared.notificationCenter.removeObserver(self)
    sessionTimer?.invalidate()
    clock?.invalidate()
    volume.stop()
    monitors.forEach(NSEvent.removeMonitor)
    restore()
  }

  var nextUU = 0.0
  func guardSession() {
    guard !paused else { return }
    if now >= nextUU {
      nextUU = now + 2
      let before = remote.active
      if !NSRunningApplication.runningApplications(withBundleIdentifier: "com.netease.uuremote")
        .isEmpty
      {
        remote.checkUU()
      }
      if before != remote.active { menu() }
    }
    visibilityChanged()
    if sleeping && !testing && NSEvent.mouseLocation != lastPosition { mouseActivity() }
  }

  @objc func workspaceChanged() {
    guard !paused, !testing else { return }
    mouseActivity()
    // Dock app activation and Space changes can reset the cursor even
    // when the visibility API still reports our previous hide.
    syncCursor(refresh: true)
  }

  @objc func visibilityChanged() { syncCursor() }

  // Check the actual replacement. The pet can be temporarily occluded by
  // the Dock while the dot is still on screen. During yarn drags use the pet.
  private func syncCursor(refresh: Bool = false) {
    guard !paused else {
      releaseCursor()
      return
    }
    let replacement = carryingYarn ? panel : dot
    blocked =
      !panel.isVisible || !replacement.isVisible || !replacement.occlusionState.contains(.visible)
    if keepPointer || testing {
      releaseCursor()
      return
    }
    guard supported else { return }
    if hidden && visible?() == 1 { releaseCursor() }
    cursor.update(replace: true, refresh: refresh)
  }
  func releaseCursor() {
    cursor.update(replace: false)
  }

  // Track the screen under the hotspot even if Mission Control takes the
  // animal window off the display. Rebind when crossing monitors.
  private func followDisplay(_ display: NSScreen) {
    guard clockScreen != display else { return }
    clock?.invalidate()
    clockScreen = display
    clock = display.displayLink(target: self, selector: #selector(refresh(_:)))
    configureRate()
    clock?.add(to: .main, forMode: .common)
  }

  func configureRate() {
    let cap: Float = lowPower || sleeping ? 60 : 120
    clock?.preferredFrameRateRange = CAFrameRateRange(
      minimum: min(cap, 60), maximum: cap, preferred: cap)
    clock?.isPaused = paused
    statsStart = 0
    frames = 0
    worst = 0
  }
  func sleep() {
    guard !sleeping, !paused else { return }
    sleeping = true
    configureRate()
    let timer = Timer(timeInterval: 0.1, repeats: true) { [weak self] _ in self?.drawFrame() }
    sleepTimer = timer
    RunLoop.main.add(timer, forMode: .common)
  }
  func wake() {
    guard sleeping else { return }
    sleepTimer?.invalidate()
    sleepTimer = nil
    sleeping = false
    configureRate()
  }

  func apply() {
    if !testing { shortcut.register(defaults.integer(forKey: "hotkey")) }
    sounds.gain = defaults.float(forKey: "soundVolume")
    let coat = pet.key, shading = defaults.bool(forKey: "shading"), color = customColor
    generation += 1
    poseQueue.async { [motion] in motion.configure(coat: coat, shading: shading, color: color) }
    let paw = pointer == .paw
    let side: CGFloat = paw ? 32 : CursorDot.diameter
    dot.setContentSize(NSSize(width: side, height: side))
    if let marker = dot.contentView as? CursorDot {
      marker.paw = paw
      marker.tint = NSColor(hex: customColor.isEmpty ? pet.ink : customColor)
      marker.needsDisplay = true
    }
    dot.level = .init(rawValue: panel.level.rawValue + (defaults.bool(forKey: "inFront") ? 1 : -1))
    // Keep all three desktop layers together. Capture tools control the system pointer.
    let sharing: NSWindow.SharingType = defaults.bool(forKey: "showInCaptures") ? .readOnly : .none
    for overlay in [panel, ball, dot] { overlay.sharingType = sharing }
    status.isVisible = defaults.bool(forKey: "showIcon")
    panel.alphaValue = min(1, max(0.1, defaults.double(forKey: "opacity")))
    if !soundEnabled { sounds.stop() }
    configureRate()
    if !paused {
      wake()
      drawFrame()
    }
    menu()
  }

  @objc func toggle() {
    paused.toggle()
    if paused {
      restore()
    } else {
      remote.checkUU()
      apply()
    }
    menu()
  }

  func restore() {
    releaseCursor()
    wake()
    clock?.isPaused = true
    sounds.stop()
    turning = false
    busyCursor = BusyCursor()
    carryingYarn = false
    desktopFrame = nil
    dragging = false
    pressOrigin = nil
    panel.orderOut(nil)
    dot.orderOut(nil)
    ball.orderOut(nil)
    resetMotion()
  }

  @objc func quit() { NSApp.terminate(nil) }

  func event(_ e: NSEvent) {
    if e.type == .leftMouseDown {
      interactingWithSettings = settings != nil && e.window === settings
    } else if e.type == .leftMouseUp {
      interactingWithSettings = false
    }
    guard !paused, !testing else { return }
    // Position the hotspot before processing queued gesture samples.
    if !carryingYarn && dot.isVisible { moveDot(NSEvent.mouseLocation) }
    let before = remote.active
    remote.inspect(e)
    if before != remote.active { menu() }
    if keepPointer { releaseCursor() }
    mouseActivity()
    // Match each queued event's position with its timestamp. The current OS
    // hotspot may already be several samples ahead by the time we get here.
    if e.type != .scrollWheel, let screen = desktopFrame {
      let sample =
        e.cgEvent?.unflippedLocation
        ?? e.window?.convertPoint(toScreen: e.locationInWindow) ?? e.locationInWindow
      if screen.contains(sample) {
        let time = e.timestamp
        poseQueue.async { [motion] in
          motion.move(x: sample.x - screen.minX, y: screen.maxY - sample.y, time: time)
        }
      }
    }
    switch e.type {
    case .scrollWheel:
      guard defaults.bool(forKey: "reactScroll"), !dragging, !e.modifierFlags.contains(.control)
      else { return }
      let unit: CGFloat = e.hasPreciseScrollingDeltas ? 1 : 16
      // The rig integrates wheel deltas once per frame, including momentum events.
      let dx = -e.scrollingDeltaX * unit, dy = -e.scrollingDeltaY * unit, time = e.timestamp
      poseQueue.async { [motion] in motion.scroll(dx: dx, dy: dy, time: time) }
    case .leftMouseDown:
      drawFrame(
        defaults.bool(forKey: "reactClicks")
          ? (e.modifierFlags.contains(.control) ? "right" : "left") : "")
    case .rightMouseDown: if defaults.bool(forKey: "reactClicks") { drawFrame("right") }
    case .otherMouseDown:
      if e.buttonNumber == 2 && defaults.bool(forKey: "reactClicks") { drawFrame("both") }
    case .leftMouseUp:
      drawFrame()
      // The Dock can also reopen the already-active application.
      let atScreenEdge = clockScreen?.visibleFrame.contains(NSEvent.mouseLocation) == false
      DispatchQueue.main.async { [weak self] in self?.syncCursor(refresh: atScreenEdge) }
    default: break
    }
  }

  private let pointerBenchmark = CommandLine.arguments.contains("--benchmark-pointer")
  private var markerIntervals = [Double]()
  private var lastMarkerTime = 0.0

  @objc func refresh(_ link: CADisplayLink) {
    guard !paused else { return }
    // System UI can consume global mouse events. Sample just the position
    // while asleep, leaving the expensive idle animation on its 10 Hz timer.
    let simulateDrag = args.contains("--benchmark-drag") || args.contains("--benchmark-settings")
    let point = simulateDrag || pointerBenchmark
      ? NSPoint(x: 650 + 220 * sin(link.timestamp * 3), y: 480 + 100 * cos(link.timestamp * 2))
      : selfTestPoint ?? NSEvent.mouseLocation
    if sleeping {
      guard point != lastPosition else { return }
      mouseActivity()
    }
    // Coalesce display ticks, never clicks, drops or wheel samples. Even
    // when a pose is expensive the hotspot follows the latest position.
    if pendingPoses > 0 {
      if !carryingYarn && dot.isVisible { moveDot(point) }
      missedTick = true
      return
    }
    missedTick = false
    if lowPower && now - lastFrame < 1.0 / 60 - 0.002 { return }
    drawFrame(testPoint: point, testLeft: simulateDrag ? true : pointerBenchmark ? false : nil)
  }

  func moveDot(_ p: NSPoint) {
    // The white center of the paw pad is 8/50 of the icon below its midpoint.
    let anchor = (dot.contentView as? CursorDot)?.paw == true ? 0.34 : 0.5
    let origin = NSPoint(x: p.x - dot.frame.width / 2, y: p.y - dot.frame.height * anchor)
    guard dot.frame.origin != origin else { return }
    dot.setFrameOrigin(origin)
    if pointerBenchmark {
      let t = now
      if lastMarkerTime > 0 { markerIntervals.append((t - lastMarkerTime) * 1000) }
      lastMarkerTime = t
    }
  }
  func show(_ commands: [Double], in view: Drawing, on window: NSPanel, screen: NSRect) {
    guard commands.count > 5 else {
      if window.isVisible { window.orderOut(nil) }
      return
    }
    let point = NSPoint(x: screen.minX + commands[1] - 150, y: screen.maxY - commands[2] - 110)
    if point != window.frame.origin { window.setFrameOrigin(point) }
    view.commands = commands
    view.needsDisplay = true
    if !window.isVisible { window.orderFrontRegardless() }
  }

  func drawFrame(
    _ action: String = "",
    testPoint: NSPoint? = nil, testLeft: Bool? = nil
  ) {
    guard !paused else { return }
    let p = testPoint ?? selfTestPoint ?? NSEvent.mouseLocation
    if !carryingYarn && dot.isVisible { moveDot(p) }
    let display = clockScreen?.frame.contains(p) == true ? clockScreen :
      NSScreen.screens.first(where: { $0.frame.contains(p) }) ?? clockScreen ?? NSScreen.main
    guard let display else { return }
    followDisplay(display)
    let frame = desktopFrame ?? Self.bounds(of: NSScreen.screens.map(\.frame))
    guard !frame.isNull else { return }
    let t = now
    let dt = desktopFrame == nil ? 1.0 / 60 : min(0.15, max(0.0001, t - lastFrame))
    lastFrame = t
    if p != lastPosition { mouseActivity() }
    lastPosition = p
    pixelRatio = display.backingScaleFactor
    if desktopFrame == nil {
      desktopFrame = frame
      resetMotion()
      sounds.stop()
      turning = false
    }
    let wasDragging = dragging
    let left = selfTestPoint == nil
      ? !interactingWithSettings && NSEvent.pressedMouseButtons & 1 != 0 : selfTestLeft
    if testLeft ?? left {
      if let start = pressOrigin {
        if hypot(p.x - start.x, p.y - start.y) >= 3 { dragging = true }
      } else {
        pressOrigin = p
      }
    } else {
      dragging = false
      pressOrigin = nil
    }
    if !wasDragging && dragging { carryingYarn = dragYarn || args.contains("--benchmark-drag") }
    if !dragging { carryingYarn = false }
    // Restore the I-beam while over text unless the marker is explicitly requested.
    let loading =
      !args.contains("--self-test")
      && busyCursor.read(at: t, checkText: !defaults.bool(forKey: "showEverywhere"))
    textInput = !defaults.bool(forKey: "showEverywhere") && busyCursor.overText
    if carryingYarn || pointer == .system || textInput {
      if dot.isVisible { dot.orderOut(nil) }
    } else if !dot.isVisible {
      moveDot(p)
      dot.orderFrontRegardless()
    }
    let command = dragging ? (carryingYarn ? "drag" : "hold") : (wasDragging ? "drop" : action)
    let animal = pet
    syncCursor()
    let scale = defaults.double(forKey: "scale"), ratio = pixelRatio, token = generation
    pendingPoses += 1
    poseQueue.async { [motion, weak self] in
      let result = Result {
        try motion.next([
          t * 1000, dt, p.x - frame.minX, frame.maxY - p.y, frame.width, frame.height,
          animal.key, scale, command, 0, 0, ratio, loading,
        ])
      }
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        self.pendingPoses -= 1
        guard !self.paused, token == self.generation else { return }
        self.present(result, animal: animal, command: command, frame: frame, sampled: t)
        if self.missedTick, self.pendingPoses == 0, let link = self.clock, !link.isPaused {
          self.refresh(link)
        }
      }
    }
  }

  private func present(
    _ result: Result<([Double], [Double]), Error>, animal: Pet, command: String,
    frame: NSRect, sampled t: Double
  ) {
    do {
      let (a, b) = try result.get()
      show(a, in: body, on: panel, screen: frame)
      show(b, in: wool, on: ball, screen: frame)
      visibilityChanged()
      if turning != (a[4] == 1) {
        turning = a[4] == 1
        if turning && soundEnabled && volume.audible {
          sounds.turn(animal)
        } else {
          sounds.endTurn()
        }
      }
      if soundEnabled && volume.audible && ["up", "down", "preview:meow"].contains(command) {
        sounds.call(animal, up: command != "down")
      }
      if a[3] == 1 && t >= activeUntil { sleep() } else { wake() }
      stats(now)
    } catch {
      paused = true
      restore()
      menu()
      status.button?.toolTip = error.localizedDescription
      if testing {
        print(error.localizedDescription)
        exit(1)
      }
    }
  }

  func stats(_ t: Double) {
    if statsStart == 0 {
      statsStart = t
      previousTick = t
      return
    }
    frames += 1
    worst = max(worst, t - previousTick)
    previousTick = t
    if t - statsStart >= 3 {
      let report = String(
        format: language("%.1f FPS · 最长帧间隔 %.1f ms", "%.1f FPS · Longest frame %.1f ms"),
        Double(frames) / (t - statsStart), worst * 1000)
      status.button?.toolTip = report
      if args.contains("--benchmark-drag") || args.contains("--benchmark") || pointerBenchmark {
        if pointerBenchmark, !markerIntervals.isEmpty {
          let ordered = markerIntervals.sorted()
          print(String(format: "Marker updates %d, P95 %.1f ms, max %.1f ms", ordered.count,
                       ordered[ordered.count * 95 / 100], ordered.last!))
        }
        print(report)
        quit()
      }
      statsStart = t
      frames = 0
      worst = 0
    }
  }
  var previousTick = 0.0
}
let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.run()
