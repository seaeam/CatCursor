import AppKit
import JavaScriptCore

// The VM has no host callbacks, file access, DOM or network APIs.
final class Motion {
  private let vm = JSContext()!
  private var update: JSValue!
  private var movePointer: JSValue!
  private var scrollPointer: JSValue!
  private var ball: JSValue!
  private var error: String?

  init() {
    vm.exceptionHandler = { [weak self] _, value in self?.error = value?.toString() }
    for name in ["animals", "yarn", "Geometry", "PetPatterns", "PetModels", "PetPresence",
                 "Tail", "PetMotion", "Cats", "Dogs", "Small", "Wild", "Appearance"] {
      guard let url = Bundle.main.url(forResource: name, withExtension: "js"),
        let source = try? String(contentsOf: url, encoding: .utf8)
      else {
        error = "缺少资源 " + name
        return
      }
      vm.evaluateScript(source)
    }
    update = vm.objectForKeyedSubscript("updatePet")
    movePointer = vm.objectForKeyedSubscript("movePointer")
    scrollPointer = vm.objectForKeyedSubscript("scrollPointer")
    ball = vm.objectForKeyedSubscript("ballFrame")
  }

  func reset() { vm.evaluateScript("reset()") }

  func prepare(coat: String, scale: Double) {
    vm.objectForKeyedSubscript("prepareMotion")?.call(withArguments: [coat, scale])
  }

  func clipInfo(_ name: String) throws -> (frames: Int, duration: Double, loop: Bool) {
    guard
      let clip = vm.objectForKeyedSubscript("CatClips")?.forProperty("clips")?.forProperty(name),
      let frames = clip.forProperty("frames")?.toInt32(), frames > 1,
      let duration = clip.forProperty("duration")?.toDouble(), duration > 0,
      let loop = clip.forProperty("loop")?.toBool()
    else { throw CocoaError(.fileReadCorruptFile) }
    return (Int(frames), duration, loop)
  }

  func configure(coat: String, shading: Bool, color: String) {
    vm.evaluateScript("appearance")?.invokeMethod(
      "configure", withArguments: [coat, shading, color])
  }

  func sample(
    coat: String, clip: String, phase: Double, facing: Double,
    shading: Bool, color: String, detail: Double, transition: Double = 1, yaw: Double = -.pi / 4,
    debug: Bool = false, gaze: PetGaze? = nil
  ) throws -> [Double] {
    defer { error = nil }
    do {
      return try paths(
        vm.objectForKeyedSubscript("samplePet")?.call(
          withArguments: [
            coat, clip, phase, facing, shading, color, detail, transition, yaw, debug,
            gaze?.x ?? 0, gaze?.y ?? 0, gaze?.headX ?? 0, gaze?.headY ?? 0, gaze != nil,
          ]))
    } catch {
      print("Could not draw preview", coat, clip, error.localizedDescription)
      throw error
    }
  }

  func move(x: CGFloat, y: CGFloat, time: TimeInterval) {
    movePointer?.call(withArguments: [x, y, time * 1000])
  }

  func scroll(dx: CGFloat, dy: CGFloat, time: TimeInterval) {
    scrollPointer?.call(withArguments: [dx, dy, time * 1000])
  }

  // Copy while the typed-array pointer is valid, before making another VM call.
  private func paths(_ result: JSValue?) throws -> [Double] {
    guard error == nil, let result, result.isObject,
      let ref = JSValueToObject(vm.jsGlobalContextRef, result.jsValueRef, nil),
      JSValueGetTypedArrayType(vm.jsGlobalContextRef, ref, nil) == kJSTypedArrayTypeFloat64Array,
      case let capacity = JSObjectGetTypedArrayLength(vm.jsGlobalContextRef, ref, nil),
      capacity >= 5,
      let bytes = JSObjectGetTypedArrayBytesPtr(vm.jsGlobalContextRef, ref, nil)
    else {
      throw NSError(
        domain: "Motion", code: 1, userInfo: [NSLocalizedDescriptionKey: error ?? "动画数据无效"])
    }
    let start = bytes.assumingMemoryBound(to: Double.self)
    guard start[0] >= 5 && start[0] <= Double(capacity) else {
      throw CocoaError(.fileReadCorruptFile)
    }
    return Array(UnsafeBufferPointer(start: start, count: Int(start[0])))
  }

  func next(_ args: [Any]) throws -> ([Double], [Double]) {
    let pet = try paths(update?.call(withArguments: args))
    return (pet, try paths(ball?.call(withArguments: [])))
  }
}

final class Drawing: NSView {
  var commands = [Double]()
  override var isFlipped: Bool { true }
  override func draw(_ dirtyRect: NSRect) {
    guard let g = NSGraphicsContext.current?.cgContext else { return }
    g.clear(dirtyRect)
    Self.render(commands, in: g)
  }

  // Every foot and tail segment uses the same falloff. Reuse this texture
  // instead of constructing and rasterizing a gradient per joint per frame.
  private static let shadow: CGImage = {
    let space = CGColorSpace(name: CGColorSpace.sRGB)!
    let bitmap = CGContext(
      data: nil, width: 64, height: 64, bitsPerComponent: 8, bytesPerRow: 0,
      space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let center = CGPoint(x: 32, y: 32)
    let gradient = CGGradient(
      colorsSpace: space,
      colors: [
        CGColor.black,
        CGColor.black.copy(alpha: 0)!,
      ] as CFArray, locations: nil)!
    bitmap.drawRadialGradient(
      gradient, startCenter: center, startRadius: 0,
      endCenter: center, endRadius: 32, options: [])
    return bitmap.makeImage()!
  }()

  // The geometry producer and this decoder share a fixed command format.
  static func render(_ commands: [Double], in g: CGContext) {
    g.saveGState()
    defer { g.restoreGState() }
    g.setShouldAntialias(true)
    g.setLineCap(.round)
    g.setLineJoin(.round)
    var path = CGMutablePath()
    var i = 5
    func read() -> CGFloat {
      defer { i += 1 }
      return CGFloat(commands[i])
    }
    func point() -> CGPoint { CGPoint(x: read(), y: read()) }
    func paint(_ stroke: Bool) {
      let rgb = Int(read())
      let alpha = read()
      let r = CGFloat(rgb >> 16 & 255) / 255
      let b = CGFloat(rgb & 255) / 255
      let green = CGFloat(rgb >> 8 & 255) / 255
      let color = CGColor(srgbRed: r, green: green, blue: b, alpha: alpha)
      if stroke { g.setStrokeColor(color) } else { g.setFillColor(color) }
    }
    while i < commands.count {
      switch read() {
      case 1: g.saveGState()
      case 2: g.restoreGState()
      case 3: g.translateBy(x: read(), y: read())
      case 4: g.scaleBy(x: read(), y: read())
      case 5: g.rotate(by: read())
      case 6:
        g.concatenate(
          CGAffineTransform(a: read(), b: read(), c: read(), d: read(), tx: read(), ty: read()))
      case 7: path = CGMutablePath()
      case 8: path.move(to: point())
      case 9: path.addLine(to: point())
      case 10: path.closeSubpath()
      case 11:
        let control = point()
        path.addQuadCurve(to: point(), control: control)
      case 12:
        let a = point()
        let b = point()
        path.addCurve(to: point(), control1: a, control2: b)
      case 13:
        let center = point()
        let radius = read()
        let start = read()
        let end = read()
        let backwards = read() != 0
        if abs(end - start) >= 2 * .pi {
          path.addEllipse(
            in: CGRect(
              x: center.x - radius, y: center.y - radius, width: 2 * radius, height: 2 * radius))
        } else {
          path.addArc(
            center: center, radius: radius, startAngle: start, endAngle: end, clockwise: backwards)
        }
      case 14:
        let c = point()
        let w = read()
        let h = read()
        let angle = read()
        path.addEllipse(
          in: CGRect(x: -w, y: -h, width: 2 * w, height: 2 * h),
          transform: CGAffineTransform(translationX: c.x, y: c.y).rotated(by: angle))
      case 15:
        let rule: CGPathFillRule = read() == 1 ? .evenOdd : .winding
        // An occluded limb can have no contours. Quartz ignores an empty
        // path, but Canvas requires an empty clip, not a full-body paint.
        if path.isEmpty {
          g.clip(to: .zero)
        } else {
          g.addPath(path)
          g.clip(using: rule)
        }
      case 16:
        let rule: CGPathFillRule = read() == 1 ? .evenOdd : .winding
        paint(false)
        g.addPath(path)
        g.fillPath(using: rule)
      case 17:
        g.setLineWidth(read())
        paint(true)
        g.addPath(path)
        g.strokePath()
      case 18: path.addRect(CGRect(x: read(), y: read(), width: read(), height: read()))
      case 19:
        let origin = point()
        let radius = read()
        g.saveGState()
        g.setAlpha(read())
        g.draw(
          shadow,
          in: CGRect(
            x: origin.x - radius, y: origin.y - radius, width: 2 * radius, height: 2 * radius))
        g.restoreGState()
      case 20:
        let start = point()
        let inner = read()
        let end = point()
        let outer = read()
        var stops = [CGFloat]()
        var colors = [CGColor]()
        for _ in 0..<Int(read()) {
          stops.append(read())
          let rgb = Int(read())
          let alpha = read()
          colors.append(
            CGColor(
              srgbRed: CGFloat(rgb >> 16 & 255) / 255,
              green: CGFloat(rgb >> 8 & 255) / 255,
              blue: CGFloat(rgb & 255) / 255, alpha: alpha))
        }
        if !path.isEmpty,
          let gradient = CGGradient(
            colorsSpace: CGColorSpace(name: CGColorSpace.sRGB),
            colors: colors as CFArray, locations: stops)
        {
          g.saveGState()
          g.addPath(path)
          g.clip()
          let options: CGGradientDrawingOptions = [
            .drawsBeforeStartLocation, .drawsAfterEndLocation,
          ]
          if outer == 0 {
            g.drawLinearGradient(gradient, start: start, end: end, options: options)
          } else {
            g.drawRadialGradient(
              gradient, startCenter: start, startRadius: inner,
              endCenter: end, endRadius: outer, options: options)
          }
          g.restoreGState()
        }
      case 21:
        let origin = point()
        let w = read()
        let h = read()
        let cols = Int(read())
        let rows = Int(read())
        let count = cols * rows * 4
        let slots = (count + 7) / 8
        guard cols > 0, rows > 0, i + slots <= commands.count else { return }
        let data = commands.withUnsafeBufferPointer { raw in
          Data(bytes: raw.baseAddress!.advanced(by: i), count: count)
        }
        i += slots
        guard let provider = CGDataProvider(data: data as CFData),
          let light = CGImage(
            width: cols, height: rows, bitsPerComponent: 8, bitsPerPixel: 32,
            bytesPerRow: cols * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!,
            bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipLast.rawValue),
            provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
        else { continue }
        g.saveGState()
        g.setBlendMode(.hardLight)
        g.interpolationQuality = .high
        g.translateBy(x: origin.x, y: origin.y + h)
        g.scaleBy(x: 1, y: -1)
        g.draw(light, in: CGRect(x: 0, y: 0, width: w, height: h))
        g.restoreGState()
      default: return
      }
    }
  }
}
