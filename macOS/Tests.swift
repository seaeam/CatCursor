import Cocoa
import ServiceManagement
import SwiftUI

// Match Windows/native/diagnostics.h. Time the controller, VM bridge and
// native drawing in series at desktop size, without window composition.
func benchmarkPets() throws {
  let motion = Motion()
  let dt = 1.0 / 120
  let clock = ProcessInfo.processInfo
  let bounds = CGRect(x: 0, y: 0, width: 300, height: 300)
  func layer() -> CGContext {
    let g = CGContext(
      data: nil, width: 600, height: 600, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpace(name: CGColorSpace.sRGB)!,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    g.translateBy(x: 0, y: 600)
    g.scaleBy(x: 2, y: -2)
    return g
  }
  let body = layer(), ball = layer()
  func paint(_ data: [Double], in g: CGContext) {
    g.clear(bounds)
    Drawing.render(data, in: g)
    g.flush()
  }
  print("pet\tmode\tsamples\tp50_ms\tp95_ms\tmax_ms\tover_120hz\tover_60hz")
  for pet in Pet.all {
    motion.configure(coat: pet.key, shading: true, color: "")
    func report(_ mode: String, _ times: [Double]) {
      let ms = times.sorted()
      let values = [ms[ms.count / 2], ms[ms.count * 95 / 100], ms.last!]
      let stats = values.map { String(format: "%.3f", $0) }.joined(separator: "\t")
      print(pet.key, mode, ms.count, stats, ms.filter { $0 > 1000.0 / 120 }.count,
            ms.filter { $0 > 1000.0 / 60 }.count, separator: "\t")
    }
    func frame(_ ms: Double, _ x: Double, _ y: Double, _ command: String) throws -> Double {
      try autoreleasepool {
        let start = clock.systemUptime
        motion.move(x: x, y: y, time: ms / 1000)
        let (a, b) = try motion.next([
          ms, dt, x, y, 1600, 900, pet.key, Pet.mediumScale, command, 0, 0, 2, false,
        ])
        guard a.count > 5, (b.count > 5) == (command == "drag") else {
          throw CocoaError(.fileReadCorruptFile)
        }
        paint(a, in: body)
        if b.count > 5 { paint(b, in: ball) }
        return (clock.systemUptime - start) * 1000
      }
    }
    // Each pass starts cold, then follows the same turns, walks and runs.
    for command in ["", "drag"] {
      motion.reset()
      var times = [Double]()
      for i in 0..<220 {
        let t = Double(i) * dt
        let elapsed = try frame(1000 * t, 800 + 135 * sin(t * 4), 450 + 36 * cos(t * 2), command)
        if i >= 60 { times.append(elapsed) }
      }
      report(command.isEmpty ? "follow" : "drag_yarn", times)
    }
    var all = [Double]()
    for (key, _) in motionClips {
      motion.reset()
      let clip = try motion.clipInfo(key)
      let duration = 1000 * clip.duration
      let step = duration / Double(clip.loop ? clip.frames : clip.frames - 1)
      // Start the menu action outside the timer and sample its source frames.
      _ = try frame(0, 900, 450, "preview:" + key)
      var times = [Double]()
      for i in 0..<clip.frames {
        times.append(try frame(min(step * Double(i), duration - 0.000001), 900, 450, ""))
      }
      report(key, times)
      all.append(contentsOf: times)
    }
    report("all_clips", all)
    fflush(stdout)
  }
}

extension App {
  private func testCursorPresence() {
    var state = CursorPresence()
    func tick(_ time: Double, full: Bool = true, active: Bool = false) {
      state.step(at: time, fullScreen: full, active: active, reduced: false)
    }
    tick(0, full: false)
    tick(900, full: false)
    guard state.progress == 0, state.marker == 1 else { exit(1) }
    tick(901)
    tick(902.999)
    guard state.progress == 0 else { exit(1) }
    tick(903.21)
    guard abs(state.progress - 0.5) < 0.001 else { exit(1) }
    let midway = state.progress
    state.activity(at: 903.21)
    guard state.progress == midway, state.marker == 1 else { exit(1) }
    tick(903.25)
    guard state.progress < midway, state.progress > 0 else { exit(1) }
    tick(905, active: true)
    tick(911, active: true)
    guard state.progress == 0 else { exit(1) }
    tick(913.5)
    guard state.hidden, state.marker == 0 else { exit(1) }
    tick(914, full: false)
    guard !state.hidden, state.marker == 1 else { exit(1) }
    tick(914.4, full: false)
    guard state.progress == 0 else { exit(1) }
    tick(916)
    state.activity(at: 917.99)
    tick(919.97)
    guard state.progress == 0 else { exit(1) }
    state.step(at: 920.06, fullScreen: true, active: false, reduced: true)
    guard abs(state.progress - 0.5) < 0.001 else { exit(1) }
    state.step(at: 920.14, fullScreen: true, active: false, reduced: true)
    guard state.hidden else { exit(1) }
    let display = CGRect(x: -1920, y: 0, width: 1920, height: 1080)
    let normal = CGRect(x: -1920, y: 26, width: 1920, height: 1000)
    guard DesktopScene.fillsDisplay(display, display),
      !DesktopScene.fillsDisplay(normal, display),
      !DesktopScene.fillsDisplay(display.offsetBy(dx: 1920, dy: 0), display),
      !DesktopScene.isFullScreen(normal, display: display, workArea: normal, native: false, safeTop: 0),
      !DesktopScene.isFullScreen(display, display: display, workArea: display, native: false, safeTop: 0),
      DesktopScene.isFullScreen(display, display: display, workArea: normal, native: false, safeTop: 0),
      DesktopScene.isFullScreen(CGRect(x: -1920, y: 32, width: 1920, height: 1048),
                                display: display, workArea: normal, native: true, safeTop: 32),
      DesktopScene.needsNativePointer("com.apple.SecurityAgent"),
      DesktopScene.needsNativePointer("com.apple.LocalAuthentication.UIAgent"),
      !DesktopScene.needsNativePointer("com.apple.Safari")
    else { exit(1) }
    print("Fullscreen-only idle, interruption, immediate marker and secure fallback OK")
  }

  private func testScreenWindows() {
    let display = CGRect(x: -1920, y: -100, width: 1920, height: 1080)
    let work = display.insetBy(dx: 0, dy: 32)
    let point = CGPoint(x: -121, y: 350)
    typealias Window = [String: Any]
    func window(_ rect: CGRect, name: String = "Player", level: Int = 0,
                owner: pid_t = 123_456) -> Window {
      [kCGWindowBounds as String: rect.dictionaryRepresentation,
       kCGWindowOwnerName as String: name, kCGWindowOwnerPID as String: owner,
       kCGWindowLayer as String: level, kCGWindowAlpha as String: CGFloat(1)]
    }
    func scene(_ windows: [Window]) -> DesktopScene {
      DesktopScene.classify(windows, at: point, display: display, workArea: work, safeTop: 0,
                            native: false, frontPID: 123_456, layers: [dot, panel])
    }
    let movie = window(display)
    let other = window(display.offsetBy(dx: display.width, dy: 0))
    let dialog = window(CGRect(x: -150, y: 310, width: 80, height: 100), owner: 234_567)
    let cover = window(CGRect(x: -122, y: 349, width: 3, height: 3), level: dot.level.rawValue)
    let bodyOnly = window(CGRect(x: -210, y: 310, width: 75, height: 75), level: panel.level.rawValue)
    let protected = window(display, level: panel.level.rawValue + 1)
    let secure = window(work, name: "SecurityAgent", level: 500)
    var marker = window(display, level: dot.level.rawValue, owner: ProcessInfo.processInfo.processIdentifier)
    marker[kCGWindowNumber as String] = dot.windowNumber
    var body = marker
    body[kCGWindowNumber as String] = panel.windowNumber
    guard scene([]) == DesktopScene(), !scene([other]).fullScreen,
      !scene([window(work)]).fullScreen, !scene([dialog, movie]).fullScreen,
      scene([other, movie]).fullScreen, scene([cover, marker, body, movie]).needsRaise,
      scene([marker, bodyOnly, body, movie]).needsRaise,
      scene([body, cover, marker, movie]).needsRaise,
      !scene([marker, body, cover, movie]).needsRaise,
      !scene([body, marker, cover, movie]).needsRaise,
      scene([protected, marker, movie]).nativeOnly, scene([marker, secure, movie]).nativeOnly
    else {
      print("Screen-specific presentation, hotspot coverage or protected prompt mismatch")
      exit(1)
    }
    print("Window geometry and independent coverage of marker and pet OK")
  }

  // Verify actual WindowServer order, not just the setting or our requested order.
  private func checkLayerOrder(markerFirst: Bool, peer: NSWindow? = nil, peerFirst: Bool = false) {
    // A preference change queues a new pose and restarts the display link.
    // Settle it before sampling the windows, just as for the drag tests.
    clock?.isPaused = true
    waitForPose()
    let first = markerFirst ? dot : panel, second = markerFirst ? panel : dot
    var expected = [first.windowNumber, second.windowNumber]
    if let peer { expected.insert(peer.windowNumber, at: peerFirst ? 0 : expected.count) }
    // An asynchronous pose completion can finish before WindowServer has
    // presented its transparent surface. Allow that display transaction to land.
    let deadline = now + 0.35
    var numbers = [Int]()
    repeat {
      dot.displayIfNeeded()
      panel.displayIfNeeded()
      CATransaction.flush()
      let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], 0)
        as? [[String: Any]] ?? []
      numbers = windows.compactMap { $0[kCGWindowNumber as String] as? Int }.filter(expected.contains)
      if numbers == expected { break }
      RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.01))
    } while now < deadline
    guard first.level == second.level, first.level == ball.level,
      first.level.rawValue == DesktopScene.overlayLevel, numbers == expected
    else {
      print("Unexpected pet cursor order", numbers, "expected", expected,
            "pet", panel.isVisible, panel.frame, panel.alphaValue,
            "marker", dot.isVisible, dot.frame, dot.alphaValue)
      exit(1)
    }
  }

  private func testOverlayPresence() {
    guard let frame = clockScreen?.frame else { exit(1) }
    selfTestPoint = NSPoint(x: floor(frame.midX), y: floor(frame.midY))
    func render(_ time: Double) {
      drawFrame(testTime: time)
      clock?.isPaused = true
      waitForPose()
    }
    let base = now
    render(base)
    checkLayerOrder(markerFirst: false)
    // A harmless nonactivating panel at the same level as our cursor lets the
    // test verify both sides of a group raise using actual WindowServer order.
    let peer = overlay(NSRect(x: frame.midX - 30, y: frame.midY, width: 8, height: 8))
    peer.backgroundColor = NSColor.black.withAlphaComponent(0.01)
    for priority in [true, false] {
      defaults.set(priority, forKey: "inFront")
      apply()
      clock?.isPaused = true
      waitForPose()
      checkLayerOrder(markerFirst: priority)
      peer.orderFrontRegardless()
      peer.displayIfNeeded()
      checkLayerOrder(markerFirst: priority, peer: peer, peerFirst: true)
      changeScene(to: DesktopScene(needsRaise: true))
      checkLayerOrder(markerFirst: priority, peer: peer)
      peer.orderOut(nil)
    }
    print("Both marker preferences restore the entire cursor above an overlapping panel OK")
    defaults.removeObject(forKey: "inFront")
    render(base + 600)
    guard panel.isVisible, dot.isVisible, dot.alphaValue == 1 else { exit(1) }
    preferences.set("opacity", 0.6)
    render(base + 600.1)
    guard abs(panel.alphaValue - 0.6) < 0.001, dot.alphaValue == 1 else {
      print("Drawing a new frame lost the user's opacity", panel.alphaValue)
      exit(1)
    }
    changeScene(to: DesktopScene(fullScreen: true))
    render(base + 601)
    render(base + 603.21)
    guard abs(panel.alphaValue - 0.3) < 0.001,
      dot.alphaValue < 1, dot.alphaValue > 0.8 else { exit(1) }
    preferences.set("opacity", 0.8)
    guard abs(panel.alphaValue - 0.4) < 0.001 else { exit(1) }
    render(base + 603.5)
    guard sleeping, presence.hidden, !panel.isVisible, !ball.isVisible,
      !dot.isVisible, !blocked, pendingPoses == 0 else { exit(1) }
    selfTestPoint!.x += 5
    mouseActivity()
    guard dot.isVisible, dot.frame.midX == selfTestPoint!.x,
      dot.alphaValue == 1, !presence.hidden, !sleeping else { exit(1) }
    changeScene(to: DesktopScene())
    render(now + 0.5)
    guard abs(panel.alphaValue - 0.8) < 0.001, panel.isVisible else { exit(1) }
    preferences.set("opacity", 1.0)
    checkLayerOrder(markerFirst: false)
    drawFrame()
    changeScene(to: DesktopScene(nativeOnly: true))
    clock?.isPaused = true
    waitForPose()
    guard !panel.isVisible, !dot.isVisible, !hidden, keepPointer else { exit(1) }
    changeScene(to: DesktopScene())
    clock?.isPaused = true
    waitForPose()
    guard panel.isVisible, dot.isVisible else { exit(1) }
    selfTestPoint = nil
    print("Native overlays: ordinary desktop, exit, first input and protected window recovery OK")
  }

  private func testBusyCursor() {
    var detector = BusyCursor()
    let regular: [NSCursor] = [
      .arrow, .iBeam, .dragCopy, .dragLink, .pointingHand, .crosshair, .operationNotAllowed,
    ]
    guard !regular.contains(where: { BusyCursor.isBusy($0.image) }) else { exit(1) }
    let progress = NSImage(size: NSSize(width: 28, height: 40), flipped: false) { _ in
      NSCursor.arrow.image.draw(in: NSRect(x: 0, y: 0, width: 28, height: 40))
      NSColor(srgbRed: 0, green: 0.7, blue: 1, alpha: 1).setFill()
      NSBezierPath(ovalIn: NSRect(x: 5, y: 5, width: 17, height: 17)).fill()
      return true
    }
    guard BusyCursor.isBusy(progress) else {
      print("Progress cursor not detected")
      exit(1)
    }
    let wheel = NSImage(size: NSSize(width: 24, height: 24), flipped: false) { _ in
      for i in 0..<12 {
        let slice = NSBezierPath()
        slice.move(to: NSPoint(x: 12, y: 12))
        slice.appendArc(
          withCenter: NSPoint(x: 12, y: 12), radius: 11,
          startAngle: CGFloat(i * 30), endAngle: CGFloat((i + 1) * 30))
        NSColor(hue: CGFloat(i) / 12, saturation: 1, brightness: 1, alpha: 1).setFill()
        slice.fill()
      }
      return true
    }
    let cursor = NSCursor(image: wheel, hotSpot: NSPoint(x: 12, y: 12))
    guard !detector.read(at: 0, cursor: { .arrow }),
      detector.read(at: 0.1, cursor: { cursor }),
      detector.read(at: 0.11, cursor: { .arrow }),
      !detector.read(at: 0.2, cursor: { .arrow }),
      detector.read(at: 0.3, cursor: { cursor }),
      !detector.read(at: 0.4, cursor: { nil })
    else {
      print("Busy cursor transition failed")
      exit(1)
    }
    let subitems = status.menu?.items.flatMap { $0.submenu?.items ?? [] } ?? []
    let animals = subitems.flatMap { $0.submenu?.items ?? [] }
    guard animals.count == Pet.all.count, animals.filter({ $0.state == .on }).count == 1,
      Set(animals.map(\.tag)) == Set(Pet.all.indices),
      animals.allSatisfy({ $0.title == Pet.all[$0.tag].name(language) })
    else {
      print("Incomplete pet menu")
      exit(1)
    }
    let actions = subitems.filter { $0.action == #selector(previewClip(_:)) }
    guard actions.count == motionClips.count - 1,
      !actions.contains(where: { ($0.representedObject as? String) == "loading" })
    else {
      print("Unexpected preview menu")
      exit(1)
    }
    print("Automatic busy cursor detection and preview menu OK")
  }

  private func renderFrame(_ a: [Double], _ b: [Double], name: String, scale: Int = 1) throws {
    let bitmap = NSBitmapImageRep(
      bitmapDataPlanes: nil, pixelsWide: 300 * scale, pixelsHigh: 300 * scale,
      bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
      colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    let g = NSGraphicsContext(bitmapImageRep: bitmap)!.cgContext
    g.translateBy(x: 0, y: 300 * CGFloat(scale))
    g.scaleBy(x: CGFloat(scale), y: -CGFloat(scale))
    Drawing.render(a, in: g)
    if b.count > 5 {
      g.translateBy(x: b[1] - a[1], y: b[2] - a[2])
      Drawing.render(b, in: g)
    }
    g.flush()
    if let bytes = bitmap.bitmapData {
      let pixels = UnsafeBufferPointer(start: bytes, count: bitmap.bytesPerPlane)
      guard pixels.contains(where: { $0 != 0 }) else {
        print("Blank frame", name)
        exit(1)
      }
    }
    if let folder = ProcessInfo.processInfo.environment["CAT_TEST_IMAGES"] {
      try bitmap.representation(using: .png, properties: [:])!.write(
        to: URL(fileURLWithPath: folder).appendingPathComponent(name + ".png"))
    }
  }

  private func testClips(_ motion: Motion) throws {
    var total = 0
    for (key, _) in motionClips {
      motion.reset()
      let clip = try motion.clipInfo(key)
      let dt = clip.duration / Double(clip.loop ? clip.frames : clip.frames - 1)
      for i in 0..<clip.frames {
        try autoreleasepool {
          // Include the last pose of a one-shot just before automatic exit.
          let ms = min(1000 * dt * Double(i), clip.duration * 1000 - 0.000001)
          let (a, b) = try motion.next([
            ms, dt, 700, 400, 1200, 800, "black", Pet.mediumScale,
            i == 0 ? "preview:" + key : "", 0, 0, 2, false,
          ])
          let name = String(format: "preview-%@-%02d", key, i)
          guard a.count > 5, a.allSatisfy(\.isFinite), b.count == 5 else {
            print("Invalid frame", name)
            exit(1)
          }
          try renderFrame(a, b, name: name, scale: 2)
        }
      }
      total += clip.frames
    }
    print(motionClips.count, "motion clips,", total, "rendered frames OK")
  }

  private func testCursorDot() throws {
    guard let view = dot.contentView as? CursorDot,
      view.bounds.size == NSSize(width: 16, height: 16),
      !defaults.bool(forKey: "inFront")
    else {
      print("Default marker must preserve the original internal stacking preference")
      exit(1)
    }
    checkLayerOrder(markerFirst: false)
    for scale in [1, 2] {
      let side = 16 * scale
      let bitmap = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side,
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
        colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
      let context = NSGraphicsContext(bitmapImageRep: bitmap)!
      context.cgContext.scaleBy(x: CGFloat(scale), y: CGFloat(scale))
      NSGraphicsContext.saveGraphicsState()
      NSGraphicsContext.current = context
      view.draw(view.bounds)
      NSGraphicsContext.restoreGraphicsState()
      let mid = side / 2
      guard bitmap.colorAt(x: 0, y: 0)?.alphaComponent == 0 else { exit(1) }
      for i in 0..<side {
        let ink = (3 * scale..<13 * scale).contains(i)
        for (x, y) in [(i, mid), (mid, i)] {
          let c = bitmap.colorAt(x: x, y: y)!.usingColorSpace(.sRGB)!
          let rgb = [c.redComponent, c.greenComponent, c.blueComponent]
          guard c.alphaComponent > 0.94, rgb.allSatisfy({ abs($0 * 255 - (ink ? 5 : 255)) < 12 })
          else {
            print("Unexpected cursor pixel", scale, x, y, c)
            exit(1)
          }
        }
      }
      if let folder = ProcessInfo.processInfo.environment["CAT_TEST_IMAGES"] {
        try bitmap.representation(using: .png, properties: [:])!.write(
          to: URL(fileURLWithPath: folder).appendingPathComponent("Cursor@\(scale)x.png"))
      }
    }
    print("Cursor dot 1x/2x OK")
  }

  private func testSettingsChanges() throws {
    let model = preferences
    defer {
      if let suite = testSuite { defaults.removePersistentDomain(forName: suite) }
      model.drawer = nil
      model.playing = nil
      model.fileError = false
      apply()
    }
    model.play("sleep")
    guard let rest = model.playing else { exit(1) }
    model.wakePreview(at: rest.start.addingTimeInterval(0.05))
    guard model.playing?.name == "sleep" else { exit(1) }
    model.wakePreview(at: rest.start.addingTimeInterval(0.65))
    guard model.playing?.name == "wake", model.playing?.fromSleep == true else { exit(1) }
    model.playing = nil
    print("Rest preview wakes without returning to sit OK")
    model.open(.settings)
    let capture = model.toggle("showInCaptures")
    let layers = [panel, dot, ball]
    guard !capture.wrappedValue, layers.allSatisfy({ $0.sharingType == .none }) else {
      print("Pet, marker and yarn must be excluded from screenshots by default")
      exit(1)
    }
    for show in [true, false] {
      capture.wrappedValue = show
      let expected: NSWindow.SharingType = show ? .readOnly : .none
      guard let suite = testSuite,
        UserDefaults(suiteName: suite)?.object(forKey: "showInCaptures") as? Bool == show,
        layers.allSatisfy({ $0.sharingType == expected })
      else {
        print("Screenshot preference did not persist or reach every overlay", show)
        exit(1)
      }
    }
    print("Screenshot default, persistence and all three overlay windows OK")
    model.tab = .general
    for language in ["en", "zh"] {
      model.set("language", language)
      guard model.l.chinese == (language == "zh"), model.tab == .general,
        model.drawer == .settings, status.menu?.items.first?.title == model.l("设置…", "Settings…")
      else {
        print("Language switch lost the current tab")
        exit(1)
      }
    }
    guard defaults.bool(forKey: "checkUpdates"), !defaults.bool(forKey: "installUpdates"),
      status.menu?.items.contains(where: { $0.action == #selector(showUpdates) }) == true
    else { exit(1) }
    model.set("installUpdates", true)
    model.set("checkUpdates", false)
    guard !defaults.bool(forKey: "installUpdates") else { exit(1) }
    model.set("installUpdates", true)
    guard defaults.bool(forKey: "checkUpdates") else { exit(1) }
    model.set("installUpdates", false)
    updates.perform()
    guard !updates.state.busy else { exit(1) }
    print("Update menu, preferences and offline test mode OK")
    model.set("pointer", Pointer.paw.rawValue)
    model.set("inFront", false)
    checkLayerOrder(markerFirst: false)
    model.set("inFront", true)
    checkLayerOrder(markerFirst: true)
    let point = NSPoint(x: 420, y: 280)
    moveDot(point)
    guard dot.frame.width == 32,
      dot.frame.midX == point.x, abs(dot.frame.minY + 0.34 * dot.frame.height - point.y) <= 1
    else {
      print("Paw hotspot or level mismatch", dot.frame)
      exit(1)
    }
    model.set("pointer", Pointer.system.rawValue)
    guard keepPointer, !dot.isVisible else {
      print("System pointer unavailable")
      exit(1)
    }
    model.set("soundVolume", 0.35)
    guard sounds.gain == 0.35 else { exit(1) }
    let url = FileManager.default.temporaryDirectory.appendingPathComponent(
      UUID().uuidString + ".catcursor")
    defer { try? FileManager.default.removeItem(at: url) }
    var preset = SettingsModel.Preset(
      coat: "panda", color: "#FF6122", shading: true,
      scale: 1.16, opacity: 0.75)
    try JSONEncoder().encode(preset).write(to: url)
    model.load(url)
    guard !model.fileError, model.family == .wild, pet.key == "panda", customColor == preset.color,
      panel.alphaValue == 0.75, defaults.double(forKey: "scale") == 1.16
    else { exit(1) }
    preset.coat = "black"
    preset.stripes = "#59301D"
    preset.scale = 0.78
    try JSONEncoder().encode(preset).write(to: url)
    model.load(url)
    guard !model.fileError, model.style(pet) == "#FF6122|#59301D",
      defaults.double(forKey: "scale") == 0.78 else { exit(1) }
    preset.stripes = "invalid"
    guard !preset.valid else { exit(1) }
    preset.stripes = nil
    preset.coat = "unknown"
    try JSONEncoder().encode(preset).write(to: url)
    model.load(url)
    guard model.fileError, pet.key == "black" else { exit(1) }
    for (index, animal) in Pet.all.enumerated() {
      model.fileError = false
      preset.coat = animal.key
      preset.color = String(format: "#%06X", index + 1)
      try JSONEncoder().encode(preset).write(to: url)
      model.load(url)
      guard !model.fileError, model.family == animal.family, pet.key == animal.key,
        customColor == preset.color
      else {
        print("Could not load preset", animal.key)
        exit(1)
      }
    }
    for (index, animal) in Pet.all.enumerated() {
      guard defaults.string(forKey: "color." + animal.key) == String(format: "#%06X", index + 1)
      else { exit(1) }
    }
    print("Language, pointer modes, paw hotspot, volume and preset round trip OK")
  }

  private func exportModels(to folder: String) {
    let rig = Motion()
    func sheet(
      _ name: String, columns: Int, rows: Int, cell: CGSize,
      draw: (CGContext, Int, Int) -> Void
    ) {
      let width = columns * Int(cell.width)
      let height = rows * Int(cell.height)
      let bitmap = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: height,
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
        colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
      let g = NSGraphicsContext(bitmapImageRep: bitmap)!.cgContext
      g.setFillColor(NSColor(hex: "#EAEAEA").cgColor)
      g.fill(CGRect(x: 0, y: 0, width: width, height: height))
      for row in 0..<rows {
        for col in 0..<columns {
          g.saveGState()
          g.translateBy(
            x: CGFloat(col) * cell.width, y: CGFloat(height) - CGFloat(row) * cell.height)
          g.scaleBy(x: 1, y: -1)
          g.clip(to: CGRect(origin: .zero, size: cell))
          draw(g, row, col)
          g.restoreGState()
        }
      }
      try! bitmap.representation(using: .png, properties: [:])!.write(
        to: URL(fileURLWithPath: folder).appendingPathComponent(name + ".png"))
    }
    let clips = [
      ("sit", 0.75), ("walk", 0.125), ("pawLeft", 0.23), ("spinFall", 0.66), ("sleep", 0.09),
    ]
    for start in stride(from: 0, to: Pet.all.count, by: 4) {
      let index = start / 4
      let group = Array(Pet.all.dropFirst(start).prefix(4))
      sheet(
        "models-\(index)", columns: clips.count, rows: group.count,
        cell: CGSize(width: 300, height: 244)
      ) { g, row, col in
        let paths = try! rig.sample(
          coat: group[row].key, clip: clips[col].0, phase: clips[col].1,
          facing: 0, shading: true, color: "", detail: 4)
        guard paths.allSatisfy(\.isFinite) else { exit(1) }
        g.translateBy(x: 146, y: 178)
        g.scaleBy(x: 1.78, y: 1.78)
        Drawing.render(paths, in: g)
      }
    }
    let moments = [
      0.12, 0.125, 0.37, 0.75, 0.32, 0.61, 0.09, 0.58, 0.23, 0.23, 0.36, 0.66, 0.51, 0.46, 0.43,
      0.85,
    ]
    for pet in Pet.all {
      sheet("poses-" + pet.key, columns: 4, rows: 4, cell: CGSize(width: 360, height: 300)) {
        g, row, col in
        let index = row * 4 + col
        let (clip, _) = motionClips[index]
        let paths = try! rig.sample(
          coat: pet.key, clip: clip, phase: moments[index],
          facing: clip == "sit" ? 1 : 0, shading: true, color: "", detail: 4)
        g.translateBy(x: 180, y: clip == "meow" ? 265 : 225)
        let scale: CGFloat = ["meow", "purr360"].contains(clip) ? 1.65 : 2.05
        g.scaleBy(x: scale, y: scale)
        Drawing.render(paths, in: g)
      }
    }
    let targets = [(-320.0, 0.0), (0, 270), (0, -270), (320, 0)]
    sheet("gaze", columns: 4, rows: 3, cell: CGSize(width: 400, height: 380)) { g, row, col in
      var look = PetGaze()
      let (dx, dy) = targets[col]
      for _ in 0..<60 { look.follow(dx: dx, dy: dy, elapsed: 1.0 / 60) }
      let paths = try! rig.sample(
        coat: ["black", "orange", "panda"][row], clip: "sit", phase: 0.75,
        facing: 0, shading: true, color: "", detail: 4, gaze: look.sample)
      g.translateBy(x: 164, y: 335)
      g.scaleBy(x: 3.15, y: 3.15)
      Drawing.render(paths, in: g)
    }
    let breeds = ["black", "orange", "dog", "pug", "dachshund", "golden", "hamster", "rabbit"]
    sheet("bones", columns: 4, rows: 2, cell: CGSize(width: 400, height: 370)) { g, row, col in
      g.translateBy(x: 199, y: 316)
      g.scaleBy(x: 3.01, y: 3.01)
      let paths = try! rig.sample(
        coat: breeds[4 * row + col], clip: "walk", phase: 2.0 / 16, facing: 0,
        shading: false, color: "", detail: 4, debug: true)
      Drawing.render(paths, in: g)
    }
    sheet("expressions", columns: 6, rows: Pet.all.count, cell: CGSize(width: 188, height: 152)) {
      g, row, col in
      let heading = [-0.5, 0.5, 0, 0.5, 1, -0.5][col] * Double.pi
      let paths = try! rig.sample(
        coat: Pet.all[row].key, clip: col < 2 ? "run" : "spinFall",
        phase: col < 2 ? 0.25 : 0.68, facing: 0, shading: true, color: "", detail: 3, yaw: heading)
      g.translateBy(x: 94, y: 110)
      g.scaleBy(x: 1.16, y: 1.16)
      Drawing.render(paths, in: g)
    }
    for lit in [true, false] {
      sheet(
        lit ? "directions" : "flat", columns: 8, rows: Pet.all.count,
        cell: CGSize(width: 160, height: 136)
      ) { g, row, col in
        g.translateBy(x: 80, y: 103)
        let paths = try! rig.sample(
          coat: Pet.all[row].key, clip: "walk", phase: 2.0 / 16, facing: 0,
          shading: lit, color: "", detail: 2, yaw: Double(col) * .pi / 4)
        Drawing.render(paths, in: g)
      }
    }
  }

  private func testGaze() {
    for hz in [30.0, 60, 120] {
      var look = PetGaze()
      look.follow(dx: 300, dy: 0, elapsed: 1 / hz)
      guard look.x > look.headX && look.headX > 0 else { exit(1) }
      for _ in 0..<Int(hz) { look.follow(dx: -300, dy: 210, elapsed: 1 / hz) }
      guard look.settled, look.sample.x < -0.75, look.sample.y > 0.5,
        hypot(look.headX, look.headY) <= 1
      else { exit(1) }
    }
    print("Eye and head tracking at 30, 60, 120 Hz OK")
  }

  private func testBlink(_ motion: Motion) throws {
    // Crop both eyes at 4×. The bobtail's different irises let us check the far eye independently.
    for phase in [0.285, 0.30, 0.315] {
      let paths = try motion.sample(
        coat: "japaneseBobtail", clip: "idle", phase: phase, facing: 0,
        shading: true, color: "", detail: 4, yaw: -.pi / 4)
      let g = CGContext(
        data: nil, width: 128, height: 80, bitsPerComponent: 8, bytesPerRow: 512,
        space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue)!
      g.scaleBy(x: 4, y: -4)
      g.translateBy(x: 42, y: 30)
      Drawing.render(paths, in: g)
      let pixels = UnsafeBufferPointer(
        start: g.data!.assumingMemoryBound(to: UInt32.self), count: g.width * g.height)
      for iris: UInt32 in [0xEEB250FF, 0x91CCAAFF] {
        let count = withExtendedLifetime(g) { pixels.lazy.filter { $0 == iris.bigEndian }.count }
        guard phase == 0.30 ? count == 0 : count >= 16 else {
          print("Unexpected iris coverage", phase, String(iris, radix: 16), count)
          exit(1)
        }
      }
    }
    print("Both irises through a natural blink OK")
  }

  private func testEmptyClip() {
    let g = CGContext(
      data: nil, width: 16, height: 16, bitsPerComponent: 8, bytesPerRow: 64,
      space: CGColorSpace(name: CGColorSpace.sRGB)!,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let pixels = UnsafeBufferPointer(
      start: g.data!.assumingMemoryBound(to: UInt32.self), count: 256)
    let fill: [Double] = [7, 18, 0, 0, 16, 16, 16, 0, 0xff0000, 1]
    let header = [Double](repeating: 0, count: 5)
    // A fully occluded limb must not paint through an empty contour.
    Drawing.render(header + [1, 7, 15, 0] + fill + [2], in: g)
    guard pixels.allSatisfy({ $0 == 0 }) else {
      print("Empty silhouette leaked paint")
      exit(1)
    }
    Drawing.render(header + fill, in: g)
    guard pixels.allSatisfy({ $0 != 0 }) else {
      print("Clip leaked into the next layer")
      exit(1)
    }
    print("Occluded limb clipping OK")
  }

  private func testAllPoses() throws {
    let sampler = Motion()
    var count = 0
    for pet in Pet.all {
      for (key, _) in motionClips {
        let info = try sampler.clipInfo(key)
        let denominator = Double(info.loop ? info.frames : info.frames - 1)
        for frame in 0..<info.frames {
          try autoreleasepool {
            let shot = PetFrame(
              coat: pet.key, color: "", shading: true, clip: key, phase: Double(frame) / denominator,
              scale: PetFrame.stageScale(for: key))
            let data = try sampler.sample(
              coat: shot.coat, clip: shot.clip, phase: shot.phase,
              facing: shot.facing, shading: shot.shading, color: shot.color, detail: 4)
            guard data.count > 5 && data.allSatisfy(\.isFinite) else {
              print("Invalid pose", pet.key, key, frame)
              exit(1)
            }
            let context = CGContext(
              data: nil, width: Int(shot.size.width), height: Int(shot.size.height), bitsPerComponent: 8,
              bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
            context.translateBy(x: shot.origin.x, y: shot.size.height - shot.origin.y)
            context.scaleBy(x: shot.scale, y: -shot.scale)
            Drawing.render(data, in: context)
            let pixels = UnsafeBufferPointer(
              start: context.data!.assumingMemoryBound(to: UInt32.self),
              count: context.height * context.bytesPerRow / 4)
            guard pixels.contains(where: { $0 != 0 }) else {
              print("Blank pose", pet.key, key, frame)
              exit(1)
            }
            let stride = context.bytesPerRow / 4
            let last = (context.height - 1) * stride
            let horizontal = (0..<context.width).contains {
              pixels[$0] != 0 || pixels[last + $0] != 0
            }
            let vertical = (0..<context.height).contains {
              pixels[$0 * stride] != 0 || pixels[$0 * stride + context.width - 1] != 0
            }
            if horizontal || vertical {
              print("Preview edge contact", pet.key, key, frame)
              exit(1)
            }
            count += 1
          }
        }
      }
    }
    print(Pet.all.count, "pets,", count, "high-detail pose frames OK")
  }

  // At maximum zoom a long muzzle or a feathered tail may extend well
  // past the last joint. Check the actual rendered silhouette in all four
  // corners, including frames after the motion worker was put to sleep.
  private func testFullScreenCorners() throws {
    let motion = Motion()
    let g = CGContext(
      data: nil, width: 300, height: 300, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpace(name: CGColorSpace.sRGB)!,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let pixels = g.data!.assumingMemoryBound(to: UInt8.self)
    g.translateBy(x: 0, y: 300)
    g.scaleBy(x: 1, y: -1)
    var checked = 0
    for pet in Pet.all {
      motion.configure(coat: pet.key, shading: true, color: "")
      for (x, y) in [(0, 0), (1023, 0), (0, 767), (1023, 767)] {
        motion.reset()
        var state = CursorPresence()
        for i in 0...30 {
          let time = Double(i) / 10
          state.step(at: time, fullScreen: i < 26, active: false, reduced: false)
          if state.hidden {
            motion.reset()
            continue
          }
          let (d, _) = try motion.next([
            time * 1000, 0.1, x, y, 1024, 768, pet.key, 1.16, "", 0, 0, 2, false, state.progress,
          ])
          if i > 0 && i < 20 { continue }
          guard d.count > 5, d.allSatisfy(\.isFinite) else { exit(1) }
          g.clear(CGRect(x: 0, y: 0, width: 300, height: 300))
          Drawing.render(d, in: g)
          g.flush()
          let left = 150 - Int(d[1]), top = 190 - Int(d[2])
          var ink = 0
          for row in 0..<300 {
            let line = pixels + row * g.bytesPerRow
            for col in 0..<300 where line[col * 4 + 3] > 128 {
              ink += 1
              if col < left || col >= left + 1024 || row < top || row >= top + 768 {
                print("Clipped full-screen gesture", pet.key, x, y, i, col, row)
                exit(1)
              }
            }
          }
          guard ink > 100 else { exit(1) }
          checked += 1
        }
      }
    }
    print(checked, "maximum-size full-screen corner frames OK")
  }

  private func testPreferences() {
    let folder =
      ProcessInfo.processInfo.environment["CAT_TEST_SETTINGS"]
      ?? ProcessInfo.processInfo.environment["CAT_TEST_IMAGES"]
    func snapshot(_ name: String, drawer: Drawer? = nil, tab: SettingsTab = .cursor) {
      preferences.drawer = drawer
      preferences.tab = tab
      preferences.family = pet.family
      let window = makeSettingsWindow()
      window.delegate = nil
      defer { window.close() }
      window.setContentSize(Preferences.size)
      guard let host = window.contentView?.superview else { exit(1) }
      host.layoutSubtreeIfNeeded()
      guard host.frame.size == Preferences.size else {
        print("Unexpected settings size", host.frame)
        exit(1)
      }
      guard let folder else { return }
      let rect = host.bounds
      guard let rep = host.bitmapImageRepForCachingDisplay(in: rect) else { exit(1) }
      host.cacheDisplay(in: rect, to: rep)
      do {
        try rep.representation(using: .png, properties: [:])!.write(
          to: URL(fileURLWithPath: folder).appendingPathComponent(name + ".png"))
      } catch {
        print(error)
        exit(1)
      }
    }
    let window = makeSettingsWindow()
    for kind: NSWindow.ButtonType in [.closeButton, .miniaturizeButton, .zoomButton] {
      guard let button = window.standardWindowButton(kind), button.isEnabled,
        !button.isHiddenOrHasHiddenAncestor
      else {
        print("Missing or disabled window control", kind.rawValue)
        exit(1)
      }
    }
    print("Native close, minimize and zoom controls OK")
    if let folder, let frame = window.contentView?.superview {
      frame.layoutSubtreeIfNeeded()
      if let rep = frame.bitmapImageRepForCachingDisplay(in: frame.bounds) {
        frame.cacheDisplay(in: frame.bounds, to: rep)
        try! rep.representation(using: .png, properties: [:])!.write(
          to: URL(fileURLWithPath: folder).appendingPathComponent("window.png"))
      }
    }
    window.delegate = nil
    window.close()
    snapshot("Preferences")
    if let folder { exportModels(to: folder) }
    if folder != nil {
      for language in ["zh", "en"] {
        func select(_ key: String, _ pointer: Pointer = .dot) {
          defaults.set(language, forKey: "language")
          defaults.set(key, forKey: "coat")
          defaults.set(pointer.rawValue, forKey: "pointer")
          defaults.set(false, forKey: "showEverywhere")
          defaults.set(true, forKey: "inFront")
        }
        select("black")
        snapshot(language + "-home")
        snapshot(language + "-states", drawer: .states)
        snapshot(language + "-cats", drawer: .pets)
        select("dog")
        snapshot(language + "-dog", drawer: .pets)
        select("black")
        defaults.set("#987253", forKey: "color.black")
        defaults.set("auto", forKey: "stripes.black")
        snapshot(language + "-stripes", drawer: .pets)
        defaults.removeObject(forKey: "stripes.black")
        defaults.removeObject(forKey: "color.black")
        select("panda")
        snapshot(language + "-wild", drawer: .pets)
        for key in ["japaneseBobtail", "borderCollie", "axolotl", "tiger"] {
          select(key)
          snapshot(language + "-" + key, drawer: .pets)
        }
        select("black", .paw)
        snapshot(language + "-cursor", drawer: .settings)
        snapshot(language + "-actions", drawer: .settings, tab: .actions)
        select("orange")
        snapshot(language + "-general", drawer: .settings, tab: .general)
        updates.received(UpdatePackage(version: "1.2.3", size: 1, digest: ""))
        preferences.showUpdateRow = 1
        snapshot(language + "-updates", drawer: .settings, tab: .general)
        updates.received(nil)
      }
      if let suite = testSuite { defaults.removePersistentDomain(forName: suite) }
    }
    preferences.drawer = nil
    print("Settings layout OK")
  }

  // Opt-in because this orders a real system colour panel on screen.
  private func testColorPanel() {
    guard let suite = testSuite else { exit(1) }
    preferences.prepareColorPanel()
    let picker = NSColorPanel.shared
    let originalMenu = status.menu
    for i in 0..<6 {
      let stripe = i % 2 == 1
      let key = stripe ? "stripes.black" : "color.black"
      let t = now, before = generation
      preferences.chooseColor(stripe: stripe)
      let open = now - t
      guard picker.isVisible && generation == before else { exit(1) }
      RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.1))
      let start = generation
      for j in 0..<60 {
        picker.color = NSColor(hex: String(format: "#%06X", 0xA05200 + i * 100 + j))
      }
      let hex = picker.color.hex
      let closing = now
      picker.performClose(nil)
      let close = now - closing
      guard !picker.isVisible, defaults.string(forKey: key) == hex,
        status.menu === originalMenu, generation == start + 1 else {
        print("Picker commit failed", key, hex, defaults.string(forKey: key) ?? "-",
              generation - start)
        exit(1)
      }
      RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.1))
      guard generation == start + 1 else { exit(1) }
      print(key, "open/close ms", open * 1000, close * 1000, "60 colours, one redraw OK")
    }
    defaults.removePersistentDomain(forName: suite)
    quit()
  }

  // Send native mouse events to the same scroll view used by the running app.
  // Use a throwaway defaults suite so control checks cannot edit user settings.
  private func testControls() {
    guard let suite = testSuite else { exit(1) }
    defaults.set("en", forKey: "language")
    defaults.set(0.6, forKey: "soundVolume")
    defaults.set(1.0, forKey: "opacity")
    preferences.tab = .general
    func makeWindow(_ drawer: Drawer) -> SettingsWindow {
      preferences.drawer = drawer
      let window = makeSettingsWindow()
      settings = window
      window.setContentSize(Preferences.size)
      return window
    }
    var window = makeWindow(.settings)
    // On a headless Mac, spinning the run loop commits a Metal transaction
    // even for hidden windows. Lay out and hit-test synchronously instead.
    let offscreen = args.contains("--offscreen")
    if !offscreen { window.makeKeyAndOrderFront(nil) }
    func settle(_ t: TimeInterval) {
      if offscreen {
        window.contentView?.superview?.layoutSubtreeIfNeeded()
      } else {
        RunLoop.current.run(until: Date(timeIntervalSinceNow: t))
      }
    }
    func send(_ type: NSEvent.EventType, _ point: NSPoint, to slider: SliderTracking.Track) {
      let event = NSEvent.mouseEvent(
        with: type, location: point, modifierFlags: [],
        timestamp: now, windowNumber: window.windowNumber, context: nil, eventNumber: 0,
        clickCount: 1, pressure: type == .leftMouseUp ? 0 : 1)!
      if offscreen {
        switch type {
        case .leftMouseDown:
          guard let root = window.contentView, let parent = root.superview,
            root.hitTest(parent.convert(point, from: nil)) === slider
          else {
            print("Control obscured at", point)
            exit(1)
          }
          slider.mouseDown(with: event)
        case .leftMouseDragged: slider.mouseDragged(with: event)
        case .leftMouseUp: slider.mouseUp(with: event)
        default: exit(1)
        }
      } else {
        window.sendEvent(event)
      }
      settle(0.03)
    }
    settle(0.18)
    func track(in parent: NSView, minimum: Double) -> SliderTracking.Track? {
      if let slider = parent as? SliderTracking.Track, slider.slider?.minimum == minimum { return slider }
      for child in parent.subviews {
        if let found = track(in: child, minimum: minimum) { return found }
      }
      return nil
    }
    func check(_ key: String) {
      let origin = window.frame.origin
      let minimum: Double = key == "scale" ? 0.55 : key == "opacity" ? 0.1 : 0
      let maximum: Double = key == "scale" ? 1.16 : 1
      guard let slider = track(in: window.contentView!, minimum: minimum), slider.slider?.maximum == maximum,
        !slider.mouseDownCanMoveWindow, !window.isMovableByWindowBackground
      else {
        print("Missing, misbound or movable slider", key)
        exit(1)
      }
      slider.scrollToVisible(slider.bounds)
      settle(0.15)
      func drag(_ event: NSEvent.EventType, _ fraction: CGFloat) {
        let point = slider.convert(
          NSPoint(x: 12 + fraction * (slider.bounds.width - 24), y: slider.bounds.midY), to: nil)
        send(event, point, to: slider)
      }
      drag(.leftMouseDown, (defaults.double(forKey: key) - minimum) / (maximum - minimum))
      drag(.leftMouseDragged, 0.1)
      let lo = defaults.double(forKey: key)
      drag(.leftMouseDragged, 0.9)
      drag(.leftMouseUp, 0.9)
      let hi = defaults.double(forKey: key)
      print(key, "drag", lo, hi, "window stationary", window.frame.origin == origin)
      guard abs(lo - (minimum + 0.1 * (maximum - minimum))) < 0.015,
        abs(hi - (minimum + 0.9 * (maximum - minimum))) < 0.015,
        window.frame.origin == origin
      else { exit(1) }
    }
    check("soundVolume")
    if offscreen {
      // Without a run-loop turn SwiftUI can keep the outgoing drawer mounted.
      // Start with the pet panel already selected, like the snapshot tests.
      window.delegate = nil
      window.close()
      window = makeWindow(.pets)
    } else {
      preferences.drawer = .pets
    }
    settle(0.25)
    check("scale")
    check("opacity")
    window.close()
    defaults.removePersistentDomain(forName: suite)
    quit()
  }

  private func waitForPose() {
    let start = now
    while pendingPoses > 0 {
      guard now - start < 5 else {
        print("Motion worker timeout")
        exit(1)
      }
      RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.002))
    }
  }

  private func testTracking() {
    // Moving to a different display recreates the display link and resets
    // the frame counter, even when the pose worker hasn't presented a frame.
    guard let screen = clockScreen?.frame else { exit(1) }
    let origin = NSPoint(x: floor(screen.midX), y: floor(screen.midY))
    let destination = NSPoint(x: origin.x + 35, y: origin.y + 41)
    selfTestPoint = origin
    let presented = frames
    drawFrame()
    guard dot.frame.midX == origin.x, pendingPoses == 1, frames == presented else {
      print("Hotspot update waited for pose rendering", dot.frame, pendingPoses, frames, presented)
      exit(1)
    }
    sleep()
    // Mission Control can consume all mouseMoved notifications. Only the
    // display sample sees the new location, including the first move from idle.
    selfTestPoint = destination
    refresh(clock!)
    guard !sleeping, pendingPoses == 1, dot.frame.midX == destination.x,
      dot.frame.midY == destination.y
    else {
      print("Missed display-only movement from sleep")
      exit(1)
    }
    clock?.isPaused = true
    waitForPose()
    let screens = NSScreen.screens
    let epoch = generation
    let desktop = App.bounds(of: screens.map(\.frame))
    for display in screens {
      let point = NSPoint(x: floor(display.frame.midX), y: floor(display.frame.midY))
      selfTestPoint = point
      drawFrame()
      clock?.isPaused = true
      waitForPose()
      guard desktopFrame == desktop, generation == epoch,
        dot.frame.midX == point.x, dot.frame.midY == point.y else {
        print("Display crossing reset the pet or displaced the hotspot", display.frame)
        exit(1)
      }
    }
    print("Shared motion across \(screens.count) display(s) OK")
    selfTestPoint = nil
    print("Display-only pointer wake OK")
    var count = 0, flashes = 0
    var cursor = CursorVisibility(
      hide: {
        count += 1
        return true
      },
      show: {
        count -= 1
        if count == 0 { flashes += 1 }
      })
    cursor.update(replace: true)
    guard count == 1 else { exit(1) }
    // The Dock can restore the arrow behind our back. Reacquire even if
    // the visibility query is stale, without accumulating extra hides.
    for _ in 0..<8 { cursor.update(replace: true, refresh: true) }
    guard count == 1, flashes == 0 else {
      print("Workspace changes briefly exposed the system arrow", flashes)
      exit(1)
    }
    cursor.update(replace: false, refresh: true)
    cursor.update(replace: false)
    guard count == 0 else { exit(1) }
    print("Cursor hide/show balance OK")
  }

  func selfTest() {
    clock?.isPaused = true
    waitForPose()
    guard let icon = status.button?.image, icon.isValid, !icon.isTemplate,
      icon.size == NSSize(width: 21, height: 21)
    else {
      print("Menu bar icon missing or invalid")
      exit(1)
    }
    print("Menu bar icon OK")
    if args.contains("--test-color-panel") {
      testColorPanel()
      return
    }
    if args.contains("--test-controls") {
      testControls()
      return
    }
    testCursorPresence()
    testScreenWindows()
    testTracking()
    testOverlayPresence()
    testGaze()
    testEmptyClip()
    testPreferences()
    if args.contains("--settings-only") {
      quit()
      return
    }
    // Never sample the user's live mouse or buttons between settings changes.
    // A physical drag can replace the marker with yarn during an order check.
    guard let frame = clockScreen?.frame else { exit(1) }
    let center = NSPoint(x: floor(frame.midX), y: floor(frame.midY))
    selfTestPoint = center
    var t = 0.0
    do {
      try testSettingsChanges()
      clock?.isPaused = true
      waitForPose()
      try testCursorDot()
      testBusyCursor()
      let motion = Motion()
      try testClips(motion)
      try testBlink(motion)
      if args.contains("--all-poses") {
        try testFullScreenCorners()
        try testAllPoses()
      }
      for pet in Pet.all {
        motion.reset()
        var didSleep = false
        var didTurn = false
        var didDrag = false
        for i in 0..<315 {
          let x = i < 34 ? 400 + 20 * sin(Double(i) * .pi / 6) : 400
          let command = [100: "up", 115: "down", 130: "drag", 145: "drop"][i] ?? ""
          let (a, b) = try motion.next([
            t, 1.0 / 30, x, 400, 1200, 800, pet.key, Pet.mediumScale, command, 0, 0,
          ])
          t += 1000 / 30.0
          didSleep = didSleep || a[3] == 1
          didTurn = didTurn || a[4] == 1
          didDrag = didDrag || b.count > 5
          if i == 15 || i == 105 || i == 140 || i == 314 {
            try renderFrame(a, b, name: "\(pet.key)-\(i)")
          }
        }
        print(pet.key, "turn", didTurn, "drag", didDrag, "sleep", didSleep)
        guard didSleep && didTurn && didDrag else { exit(1) }
      }
    } catch {
      print(error)
      exit(1)
    }
    resetMotion()
    drawFrame()
    if pointer != .system {
      guard dot.isVisible, dot.frame.midX == center.x, dot.frame.midY == center.y else {
        print("Unexpected hotspot", dot.isVisible, dot.frame, center)
        exit(1)
      }
      // Keep the injected button down for any display ticks delivered
      // while the run loop waits for the asynchronous pose.
      selfTestLeft = true
      drawFrame()
      selfTestPoint = NSPoint(x: center.x + 20, y: center.y)
      drawFrame()
      waitForPose()
      guard dragging && dot.isVisible == !dragYarn && ball.isVisible == dragYarn else {
        print("Unexpected drag state", dragging, dot.isVisible, ball.isVisible, dragYarn)
        exit(1)
      }
      selfTestLeft = false
      selfTestPoint = center
      drawFrame()
      guard !dragging && dot.isVisible else { exit(1) }
      print("Cursor hotspot and drag OK")
    }
    print(
      "before hiding", panel.isVisible, panel.occlusionState.contains(.visible), dot.isVisible,
      dot.occlusionState.contains(.visible))
    panel.orderOut(nil)
    visibilityChanged()
    print("occlusion fallback", blocked && !hidden)
    guard blocked && !hidden else { exit(1) }
    toggle()
    waitForPose()
    guard paused && !dot.isVisible && !panel.isVisible else { exit(1) }
    toggle()
    clock?.isPaused = true
    waitForPose()
    clock?.isPaused = false
    guard !paused && panel.isVisible else { exit(1) }
    print("pause/resume OK")
    testSleep()
  }

  func testSleep() {
    let start = now
    var reportedDisplaySleep = false
    func check() {
      guard now - start < 15 else {
        print("sleep timeout")
        exit(1)
      }
      if !sleeping {
        // A sleeping monitor suspends CADisplayLink. Drive the controller
        // only while the monitor is asleep, then measure the real idle timer.
        if CGDisplayIsAsleep(CGMainDisplayID()) != 0, clock?.isPaused == false {
          if !reportedDisplaySleep {
            print("Display asleep, using test ticks until the pet sleeps")
            reportedDisplaySleep = true
          }
          drawFrame()
          DispatchQueue.main.asyncAfter(deadline: .now() + 1.0 / 30) { check() }
          return
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { check() }
        return
      }
      let baseline = frames
      DispatchQueue.main.asyncAfter(deadline: .now() + 1.05) {
        let count = self.frames - baseline
        print("sleep renders", count, "in 1.05 s")
        guard (9...11).contains(count), self.clock?.isPaused == false, self.sleepTimer != nil else { exit(1) }
        self.mouseActivity()
        print("resume cap", self.clock?.preferredFrameRateRange.maximum ?? 0)
        guard self.clock?.isPaused == false, self.sleepTimer == nil else { exit(1) }
        self.quit()
      }
    }
    check()
  }
}
