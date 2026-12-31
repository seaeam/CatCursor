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

// Windows/native/pack.cjs reads these same swatches. An empty hex value
// restores the original coat, including its built-in lighting and markings.
struct FurOption {
  let zh, en, hex: String
  init(_ zh: String, _ en: String, _ hex: String) {
    self.zh = zh
    self.en = en
    self.hex = hex
  }

  static let cat = [
    FurOption("黑色", "Black", ""), FurOption("橘色", "Orange", "#F2983C"),
    FurOption("灰色", "Grey", "#969EAD"), FurOption("白色", "White", "#FAF8F2"),
    FurOption("奶油色", "Cream", "#F0DAB3"), FurOption("棕色", "Brown", "#987253"),
  ]
  static let tabby = [
    FurOption("黑色", "Black", "#19191C"), FurOption("橘色", "Orange", ""),
    FurOption("灰色", "Grey", "#969EAD"), FurOption("白色", "White", "#FAF8F2"),
    FurOption("奶油色", "Cream", "#F0DAB3"), FurOption("棕色", "Brown", "#987253"),
  ]
  static let dog = [
    FurOption("棕色", "Brown", ""), FurOption("金色", "Golden", "#E3AF5D"),
    FurOption("黑棕色", "Black and tan", "#2D2928"), FurOption("白色", "White", "#FAF8F2"),
    FurOption("灰色", "Grey", "#9EA4AB"), FurOption("赤色", "Red", "#BE5F32"),
  ]
  static let other = [
    FurOption("原色", "Original", ""), FurOption("奶油色", "Cream", "#F0DAB3"),
    FurOption("灰色", "Grey", "#969EAD"), FurOption("白色", "White", "#FAF8F2"),
    FurOption("棕色", "Brown", "#986A49"), FurOption("黑色", "Black", "#29272A"),
  ]
}

extension Pet {
  var swatches: [FurOption] {
    switch key {
    case "black": return FurOption.cat
    case "orange": return FurOption.tabby
    case "dog": return FurOption.dog
    default: return FurOption.other
    }
  }

  var defaultStripes: String {
    ["orange", "scottishFold", "munchkin", "bengal"].contains(key) ? "auto" : "off"
  }
  func drawerName(_ l: Language) -> String {
    switch key {
    case "black": return l("短毛猫", "Shorthair")
    case "dog": return l("小狗", "Dog")
    default: return name(l)
    }
  }
  var baseFur: String { key == "orange" ? "#EE8E35" : ink }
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
  @Published var playing: (name: String, start: Date, duration: Double, fromSleep: Bool)?
  @Published var fileError = false
  var defaults: UserDefaults { app.defaults }
  var l: Language { app.language }
  var pet: Pet { app.pet }
  var color: String { app.customColor }
  var stripes: String { defaults.string(forKey: "stripes." + pet.key) ?? pet.defaultStripes }
  private var pickerKey = ""
  private var colorRefresh: Timer?

  // The preview cache and the desktop renderer use one style key. Keep the
  // plain fur colour separate for the cursor dot, colour panel and presets.
  func style(_ animal: Pet) -> String {
    let fur = defaults.string(forKey: "color." + animal.key) ?? ""
    guard animal.family == .cats else { return fur }
    let marks = defaults.string(forKey: "stripes." + animal.key) ?? animal.defaultStripes
    return marks == animal.defaultStripes ? fur : fur + "|" + marks
  }

  func prepareColorPanel() {
    let picker = NSColorPanel.shared
    picker.animationBehavior = .none
    picker.isReleasedWhenClosed = false
    picker.showsAlpha = false
    picker.contentView?.superview?.layoutSubtreeIfNeeded()
    picker.displayIfNeeded()
    NotificationCenter.default.addObserver(
      self, selector: #selector(colorPanelClosed), name: NSWindow.willCloseNotification,
      object: picker)
  }

  func chooseColor(stripe: Bool = false) {
    let picker = NSColorPanel.shared
    flushColor()
    picker.setTarget(nil)
    picker.setAction(nil)
    let fur = color.isEmpty ? pet.baseFur : color
    picker.color = NSColor(hex: stripe && stripes.hasPrefix("#") ? stripes : fur)
    pickerKey = (stripe ? "stripes." : "color.") + pet.key
    picker.setTarget(self)
    picker.setAction(#selector(changeColor(_:)))
    picker.makeKeyAndOrderFront(nil)
  }

  @objc private func changeColor(_ picker: NSColorPanel) {
    guard !pickerKey.isEmpty else { return }
    let hex = picker.color.hex
    guard defaults.string(forKey: pickerKey) != hex else { return }
    // Save the latest value immediately, but redraw at most once per preview
    // frame. The colour wheel delivers many actions in tracking mode.
    defaults.set(hex, forKey: pickerKey)
    guard colorRefresh == nil else { return }
    let timer = Timer(timeInterval: 1.0 / 30, repeats: false) { [weak self] _ in
      self?.flushColor()
    }
    colorRefresh = timer
    RunLoop.main.add(timer, forMode: .common)
  }

  private func flushColor() {
    guard let timer = colorRefresh else { return }
    timer.invalidate()
    colorRefresh = nil
    refreshCoat()
  }

  private func refreshCoat() {
    app.updateCoat()
    if !app.paused { app.mouseActivity() }
    objectWillChange.send()
  }

  @objc private func colorPanelClosed() {
    pickerKey = ""
    NSColorPanel.shared.setTarget(nil)
    NSColorPanel.shared.setAction(nil)
    flushColor()
  }

  func dismissColorPanel() {
    guard !pickerKey.isEmpty else { return }
    colorPanelClosed()
    NSColorPanel.shared.orderOut(nil)
  }

  var shading: Bool { defaults.bool(forKey: "shading") }

  func open(_ destination: Drawer?) {
    if drawer == .pets { dismissColorPanel() }
    let reduced = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    withAnimation(reduced ? nil : PetMotion.drawer) {
      if destination == .pets { family = pet.family }
      if destination == .settings && drawer != .settings { tab = .cursor }
      drawer = drawer == destination ? nil : destination
    }
  }

  func wakePreview(at time: Date) {
    guard let action = playing, action.name == "sleep" else { return }
    let elapsed = time.timeIntervalSince(action.start)
    // Ignore release jitter and the short blends to and from the seated pose.
    if elapsed > 0.18 && elapsed < action.duration - 0.14 { play("wake", fromSleep: true) }
  }

  func play(_ name: String, fromSleep: Bool = false) {
    guard let info = try? app.clipInfo(name) else { return }
    let start = Date()
    playing = (name, start, info.duration, fromSleep)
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
    if key == "coat" || key == pickerKey { dismissColorPanel() }
    if key == "coat" {
      app.sounds.stop()
      playing = nil
    }
    if key.hasPrefix("color.") || key.hasPrefix("stripes.") {
      refreshCoat()
    } else if key == "scale" {
      app.mouseActivity()
      app.drawFrame()
      objectWillChange.send()
    } else if key == "opacity" {
      app.updateOpacity()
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
    var stripes: String?
    var valid: Bool {
      Pet.all.contains { $0.key == coat }
        && (color.isEmpty
          || color.range(of: "^#[0-9a-fA-F]{6}$", options: .regularExpression) != nil)
        && (stripes == nil || stripes == "auto" || stripes == "off"
          || stripes?.range(of: "^#[0-9a-fA-F]{6}$", options: .regularExpression) != nil)
        && (0.55...1.16).contains(scale) && (0.1...1).contains(opacity)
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
      defaults.set(preset.stripes, forKey: "stripes." + preset.coat)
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
          opacity: defaults.double(forKey: "opacity"),
          stripes: stripes == pet.defaultStripes ? nil : stripes)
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
    let pets = NSMenu()
    for family in Family.allCases {
      let group = NSMenu()
      for (index, animal) in Pet.all.enumerated() where animal.family == family {
        let entry = group.addItem(
          withTitle: animal.name(l), action: #selector(selectPet(_:)), keyEquivalent: "")
        entry.target = self
        entry.tag = index
        entry.state = animal.key == pet.key ? .on : .off
      }
      let item = pets.addItem(withTitle: family.title(l), action: nil, keyEquivalent: "")
      item.state = pet.family == family ? .on : .off
      item.submenu = group
    }
    m.addItem(withTitle: l("宠物", "Pets"), action: nil, keyEquivalent: "").submenu = pets
    m.addItem(.separator())
    add(l("退出猫猫光标", "Quit Cat cursor"), #selector(quit))
    status.menu = m
    if settings != nil { preferences.objectWillChange.send() }
  }

  @objc func previewClip(_ sender: NSMenuItem) {
    guard !paused, let name = sender.representedObject as? String else { return }
    previewUntil = now + ((try? clipInfo(name).duration) ?? 0)
    mouseActivity()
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
    window.acceptsMouseMovedEvents = true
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
    preferences.dismissColorPanel()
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
