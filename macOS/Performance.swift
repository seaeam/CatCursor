import Cocoa

// Drive both builds with the same interactions. Measure main thread frame
// delivery with an independent display link, including window creation.
final class SettingsBenchmark: NSObject {
  private var link: CADisplayLink?
  private var frames = [Double]()
  private var start = 0.0
  private var last = 0.0
  private var step = 0
  private unowned let app: App

  init(app: App) { self.app = app }

  func run() {
    link = NSScreen.main?.displayLink(target: self, selector: #selector(tick))
    link?.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: 120, preferred: 120)
    link?.add(to: .main, forMode: .common)
  }

  @objc private func tick() {
    let now = app.now
    if start == 0 {
      start = now
      last = now
    } else {
      frames.append((now - last) * 1000)
      if now - last > 0.0334 {
        print(
          String(
            format: "Step %d at %.2f s, gap %.1f ms", step - 1, now - start, (now - last) * 1000))
      }
      last = now
    }
    let elapsed = now - start
    guard elapsed >= Double(step) * 0.65 else { return }
    let model = app.preferences
    switch step {
    case 0: app.openSettings()
    case 1: model.open(.pets)
    case 2: model.family = .wild
    case 3: model.set("coat", "panda")
    case 4: model.play("walk")
    case 5: model.open(.states)
    case 6: model.play("spinFall")
    case 7: model.open(.settings)
    case 8: model.tab = .general
    case 9: model.set("language", "en")
    case 10: model.open(nil)
    case 11: model.play("run")
    default:
      link?.invalidate()
      let ordered = frames.sorted()
      if let first = model.renderer.firstDisplay {
        print(
          String(
            format: "First large preview %.1f ms, %d animation frames presented",
            (first - start) * 1000, model.renderer.displayCount))
      }
      print(
        String(
          format: "Window + desktop %.1f Hz, P95 %.1f ms, P99 %.1f ms, max %.1f ms, >33.4 ms %d",
          Double(frames.count) / elapsed, ordered[frames.count * 95 / 100],
          ordered[frames.count * 99 / 100], ordered.last!, frames.filter { $0 > 33.4 }.count))
      if let suite = app.testSuite { app.defaults.removePersistentDomain(forName: suite) }
      app.quit()
    }
    if step == 0 { print(String(format: "openSettings %.1f ms", (app.now - now) * 1000)) }
    step += 1
  }
}
