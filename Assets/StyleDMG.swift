import Darwin
import Foundation

// Deterministic macOS DMG Finder layout writer (no Finder GUI or AppleScript needed).
// Writes a Buddy-Allocator + B-Tree .DS_Store matching modern macOS Finder (including
// pBBk/pBB0 bookmark chunks + icvp backgroundImageAlias), sets the custom volume icon
// flag, and hides internal DMG metadata so local builds and headless CI match identically.

private enum Endian {
  static func u16(_ v: UInt16) -> Data {
    var be = v.bigEndian
    return Data(bytes: &be, count: 2)
  }
  static func u32(_ v: UInt32) -> Data {
    var be = v.bigEndian
    return Data(bytes: &be, count: 4)
  }
  static func i16(_ v: Int16) -> Data {
    var be = v.bigEndian
    return Data(bytes: &be, count: 2)
  }
  static func fourCC(_ s: String) -> Data {
    let bytes = Array(s.utf8)
    precondition(bytes.count == 4, "FourCC must be 4 ASCII bytes: \(s)")
    return Data(bytes)
  }
  static func utf16BE(_ s: String) -> Data {
    var data = Data()
    data.reserveCapacity(s.utf16.count * 2)
    for unit in s.utf16 {
      data.append(u16(unit))
    }
    return data
  }
}

struct DSRecord {
  let filename: String
  let code: String
  let dataType: String
  let payload: Data

  static func blob(_ filename: String, _ code: String, _ bytes: Data) -> DSRecord {
    var p = Endian.u32(UInt32(bytes.count))
    p.append(bytes)
    return DSRecord(filename: filename, code: code, dataType: "blob", payload: p)
  }
  static func long(_ filename: String, _ code: String, _ value: UInt32) -> DSRecord {
    DSRecord(filename: filename, code: code, dataType: "long", payload: Endian.u32(value))
  }
  static func shor(_ filename: String, _ code: String, _ value: UInt32) -> DSRecord {
    DSRecord(filename: filename, code: code, dataType: "shor", payload: Endian.u32(value))
  }
  static func type(_ filename: String, _ code: String, _ fourCC: String) -> DSRecord {
    DSRecord(filename: filename, code: code, dataType: "type", payload: Endian.fourCC(fourCC))
  }

  func encoded() -> Data {
    let nameData = Endian.utf16BE(filename)
    var out = Data()
    out.append(Endian.u32(UInt32(filename.utf16.count)))
    out.append(nameData)
    out.append(Endian.fourCC(code))
    out.append(Endian.fourCC(dataType))
    out.append(payload)
    return out
  }
}

private func compareRecords(_ a: DSRecord, _ b: DSRecord) -> Bool {
  let la = Array(a.filename.lowercased().utf16)
  let lb = Array(b.filename.lowercased().utf16)
  for (ua, ub) in zip(la, lb) where ua != ub {
    return ua < ub
  }
  if la.count != lb.count { return la.count < lb.count }
  return a.code < b.code
}

// Build a valid single-leaf .DS_Store Buddy Allocator file (16388 bytes).
private func buildDSStore(records: [DSRecord]) -> Data {
  let sorted = records.sorted(by: compareRecords)

  // Block 2 (4096B @ offset 0x1000): B-Tree leaf node (P=0).
  var leaf = Data()
  leaf.append(Endian.u32(0))
  leaf.append(Endian.u32(UInt32(sorted.count)))
  for r in sorted {
    leaf.append(r.encoded())
  }
  precondition(leaf.count <= 4096, "DS_Store leaf exceeds 4096 bytes (\(leaf.count))")
  leaf.append(Data(count: 4096 - leaf.count))

  // Block 1 (32B @ offset 0x0020): DSDB B-Tree superblock.
  var dsdb = Data()
  dsdb.append(Endian.u32(2))       // root node block id
  dsdb.append(Endian.u32(0))       // tree height (0 = single leaf)
  dsdb.append(Endian.u32(UInt32(sorted.count)))
  dsdb.append(Endian.u32(1))       // total nodes
  dsdb.append(Endian.u32(0x1000))  // page size
  dsdb.append(Data(count: 32 - dsdb.count))

  // Block 0 (2048B @ offset 0x2000): Buddy allocator root / TOC.
  // 16384-byte pool layout (relative to byte 4):
  //   0x0000 (32B)   : Bud1 header
  //   0x0020 (32B)   : Block 1 (DSDB) -> addr 0x0025
  //   0x0040..0x0FFF : free buddies k=6..11
  //   0x1000 (4096B) : Block 2 (Leaf) -> addr 0x100C
  //   0x2000 (2048B) : Block 0 (Root) -> addr 0x200B
  //   0x2800 (2048B) : free buddy k=11
  //   0x3000 (4096B) : free buddy k=12
  var root = Data()
  root.append(Endian.u32(3))
  root.append(Endian.u32(0))
  let blockAddrs: [UInt32] = [0x200B, 0x0025, 0x100C]
  for i in 0..<256 {
    root.append(Endian.u32(i < blockAddrs.count ? blockAddrs[i] : 0))
  }
  root.append(Endian.u32(1))
  root.append(UInt8(4))
  root.append(Endian.fourCC("DSDB"))
  root.append(Endian.u32(1))

  let freeLists: [Int: [UInt32]] = [
    6: [0x0040],
    7: [0x0080],
    8: [0x0100],
    9: [0x0200],
    10: [0x0400],
    11: [0x0800, 0x2800],
    12: [0x3000],
  ]
  for k in 0..<32 {
    let entries = freeLists[k] ?? []
    root.append(Endian.u32(UInt32(entries.count)))
    for offset in entries {
      root.append(Endian.u32(offset))
    }
  }
  precondition(root.count <= 2048, "DS_Store allocator root exceeds 2048 bytes")
  root.append(Data(count: 2048 - root.count))

  var file = Data(count: 4 + 0x4000)
  file.replaceSubrange(0..<4, with: Endian.u32(1))
  var hdr = Data()
  hdr.append(Endian.fourCC("Bud1"))
  hdr.append(Endian.u32(0x2000))
  hdr.append(Endian.u32(2048))
  hdr.append(Endian.u32(0x2000))
  hdr.append(Data(count: 16))
  file.replaceSubrange(4..<(4 + 32), with: hdr)
  file.replaceSubrange((4 + 0x0020)..<(4 + 0x0040), with: dsdb)
  file.replaceSubrange((4 + 0x1000)..<(4 + 0x2000), with: leaf)
  file.replaceSubrange((4 + 0x2000)..<(4 + 0x2800), with: root)
  return file
}

private func hfsDate(_ unixSeconds: Int) -> UInt32 {
  let hfsEpochOffset: Int64 = 2_082_844_800
  let value = Int64(unixSeconds) + hfsEpochOffset
  return UInt32(clamping: max(0, value))
}

private func volumeCreationDate(at path: String) -> UInt32 {
  if let date = try? URL(fileURLWithPath: path).resourceValues(forKeys: [.creationDateKey]).creationDate {
    return hfsDate(Int(date.timeIntervalSince1970))
  }
  return hfsDate(Int(Date().timeIntervalSince1970))
}

private func pascalString(_ s: String, maxBytes: Int, fixedTotal: Int) -> Data {
  let utf8 = Array(s.utf8.prefix(maxBytes))
  var out = Data([UInt8(utf8.count)])
  out.append(contentsOf: utf8)
  if out.count < fixedTotal {
    out.append(Data(count: fixedTotal - out.count))
  }
  return out
}

// Build a Mac Alias v2 record pointing to `/.background/background.tiff` on the mounted HFS+ volume.
private func makeBackgroundAlias(volumePath: String, volumeName: String, relDir: String, fileName: String) throws -> Data {
  let dirPath = (volumePath as NSString).appendingPathComponent(relDir)
  let filePath = (dirPath as NSString).appendingPathComponent(fileName)

  var dirStat = stat()
  var fileStat = stat()
  guard stat(dirPath, &dirStat) == 0, stat(filePath, &fileStat) == 0 else {
    throw NSError(domain: "StyleDMG", code: 2, userInfo: [NSLocalizedDescriptionKey: "Missing background image at \(filePath)"])
  }

  let volCrDate = volumeCreationDate(at: volumePath)
  let fileCrDate = hfsDate(fileStat.st_birthtimespec.tv_sec)
  let parentCNID = UInt32(truncatingIfNeeded: dirStat.st_ino)
  let targetCNID = UInt32(truncatingIfNeeded: fileStat.st_ino)

  var tags = Data()
  func appendTag(_ tag: Int16, _ value: Data) {
    tags.append(Endian.i16(tag))
    tags.append(Endian.u16(UInt16(value.count)))
    tags.append(value)
    if value.count % 2 == 1 {
      tags.append(0)
    }
  }

  appendTag(0, Data(relDir.utf8))
  appendTag(1, Endian.u32(2))
  appendTag(2, Data("\(volumeName):\(relDir):\(fileName)".utf8))

  var uniFile = Endian.u16(UInt16(fileName.utf16.count))
  uniFile.append(Endian.utf16BE(fileName))
  appendTag(14, uniFile)

  var uniVol = Endian.u16(UInt16(volumeName.utf16.count))
  uniVol.append(Endian.utf16BE(volumeName))
  appendTag(15, uniVol)

  // Leading slash matches native macOS Finder Alias v2 Tag 18.
  appendTag(18, Data("/\(relDir)/\(fileName)".utf8))
  appendTag(19, Data("/Volumes/\(volumeName)".utf8))
  tags.append(Endian.i16(-1))
  tags.append(Endian.u16(0))

  let totalSize = 150 + tags.count
  var alias = Data()
  alias.append(Endian.u32(0))
  alias.append(Endian.u16(UInt16(totalSize)))
  alias.append(Endian.u16(2))
  alias.append(Endian.u16(0))
  alias.append(pascalString(volumeName, maxBytes: 27, fixedTotal: 28))
  alias.append(Endian.u32(volCrDate))
  alias.append(contentsOf: Array("H+".utf8))
  alias.append(Endian.u16(5))
  alias.append(Endian.u32(parentCNID))
  alias.append(pascalString(fileName, maxBytes: 63, fixedTotal: 64))
  alias.append(Endian.u32(targetCNID))
  alias.append(Endian.u32(fileCrDate))
  alias.append(Endian.u32(0))
  alias.append(Endian.u32(0))
  alias.append(Endian.i16(-1))
  alias.append(Endian.i16(-1))
  alias.append(Endian.u32(0x0000_0D02))
  alias.append(Endian.u16(0))
  alias.append(Data(count: 10))
  precondition(alias.count == 150, "Alias v2 header must be 150 bytes, got \(alias.count)")
  alias.append(tags)
  return alias
}

private func setFinderFlags(at path: String, flags: UInt16) throws {
  var info = Data(count: 32)
  info[8] = UInt8((flags >> 8) & 0xFF)
  info[9] = UInt8(flags & 0xFF)
  let rc = path.withCString { cpath in
    info.withUnsafeBytes { raw in
      setxattr(cpath, "com.apple.FinderInfo", raw.baseAddress, raw.count, 0, 0)
    }
  }
  guard rc == 0 else {
    throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO)
  }
}

private func hideItem(at path: String) throws {
  var st = stat()
  if stat(path, &st) == 0 {
    _ = chflags(path, st.st_flags | UInt32(UF_HIDDEN))
  }
  try setFinderFlags(at: path, flags: 0x4000)  // kIsInvisible
}

private func makeIloc(x: UInt32, y: UInt32) -> Data {
  var d = Data()
  d.append(Endian.u32(x))
  d.append(Endian.u32(y))
  d.append(Endian.u32(0xFFFF_FFFF))
  d.append(Endian.u32(0xFFFF_0000))
  return d
}

private func makeFwi0(top: Int16, left: Int16, bottom: Int16, right: Int16) -> Data {
  var d = Data()
  d.append(Endian.i16(top))
  d.append(Endian.i16(left))
  d.append(Endian.i16(bottom))
  d.append(Endian.i16(right))
  d.append(Endian.fourCC("icnv"))
  d.append(Endian.u32(0))
  return d
}

private func bplist(_ obj: Any) throws -> Data {
  try PropertyListSerialization.data(fromPropertyList: obj, format: .binary, options: 0)
}

guard CommandLine.arguments.count >= 3 else {
  fputs("Usage: swift Assets/StyleDMG.swift <mountPoint> <volumeName>\n", stderr)
  exit(2)
}

let mountPoint = CommandLine.arguments[1]
let volumeName = CommandLine.arguments[2]

let bgDir = (mountPoint as NSString).appendingPathComponent(".background")
let bgFile = (bgDir as NSString).appendingPathComponent("background.tiff")
let volIcon = (mountPoint as NSString).appendingPathComponent(".VolumeIcon.icns")

// 1. Mark custom volume icon on the volume root and hide internal files.
if FileManager.default.fileExists(atPath: volIcon) {
  try setFinderFlags(at: mountPoint, flags: 0x0400)  // kHasCustomIcon
  try hideItem(at: volIcon)
}
if FileManager.default.fileExists(atPath: bgDir) {
  try hideItem(at: bgDir)
}

// 2. Create both native macOS Bookmark (pBBk/pBB0 chunks) and Alias v2 (icvp.backgroundImageAlias).
let aliasData = try makeBackgroundAlias(
  volumePath: mountPoint, volumeName: volumeName,
  relDir: ".background", fileName: "background.tiff")

let bgURL = URL(fileURLWithPath: bgFile)
let bookmarkData = try bgURL.bookmarkData(
  options: [], includingResourceValuesForKeys: nil, relativeTo: nil)

let winX = 220
let winY = 260
let contentW = 660
let contentH = 420
let titleBarH = 28

let bwsp: [String: Any] = [
  "ContainerShowSidebar": false,
  "ShowPathbar": false,
  "ShowSidebar": false,
  "ShowStatusBar": false,
  "ShowTabView": false,
  "ShowToolbar": false,
  "SidebarWidth": 0,
  "WindowBounds": "{{\(winX), \(winY)}, {\(contentW), \(contentH + titleBarH)}}",
]

let icvp: [String: Any] = [
  "arrangeBy": "none",
  "backgroundColorBlue": 0.918,
  "backgroundColorGreen": 0.918,
  "backgroundColorRed": 0.922,
  "backgroundImageAlias": aliasData,
  "backgroundType": 2,
  "gridOffsetX": 0.0,
  "gridOffsetY": 0.0,
  "gridSpacing": 100.0,
  "iconSize": 112.0,
  "labelOnBottom": true,
  "showIconPreview": true,
  "showItemInfo": false,
  "textSize": 13.0,
  "viewOptionsVersion": 1,
]

var records: [DSRecord] = [
  .blob(".", "bwsp", try bplist(bwsp)),
  .blob(".", "fwi0", makeFwi0(
    top: 140, left: Int16(winX),
    bottom: Int16(140 + contentH + titleBarH), right: Int16(winX + contentW))),
  .long(".", "fwsw", 0),
  .shor(".", "fwvh", UInt32(contentH)),
  .blob(".", "icvp", try bplist(icvp)),
  .long(".", "vSrn", 1),
  .type(".", "vstl", "icnv"),
  .blob("Applications", "Iloc", makeIloc(x: 484, y: 210)),
  .blob("猫猫光标.app", "Iloc", makeIloc(x: 176, y: 210)),
]

// Modern macOS Finder splits bookmark data across pBBk (first 1500B) and pBB0..pBB9 overflow chunks.
let chunkSize = 1500
let firstChunk = bookmarkData.prefix(chunkSize)
records.append(.blob(".", "pBBk", Data(firstChunk)))
var offset = firstChunk.count
var chunkIndex = 0
while offset < bookmarkData.count {
  let end = min(offset + chunkSize, bookmarkData.count)
  records.append(.blob(".", "pBB\(chunkIndex)", Data(bookmarkData[offset..<end])))
  offset = end
  chunkIndex += 1
}

let dsStorePath = (mountPoint as NSString).appendingPathComponent(".DS_Store")
try buildDSStore(records: records).write(to: URL(fileURLWithPath: dsStorePath))
try hideItem(at: dsStorePath)
print("Styled DMG volume '\(volumeName)' (\(records.count) .DS_Store records, alias \(aliasData.count)B, bookmark \(bookmarkData.count)B)")
