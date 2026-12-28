import Carbon
import Cocoa

// A registered shortcut works when another app has focus, without monitoring typing.
final class Shortcut {
  static let options = [("⌥ ⇧ C", kVK_ANSI_C), ("⌥ ⇧ P", kVK_ANSI_P), ("⌥ ⇧ K", kVK_ANSI_K)]
  private var shortcut: EventHotKeyRef?
  private var handler: EventHandlerRef?
  private(set) var index = -1
  var toggle: (() -> Void)?

  func register(_ choice: Int) {
    guard index != choice else { return }
    if let shortcut { UnregisterEventHotKey(shortcut) }
    shortcut = nil
    index = -1
    guard Self.options.indices.contains(choice) else { return }
    if handler == nil {
      var type = EventTypeSpec(
        eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
      let result = InstallEventHandler(
        GetApplicationEventTarget(),
        { _, _, context in
          guard let context else { return OSStatus(eventNotHandledErr) }
          Unmanaged<Shortcut>.fromOpaque(context).takeUnretainedValue().toggle?()
          return noErr
        }, 1, &type, Unmanaged.passUnretained(self).toOpaque(), &handler)
      guard result == noErr else { return }
    }
    let id = EventHotKeyID(signature: 0x4341_5443, id: 1)
    if RegisterEventHotKey(
      UInt32(Self.options[choice].1), UInt32(optionKey | shiftKey), id,
      GetApplicationEventTarget(), 0, &shortcut) == noErr
    {
      index = choice
    }
  }

  deinit {
    if let shortcut { UnregisterEventHotKey(shortcut) }
    if let handler { RemoveEventHandler(handler) }
  }
}
