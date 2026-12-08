import SwiftUI

/// The aura an agent at work wears (`WORK_AURA`, packages/ui/src/agent/aura.ts): a fine line in its own body tones
/// right outside its face's tile, following the tile's corners, that breathes, with a brighter light running round it
/// once a lap. With Reduce Motion or in Always On, the line alone, steady and a little stronger. It takes no room: it
/// sits outside the face it is laid over.
struct AuraView: View {
  var color: String
  /// The face's side.
  var side: CGFloat
  /// Where the light starts in its lap (seconds), so several faces stay out of step.
  var phase: Double = 0
  /// Filled share of the line (0...1, clockwise from the top): the hold-to-approve's progress; nil: the aura at work.
  var progress: Double? = nil

  @Environment(\.isLuminanceReduced) private var dimmed
  @Environment(\.accessibilityReduceMotion) private var reduced

  static let lap = 2.8
  static let tail = 0.53
  static let glow = 0.34
  static let stillGlow = 0.5

  /// The line's width round a face of `side` points (`workAuraWidth`).
  static func width(_ side: CGFloat) -> CGFloat {
    side <= 24 ? 1.5 : side <= 36 ? 2 : side <= 56 ? 2.5 : 3
  }

  var body: some View {
    let w = Self.width(side)
    let still = dimmed || reduced
    TimelineView(.animation(minimumInterval: 1.0 / 30, paused: still || progress != nil)) { timeline in
      Canvas { ctx, size in
        let tones = Palette.tones(color)
        let rect = CGRect(x: (size.width - side) / 2 - w / 2, y: (size.height - side) / 2 - w / 2, width: side + w, height: side + w)
        let path = Path(roundedRect: rect, cornerRadius: side * 0.3 + w / 2, style: .continuous)
        let line = StrokeStyle(lineWidth: w)
        if let progress {
          ctx.stroke(path, with: .color(tones[3].color.opacity(Self.glow)), style: line)
          ctx.stroke(path.trimmedPath(from: 0, to: max(0, min(1, progress))), with: .color(.white), style: StrokeStyle(lineWidth: w, lineCap: .round))
          return
        }
        if still {
          ctx.stroke(path, with: .color(tones[3].color.opacity(Self.stillGlow)), style: line)
          return
        }
        let t = timeline.date.timeIntervalSinceReferenceDate
        let turn = ((t + phase) / Self.lap).truncatingRemainder(dividingBy: 1)
        let breath = 0.75 + 0.25 * (0.5 - 0.5 * cos(turn * 2 * .pi))
        ctx.stroke(path, with: .color(tones[3].color.opacity(Self.glow * breath)), style: line)
        let start = 1 - Self.tail
        let tailColor = tones[3].color
        let stops: [Gradient.Stop] = [
          .init(color: tailColor.opacity(0), location: 0),
          .init(color: tailColor.opacity(0), location: start),
          .init(color: tailColor.opacity(0.65 * breath), location: start + Self.tail * 0.47),
          .init(color: tones[4].color.opacity(breath), location: 0.92),
          .init(color: Color.white.opacity(breath), location: 1),
        ]
        let center = CGPoint(x: size.width / 2, y: size.height / 2)
        ctx.stroke(
          path,
          with: .conicGradient(Gradient(stops: stops), center: center, angle: .degrees(turn * 360)),
          style: line)
      }
    }
    .frame(width: side + w * 2 + 2, height: side + w * 2 + 2)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

extension View {
  /// This face in its aura while `on`.
  func aura(_ on: Bool, color: String, side: CGFloat, phase: Double = 0) -> some View {
    overlay {
      if on { AuraView(color: color, side: side, phase: phase) }
    }
  }
}
