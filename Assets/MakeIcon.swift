import AppKit

// Keep a transparent margin around the cat on the macOS icon grid.
let source = NSImage(contentsOfFile: "Assets/AppIcon.png")!
let image = NSBitmapImageRep(
  bitmapDataPlanes: nil, pixelsWide: 1024, pixelsHigh: 1024,
  bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
  bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: image)
NSGraphicsContext.current?.cgContext.clear(NSRect(x: 0, y: 0, width: 1024, height: 1024))
NSGraphicsContext.current?.imageInterpolation = .high
source.draw(in: NSRect(x: 100, y: 100, width: 824, height: 824))
try image.representation(using: .png, properties: [:])!.write(
  to: URL(fileURLWithPath: CommandLine.arguments[1]))
