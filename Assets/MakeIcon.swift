import AppKit

// Render the macOS app icon on Apple's 824x824 squircle grid inside a 1024x1024 canvas:
// warm off-white backdrop + iconic honey-gold cushion + sleeping black cat.
let source = NSImage(contentsOfFile: "Assets/AppIcon.png")!
let canvasSize: CGFloat = 1024
let image = NSBitmapImageRep(
  bitmapDataPlanes: nil, pixelsWide: Int(canvasSize), pixelsHigh: Int(canvasSize),
  bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
  bytesPerRow: 0, bitsPerPixel: 0)!

let context = NSGraphicsContext(bitmapImageRep: image)!
NSGraphicsContext.current = context
let g = context.cgContext
let space = CGColorSpace(name: CGColorSpace.sRGB)!

g.clear(CGRect(x: 0, y: 0, width: canvasSize, height: canvasSize))
context.imageInterpolation = .high

let cardRect = CGRect(x: 100, y: 100, width: 824, height: 824)
let cornerRadius: CGFloat = 185.4
let squircle = NSBezierPath(roundedRect: cardRect, xRadius: cornerRadius, yRadius: cornerRadius)

// Soft outer grounding shadow inside the 100px Apple icon margin.
g.saveGState()
g.setShadow(
  offset: CGSize(width: 0, height: -12), blur: 24,
  color: CGColor(colorSpace: space, components: [0, 0, 0, 0.14])!)
NSColor.white.setFill()
squircle.fill()
g.restoreGState()

// Clip interior of the warm paper squircle.
g.saveGState()
squircle.addClip()

let topColor = CGColor(colorSpace: space, components: [1.0, 1.0, 1.0, 1.0])!
let bottomColor = CGColor(colorSpace: space, components: [242.0 / 255, 239.0 / 255, 232.0 / 255, 1.0])!
let gradient = CGGradient(colorsSpace: space, colors: [topColor, bottomColor] as CFArray, locations: [0, 1])!
g.drawLinearGradient(
  gradient,
  start: CGPoint(x: cardRect.midX, y: cardRect.maxY),
  end: CGPoint(x: cardRect.midX, y: cardRect.minY),
  options: [])

// Iconic honey-gold oval cushion (#EAB63B). AppKit origin is bottom-left.
let matWidth = cardRect.width * 0.78
let matHeight = cardRect.height * 0.35
let matCenterY = cardRect.midY - cardRect.height * 0.15
let matRect = CGRect(
  x: cardRect.midX - matWidth / 2, y: matCenterY - matHeight / 2,
  width: matWidth, height: matHeight)
g.setFillColor(CGColor(colorSpace: space, components: [234.0 / 255, 182.0 / 255, 59.0 / 255, 1.0])!)
g.fillEllipse(in: matRect)

// Draw sleeping black cat centered over the cushion.
let pad = cardRect.width * 0.085
let catRect = CGRect(
  x: cardRect.minX + pad,
  y: cardRect.minY + pad + cardRect.height * 0.02,
  width: cardRect.width - pad * 2,
  height: cardRect.height - pad * 2)
source.draw(in: catRect)

// Whisper-subtle inner rim so the warm-white icon stays crisp on bright surfaces.
let rimRect = cardRect.insetBy(dx: 2, dy: 2)
let rim = NSBezierPath(roundedRect: rimRect, xRadius: cornerRadius - 2, yRadius: cornerRadius - 2)
rim.lineWidth = 4
NSColor(srgbRed: 0, green: 0, blue: 0, alpha: 0.07).setStroke()
rim.stroke()
g.restoreGState()

try image.representation(using: .png, properties: [:])!.write(
  to: URL(fileURLWithPath: CommandLine.arguments[1]))
