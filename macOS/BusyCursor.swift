import AppKit

// AppKit exposes the global cursor image, but no public wait-cursor identifier.
// Sample only the cursor, including while the overlay hides the system pointer.
struct BusyCursor {
  private var nextSample = 0.0
  private var busy = false
  private(set) var overText = false
  private static let textImages = [NSCursor.iBeam, .iBeamCursorForVerticalLayout]
    .compactMap { $0.image.tiffRepresentation }

  mutating func read(
    at time: TimeInterval, checkText: Bool = false,
    cursor: () -> NSCursor? = { NSCursor.currentSystem }
  )
    -> Bool
  {
    if time >= nextSample {
      nextSample = time + 0.05
      let image = cursor()?.image
      overText =
        checkText && (image?.tiffRepresentation.map { Self.textImages.contains($0) } ?? false)
      busy = image.map(Self.isBusy) ?? false
    }
    return busy
  }

  static func isBusy(_ image: NSImage) -> Bool {
    guard var source = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
      return false
    }
    // Some system cursors supply all 15 frames in one vertical strip.
    if source.height > 3 * source.width && source.height.isMultiple(of: 15),
      let frame = source.cropping(
        to: CGRect(x: 0, y: 0, width: source.width, height: source.height / 15))
    {
      source = frame
    }
    let side = 32
    guard
      let context = CGContext(
        data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4,
        space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
          | CGBitmapInfo.byteOrder32Big.rawValue
      ), let data = context.data?.assumingMemoryBound(to: UInt8.self)
    else { return false }
    defer { withExtendedLifetime(context) {} }
    let scale = CGFloat(side) / CGFloat(max(source.width, source.height))
    context.draw(
      source,
      in: CGRect(
        x: 0, y: 0, width: CGFloat(source.width) * scale, height: CGFloat(source.height) * scale))

    // The progress arrow has a cyan disk below the tip. The spinning wait
    // cursor has a multicolour wheel. A single coloured badge is insufficient.
    var left = side
    var right = 0
    var top = side
    var bottom = 0
    var count = 0
    var blue = 0
    var red = 0
    var green = 0
    var indigo = 0
    for y in 0..<side {
      for x in 0..<side {
        let i = (y * side + x) * 4
        guard data[i + 3] > 140 else { continue }
        let r = Int(data[i])
        let g = Int(data[i + 1])
        let b = Int(data[i + 2])
        guard max(r, g, b) - min(r, g, b) > 55 else { continue }
        left = min(left, x)
        right = max(right, x)
        top = min(top, y)
        bottom = max(bottom, y)
        count += 1
        if b > r + 45 && g > r + 24 && b + 12 >= g { blue += 1 }
        if r > max(b, g) + 20 { red += 1 }
        if g > max(r, b) + 20 { green += 1 }
        if b > max(r, g) + 20 { indigo += 1 }
      }
    }
    let width = right - left + 1
    let height = bottom - top + 1
    guard min(width, height) >= 9, max(width, height) * 4 <= min(width, height) * 5,
      count * 2 >= width * height
    else { return false }
    return (blue * 4 >= count * 3 && top >= side / 3)
      || min(red, green, indigo) >= max(5, count / 16)
  }
}
