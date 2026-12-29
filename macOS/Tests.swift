import Cocoa
import ServiceManagement
import SwiftUI

extension App {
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
    let actions = status.menu?.items.flatMap { $0.submenu?.items ?? [] } ?? []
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
      dot.level < panel.level
    else { exit(1) }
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
    model.set("inFront", true)
    let point = NSPoint(x: 420, y: 280)
    moveDot(point)
    guard dot.level > panel.level, dot.frame.width == 32,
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
    preset.coat = "unknown"
    try JSONEncoder().encode(preset).write(to: url)
    model.load(url)
    guard model.fileError, pet.key == "panda" else { exit(1) }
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
    for (index, pets) in [Pet.all.prefix(4), Pet.all[4..<8], Pet.all.suffix(4)].enumerated() {
      let group = Array(pets)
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
            let data = try sampler.sample(
              coat: pet.key, clip: key, phase: Double(frame) / denominator,
              facing: 0, shading: true, color: "", detail: 4)
            guard data.count > 5 && data.allSatisfy(\.isFinite) else {
              print("Invalid pose", pet.key, key, frame)
              exit(1)
            }
            let context = CGContext(
              data: nil, width: 360, height: 360, bitsPerComponent: 8,
              bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
            let scale: CGFloat = key == "meow" ? 1.38 : 1.67
            context.translateBy(x: 180, y: 96)
            context.scaleBy(x: scale, y: -scale)
            Drawing.render(data, in: context)
            let pixels = UnsafeBufferPointer(
              start: context.data!.assumingMemoryBound(to: UInt32.self),
              count: context.height * context.bytesPerRow / 4)
            guard pixels.contains(where: { $0 != 0 }) else {
              print("Blank pose", pet.key, key, frame)
              exit(1)
            }
            let stride = context.bytesPerRow / 4
            // Check the live preview bounds inside the padded test bitmap.
            let top = 335 * stride
            let bottom = 24 * stride
            if (0..<360).contains(where: {
              pixels[top + $0] != 0 || pixels[bottom + $0] != 0 || pixels[$0 * stride] != 0
                || pixels[$0 * stride + 359] != 0
            }) {
              print("Preview edge contact", pet.key, key, frame)
            }
            count += 1
          }
        }
      }
    }
    print(Pet.all.count, "pets,", count, "high-detail pose frames OK")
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
        select("panda")
        snapshot(language + "-wild", drawer: .pets)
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
    func track(in parent: NSView) -> SliderTracking.Track? {
      if let slider = parent as? SliderTracking.Track { return slider }
      for child in parent.subviews {
        if let found = track(in: child) { return found }
      }
      return nil
    }
    func check(_ key: String) {
      let origin = window.frame.origin
      let minimum: Double = key == "opacity" ? 0.1 : 0
      guard let slider = track(in: window.contentView!), slider.slider?.minimum == minimum,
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
      drag(.leftMouseDown, key == "opacity" ? 1 : 0.6)
      drag(.leftMouseDragged, 0.1)
      let lo = defaults.double(forKey: key)
      drag(.leftMouseDragged, 0.9)
      drag(.leftMouseUp, 0.9)
      let hi = defaults.double(forKey: key)
      print(key, "drag", lo, hi, "window stationary", window.frame.origin == origin)
      guard abs(lo - (minimum + 0.1 * (1 - minimum))) < 0.015,
        abs(hi - (minimum + 0.9 * (1 - minimum))) < 0.015,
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
    if args.contains("--test-controls") {
      testControls()
      return
    }
    testTracking()
    testGaze()
    testEmptyClip()
    testPreferences()
    if args.contains("--settings-only") {
      quit()
      return
    }
    var t = 0.0
    do {
      try testSettingsChanges()
      clock?.isPaused = true
      waitForPose()
      try testCursorDot()
      testBusyCursor()
      let motion = Motion()
      try testClips(motion)
      if args.contains("--all-poses") { try testAllPoses() }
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
    // Keep real mouse movement and button presses out of the idle timer test.
    guard let frame = clockScreen?.frame else { exit(1) }
    let center = NSPoint(x: floor(frame.midX), y: floor(frame.midY))
    selfTestPoint = center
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
