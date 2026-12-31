import SwiftUI

// Smooth a screen-space target in two stages. Eyes acquire the pointer
// quickly. The neck has inertia and follows without resetting when it reverses.
struct PetGaze: Hashable {
  var x = 0.0, y = 0.0, headX = 0.0, headY = 0.0
  private var vx = 0.0, vy = 0.0

  mutating func follow(dx: Double, dy: Double, elapsed: Double) {
    let length = sqrt(dx * dx + dy * dy + 82 * 82)
    let dt = min(0.05, max(0, elapsed))
    let weight = 1 - exp(-38 * dt)
    x += (dx / length - x) * weight
    y += (dy / length - y) * weight
    // Exact solution for a critically damped spring, stable at any refresh rate.
    func step(_ position: inout Double, _ speed: inout Double, _ target: Double) {
      let d = position - target
      let v = speed + 18 * d
      let decay = exp(-18 * dt)
      position = target + (d + v * dt) * decay
      speed = (speed - 18 * v * dt) * decay
    }
    step(&headX, &vx, x)
    step(&headY, &vy, y)
  }
  var settled: Bool { abs(vx) + abs(vy) < 0.06 && abs(x - headX) + abs(y - headY) < 0.005 }
  var sample: PetGaze {
    // Ignore tiny sub-pixel changes in the cache key; velocity stays in the player.
    func quantize(_ v: Double) -> Double { (v * 128).rounded() / 128 }
    var g = PetGaze()
    g.x = quantize(x)
    g.y = quantize(y)
    g.headX = quantize(headX)
    g.headY = quantize(headY)
    return g
  }
}

// All inputs to a frame are immutable. No defaults, AppKit views or live
// controller state are touched on the render queue.
struct PetFrame: Hashable {
  let coat: String
  let color: String
  let shading: Bool
  let clip: String
  var phase: Double
  var scale: Double
  var facing = 0.0
  var pixels = 3
  var transition = 1.0
  var gaze: PetGaze?
  var moving = false
  static func stageScale(for clip: String) -> Double { clip == "meow" ? 1.38 : 1.67 }
  static func seated(_ model: SettingsModel, facing: Double = 0, pixels: Int = 3) -> PetFrame {
    PetFrame(
      coat: model.pet.key, color: model.style(model.pet), shading: model.shading,
      clip: "sit", phase: 0.75, scale: stageScale(for: "sit"), facing: facing, pixels: pixels)
  }
  var large: Bool { scale > 1 }
  var size: CGSize {
    if !large { return CGSize(width: 128, height: 140) }
    return clip == "sit" ? CGSize(width: 248, height: 212) : CGSize(width: 360, height: 312)
  }
  var origin: CGPoint {
    if !large { return CGPoint(x: 64, y: 102) }
    return CGPoint(x: size.width / 2, y: size.height / 2 + (clip == "sit" ? 71 : 84))
  }
  var key: NSString {
    let focus = gaze.map { "\($0.x),\($0.y),\($0.headX),\($0.headY)" } ?? "-"
    return
      "\(focus):\(coat):\(color):\(shading):\(clip):\(phase):\(scale):\(facing):\(pixels):\(transition)"
      as NSString
  }
}

final class PreviewRenderer {
  var firstDisplay: TimeInterval?
  var displayCount = 0
  private let queue = OperationQueue()
  private lazy var motion = Motion()
  private let images = NSCache<NSString, CGImage>()
  private let idle = NSCache<NSString, NSData>()
  private let space = CGColorSpace(name: CGColorSpace.sRGB)!

  init() {
    // One serial VM for all settings previews. Always draw the live pet
    // before pending thumbnails when the user scrolls the gallery.
    queue.name = "CatCursor.preview"
    queue.maxConcurrentOperationCount = 1
    queue.qualityOfService = .userInitiated
    images.totalCostLimit = 16 * 1024 * 1024
    idle.totalCostLimit = 24 * 1024 * 1024
  }

  func cached(_ shot: PetFrame) -> CGImage? { images.object(forKey: shot.key) }

  // Only the native snapshot tests render synchronously, before a window exists.
  func snapshot(_ shot: PetFrame) -> CGImage? { render(shot) }

  func draw(_ shot: PetFrame, done: @escaping (CGImage?) -> Void) {
    let operation = BlockOperation { [weak self] in
      let image = autoreleasepool { self?.render(shot) }
      DispatchQueue.main.async { done(image) }
    }
    operation.queuePriority = shot.large ? .veryHigh : .normal
    queue.addOperation(operation)
  }

  private func render(_ shot: PetFrame) -> CGImage? {
    if let image = cached(shot) { return image }
    let cacheIdle =
      shot.large && shot.clip == "sit" && !shot.moving && (shot.facing == 0 || shot.facing == 1)
    if cacheIdle, let compressed = idle.object(forKey: shot.key),
      let data = try? compressed.decompressed(using: .lz4),
      let provider = CGDataProvider(data: data),
      let image = CGImage(
        width: Int(shot.size.width) * shot.pixels, height: Int(shot.size.height) * shot.pixels,
        bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: Int(shot.size.width) * shot.pixels * 4,
        space: space,
        bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
        provider: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
    {
      return image
    }
    let ratio = CGFloat(shot.pixels)
    guard
      let canvas = CGContext(
        data: nil, width: Int(shot.size.width * ratio), height: Int(shot.size.height * ratio),
        bitsPerComponent: 8, bytesPerRow: Int(shot.size.width * ratio) * 4, space: space,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
      let paths = try? motion.sample(
        coat: shot.coat, clip: shot.clip, phase: shot.phase,
        facing: shot.facing, shading: shot.shading, color: shot.color, detail: 4,
        transition: shot.transition, gaze: shot.gaze)
    else { return nil }
    canvas.translateBy(x: shot.origin.x * ratio, y: (shot.size.height - shot.origin.y) * ratio)
    canvas.scaleBy(x: shot.scale * ratio, y: -shot.scale * ratio)
    Drawing.render(paths, in: canvas)
    guard let image = canvas.makeImage() else { return nil }
    if !shot.large || (cacheIdle && shot.phase == 0.75) {
      images.setObject(image, forKey: shot.key, cost: image.bytesPerRow * image.height)
    } else if cacheIdle, let bytes = canvas.data {
      // Keep the full breathing loop lossless without retaining 120 large
      // decoded bitmaps or repeatedly sampling the same joints.
      let raw = NSData(
        bytesNoCopy: bytes, length: canvas.bytesPerRow * canvas.height, freeWhenDone: false)
      if let packed = try? raw.compressed(using: .lz4) {
        idle.setObject(packed, forKey: shot.key, cost: packed.length)
      }
    }
    return image
  }
}

struct StillFrame: View {
  let renderer: PreviewRenderer
  let shot: PetFrame
  let synchronous: Bool
  @State private var loaded: (PetFrame, CGImage)?

  var body: some View {
    let image =
      loaded?.0 == shot ? loaded?.1 : synchronous ? renderer.snapshot(shot) : renderer.cached(shot)
    Group {
      if let image = image ?? previousTint {
        Image(decorative: image, scale: CGFloat(shot.pixels)).interpolation(.high).fixedSize()
      } else {
        Color.clear.frame(width: shot.size.width, height: shot.size.height)
      }
    }
    .task(id: shot) {
      guard !synchronous else { return }
      if let image {
        if loaded?.0 != shot { loaded = (shot, image) }
        return
      }
      // Keep the previous thumbnail visible while scrubbing the colour
      // wheel. Only the large live preview needs every intermediate tint.
      if previousTint != nil {
        do { try await Task.sleep(for: .milliseconds(90)) } catch { return }
      }
      guard !Task.isCancelled else { return }
      let result = await withCheckedContinuation { continuation in
        renderer.draw(shot) { continuation.resume(returning: $0) }
      }
      if !Task.isCancelled, let result { loaded = (shot, result) }
    }
  }

  private var previousTint: CGImage? {
    guard let (old, image) = loaded, old.coat == shot.coat, old.clip == shot.clip,
      old.color != shot.color else { return nil }
    return image
  }
}

// Isolate display-link ticks from SwiftUI layout. Only one frame may be in
// flight. If rendering falls behind, sample the current pose, never a backlog.
struct LivePreview: NSViewRepresentable {
  let renderer: PreviewRenderer
  let shot: PetFrame
  let start: Date?
  let duration: Double
  let fromSleep: Bool
  let visible: Bool
  let frozen: Bool

  func makeNSView(context: Context) -> Player { Player() }
  func updateNSView(_ view: Player, context: Context) { view.configure(self) }
  static func dismantleNSView(_ view: Player, coordinator: ()) { view.stop() }

  final class Player: NSView {
    private let sprite = CALayer()
    private var link: CADisplayLink?
    private var config: LivePreview?
    private var busy = false
    private var last: PetFrame?
    private var generation = 0
    private var facing = 0.0
    private var turnStart = 0.0
    private var initialFacing = 0.0
    private var idleStart = 0.0
    private var gaze = PetGaze()
    private var lastTick = 0.0
    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      stop()
      guard window != nil else { return }
      wantsLayer = true
      layer?.addSublayer(sprite)
      sprite.contentsGravity = .resize
      sprite.minificationFilter = .linear
      link = displayLink(target: self, selector: #selector(tick))
      link?.add(to: .main, forMode: .common)
      if let config { configure(config) }
    }

    func stop() {
      link?.invalidate()
      link = nil
      generation += 1
      last = nil
    }

    func configure(_ value: LivePreview) {
      if value.shot != config?.shot || value.start != config?.start
        || value.frozen != config?.frozen
      {
        generation += 1
        if value.shot.coat != config?.shot.coat || value.shot.clip != config?.shot.clip
          || value.frozen != config?.frozen || value.start != config?.start {
          last = nil
        }
      }
      if config == nil || value.frozen {
        facing = value.shot.facing
        initialFacing = facing
      } else if value.shot.facing != config?.shot.facing {
        initialFacing = facing
        turnStart = CACurrentMediaTime()
      }
      config = value
      link?.isPaused = !value.visible || value.frozen
      if value.visible { tick() }
    }

    @objc private func tick() {
      guard !busy, let config, config.visible, let window else { return }
      var frame = config.shot
      let now = CACurrentMediaTime()
      let turn = min(1, (now - turnStart) / 0.28)
      facing =
        turn == 1
        ? frame.facing
        : initialFacing + (frame.facing - initialFacing) * turn * turn * (3 - 2 * turn)
      frame.facing = facing
      if let start = config.start {
        let elapsed = max(0, -start.timeIntervalSinceNow)
        frame.phase = min(1, elapsed / config.duration)
        let blend = min(0.14, config.duration * 0.18)
        let entry = config.fromSleep ? blend : elapsed
        let weight = min(1, max(0, min(entry, config.duration - elapsed) / blend))
        frame.transition = weight * weight * (3 - 2 * weight)
      } else if !config.frozen {
        if last == nil { idleStart = now }
        let time = (frame.phase * 4 + now - idleStart).truncatingRemainder(dividingBy: 4)
        frame.phase = floor(time * 30) / 120
      }
      if !config.frozen && (config.start == nil || frame.transition < 1) {
        // This view uses a bottom-left origin. AppKit handles the window's
        // screen, zoom and drawer translation when converting the pointer.
        let point = convert(window.mouseLocationOutsideOfEventStream, from: nil)
        let face = Pet.all.first { $0.key == frame.coat }?.avatarY ?? 49
        let eyeY = 145 - (49 - face) * 1.2
        gaze.follow(
          dx: point.x - (face == 16 ? 180 : 168),
          dy: (isFlipped ? bounds.height - point.y : point.y) - eyeY,
          elapsed: lastTick > 0 ? now - lastTick : 0.016)
        frame.gaze = gaze.sample
        frame.moving = !gaze.settled
      }
      lastTick = now
      let rate: Float = frame.moving || config.start != nil || turn < 1 ? 60 : 30
      if link?.preferredFrameRateRange.preferred != rate {
        link?.preferredFrameRateRange = CAFrameRateRange(
          minimum: rate, maximum: rate, preferred: rate)
      }
      guard frame != last else { return }
      let token = generation
      if let cached = config.renderer.cached(frame) {
        display(cached, frame)
      } else {
        busy = true
        config.renderer.draw(frame) { [weak self] image in
          guard let self else { return }
          self.busy = false
          guard token == self.generation else {
            self.tick()
            return
          }
          if let image { self.display(image, frame) }
        }
      }
    }

    private func display(_ image: CGImage, _ frame: PetFrame) {
      last = frame
      if let renderer = config?.renderer {
        if renderer.firstDisplay == nil {
          renderer.firstDisplay = ProcessInfo.processInfo.systemUptime
        }
        renderer.displayCount += 1
      }
      CATransaction.begin()
      CATransaction.setDisableActions(true)
      sprite.frame = CGRect(
        x: 180 - frame.origin.x,
        y: 72 - frame.size.height + frame.origin.y,
        width: frame.size.width, height: frame.size.height)
      sprite.contentsScale = CGFloat(frame.pixels)
      sprite.contents = image
      CATransaction.commit()
    }
  }
}
