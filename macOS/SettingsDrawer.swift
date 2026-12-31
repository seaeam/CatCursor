import ServiceManagement
import SwiftUI

struct SettingsDrawer: View {
  @ObservedObject var model: SettingsModel
  let drawer: Drawer
  @State private var dropping = false
  @State private var expanded = false
  @Environment(\.accessibilityReduceMotion) private var reduced
  private var l: Language { model.l }
  private var app: App { model.app }
  private var pet: Pet { model.pet }

  var body: some View {
    let card = RoundedRectangle(cornerRadius: 28, style: .circular)
    VStack(spacing: 0) {
      HStack {
        Text(
          drawer == .pets
            ? l("选择你的宠物", "Choose your animal")
            : drawer == .states ? l("全部动作", "All states") : l("设置", "Settings")
        )
        .font(.pet(19, bold: true)).tracking(-0.35)
        Spacer()
        Button {
          model.open(nil)
        } label: {
          Image(systemName: "xmark").font(.system(size: 16, weight: .bold))
            .frame(width: 26, height: 30)
        }.accessibilityLabel(l("关闭面板", "Close panel"))
      }.padding(.horizontal, 24).frame(height: 75)
      if drawer == .settings {
        Segments(
          labels: [l("指针", "Cursor"), l("动作", "Actions"), l("通用", "General")],
          selection: model.tab.rawValue
        ) { model.tab = SettingsTab(rawValue: $0) ?? .cursor }
        .padding(.horizontal, 24)
      } else if drawer == .pets {
        Segments(
          labels: Family.allCases.map { $0.title(l) }, selection: model.family.rawValue,
          compact: true
        ) {
          expanded = false
          model.family = Family(rawValue: $0) ?? .cats
        }
      }
      ScrollViewReader { reader in
        ScrollView {
          VStack(alignment: .leading, spacing: 12) {
            switch drawer {
            case .pets: pets
            case .settings:
              switch model.tab {
              case .cursor: cursor
              case .actions: actions
              case .general: general
              }
            case .states: states
            }
          }
          .frame(width: 275).padding(.top, 16).padding(.bottom, 24)
          .frame(maxWidth: .infinity)
        }
        .scrollIndicators(drawer == .pets ? .visible : .hidden)
        .id([
          drawer == .settings ? model.tab.rawValue : -1, drawer == .pets ? model.family.rawValue : -1,
        ])
        .transition(
          .asymmetric(insertion: .offset(y: 12).combined(with: .opacity), removal: .opacity))
        .onChange(of: model.showUpdateRow, initial: true) { _, request in
          guard request > 0, drawer == .settings, model.tab == .general else { return }
          reader.scrollTo("updates", anchor: .center)
          model.showUpdateRow = 0
        }
      }
    }
    .font(.pet(14.5))
    .background(Palette.paper)
    .clipShape(card)
    .overlay(card.strokeBorder(Palette.line))
    .shadow(color: .black.opacity(0.11), radius: 14, y: 8)
  }

  private var rule: some View { Rectangle().fill(Palette.line).frame(height: 1) }

  private func group<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
    VStack(alignment: .leading, spacing: 0) { content() }
      .padding(.horizontal, 16).padding(.vertical, 3)
      .background(Palette.gray, in: RoundedRectangle(cornerRadius: 20))
  }

  private func rowLabel(_ title: String, _ detail: String) -> some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(title).lineLimit(1).minimumScaleFactor(0.82)
      Text(detail).font(.pet(12.5)).foregroundStyle(Palette.muted)
        .fixedSize(horizontal: false, vertical: true)
    }
  }

  private func option(_ title: String, _ detail: String, _ key: String, disabled: Bool = false)
    -> some View
  {
    Toggle(isOn: model.toggle(key)) { rowLabel(title, detail) }
      .toggleStyle(PetSwitch()).padding(.vertical, 11).disabled(disabled).opacity(
        disabled ? 0.5 : 1)
  }

  @ViewBuilder private var cursor: some View {
    Text(l("标记鼠标点击的准确位置", "Marks the exact spot you click"))
      .foregroundStyle(Palette.muted).font(.pet(13.5))
    group {
      option(
        l("始终置顶", "Always in front"), l("宠物不会挡住点击标记", "Your animal never covers it"), "inFront")
      rule
      option(
        l("始终显示", "Show everywhere"),
        l("输入文字时也显示点击标记", "Also over text fields, beside the text cursor"), "showEverywhere")
      rule
      option(
        l("截图时显示宠物光标", "Show pet in screenshots"),
        l("包括点击标记和毛线球。部分截图工具可能忽略此设置。", "Includes the marker and yarn. Some tools may ignore this."),
        "showInCaptures"
      )
      .help(l("也适用于支持此设置的录屏和共享工具。", "Also applies to supported recording and screen sharing tools."))
    }
    HStack(spacing: 8) {
      ForEach([Pointer.paw, .dot, .system], id: \.self) { style in
        let active = app.pointer == style || (app.pointer == .both && style == .dot)
        let title =
          style == .paw
          ? l("爪印", "Paw print") : style == .dot ? l("圆点", "Dot") : l("系统指针", "Your own")
        Button {
          withAnimation(reduced ? nil : PetMotion.slide) { model.set("pointer", style.rawValue) }
        } label: {
          VStack(spacing: 0) {
            Marker(pointer: style)
              .frame(width: style == .dot ? 14 : 50, height: style == .dot ? 14 : 50)
              .frame(maxWidth: .infinity).frame(height: 71)
              .background(Palette.paper, in: RoundedRectangle(cornerRadius: 13))
              .padding(4)
            Text(title).font(.pet(13.2, bold: active)).lineLimit(1).minimumScaleFactor(0.85)
              .frame(height: 29).padding(.bottom, 4)
          }.background(
            active ? Palette.gold : Palette.paper, in: RoundedRectangle(cornerRadius: 16))
        }.accessibilityAddTraits(active ? .isSelected : [])
      }
    }.padding(.horizontal, 8).padding(.vertical, 16)
      .background(Palette.gray, in: RoundedRectangle(cornerRadius: 20))
    if app.pointer == .dot || app.pointer == .both {
      group {
        Toggle(
          isOn: Binding(
            get: { app.pointer == .both },
            set: {
              model.set("pointer", ($0 ? Pointer.both : .dot).rawValue)
            })
        ) {
          rowLabel(
            l("保留系统指针", "Keep system pointer"), l("同时显示圆点和系统指针", "Show the dot alongside it"))
        }.toggleStyle(PetSwitch()).padding(.vertical, 11)
      }
    }
  }

  @ViewBuilder private var actions: some View {
    group {
      option(
        l("点击时伸爪", "Click"), l("左右键分别使用不同的爪子", "Tap with the left or right paw"), "reactClicks")
      rule
      option(
        l("滚动时翻滚", "Scroll"), l("跟随滚轮或触控板的滚动", "Roll with the wheel or trackpad"), "reactScroll")
      rule
      option(
        l("拖动时推毛线球", "Push yarn"), l("松开鼠标后，毛线球会滚开", "Push a ball of yarn as you drag"), "dragYarn")
      rule
      option(
        l("响应音量键", "Volume keys"), l("调节系统音量时显示叫声气泡", "Call out when the volume changes"),
        "reactVolume")
    }
    Button {
      model.open(.states)
    } label: {
      HStack {
        Text(l("预览全部动作", "Preview all states")).font(.pet(14, bold: true))
        Spacer()
        Image(systemName: "chevron.right")
      }.padding(16).background(Palette.gray, in: Capsule())
    }
  }

  private var updates: some View {
    let updater = app.updates
    return group {
      HStack(spacing: 6) {
        rowLabel(l("软件更新", "Software update"), updater.detail)
        Spacer(minLength: 0)
        Button { updater.perform() } label: {
          Text(updater.button).font(.pet(13, bold: true)).lineLimit(1).minimumScaleFactor(0.84)
            .frame(width: l.chinese ? 92 : 102, height: 36)
            .background(updater.state.canInstall ? Palette.gold : Palette.paper, in: Capsule())
        }.disabled(updater.state.busy)
      }.padding(.vertical, 12)
      if updater.state.failed {
        Button {
          NSWorkspace.shared.open(URL(string: UpdatePackage.releases + "/latest")!)
        } label: {
          Text(l("前往发布页手动下载 ↗", "Download from GitHub ↗"))
            .font(.pet(12.5, bold: true)).padding(.bottom, 12)
        }
      }
      rule
      option(l("自动检查更新", "Check automatically"),
             l("每天后台检查一次", "Check once a day"), "checkUpdates")
      rule
      option(l("自动安装更新", "Install automatically"),
             l("发现新版后自动下载并重启", "Download and restart the app"), "installUpdates")
    }.id("updates")
  }

  @ViewBuilder private var general: some View {
    let service = SMAppService.mainApp.status
    let shortcut = app.testing ? model.defaults.integer(forKey: "hotkey") : app.shortcut.index
    group {
      option(l("动物音效", "Sounds"), l("播放宠物的叫声和互动音效", "The noises your animal makes"), "sounds")
      PetSlider(title: l("音量", "Volume"), value: model.number("soundVolume"))
        .padding(.bottom, 9)
      rule
      Toggle(isOn: Binding(get: { service == .enabled }, set: { _ in app.toggleLogin() })) {
        rowLabel(
          l("登录时启动", "Start with macOS"),
          service == .requiresApproval
            ? l("前往系统设置批准", "Approve in System Settings")
            : l("登录 Mac 时自动打开", "Opens when you sign in"))
      }.toggleStyle(PetSwitch()).padding(.vertical, 11)
      rule
      HStack {
        rowLabel(l("快捷键", "Hotkey"), l("开启或暂停宠物光标", "Turns it on and off"))
        Spacer()
        Button {
          app.chooseShortcut()
        } label: {
          Text(
            shortcut >= 0
              ? Shortcut.options[shortcut].0
              : model.defaults.integer(forKey: "hotkey") < 0
                ? l("关闭", "Off") : l("不可用", "Unavailable")
          )
          .font(.pet(13.5, bold: true)).frame(width: 100, height: 36)
          .background(Palette.paper, in: Capsule())
        }
      }.padding(.vertical, 12)
    }
    updates
    HStack {
      Text(l("界面语言", "Language"))
      Spacer()
      Segments(labels: ["中文", "English"], selection: l.chinese ? 0 : 1) {
        model.set("language", $0 == 0 ? "zh" : "en")
      }.frame(width: 158)
    }.padding(.leading, 16).padding(.trailing, 8).frame(height: 60)
      .background(Palette.gray, in: RoundedRectangle(cornerRadius: 20))
    group {
      option(
        l("低占用模式", "Low power mode"),
        l("最高 60 帧，睡着后降至 10 帧", "Limit to 60 FPS, 10 while asleep"), "lowPower")
      rule
      option(
        l("显示菜单栏图标", "Show menu bar icon"),
        l("隐藏后重新打开应用即可返回设置", "Reopen the app if the icon is hidden"), "showIcon")
    }
  }

  private var petGrid: some View {
    let choices = Pet.all.filter { $0.family == model.family }
    let row = Array(choices.prefix(3))
    let visible =
      pet.family == model.family && !row.contains(where: { $0.key == pet.key })
      ? Array(row.prefix(2)) + [pet] : row
    return VStack(spacing: 2) {
      LazyVGrid(
        columns: Array(repeating: GridItem(.fixed(77), spacing: 22), count: 3),
        spacing: 4
      ) {
        ForEach(expanded ? choices : visible, id: \.key) { animal in
          let selected = animal.key == pet.key
          let name = animal.drawerName(l)
          let longName = name.count > 12
          Button {
            model.set("coat", animal.key)
          } label: {
            VStack(spacing: 1) {
              ZStack(alignment: .bottom) {
                Ellipse().fill(selected ? Palette.gold : Palette.gray)
                  .frame(width: 77, height: 23)
                PetPicture(model: model, pet: animal, scale: 0.57)
                  .frame(width: 100, height: 58).offset(y: selected ? -7 : -4)
              }.frame(width: 77, height: 64)
              Text(longName ? name.replacingOccurrences(of: " ", with: "\n") : name)
                .font(.pet(longName ? 11.8 : 12.5, bold: selected)).multilineTextAlignment(.center)
                .lineLimit(2).fixedSize(horizontal: false, vertical: true)
                .frame(width: 92, height: 30, alignment: .top)
            }
            .contentShape(Rectangle())
          }.animation(reduced ? nil : PetMotion.snap, value: selected)
            .accessibilityLabel(name)
            .accessibilityAddTraits(selected ? .isSelected : [])
        }
      }
      if choices.count > 3 {
        Button {
          withAnimation(reduced ? nil : PetMotion.slide) { expanded.toggle() }
        } label: {
          HStack(spacing: 5) {
            Text(
              expanded
                ? l("收起", "Show less") : l("查看全部 \(choices.count) 只", "Show all \(choices.count)"))
            Image(systemName: expanded ? "chevron.up" : "chevron.down").font(
              .system(size: 10, weight: .bold))
          }.font(.pet(12, bold: true)).padding(.horizontal, 13).frame(height: 25)
            .background(Palette.gray, in: Capsule())
        }
      }
    }
  }

  private func swatch(_ hex: String?, size: CGFloat = 25) -> some View {
    Group {
      if let hex {
        Circle().fill(Color(nsColor: NSColor(hex: hex)))
      } else {
        Circle().fill(
          AngularGradient(colors: [.red, .yellow, .green, .blue, .purple, .red], center: .center))
      }
    }.frame(width: size, height: size).overlay(Circle().strokeBorder(Palette.line, lineWidth: 1.2))
  }

  private func choice(_ name: String, hex: String?, selected: Bool, action: @escaping () -> Void)
    -> some View
  {
    Button(action: action) {
      HStack(spacing: 8) {
        swatch(hex)
        Text(name).font(.pet(13, bold: selected)).lineLimit(1).minimumScaleFactor(0.8)
        Spacer(minLength: 0)
      }.padding(.horizontal, 8).frame(height: 39)
        .background(selected ? Palette.gold : .clear, in: Capsule())
    }.accessibilityAddTraits(selected ? .isSelected : [])
  }

  private var colours: some View {
    let palette = pet.swatches
    let custom = !palette.contains { $0.hex == model.color.uppercased() }
    return VStack(spacing: 5) {
      HStack {
        Text(l("\(pet.drawerName(l))配色", "\(pet.drawerName(l)) colours"))
          .font(.pet(15, bold: true)).lineLimit(1).minimumScaleFactor(0.8)
        Spacer(minLength: 4)
        Button {
          model.chooseColor()
        } label: {
          HStack(spacing: 5) {
            swatch(custom ? model.color : nil, size: 17)
            Text(l("自定义", "Custom")).font(.pet(12, bold: custom))
          }.padding(.horizontal, 9).frame(height: 27)
            .background(custom ? Palette.gold : Palette.gray, in: Capsule())
        }
      }
      LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 5) {
        ForEach(palette, id: \.hex) { option in
          choice(
            l(option.zh, option.en), hex: option.hex.isEmpty ? pet.baseFur : option.hex,
            selected: model.color.uppercased() == option.hex
          ) {
            model.set("color." + pet.key, option.hex)
          }
        }
      }.animation(reduced ? nil : PetMotion.snap, value: model.color)
    }
  }

  private var stripeOptions: some View {
    let enabled = model.stripes != "off"
    let custom = model.stripes.hasPrefix("#")
    let key = "stripes." + pet.key
    return VStack(spacing: 9) {
      Toggle(
        l("条纹", "Stripes"),
        isOn: Binding(get: { enabled }, set: { model.set(key, $0 ? "auto" : "off") })
      )
      .toggleStyle(PetSwitch()).padding(.horizontal, 7)
      if enabled {
        HStack(spacing: 6) {
          choice(
            l("随毛色", "Match fur"), hex: model.color.isEmpty ? pet.baseFur : model.color,
            selected: !custom
          ) {
            model.set(key, "auto")
          }
          choice(l("自定义", "Custom"), hex: custom ? model.stripes : nil, selected: custom) {
            model.chooseColor(stripe: true)
          }.background(Palette.paper, in: Capsule())
        }
      }
    }.padding(10).background(Palette.gray, in: RoundedRectangle(cornerRadius: 18))
      .animation(reduced ? nil : PetMotion.slide, value: enabled)
  }

  private var sizeControl: some View {
    let scale = model.number("scale")
    let percent = Int((scale.wrappedValue * 100).rounded())
    let label =
      [55: l("小", "Small"), 95: l("中", "Medium"), 116: l("大", "Large")][percent] ?? "\(percent)%"
    return VStack(spacing: 6) {
      HStack {
        Text(l("大小", "Size")).font(.pet(15, bold: true))
        Spacer()
        Text(label).monospacedDigit().foregroundStyle(Palette.muted)
      }
      HStack(spacing: 5) {
        PetPicture(model: model, pet: pet, scale: 0.28).frame(width: 32, height: 46).offset(y: -5)
        SliderTrack(value: scale, minimum: 0.55, maximum: 1.16, filled: false)
        PetPicture(model: model, pet: pet, scale: 0.55).frame(width: 52, height: 46)
      }
    }.padding(.top, 5)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(l("宠物大小", "Pet size")).accessibilityValue(label)
      .accessibilityAdjustableAction { direction in
        scale.wrappedValue = min(
          1.16, max(0.55, scale.wrappedValue + (direction == .increment ? 0.01 : -0.01)))
      }
  }

  @ViewBuilder private var pets: some View {
    petGrid
    colours
    if pet.family == .cats { stripeOptions }
    sizeControl
    group {
      option(l("光影", "Shading"), l("柔和的高光和阴影", "Soft light and shadow"), "shading")
    }.padding(.top, 4)
    group {
      PetSlider(title: l("不透明度", "Opacity"), value: model.number("opacity"), minimum: 0.1)
        .padding(.vertical, 12)
    }
    HStack(spacing: 4) {
      Text(l("拖入 .catcursor 文件", "Drop a .catcursor file here"))
        .font(.pet(13.5)).lineLimit(1).minimumScaleFactor(0.86)
      Spacer(minLength: 0)
      Button {
        model.filePanel(save: false)
      } label: {
        Text(l("添加文件", "Add file")).font(.pet(13, bold: true))
          .frame(width: 73, height: 36).background(Palette.paper, in: Capsule())
      }
    }
    .padding(.leading, 16).padding(.trailing, 12).frame(height: 59)
    .background(dropping ? Palette.gold : Palette.gray, in: RoundedRectangle(cornerRadius: 20))
    .dropDestination(for: URL.self) { urls, _ in
      guard let url = urls.first else { return false }
      model.load(url)
      return true
    } isTargeted: {
      dropping = $0
    }
    Button {
      model.filePanel(save: true)
    } label: {
      Text(l("导出宠物文件", "Export pet file")).font(.pet(14, bold: true))
        .frame(maxWidth: .infinity).frame(height: 43).background(Palette.gray, in: Capsule())
    }
  }

  private var states: some View {
    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 3), spacing: 8) {
      ForEach(motionClips, id: \.0) { key, _ in
        Button {
          model.play(key)
        } label: {
          VStack(spacing: 0) {
            PetPicture(model: model, pet: pet, clip: key, scale: 0.48).frame(width: 85, height: 60)
            Text(l.clipName(key)).font(.pet(12, bold: true)).lineLimit(1)
          }.padding(.bottom, 8).background(Palette.gray, in: RoundedRectangle(cornerRadius: 16))
        }
      }
    }
  }
}
