import ServiceManagement
import SwiftUI
import UniformTypeIdentifiers

let motionClips = [
  ("idle", "站立"), ("walk", "走路"), ("run", "奔跑"), ("sit", "坐下"),
  ("loading", "加载"), ("lieDown", "趴下"), ("sleep", "睡觉"), ("wake", "醒来"),
  ("pawLeft", "左爪"), ("pawRight", "右爪"), ("pawBoth", "双爪"),
  ("spinFall", "转晕摔倒"), ("purr360", "开心转圈"), ("stretch", "伸展"),
  ("meow", "叫一声"), ("roll", "翻滚"),
]

enum Drawer { case pets, settings, states }
enum SettingsTab: Int { case cursor, actions, general }

struct Language {
  let chinese: Bool
  init(_ preference: String?) {
    chinese = (preference ?? Locale.preferredLanguages.first ?? "en").hasPrefix("zh")
  }
  func callAsFunction(_ zh: String, _ en: String) -> String { chinese ? zh : en }

  func clipName(_ key: String) -> String {
    let names = [
      "Stand", "Walk", "Run", "Sit", "Loading", "Lie down", "Sleep", "Wake up",
      "Left paw", "Right paw", "Both paws", "Tumble", "Spin", "Stretch", "Call", "Roll",
    ]
    guard let index = motionClips.firstIndex(where: { $0.0 == key }) else { return key }
    return self(motionClips[index].1, names[index])
  }
}

enum Family: Int, CaseIterable {
  case cats, dogs, spiders, small, wild
  func title(_ l: Language) -> String {
    switch self {
    case .cats: return l("猫咪", "Cats")
    case .dogs: return l("狗狗", "Dogs")
    case .spiders: return l("蜘蛛", "Spiders")
    case .small: return l("小宠", "Small pets")
    case .wild: return l("野生", "Wild")
    }
  }
}

extension Pet {
  var family: Family {
    switch key {
    case "black", "orange": return .cats
    case "hamster", "rabbit": return .small
    case "spider": return .spiders
    case "panda", "fox", "crab": return .wild
    default: return .dogs
    }
  }

  func name(_ l: Language) -> String {
    let names = [
      "black": "Shorthair", "orange": "Tabby", "dog": "Brown dog", "pug": "Pug",
      "dachshund": "Dachshund", "golden": "Golden", "hamster": "Hamster",
      "rabbit": "Rabbit", "spider": "Spider", "panda": "Red panda", "fox": "Fox", "crab": "Crab",
    ]
    return l(title, names[key] ?? key)
  }

  var ink: String {
    switch key {
    case "orange": return "#B4520F"
    case "fox": return "#DB6224"
    case "panda": return "#AF4729"
    case "crab": return "#F15F41"
    case "spider": return "#302542"
    case "pug": return "#9C8260"
    case "golden", "hamster": return "#DA9A40"
    case "rabbit": return "#78828F"
    case "dog": return "#93603C"
    default: return "#050505"
    }
  }
}

// Keep routing and preview state alive when the menu changes or a file sheet closes.
final class SettingsModel: ObservableObject {
  unowned let app: App
  init(_ app: App) { self.app = app }
  var renderer = PreviewRenderer()
  var snapshot: Bool { app.args.contains("--self-test") }
  @Published var visible = true
  @Published var drawer: Drawer?
  @Published var tab = SettingsTab.cursor
  @Published var showUpdateRow = 0
  @Published var family = Family.cats
  @Published var playing: (name: String, start: Date, duration: Double)?
  @Published var fileError = false
  var defaults: UserDefaults { app.defaults }
  var l: Language { app.language }
  var pet: Pet { app.pet }
  var color: String { app.customColor }
  var shading: Bool { defaults.bool(forKey: "shading") }

  func open(_ destination: Drawer?) {
    let reduced = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    withAnimation(reduced ? nil : PetMotion.drawer) {
      if destination == .pets { family = pet.family }
      if destination == .settings && drawer != .settings { tab = .cursor }
      drawer = drawer == destination ? nil : destination
    }
  }

  func play(_ name: String) {
    guard let info = try? app.clipInfo(name) else { return }
    let start = Date()
    playing = (name, start, info.duration)
    DispatchQueue.main.asyncAfter(deadline: .now() + info.duration) { [weak self] in
      guard self?.playing?.start == start else { return }
      self?.playing = nil
    }
    if app.soundEnabled && app.volume.audible && !app.paused && name == "meow" {
      app.sounds.call(pet, up: true)
    }
  }

  func set(_ key: String, _ value: Any) {
    defaults.set(value, forKey: key)
    if key == "checkUpdates" || key == "installUpdates" {
      if key == "checkUpdates" && !defaults.bool(forKey: key) {
        defaults.set(false, forKey: "installUpdates")
      }
      if key == "installUpdates" && defaults.bool(forKey: key) {
        defaults.set(true, forKey: "checkUpdates")
      }
      app.updates.schedule()
      objectWillChange.send()
      return
    }
    if key == "coat" {
      app.sounds.stop()
      playing = nil
    }
    if key == "opacity" {
      app.panel.alphaValue = defaults.double(forKey: key)
      objectWillChange.send()
    } else if key == "soundVolume" {
      app.sounds.gain = defaults.float(forKey: key)
      objectWillChange.send()
    } else {
      app.apply()
    }
  }
  func toggle(_ key: String) -> Binding<Bool> {
    Binding(get: { self.defaults.bool(forKey: key) }, set: { self.set(key, $0) })
  }
  func number(_ key: String) -> Binding<Double> {
    Binding(get: { self.defaults.double(forKey: key) }, set: { self.set(key, $0) })
  }

  // A .catcursor preset contains only a known rig and its appearance, never scripts.
  struct Preset: Codable {
    var coat: String
    var color: String
    var shading: Bool
    var scale: Double
    var opacity: Double
    var valid: Bool {
      Pet.all.contains { $0.key == coat }
        && (color.isEmpty
          || color.range(of: "^#[0-9a-fA-F]{6}$", options: .regularExpression) != nil)
        && [0.55, Pet.mediumScale, 1.16].contains(scale) && (0.1...1).contains(opacity)
    }
  }

  func load(_ url: URL) {
    do {
      guard url.isFileURL, url.pathExtension.lowercased() == "catcursor",
        let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize, size <= 4096
      else { throw CocoaError(.fileReadCorruptFile) }
      let preset = try JSONDecoder().decode(Preset.self, from: Data(contentsOf: url))
      guard preset.valid else { throw CocoaError(.fileReadCorruptFile) }
      defaults.set(preset.color, forKey: "color." + preset.coat)
      defaults.set(preset.shading, forKey: "shading")
      defaults.set(preset.scale, forKey: "scale")
      defaults.set(preset.opacity, forKey: "opacity")
      set("coat", preset.coat)
      family = pet.family
    } catch { fileError = true }
  }

  func filePanel(save: Bool) {
    guard let window = app.settings else { return }
    let panel = save ? NSSavePanel() : NSOpenPanel()
    panel.allowedContentTypes = [UTType(filenameExtension: "catcursor") ?? .data]
    panel.nameFieldStringValue = pet.key + ".catcursor"
    panel.beginSheetModal(for: window) { [self] result in
      guard result == .OK, let url = panel.url else { return }
      guard save else {
        load(url)
        return
      }
      do {
        let preset = Preset(
          coat: pet.key, color: color, shading: shading,
          scale: defaults.double(forKey: "scale"),
          opacity: defaults.double(forKey: "opacity"))
        try JSONEncoder().encode(preset).write(to: url, options: .atomic)
      } catch { fileError = true }
    }
  }
}

final class SettingsWindow: NSWindow {
  override var canBecomeKey: Bool { true }
  override var canBecomeMain: Bool { true }
  var dismiss: (() -> Void)?
  override func performKeyEquivalent(with event: NSEvent) -> Bool {
    if event.modifierFlags.intersection(.deviceIndependentFlagsMask) == .command {
      switch event.charactersIgnoringModifiers {
      case "w":
        close()
        return true
      case "m":
        miniaturize(nil)
        return true
      default: break
      }
    }
    if event.keyCode == 53 {
      dismiss?()
      return true
    }
    return super.performKeyEquivalent(with: event)
  }
}

extension App: NSWindowDelegate {
  var language: Language { Language(defaults.string(forKey: "language")) }
  var customColor: String { defaults.string(forKey: "color." + pet.key) ?? "" }

  func chooseShortcut() {
    let choices = NSMenu()
    for index in Array(Shortcut.options.indices) + [-1] {
      let title = index == -1 ? language("关闭", "Off") : Shortcut.options[index].0
      let item = choices.addItem(
        withTitle: title, action: #selector(changeShortcut(_:)), keyEquivalent: "")
      item.target = self
      item.tag = index
      item.state = index == shortcut.index ? .on : .off
    }
    choices.popUp(positioning: nil, at: NSEvent.mouseLocation, in: nil)
  }
  @objc func changeShortcut(_ sender: NSMenuItem) {
    preferences.set("hotkey", sender.tag)
  }

  func chooseColor() {
    let picker = NSColorPanel.shared
    picker.showsAlpha = false
    picker.color = NSColor(hex: customColor.isEmpty ? pet.ink : customColor)
    picker.setTarget(self)
    picker.setAction(#selector(changeColor(_:)))
    picker.makeKeyAndOrderFront(nil)
  }
  @objc func changeColor(_ picker: NSColorPanel) {
    preferences.set("color." + pet.key, picker.color.hex)
  }

  func menu() {
    let l = language
    let m = NSMenu()
    func add(_ title: String, _ action: Selector, _ checked: Bool = false) {
      let item = m.addItem(withTitle: title, action: action, keyEquivalent: "")
      item.target = self
      item.state = checked ? .on : .off
    }
    add(l("设置…", "Settings…"), #selector(openSettings))
    m.items.first?.keyEquivalent = ","
    let updateTitle = updates.state.canInstall
      ? l("立即更新到 v\(updates.version)", "Update to v\(updates.version)")
      : updates.state.busy ? updates.button : l("检查更新…", "Check for updates…")
    add(updateTitle, #selector(showUpdates))
    add(
      paused ? l("恢复猫猫光标", "Resume Cat cursor") : l("暂停并恢复系统光标", "Pause and restore pointer"),
      #selector(toggle))
    if remote.active {
      m.addItem(
        withTitle: l("远程输入 · 已保留系统指针", "Remote input · System pointer visible"), action: nil,
        keyEquivalent: "")
    }
    m.addItem(.separator())
    let clips = NSMenu()
    for (key, _) in motionClips where key != "loading" {
      let item = clips.addItem(
        withTitle: l.clipName(key), action: #selector(previewClip(_:)), keyEquivalent: "")
      item.target = self
      item.representedObject = key
    }
    let preview = m.addItem(withTitle: l("动作预览", "Preview actions"), action: nil, keyEquivalent: "")
    preview.submenu = clips
    preview.isEnabled = !paused
    add(l("拖动时推毛线球", "Push yarn while dragging"), #selector(toggleYarn), dragYarn)
    m.addItem(.separator())
    add(l("低占用模式（60 帧）", "Low power mode (60 FPS)"), #selector(togglePower), lowPower)
    add(l("动物音效", "Sounds"), #selector(toggleSounds), soundEnabled)
    add(
      l("登录时启动", "Open at login"), #selector(toggleLogin), SMAppService.mainApp.status == .enabled)
    m.addItem(.separator())
    for (index, animal) in Pet.all.enumerated() {
      add(animal.name(l), #selector(selectPet(_:)), animal.key == pet.key)
      m.items.last?.tag = index
    }
    m.addItem(.separator())
    add(l("退出猫猫光标", "Quit Cat cursor"), #selector(quit))
    status.menu = m
    if settings != nil { preferences.objectWillChange.send() }
  }

  @objc func previewClip(_ sender: NSMenuItem) {
    guard !paused, let name = sender.representedObject as? String else { return }
    wake()
    drawFrame("preview:" + name, testLeft: false)
  }

  @objc func toggleYarn() { preferences.set("dragYarn", !dragYarn) }
  @objc func selectPet(_ sender: NSMenuItem) {
    preferences.set("coat", Pet.all[sender.tag].key)
    preferences.family = pet.family
  }
  @objc func togglePower() { preferences.set("lowPower", !lowPower) }
  @objc func toggleSounds() { preferences.set("sounds", !soundEnabled) }
  @objc func toggleLogin() {
    let service = SMAppService.mainApp
    do {
      switch service.status {
      case .enabled: try service.unregister()
      case .requiresApproval: SMAppService.openSystemSettingsLoginItems()
      default:
        try service.register()
        if service.status == .requiresApproval { SMAppService.openSystemSettingsLoginItems() }
      }
    } catch {
      NSAlert(error: error).runModal()
    }
    menu()
  }

  func makeSettingsWindow() -> SettingsWindow {
    let bounds = NSScreen.main?.visibleFrame.size ?? Preferences.size
    let scale = min(
      1, bounds.width / Preferences.size.width, bounds.height / Preferences.size.height)
    let rect = NSRect(x: 0, y: 0, width: 953 * scale, height: 640 * scale)
    let window = SettingsWindow(
      contentRect: rect,
      styleMask: [.titled, .fullSizeContentView, .miniaturizable, .closable, .resizable],
      backing: .buffered, defer: false)
    window.title = language("猫猫光标设置", "Cat cursor settings")
    window.isReleasedWhenClosed = false
    window.titlebarAppearsTransparent = true
    window.titleVisibility = .hidden
    window.titlebarSeparatorStyle = .none
    window.appearance = NSAppearance(named: .aqua)
    window.collectionBehavior = [.fullScreenNone]
    window.contentAspectRatio = Preferences.size
    window.contentMinSize = NSSize(width: 953 * 0.78, height: 640 * 0.78)
    window.isOpaque = true
    window.hasShadow = true
    window.backgroundColor = NSColor(hex: "#EAEAEA")
    window.isMovableByWindowBackground = false
    window.delegate = self
    window.dismiss = { [weak self] in
      guard let self else { return }
      if preferences.drawer != nil { preferences.open(nil) } else { settings?.close() }
    }
    let host = NSHostingView(rootView: SettingsCanvas(model: preferences))
    host.sizingOptions = []
    host.frame = rect
    window.contentView = host
    window.center()
    return window
  }
  @objc func openSettings() {
    if settings == nil {
      // Start the VM and the first frame while AppKit lays out the window.
      preferences.renderer.draw(.seated(preferences)) { _ in }
      settings = makeSettingsWindow()
    }
    if settings?.isMiniaturized == true { settings?.deminiaturize(nil) }
    settings?.makeKeyAndOrderFront(nil)
    preferences.visible = settings?.occlusionState.contains(.visible) == true
    NSApp.activate(ignoringOtherApps: true)
  }

  func windowDidChangeOcclusionState(_ notification: Notification) {
    preferences.visible = settings?.occlusionState.contains(.visible) == true
  }

  func windowWillClose(_ notification: Notification) {
    if NSColorPanel.sharedColorPanelExists { NSColorPanel.shared.orderOut(nil) }
    preferences.drawer = nil
    preferences.playing = nil
    preferences.visible = false
    preferences.renderer = PreviewRenderer()
    settings = nil
  }

  func applicationDidBecomeActive(_ notification: Notification) {
    if settings?.isVisible == true { menu() }
  }
}
