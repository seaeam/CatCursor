import SwiftUI

extension NSColor {
  convenience init(hex: String) {
    let rgb = Int(hex.dropFirst(), radix: 16) ?? 0x050505
    self.init(
      srgbRed: CGFloat(rgb >> 16 & 255) / 255, green: CGFloat(rgb >> 8 & 255) / 255,
      blue: CGFloat(rgb & 255) / 255, alpha: 1)
  }
  var hex: String {
    let rgb = usingColorSpace(.sRGB) ?? .black
    return String(
      format: "#%02X%02X%02X", Int(round(rgb.redComponent * 255)),
      Int(round(rgb.greenComponent * 255)), Int(round(rgb.blueComponent * 255)))
  }
}

enum Palette {
  static let gray = Color(nsColor: NSColor(hex: "#EAEAEA"))
  static let paper = Color(nsColor: NSColor(hex: "#F6F6F4"))
  static let gold = Color(nsColor: NSColor(hex: "#EAB63B"))
  static let ink = Color(nsColor: NSColor(hex: "#080808"))
  static let muted = Color(nsColor: NSColor(hex: "#515151"))
  static let line = Color.black.opacity(0.1)
}

extension Font {
  static func pet(_ size: CGFloat, bold: Bool = false) -> Font {
    .custom(bold ? "AvenirNext-Bold" : "AvenirNext-Medium", fixedSize: size)
  }
}

// Controls settle quickly. The longer travel of the stage needs more damping.
enum PetMotion {
  static let press = Animation.spring(response: 0.24, dampingFraction: 0.65)
  static let snap = Animation.spring(response: 0.32, dampingFraction: 0.70, blendDuration: 0.08)
  static let slide = Animation.spring(response: 0.38, dampingFraction: 0.81, blendDuration: 0.1)
  static let drawer = Animation.spring(response: 0.47, dampingFraction: 0.84, blendDuration: 0.11)
}

struct Press: ButtonStyle {
  @Environment(\.accessibilityReduceMotion) private var reduced
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .contentShape(Rectangle())
      .scaleEffect(!reduced && configuration.isPressed ? 0.95 : 1)
      .opacity(configuration.isPressed ? 0.78 : 1)
      .animation(
        reduced ? nil : configuration.isPressed ? .easeOut(duration: 0.07) : PetMotion.press,
        value: configuration.isPressed)
  }
}

struct PetSwitch: ToggleStyle {
  var large = false
  @Environment(\.accessibilityReduceMotion) private var reduced

  func makeBody(configuration: Configuration) -> some View {
    let on = configuration.isOn
    let width: CGFloat = large ? 63 : 45
    let height: CGFloat = large ? 37 : 27
    Button {
      configuration.isOn.toggle()
    } label: {
      HStack(spacing: 8) {
        configuration.label
        Spacer(minLength: 0)
        Capsule()
          .fill(on ? Palette.gold : Color(white: 0.65))
          .frame(width: width, height: height)
          .overlay(alignment: .leading) {
            Circle().fill(.black)
              .padding(large ? 5 : 4).background(.white, in: Circle())
              .frame(width: height - 6, height: height - 6)
              .shadow(color: .black.opacity(0.1), radius: 1, y: 1)
              .offset(x: 3 + (on ? width - height : 0))
          }
          .animation(reduced ? nil : PetMotion.snap, value: on)
      }.contentShape(Rectangle())
    }
    .buttonStyle(SwitchPress())
    .accessibilityValue(Text(on ? "1" : "0"))
    .accessibilityAddTraits(.isToggle)
  }
}

// Never shrink the text row when a switch is pressed.
private struct SwitchPress: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.opacity(configuration.isPressed ? 0.78 : 1)
  }
}

struct Segments: View {
  let labels: [String]
  let selection: Int
  var compact = false
  let choose: (Int) -> Void
  @Namespace private var group
  @Environment(\.accessibilityReduceMotion) private var reduced

  var body: some View {
    HStack(spacing: 1) {
      ForEach(labels.indices, id: \.self) { i in
        let selected = selection == i
        Button {
          if !selected { withAnimation(reduced ? nil : PetMotion.slide) { choose(i) } }
        } label: {
          Text(labels[i]).font(.pet(compact ? 12.5 : 13.5, bold: selected))
            .lineLimit(1).minimumScaleFactor(0.85)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .frame(width: compact ? [43, 46, 59, 77, 44][i] : nil)
        .matchedGeometryEffect(id: i, in: group)
        .accessibilityAddTraits(selected ? .isSelected : [])
      }
    }
    .background {
      Capsule().fill(Palette.paper).shadow(color: .black.opacity(0.15), radius: 1, y: 1)
        .overlay(Capsule().strokeBorder(Palette.line))
        .matchedGeometryEffect(id: selection, in: group, isSource: false)
    }
    .padding(3).frame(height: 43).background(Palette.gray, in: Capsule())
    .animation(reduced ? nil : PetMotion.slide, value: selection)
  }
}

struct PetSlider: View {
  let title: String
  @Binding var value: Double
  var minimum = 0.0
  var body: some View {
    let percentage = "\(Int((value * 100).rounded()))%"
    VStack(spacing: 4) {
      HStack {
        Text(title)
        Spacer()
        Text(percentage).monospacedDigit().foregroundStyle(Palette.muted)
      }
      SliderTrack(value: $value, minimum: minimum)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(title).accessibilityValue(percentage)
    .accessibilityAdjustableAction { direction in
      value = max(minimum, min(1, value + (direction == .increment ? 0.05 : -0.05)))
    }
  }
}

struct SliderTrack: View {
  @Binding var value: Double
  var minimum: Double
  var maximum = 1.0
  var filled = true
  @State private var dragging = false
  @Environment(\.accessibilityReduceMotion) private var reduced

  var body: some View {
    GeometryReader { proxy in
      let travel = max(1, proxy.size.width - 24)
      let offset = travel * (value - minimum) / (maximum - minimum)
      ZStack(alignment: .leading) {
        Capsule().fill(Palette.line).frame(height: 6)
        if filled { Capsule().fill(Palette.gold).frame(width: offset + 12, height: 6) }
        Circle().fill(.black).padding(4).background(Palette.paper, in: Circle())
          .frame(width: 24, height: 24)
          .shadow(
            color: .black.opacity(dragging ? 0.2 : 0.08), radius: dragging ? 4 : 1,
            y: dragging ? 3 : 1
          )
          .scaleEffect(!reduced && dragging ? 1.18 : 1)
          .animation(reduced ? nil : PetMotion.press, value: dragging)
          .offset(x: offset)
      }
      .frame(width: proxy.size.width, height: proxy.size.height, alignment: .leading)
      .contentShape(Rectangle())
      .overlay {
        SliderTracking(value: $value, dragging: $dragging, minimum: minimum, maximum: maximum)
      }
    }.frame(height: 30)
  }
}

// Own the complete AppKit drag sequence, even when the pointer exits
// the scroll view. Convert from window coordinates after any window zoom.
struct SliderTracking: NSViewRepresentable {
  @Binding var value: Double
  @Binding var dragging: Bool
  let minimum: Double
  let maximum: Double

  final class Track: NSView {
    var slider: SliderTracking?
    private var gripOffset: CGFloat = 0
    override var mouseDownCanMoveWindow: Bool { false }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func mouseDown(with event: NSEvent) {
      guard let slider else { return }
      let thumb =
        12 + (bounds.width - 24) * (slider.value - slider.minimum)
        / (slider.maximum - slider.minimum)
      let delta = convert(event.locationInWindow, from: nil).x - thumb
      gripOffset = abs(delta) <= 12 ? delta : 0
      slider.dragging = true
      mouseDragged(with: event)
    }
    override func mouseDragged(with event: NSEvent) {
      guard let slider else { return }
      let x = convert(event.locationInWindow, from: nil).x - gripOffset
      let fraction = min(1, max(0, (x - 12) / max(1, bounds.width - 24)))
      let next =
        ((slider.minimum + fraction * (slider.maximum - slider.minimum)) * 100).rounded() / 100
      if next != slider.value { slider.value = next }
    }
    override func mouseUp(with event: NSEvent) {
      mouseDragged(with: event)
      slider?.dragging = false
    }
  }
  func makeNSView(context: Context) -> Track { Track() }
  func updateNSView(_ view: Track, context: Context) { view.slider = self }
}

struct Marker: View {
  var pointer: Pointer
  var ink = CursorDot.ink
  var outlined = false

  // One drawing for the selector, the enlarged preview and the real hotspot.
  static func drawPaw(_ g: CGContext, in bounds: CGRect, color: CGColor, outlined: Bool) {
    g.saveGState()
    defer { g.restoreGState() }
    g.translateBy(x: bounds.midX, y: bounds.midY)
    g.scaleBy(x: bounds.width / 50, y: bounds.height / 50)
    let paw = CGMutablePath()
    for sign: CGFloat in [-1, 1] {
      for (x, y, angle) in [(6.6, -12.4, 0.13), (17.6, -4.0, 0.48)] {
        paw.addEllipse(
          in: CGRect(x: -5.3, y: -7.3, width: 10.6, height: 14.6),
          transform: CGAffineTransform(translationX: x * sign, y: y).rotated(by: sign * angle))
      }
    }
    paw.move(to: CGPoint(x: -10, y: 8))
    paw.addCurve(
      to: CGPoint(x: 10, y: 8), control1: CGPoint(x: -12, y: -6), control2: CGPoint(x: 12, y: -6))
    paw.addCurve(
      to: CGPoint(x: 5, y: 18), control1: CGPoint(x: 20, y: 13), control2: CGPoint(x: 13, y: 24))
    paw.addCurve(
      to: CGPoint(x: -5, y: 18), control1: CGPoint(x: 3, y: 22), control2: CGPoint(x: -3, y: 22))
    paw.addCurve(
      to: CGPoint(x: -10, y: 8), control1: CGPoint(x: -13, y: 24), control2: CGPoint(x: -20, y: 13))
    paw.closeSubpath()
    if outlined {
      g.setStrokeColor(NSColor.white.cgColor)
      g.setLineWidth(4)
      g.setLineJoin(.round)
      g.addPath(paw)
      g.strokePath()
    }
    g.setFillColor(color)
    g.addPath(paw)
    g.fillPath()
    g.setFillColor(NSColor.white.cgColor)
    g.fillEllipse(in: CGRect(x: -2.9, y: 5.1, width: 5.8, height: 5.8))
  }

  var body: some View {
    Canvas { context, size in
      context.withCGContext { g in
        let rect = CGRect(origin: .zero, size: size)
        switch pointer {
        case .paw: Self.drawPaw(g, in: rect, color: ink.cgColor, outlined: outlined)
        case .system:
          g.scaleBy(x: size.width / 50, y: size.height / 50)
          g.move(to: CGPoint(x: 14, y: 7))
          for (x, y) in [(35, 29), (26, 29), (30, 40), (25, 42), (21, 31), (14, 38)] {
            g.addLine(to: CGPoint(x: x, y: y))
          }
          g.closePath()
          g.setFillColor(NSColor.white.cgColor)
          g.setStrokeColor(NSColor(hex: "#282828").cgColor)
          g.setLineWidth(2.4)
          g.setLineJoin(.round)
          g.drawPath(using: .fillStroke)
        default:
          g.setFillColor(NSColor.white.cgColor)
          g.fillEllipse(in: rect)
          g.setFillColor(ink.cgColor)
          g.fillEllipse(in: outlined ? rect.insetBy(dx: 2.7, dy: 2.7) : rect)
        }
      }
    }
  }
}

struct BrandMark: View {
  private static let mark: NSImage =
    Bundle.main.url(forResource: "MenuBarIcon", withExtension: "png").flatMap(
      NSImage.init(contentsOf:))
    ?? NSImage(named: "AppIcon") ?? NSApp.applicationIconImage ?? NSImage()

  var body: some View {
    Image(nsImage: Self.mark)
      .resizable().interpolation(.high).scaledToFit()
      .frame(width: 47, height: 47)
      .frame(width: 34, height: 32)
      .accessibilityHidden(true)
  }
}

// Reserve the brand and the empty part of the header for window dragging.
// AppKit background dragging would also intercept controls inside the scroll view.
struct TitleDragRegion: NSViewRepresentable {
  final class Handle: NSView {
    override func mouseDown(with event: NSEvent) { window?.performDrag(with: event) }
  }
  func makeNSView(context: Context) -> Handle { Handle() }
  func updateNSView(_ view: Handle, context: Context) {}
}
