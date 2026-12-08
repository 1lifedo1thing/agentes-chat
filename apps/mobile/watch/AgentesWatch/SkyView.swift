import SwiftUI

/// The pixel sky behind a page (the brand's dither, `packages/ui/src/sky`): `tones` from the ground (0) to the
/// lightest, the light at the top fading into the black ground by `reach` (a share of the height), each pixel picked
/// between two neighbouring tones by the Bayer dither. `stars`: a few pixels that twinkle.
struct PixelSky: View {
  var tones: [RGB]
  var reach: Double = 0.62
  var cell: CGFloat = 4
  var stars = false
  /// Light rising from the bottom instead (a horizon).
  var fromBottom = false

  @Environment(\.isLuminanceReduced) private var dimmed

  var body: some View {
    ZStack {
      Canvas { ctx, size in
        let cols = Int(ceil(size.width / cell))
        let rows = Int(ceil(size.height / cell))
        let top = Double(tones.count - 1)
        var runs = Array(repeating: Path(), count: tones.count)
        for y in 0..<rows {
          let v = (Double(y) + 0.5) / Double(rows)
          let along = fromBottom ? 1 - v : v
          let f = max(0, 1 - along / reach)
          let k = pow(f, 1.35) * top
          let lo = floor(k)
          for x in 0..<cols {
            let i = min(Int(top), Int(k - lo > Dither.at(x, y) ? lo + 1 : lo))
            if i == 0 { continue }
            runs[i].addRect(CGRect(x: CGFloat(x) * cell, y: CGFloat(y) * cell, width: cell, height: cell))
          }
        }
        for i in 1..<tones.count { ctx.fill(runs[i], with: .color(tones[i].color)) }
      }
      if stars && !dimmed { Stars(cell: cell, reach: reach) }
    }
    .background(Color.black)
    .opacity(dimmed ? 0.45 : 1)
    .ignoresSafeArea()
    .accessibilityHidden(true)
  }
}

/// A handful of star pixels that come and go, slowly, in the upper sky.
private struct Stars: View {
  var cell: CGFloat
  var reach: Double

  var body: some View {
    TimelineView(.animation(minimumInterval: 1.0 / 8)) { timeline in
      Canvas { ctx, size in
        let t = timeline.date.timeIntervalSinceReferenceDate
        let cols = Int(size.width / cell)
        let rows = Int(size.height * reach / cell)
        guard cols > 0, rows > 0 else { return }
        for i in 0..<14 {
          let seed: Double = Double(i) * 12.9898
          let rx: Double = abs(sin(seed) * 43758.5453)
          let ry: Double = abs(sin(seed * 1.7) * 24634.6345)
          let x: Int = Int(rx.truncatingRemainder(dividingBy: Double(cols)))
          let y: Int = Int(ry.truncatingRemainder(dividingBy: Double(rows)))
          let speed: Double = 0.6 + Double(i % 5) * 0.17
          let phase: Double = sin(t * speed + seed)
          guard phase > 0.2 else { continue }
          let alpha: Double = min(1, (phase - 0.2) * 1.6)
          let size: CGFloat = i % 4 == 0 ? cell : cell / 2
          ctx.fill(
            Path(CGRect(x: CGFloat(x) * cell, y: CGFloat(y) * cell, width: size, height: size)),
            with: .color(Palette.star.color.opacity(alpha * 0.85)))
        }
      }
    }
  }
}

/// Pixels bursting out from the centre in an agent's tones and the sky's lightest, then falling away: an approval
/// landing. Runs for `duration` from `start`.
struct PixelBurst: View {
  var color: String
  var start: Date
  var duration: Double = 1.4

  var body: some View {
    TimelineView(.animation(minimumInterval: 1.0 / 30)) { timeline in
      Canvas { ctx, size in
        let t = timeline.date.timeIntervalSince(start)
        guard t >= 0, t <= duration else { return }
        let k = t / duration
        let tones = Palette.tones(color)
        let center = CGPoint(x: size.width / 2, y: size.height / 2)
        for i in 0..<44 {
          let seed: Double = Double(i) + 1
          let angle: Double = seed * 2.399963
          let speed: Double = 46 + abs(sin(seed * 7.31)) * 70
          let r: Double = speed * (1 - pow(1 - k, 3))
          let fall: Double = 30 * k * k
          let dx: Double = cos(angle) * r
          let dy: Double = sin(angle) * r + fall
          let x: CGFloat = center.x + CGFloat(dx)
          let y: CGFloat = center.y + CGFloat(dy)
          let px: CGFloat = i % 3 == 0 ? 4 : 3
          let tone = i % 5 == 0 ? Palette.star : tones[2 + i % 3]
          ctx.fill(
            Path(CGRect(x: (x / px).rounded() * px, y: (y / px).rounded() * px, width: px, height: px)),
            with: .color(tone.color.opacity(1 - pow(k, 2))))
        }
      }
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}
