import AVFoundation
import AudioToolbox
import CoreAudio

// Read the default output's controls only. Reconnect on a route change without
// treating the new device's initial level as a volume adjustment.
final class OutputVolume {
  private let system = AudioObjectID(kAudioObjectSystemObject)
  private var device = AudioObjectID(kAudioObjectUnknown)
  private var controls = [AudioObjectPropertyAddress]()
  private var level: Float32?
  private var route = AudioObjectPropertyAddress(
    mSelector: kAudioHardwarePropertyDefaultOutputDevice,
    mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
  var changed: ((Bool) -> Void)?
  var silence: (() -> Void)?
  private(set) var audible = true
  private lazy var routeChanged: AudioObjectPropertyListenerBlock = { [weak self] _, _ in
    self?.connect()
  }
  private lazy var valueChanged: AudioObjectPropertyListenerBlock = { [weak self] _, _ in
    self?.sample()
  }

  private func read(_ object: AudioObjectID, _ address: AudioObjectPropertyAddress) -> UInt32? {
    var key = address
    var value: UInt32 = 0
    var size: UInt32 = 4
    guard AudioObjectHasProperty(object, &key),
      AudioObjectGetPropertyData(object, &key, 0, nil, &size, &value) == noErr
    else { return nil }
    return value
  }

  func start() {
    AudioObjectAddPropertyListenerBlock(system, &route, .main, routeChanged)
    connect()
  }

  func stop() {
    AudioObjectRemovePropertyListenerBlock(system, &route, .main, routeChanged)
    disconnect()
  }

  private func disconnect() {
    for var key in controls {
      AudioObjectRemovePropertyListenerBlock(device, &key, .main, valueChanged)
    }
    controls.removeAll()
    silence?()
    audible = true
    level = nil
  }

  private func connect() {
    disconnect()
    guard let id = read(system, route), id != kAudioObjectUnknown else { return }
    device = id
    func observe(_ selector: AudioObjectPropertySelector, _ channel: UInt32 = 0) {
      var key = AudioObjectPropertyAddress(
        mSelector: selector, mScope: kAudioDevicePropertyScopeOutput, mElement: channel)
      if read(id, key) != nil,
        AudioObjectAddPropertyListenerBlock(id, &key, .main, valueChanged) == noErr
      {
        controls.append(key)
      }
    }
    observe(kAudioHardwareServiceDeviceProperty_VirtualMainVolume)
    observe(kAudioDevicePropertyVolumeScalar)
    observe(kAudioDevicePropertyVolumeScalar, 1)
    observe(kAudioDevicePropertyVolumeScalar, 2)
    observe(kAudioDevicePropertyMute)
    sample()
  }

  private func sample() {
    guard read(system, route) == device else { return }
    var master: Float32?
    var channels = [Float32]()
    var muted = false
    for key in controls {
      guard let bits = read(device, key) else { continue }
      if key.mSelector == kAudioDevicePropertyMute {
        muted = bits != 0
      } else if key.mElement == 0 {
        if master == nil { master = Float32(bitPattern: bits) }
      } else {
        channels.append(Float32(bitPattern: bits))
      }
    }
    let value = master ?? channels.max()
    audible = !muted && (value ?? 1) > 0
    if !audible { silence?() }
    guard let current = value, current.isFinite else { return }
    let old = level
    level = current
    guard let old, abs(old - current) > 0.0001 else { return }
    changed?(current > old)
  }
}

struct Pet {
  static let mediumScale = 0.95
  let key: String
  let title: String
  let english: String
  let family: Family
  let ink: String
  let avatarY: Double
  let up: String
  let count: Int
  let down: String
  let happy: String

  init(
    _ key: String, _ title: String, _ english: String, _ family: Family, _ ink: String,
    _ avatarY: Double, _ up: String, _ count: Int, _ down: String, _ happy: String
  ) {
    self.key = key
    self.title = title
    self.english = english
    self.family = family
    self.ink = ink
    self.avatarY = avatarY
    self.up = up
    self.count = count
    self.down = down
    self.happy = happy
  }

  func name(_ l: Language) -> String { l(title, english) }

  // Windows/native/pack.cjs builds its native catalog from the same rows.
  // The first twelve positions also identify colours in pre-expansion Windows files.
  static let all = [
    Pet("black", "黑猫", "Shorthair", .cats, "#050505", 49, "meow", 4, "mew", "purr"),
    Pet("orange", "橘猫", "Tabby", .cats, "#B4520F", 49, "meow", 4, "mew", "purr"),
    Pet("dog", "棕色小狗", "Brown dog", .dogs, "#93603C", 49, "bark", 4, "boof", "pant"),
    Pet("pug", "巴哥犬", "Pug", .dogs, "#9C8260", 49, "arf", 3, "boof", "pant"),
    Pet("dachshund", "腊肠犬", "Dachshund", .dogs, "#050505", 49, "ruff", 3, "boof", "pant"),
    Pet("golden", "金毛", "Golden", .dogs, "#DA9A40", 49, "wuf", 3, "boof", "pant"),
    Pet("spider", "小蜘蛛", "Spider", .spiders, "#302542", 16, "peep", 2, "peep", "nibble"),
    Pet("hamster", "金丝熊", "Hamster", .small, "#DA9A40", 49, "squeak", 4, "peep", "nibble"),
    Pet("rabbit", "灰兔", "Rabbit", .small, "#78828F", 49, "thump", 3, "thumplow", "munch"),
    Pet("fox", "狐狸", "Fox", .wild, "#DB6224", 49, "arf", 3, "boof", "pant"),
    Pet("panda", "小熊猫", "Red panda", .wild, "#AF4729", 49, "wuf", 3, "boof", "pant"),
    Pet("crab", "螃蟹", "Crab", .wild, "#F15F41", 16, "peep", 2, "peep", "nibble"),
    Pet("scottishFold", "苏格兰折耳猫", "Scottish Fold", .cats, "#C7AF96", 44, "meow", 4, "mew", "purr"),
    Pet("japaneseBobtail", "日本短尾猫", "Japanese Bobtail", .cats, "#F9F1DF", 48, "meow", 4, "mew", "purr"),
    Pet("britishShorthair", "英国短毛猫", "British Shorthair", .cats, "#8496AC", 48, "meow", 4, "mew", "purr"),
    Pet("munchkin", "曼基康猫", "Munchkin", .cats, "#E7AD6A", 39, "meow", 4, "mew", "purr"),
    Pet("ragdoll", "布偶猫", "Ragdoll", .cats, "#F6E6CF", 49, "meow", 4, "mew", "purr"),
    Pet("bengal", "孟加拉豹猫", "Bengal", .cats, "#D58B45", 50, "meow", 4, "mew", "purr"),
    Pet("sphynx", "斯芬克斯猫", "Sphynx", .cats, "#E2AA9F", 51, "meow", 4, "mew", "purr"),
    Pet("persian", "波斯猫", "Persian", .cats, "#F9F1E7", 46, "meow", 4, "mew", "purr"),
    Pet("jackRussell", "杰克罗素梗", "Jack Russell", .dogs, "#FCF4E2", 46, "arf", 3, "boof", "pant"),
    Pet("borderCollie", "边境牧羊犬", "Border Collie", .dogs, "#30323D", 51, "bark", 4, "boof", "pant"),
    Pet("spitz", "尖嘴犬", "Spitz", .dogs, "#F2C37F", 48, "wuf", 3, "boof", "pant"),
    Pet("burgerHamster", "汉堡仓鼠", "Burger hamster", .small, "#EFB263", 35, "squeak", 4, "peep", "nibble"),
    Pet("axolotl", "美西螈", "Axolotl", .small, "#FFACC1", 28, "peep", 2, "peep", "nibble"),
    Pet("frog", "青蛙", "Frog", .small, "#79BF57", 30, "thump", 3, "thumplow", "nibble"),
    Pet("duck", "小黄鸭", "Duck", .small, "#FFD14F", 44, "peep", 2, "peep", "nibble"),
    Pet("hermitCrab", "寄居蟹", "Hermit crab", .small, "#F77A53", 25, "peep", 2, "peep", "nibble"),
    Pet("possum", "负鼠", "Possum", .wild, "#8C8996", 41, "squeak", 4, "peep", "nibble"),
    Pet("otter", "水獭", "Otter", .wild, "#976044", 43, "squeak", 4, "peep", "nibble"),
    Pet("capybara", "水豚", "Capybara", .wild, "#C18B5C", 40, "squeak", 4, "peep", "munch"),
    Pet("penguin", "企鹅", "Penguin", .wild, "#273753", 48, "peep", 2, "peep", "nibble"),
    Pet("giantPanda", "大熊猫", "Giant panda", .wild, "#F7F3DF", 47, "wuf", 3, "boof", "munch"),
    Pet("wolf", "灰狼", "Wolf", .wild, "#748598", 51, "ruff", 3, "boof", "pant"),
    Pet("lion", "狮子", "Lion", .wild, "#EFAE50", 47, "ruff", 3, "boof", "purr"),
    Pet("tiger", "老虎", "Tiger", .wild, "#F18A32", 48, "ruff", 3, "boof", "purr"),
  ]
}

final class PetSounds {
  var gain: Float = 0.6 {
    didSet {
      voice?.volume = gain
      happy?.volume = gain * 0.7
    }
  }
  private var voice: AVAudioPlayer?
  private var happy: AVAudioPlayer?
  private var lastCall = -Double.infinity

  static func player(_ name: String) -> AVAudioPlayer? {
    guard let url = Bundle.main.url(forResource: name, withExtension: "mp3", subdirectory: "Sounds")
    else { return nil }
    return try? AVAudioPlayer(contentsOf: url)
  }

  func call(_ pet: Pet, up: Bool) {
    let now = ProcessInfo.processInfo.systemUptime
    guard now - lastCall >= (up ? 0.7 : 0.35) else { return }
    lastCall = now
    let name =
      up
      ? pet.up + String(Int.random(in: 1...pet.count))
      : pet.down + String(Int.random(in: 1...2))
    voice?.stop()
    voice = Self.player(name)
    voice?.volume = gain
    voice?.play()
  }

  func turn(_ pet: Pet) {
    happy?.stop()
    happy = Self.player(pet.happy)
    if let happy, happy.duration > 0 { happy.numberOfLoops = Int(2.6 / happy.duration) }
    happy?.volume = gain * 0.7
    happy?.play()
  }

  func endTurn() {
    happy?.stop()
    happy = nil
  }

  func stop() {
    endTurn()
    voice?.stop()
    voice = nil
    lastCall = -Double.infinity
  }
}
