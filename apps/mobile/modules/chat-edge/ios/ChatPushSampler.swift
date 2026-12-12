#if targetEnvironment(simulator)
import OSLog
import UIKit

/// Only called by the measuring walk. React can receive transitionStart well after UIKit has started
/// moving. Sample the destination's presentation layer directly, with no events crossing back to JS.
@MainActor
final class ChatPushSampler: NSObject {
  private let start: CFTimeInterval
  private weak var destination: UIView?
  private var samples: [String: Int] = [:]
  private var previous: CFTimeInterval?
  private var movingFrames = 0
  private var longestGap = 0
  private var lastTick = 0

  init(start: CFTimeInterval) {
    self.start = start
    super.init()
  }

  func watch() {
    // The run loop holds the link and its target until the last sample.
    CADisplayLink(target: self, selector: #selector(frame(_:))).add(to: .main, forMode: .common)
  }

  private func arriving(in controller: UIViewController?) -> UIView? {
    guard let controller, controller.viewIfLoaded?.window != nil else { return nil }
    if let transition = controller.transitionCoordinator, transition.isAnimated,
       let view = transition.viewController(forKey: .to)?.viewIfLoaded {
      return view
    }
    if let presented = arriving(in: controller.presentedViewController) { return presented }
    for child in controller.children.reversed() {
      if let view = arriving(in: child) { return view }
    }
    return nil
  }

  @objc private func frame(_ link: CADisplayLink) {
    let now = CACurrentMediaTime()
    let elapsed = Int(((now - start) * 1000).rounded())
    if elapsed >= 1750 { finish(link); return }
    // Count the wait before the first moving frame separately. A busy main thread can miss the
    // beginning of the animation, even though the remaining frames arrive at regular intervals.
    if movingFrames == 0 {
      if lastTick == 0 { samples["firstTick"] = elapsed }
      samples["startGap"] = max(samples["startGap"] ?? 0, elapsed - lastTick)
      lastTick = elapsed
    }
    if destination == nil {
      let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        .first { $0.activationState == .foregroundActive }
      guard let view = arriving(in: scene?.keyWindow?.rootViewController) else { return }
      destination = view
      samples["attached"] = elapsed
    }
    guard let view = destination, let window = view.window,
          let layer = view.layer.presentation(), let root = window.layer.presentation() else { return }
    let x = abs(layer.convert(CGPoint.zero, to: root).x)
    // The destination is briefly at zero before the transition is committed. Only a frame partway
    // across the window is evidence of motion. A missed slide stays unmeasured.
    guard x < window.bounds.width - 1 else { return }
    if let previous {
      longestGap = max(longestGap, Int(((now - previous) * 1000).rounded()))
    }
    if x <= 1 {
      if movingFrames > 0 {
        samples["landed"] = elapsed
        finish(link)
      }
      return
    }
    if movingFrames == 0 { samples["moving"] = elapsed }
    movingFrames += 1
    previous = now
  }

  private func finish(_ link: CADisplayLink) {
    link.invalidate()
    samples["samples"] = movingFrames
    if movingFrames > 1 { samples["maxGap"] = longestGap }
    guard let data = try? JSONSerialization.data(withJSONObject: samples),
          let json = String(data: data, encoding: .utf8) else { return }
    Logger(subsystem: "chat", category: "timing").notice("[perf] chatSlide \(json, privacy: .public)")
  }
}
#endif
