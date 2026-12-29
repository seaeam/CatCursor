import SwiftUI

// Keep the traffic lights at the system size while the canvas scales to fit
// the available screen. Supply the resulting pixel density to the live rig.
struct SettingsCanvas: View {
  @ObservedObject var model: SettingsModel
  @Environment(\.displayScale) var displayScale

  var body: some View {
    GeometryReader { geometry in
      let factor = min(
        geometry.size.width / Preferences.size.width,
        geometry.size.height / Preferences.size.height)
      Preferences(model: model)
        .environment(\.displayScale, min(4, displayScale * factor))
        .scaleEffect(factor)
        .position(x: geometry.size.width / 2, y: geometry.size.height / 2)
    }.background(Palette.gray).ignoresSafeArea()
  }
}

struct Preferences: View {
  static let size = CGSize(width: 953, height: 640)
  @ObservedObject var model: SettingsModel
  private var l: Language { model.l }
  private var open: Bool { model.drawer != nil }

  var body: some View {
    ZStack(alignment: .topLeading) {
      let frame = RoundedRectangle(cornerRadius: 28, style: .circular)
      frame.fill(Palette.gray)
      frame.strokeBorder(Palette.paper, lineWidth: 6)
      header.padding(.leading, 30).padding(.top, 11)
      if !open {
        welcome.padding(.leading, 30).padding(.top, 85)
          .transition(.offset(x: -58).combined(with: .opacity))
      }
      Stage(model: model).position(x: open ? 304 : 649, y: 305)
      actions.position(x: open ? 304 : 649, y: 519)
      if let drawer = model.drawer {
        SettingsDrawer(model: model, drawer: drawer)
          .frame(width: 323, height: 535)
          .padding(.leading, 609).padding(.top, 84)
          .transition(.offset(x: 118).combined(with: .opacity))
      }
    }
    .frame(width: Self.size.width, height: Self.size.height)
    .clipShape(RoundedRectangle(cornerRadius: 28, style: .circular))
    .font(.pet(14)).foregroundStyle(Palette.ink).buttonStyle(Press())
    .environment(\.colorScheme, .light)
    .alert(l("无法读写宠物文件", "Couldn’t read or save this pet"), isPresented: $model.fileError) {
      Button(l("好", "OK")) {}
    } message: {
      Text(l("请选择由猫猫光标导出的 .catcursor 文件。", "Choose a .catcursor preset exported by this app."))
    }
  }

  private func pill(_ title: String, _ width: CGFloat, _ drawer: Drawer) -> some View {
    Button {
      model.open(drawer)
    } label: {
      Text(title).font(.pet(14, bold: true))
        .frame(width: width, height: 43)
        .background(Palette.paper, in: Capsule())
    }
  }

  private var header: some View {
    HStack(spacing: 0) {
      HStack(spacing: 9) {
        BrandMark()
        Text(l("猫猫光标", "Cat cursor")).font(.pet(20, bold: true))
        Spacer()
      }.offset(y: 5).frame(height: 60).overlay { TitleDragRegion() }
      pill(l("浏览更多宠物", "Browse more pets"), 157, .pets)
      pill(l("全部动作", "All states"), 98, .states).padding(.leading, 8)
      Button {
        model.open(.settings)
      } label: {
        Image(systemName: "gearshape").font(.system(size: 22, weight: .semibold))
          .rotationEffect(.degrees(model.drawer == .settings ? 45 : 0))
          .frame(width: 48, height: 48)
          .background(model.drawer == .settings ? Palette.paper : .clear, in: Circle())
          .overlay(
            Circle().strokeBorder(model.drawer == .settings ? Palette.gold : .clear, lineWidth: 2.5)
          )
          .overlay(alignment: .topTrailing) {
            if model.app.updates.state.canInstall {
              Circle().fill(Palette.gold).frame(width: 10, height: 10).padding(4)
            }
          }
      }.accessibilityLabel(l("设置", "Settings")).padding(.leading, 5)
      Button {
        model.open(.pets)
      } label: {
        PetPicture(model: model, pet: model.pet, scale: 0.83, avatar: true)
          .frame(width: 55, height: 55).background(Palette.paper).clipShape(Circle())
          .frame(width: 60, height: 60).overlay(Circle().strokeBorder(Palette.gold, lineWidth: 2.5))
      }.accessibilityLabel(l("选择宠物", "Choose your animal")).padding(.leading, 9)
    }.frame(width: 900, height: 60)
  }

  private var headline: String {
    if model.app.paused { return l("宠物光标已暂停", "Your pet is paused") }
    switch model.pet.family {
    case .cats: return l("你的光标是一只猫", "Your pointer is a cat")
    case .dogs: return l("你的光标是一只狗", "Your pointer is a dog")
    default:
      let name = model.pet.english.lowercased()
      let article = name.first.map { "aeiou".contains($0) } == true ? "an" : "a"
      return l("你的光标是\(model.pet.title)", "Your pointer is \(article) \(name)")
    }
  }
  private var instructions: String {
    let start: String
    switch model.app.pointer {
    case .paw: start = l("爪印中心就是点击位置。", "The paw marks the exact spot you click. ")
    case .system: start = l("宠物会跟着系统指针移动。", "Your pet follows your system pointer. ")
    default: start = l("圆点中心就是点击位置。", "The dot marks the exact spot you click. ")
    }
    return start
      + l(
        "点击右上角的头像，可以更换宠物、调整毛色和大小。",
        "To change the animal, its colour or its size, click the picture at the top right.")
  }
  private var welcome: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(headline).font(.pet(28, bold: true)).tracking(-0.65)
        .lineLimit(1).minimumScaleFactor(0.74).frame(height: 39)
      Text(instructions).font(.pet(15.4)).lineSpacing(1.4)
        .fixedSize(horizontal: false, vertical: true)
        .foregroundStyle(Palette.muted).padding(.top, 7)
      Toggle(isOn: Binding(get: { !model.app.paused }, set: { _ in model.app.toggle() })) {
        VStack(alignment: .leading, spacing: 0) {
          Text(l("\(model.pet.title)光标", "\(model.pet.name(l)) cursor")).font(
            .pet(16.5, bold: true))
            .lineLimit(1).minimumScaleFactor(0.86)
          Text(
            model.app.paused
              ? l("已暂停，使用系统指针", "Off, using your pointer")
              : (model.app.pointer == .system || model.app.pointer == .both
                || model.app.remote.active)
                ? l("已开启，跟随系统指针", "On, beside your pointer")
                : l("已开启，替代系统指针", "On, in place of your pointer")
          )
          .font(.pet(13.5)).foregroundStyle(Palette.muted)
        }
      }
      .toggleStyle(PetSwitch(large: true)).padding(.horizontal, 18).frame(height: 73)
      .background(Palette.paper, in: RoundedRectangle(cornerRadius: 24))
      .padding(.top, 22)
      Spacer()
      Text(
        model.app.status.isVisible
          ? l(
            "关闭窗口后，宠物会继续在桌面活动。点击菜单栏的睡猫图标，可以重新打开设置。",
            "Close this window and the \(model.pet.family == .cats ? "cat" : "pet") keeps going. The icon near the clock brings this window back."
          )
          : l(
            "菜单栏图标已隐藏。重新打开「猫猫光标」即可返回设置。",
            "The menu bar icon is hidden. Reopen Cat cursor to return here.")
      )
      .font(.pet(13.5)).lineSpacing(1.5).foregroundStyle(Palette.muted)
      Button(l("退出猫猫光标", "Quit Cat cursor")) { model.app.quit() }
        .font(.pet(13.5, bold: true)).padding(.top, 7)
    }.frame(width: 314, height: 519, alignment: .leading)
  }

  private var actions: some View {
    let items = [
      ("walk", l("移动", "Move")), ("pawLeft", l("点击", "Click")), ("roll", l("滚动", "Scroll")),
      ("spinFall", l("摇晃", "Shake")), ("sleep", l("休息", "Rest")), ("meow", l("音量键", "Volume keys")),
    ]
    return LazyVGrid(
      columns: Array(repeating: GridItem(.fixed(191), spacing: 0), count: 3), spacing: 18
    ) {
      ForEach(items, id: \.0) { name, label in
        Button {
          model.play(name)
        } label: {
          VStack(spacing: 0) {
            PetPicture(model: model, pet: model.pet, clip: name)
              .frame(width: 92, height: 54)
            Text(label).font(.pet(14.5, bold: true)).frame(height: 18)
          }.frame(width: 140)
        }
      }
    }.frame(width: 573, height: 162)
  }
}

struct PetPicture: View {
  @ObservedObject var model: SettingsModel
  let pet: Pet
  var clip = "sit"
  var scale: CGFloat = 0.55
  var avatar = false
  @Environment(\.displayScale) var pixelScale

  private var pose: (phase: Double, factor: Double, y: Double) {
    switch clip {
    case "walk": return (0.125, 1.06, 22)
    case "pawLeft": return (0.23, 1, 19)
    case "roll": return (0.85, 1, 20)
    case "spinFall": return (0.68, 0.82, 12)
    case "sleep": return (0.09, 1, 22)
    case "meow": return (0.43, 0.64, 15)
    case "sit": return (0.75, 1, 20)
    default: return (0.5, 0.85, 15)
    }
  }

  var body: some View {
    let (phase, factor, y) = pose
    let color = model.defaults.string(forKey: "color." + pet.key) ?? ""
    let offset = avatar ? pet.avatarY : y
    let shot = PetFrame(
      coat: pet.key, color: color, shading: model.shading,
      clip: clip, phase: phase, scale: scale * factor, pixels: max(3, Int(ceil(pixelScale))))
    return Color.clear.overlay {
      StillFrame(renderer: model.renderer, shot: shot, synchronous: model.snapshot)
        .offset(x: avatar ? 4 : 0, y: offset - 32)
    }.allowsHitTesting(false)
  }
}

private struct Stage: View {
  @ObservedObject var model: SettingsModel
  @Environment(\.accessibilityReduceMotion) var reduced
  @Environment(\.displayScale) var pixelScale

  var body: some View {
    let pointer = model.app.pointer
    let paw = pointer == .paw
    let side: CGFloat = paw ? 50 : pointer == .system ? 38 : 18.5
    let ink = NSColor(hex: model.color.isEmpty ? model.pet.ink : model.color)
    let facing = model.drawer == nil ? 0.0 : 1.0
    let current = model.playing
    let frozen = (reduced || model.snapshot || model.app.paused) && current == nil
    ZStack {
      Ellipse().fill(Palette.gold).frame(width: 294, height: 110)
      let pixels = max(current == nil ? 3 : 2, Int(ceil(pixelScale)))
      let shot =
        current.map { action in
          PetFrame(
            coat: model.pet.key, color: model.color, shading: model.shading,
            clip: action.name, phase: 0,
            scale: PetFrame.stageScale(for: action.name),
            facing: facing, pixels: pixels)
        } ?? .seated(model, facing: facing, pixels: pixels)
      Group {
        if model.snapshot {
          StillFrame(renderer: model.renderer, shot: shot, synchronous: true).offset(y: -78)
        } else {
          LivePreview(
            renderer: model.renderer, shot: shot, start: current?.start,
            duration: current?.duration ?? 4, visible: model.visible, frozen: frozen
          )
          .frame(width: 360, height: 312).offset(y: -91)
        }
      }
      .offset(x: model.pet.key == "panda" ? 24 : 16)
      .zIndex(1)
      .opacity(model.app.paused && current == nil ? 0.4 : model.defaults.double(forKey: "opacity"))
      Marker(pointer: pointer, ink: ink, outlined: true)
        .frame(width: side, height: side).offset(x: -41.5, y: paw ? 11 : 20)
        .zIndex(model.defaults.bool(forKey: "inFront") ? 2 : 0)
    }
    .frame(width: 440, height: 340)
    .allowsHitTesting(false)
  }
}
