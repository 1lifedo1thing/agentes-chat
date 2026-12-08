import SwiftUI

/// The app's pages, one under the other (the Digital Crown moves between them): the agents, one at a time and big,
/// each saying in a balloon what it is up to (swipe sideways for the next); what waits on you; the work under way; and
/// who you can talk to. Each page carries its own backdrop, which the system blends as the pages turn.
struct NowView: View {
  @Environment(WatchStore.self) private var store
  @State private var page = 0

  var body: some View {
    let snapshot = store.snapshot
    TabView(selection: $page) {
      HeroPage()
        .tag(0)
      if !snapshot.waiting.isEmpty {
        ItemsPage(items: snapshot.waiting)
          .navigationTitle(Text("Waiting on you"))
          .tag(1)
      }
      if !snapshot.working.isEmpty {
        ItemsPage(items: snapshot.working)
          .navigationTitle(Text("Working"))
          .tag(2)
      }
      TeamPage()
        .navigationTitle(Text("Talk to"))
        .tag(3)
    }
    .tabViewStyle(.verticalPage)
    .onAppear {
      #if DEBUG
        if let demo = Demo.page { page = demo }
      #endif
    }
  }
}

/// An agent on the first page, with what it waits on you for or is doing, if anything.
struct Standing: Identifiable, Equatable {
  var id: String
  var name: String
  var look: AgentLook
  var role: String
  var agent: WatchAgent?
  var item: WatchItem?

  var working: Bool { item?.kind == "working" || (agent?.working ?? false) }

  /// A tap on its balloon: the request it waits on you for, or the agent.
  var route: Route {
    if let item, item.isRequest { return .request(item.id) }
    return .agent(id)
  }
}

extension WatchSnapshot {
  /// Everyone on the first page, in the order they come: who waits on you, then who is at work, then the rest of the
  /// team.
  var standing: [Standing] {
    var seen = Set<String>()
    var out: [Standing] = []
    for item in waiting + working where seen.insert(item.agentId).inserted {
      let agent = team.first { $0.id == item.agentId }
      out.append(
        Standing(
          id: item.agentId, name: item.agentName, look: item.look, role: agent?.role ?? "", agent: agent, item: item))
    }
    for agent in team where seen.insert(agent.id).inserted {
      out.append(Standing(id: agent.id, name: agent.name, look: agent.look, role: agent.role, agent: agent, item: nil))
    }
    return out
  }
}

/// The first page: one agent at a time, big, in its aura while at work, saying in a balloon what it waits on you for
/// or is doing; its neighbors wait small at the sides, and a swipe brings the next one to the middle. The sky takes
/// the color of the agent in the middle, and the microphone talks to it.
private struct HeroPage: View {
  @Environment(WatchStore.self) private var store
  @State private var focus: String? = {
    #if DEBUG
      return Demo.focus
    #else
      return nil
    #endif
  }()

  var body: some View {
    let all = store.snapshot.standing
    let current = all.first { $0.id == focus } ?? all.first
    VStack(spacing: 2) {
      Spacer(minLength: 0)
      if let current {
        ZStack(alignment: .bottom) {
          Balloon(standing: current)
            .id(current.id)
            .transition(
              .asymmetric(
                insertion: .scale(scale: 0.82, anchor: .bottom).combined(with: .opacity),
                removal: .opacity))
        }
        .padding(.horizontal, Brand.edge)
        FaceStrip(all: all, current: current.id, focus: $focus)
        Text(current.name)
          .font(Brand.name)
          .foregroundStyle(.white)
          .lineLimit(1)
          .contentTransition(.opacity)
          .padding(.horizontal, Brand.edge)
      } else {
        Text("No agents yet")
          .font(Brand.name)
          .foregroundStyle(.white)
      }
      if !store.reachable {
        Text("Can't reach the server")
          .font(Brand.small)
          .foregroundStyle(.secondary)
      }
      Spacer(minLength: 0)
    }
    .animation(.snappy(duration: 0.3), value: current?.id)
    .sensoryFeedback(.selection, trigger: current?.id)
    .containerBackground(for: .tabView) {
      HeroSky(color: current?.look.color)
    }
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        if let agent = current?.agent {
          NavigationLink(value: Route.talk(agent.id)) {
            Image(systemName: "mic.fill")
          }
          .accessibilityLabel(Text("Talk to \(agent.name)"))
        } else {
          NavigationLink(value: Route.talkPicker) {
            Image(systemName: "mic.fill")
          }
          .accessibilityLabel(Text("Talk to an agent"))
        }
      }
    }
  }
}

/// The first page's sky: the glow of the agent in the middle, with stars, blending into the next agent's as you swipe.
private struct HeroSky: View {
  var color: String?

  var body: some View {
    ZStack {
      PixelSky(tones: color.map { Palette.glow($0) } ?? Palette.night, reach: 0.55, stars: true)
        .id(color ?? "")
        .transition(.opacity)
    }
    .animation(.easeInOut(duration: 0.45), value: color)
  }
}

/// What the agent in the middle says: what it waits on you for (and where), what it is doing (and for how long), or
/// that it is free. A tap opens the request, or the agent.
private struct Balloon: View {
  var standing: Standing

  var body: some View {
    NavigationLink(value: standing.route) {
      VStack(spacing: -1) {
        VStack(alignment: .leading, spacing: 3) {
          words
            .font(Brand.line)
            .foregroundStyle(.white)
            .lineLimit(3)
            .fixedSize(horizontal: false, vertical: true)
          if let item = standing.item {
            ItemState(item: item)
          } else if !standing.role.isEmpty {
            Text(standing.role)
              .font(Brand.small)
              .foregroundStyle(.secondary)
              .lineLimit(1)
          }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 9)
        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Palette.card))
        BalloonTail()
          .fill(Palette.card)
          .frame(width: 14, height: 7)
      }
    }
    .buttonStyle(.plain)
  }

  private var words: Text {
    if let item = standing.item {
      return Text(item.approval?.title ?? item.line)
    }
    if let line = standing.agent?.line, !line.isEmpty { return Text(line) }
    return Text("Free right now")
  }
}

/// The balloon's point, toward the face under it.
private struct BalloonTail: Shape {
  func path(in rect: CGRect) -> Path {
    var p = Path()
    p.move(to: CGPoint(x: rect.minX, y: rect.minY))
    p.addLine(to: CGPoint(x: rect.midX, y: rect.maxY))
    p.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
    p.closeSubpath()
    return p
  }
}

/// The agents' faces side by side, the one in the middle big and the others shrinking toward the edges; a swipe snaps
/// the next one to the middle, a tap on a side one brings it there, and a tap on the middle one opens it.
private struct FaceStrip: View {
  @Environment(WatchStore.self) private var store
  var all: [Standing]
  var current: String
  @Binding var focus: String?

  var body: some View {
    GeometryReader { geo in
      let cell = geo.size.width / 3
      let side = min(cell - 8, 60)
      ScrollView(.horizontal) {
        LazyHStack(spacing: 0) {
          ForEach(all) { standing in
            face(standing, side: side)
              .frame(width: cell, height: geo.size.height)
              .visualEffect { content, proxy in
                let frame = proxy.frame(in: .scrollView(axis: .horizontal))
                let width = proxy.bounds(of: .scrollView(axis: .horizontal))?.width ?? frame.width * 3
                let away = min(1, abs(frame.midX - width / 2) / max(frame.width, 1))
                return content.scaleEffect(1 - 0.44 * away).opacity(1 - 0.5 * away)
              }
              .id(standing.id)
          }
        }
        .scrollTargetLayout()
      }
      .contentMargins(.horizontal, cell, for: .scrollContent)
      .scrollTargetBehavior(.viewAligned)
      .scrollPosition(id: $focus, anchor: .center)
      .scrollIndicators(.hidden)
      .scrollClipDisabled()
    }
    .frame(height: 74)
  }

  @ViewBuilder
  private func face(_ standing: Standing, side: CGFloat) -> some View {
    let seed = AgentEngine.seed(standing.id)
    let drawn = AgentFaceView(
      look: standing.look, size: side, mode: standing.working ? .run : standing.item != nil ? .think : .idle,
      seed: seed, formingSince: store.formingSince("hero:\(standing.id)")
    )
    .aura(standing.working, color: standing.look.color, side: side, phase: seed)
    if standing.id == current {
      NavigationLink(value: Route.agent(standing.id)) { drawn }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(standing.name))
    } else {
      Button {
        withAnimation(.snappy) { focus = standing.id }
      } label: {
        drawn
      }
      .buttonStyle(.plain)
      .accessibilityLabel(Text(standing.name))
    }
  }
}

/// The words a request waiting on you leads with ("Iris pede aprovação").
func askWords(_ item: WatchItem) -> LocalizedStringKey {
  switch item.kind {
  case "approval": return "\(item.agentName) asks for approval"
  case "question": return "\(item.agentName) asks you something"
  default: return "\(item.agentName) needs a secret"
  }
}

/// A page of requests or works, newest first.
private struct ItemsPage: View {
  var items: [WatchItem]

  var body: some View {
    ScrollView {
      VStack(spacing: 8) {
        ForEach(items) { item in
          NavigationLink(value: item.isRequest ? Route.request(item.id) : Route.agent(item.agentId)) {
            ItemRow(item: item)
          }
          .buttonStyle(.plain)
        }
      }
      .padding(.horizontal, Brand.edge)
    }
    .containerBackground(for: .tabView) {
      PixelSky(tones: Palette.glow(items.first?.look.color ?? "sky"), reach: 0.38)
    }
  }
}

/// One request or work, laid out like a notification: the agent's face (in its aura while at work) and name on top,
/// its line under them across the whole card, and what it waits for or how long it has been going, and where.
struct ItemRow: View {
  var item: WatchItem

  var body: some View {
    let seed = AgentEngine.seed(item.agentId)
    let working = item.kind == "working"
    VStack(alignment: .leading, spacing: 4) {
      HStack(spacing: 8) {
        AgentFaceView(look: item.look, size: 22, mode: working ? .run : .idle, framed: true, live: working, seed: seed)
          .aura(working, color: item.look.color, side: 22, phase: seed)
        Text(item.agentName)
          .font(Brand.name)
          .lineLimit(1)
      }
      Text(item.line)
        .font(Brand.line)
        .foregroundStyle(.white.opacity(0.86))
        .lineLimit(3)
        .fixedSize(horizontal: false, vertical: true)
      ItemState(item: item)
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 10)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Palette.card))
    .accessibilityElement(children: .combine)
  }
}

/// Under a row: what a request waits for, how long a work has been going (a live timer), when a paused one comes back;
/// and where.
struct ItemState: View {
  var item: WatchItem

  var body: some View {
    HStack(spacing: 4) {
      Group {
        switch item.kind {
        case "approval":
          Text("Approve?").foregroundStyle(Palette.waiting)
        case "question":
          Text("Answer?").foregroundStyle(Palette.waiting)
        case "secret":
          Text("Needs a secret").foregroundStyle(Palette.waiting)
        case "paused":
          if let back = item.resumesAt {
            Text("Back at \(Text(Date(timeIntervalSince1970: back / 1000), style: .time))")
              .foregroundStyle(.secondary)
          } else {
            Text("Paused").foregroundStyle(.secondary)
          }
        default:
          Text(timerInterval: item.sinceDate...Date.distantFuture, countsDown: false)
            .monospacedDigit()
            .foregroundStyle(Color(white: 0.8))
        }
      }
      // What it waits for stays whole; where it is gives way.
      .lineLimit(1)
      .fixedSize()
      Text("·").foregroundStyle(.tertiary)
      Text(item.where)
        .foregroundStyle(.tertiary)
        .lineLimit(1)
    }
    .font(Brand.small)
  }
}

/// Who you can talk to: their faces, in their auras while at work.
private struct TeamPage: View {
  @Environment(WatchStore.self) private var store

  var body: some View {
    ScrollView {
      TeamGrid(team: store.snapshot.team)
        .padding(.horizontal, Brand.edge)
    }
    .containerBackground(for: .tabView) {
      PixelSky(tones: Palette.night, reach: 0.4)
    }
  }
}

struct TeamGrid: View {
  var team: [WatchAgent]

  var body: some View {
    if team.isEmpty {
      Text("No agents to talk to yet")
        .font(Brand.line)
        .foregroundStyle(.secondary)
        .multilineTextAlignment(.center)
        .padding(.top, 24)
    } else {
      LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
        ForEach(team) { agent in
          NavigationLink(value: Route.talk(agent.id)) {
            VStack(spacing: 4) {
              AgentFaceView(look: agent.look, size: 40, framed: true, live: agent.working, seed: AgentEngine.seed(agent.id))
                .aura(agent.working, color: agent.look.color, side: 40, phase: AgentEngine.seed(agent.id))
              Text(agent.name)
                .font(Brand.small)
                .lineLimit(1)
                .foregroundStyle(.white)
            }
          }
          .buttonStyle(.plain)
          .accessibilityLabel(Text("Talk to \(agent.name)"))
        }
      }
      .padding(.top, 6)
    }
  }
}

/// The team, from the microphone on the first page: pick who to talk to.
struct TalkPicker: View {
  @Environment(WatchStore.self) private var store

  var body: some View {
    ScrollView {
      TeamGrid(team: store.snapshot.team)
        .padding(.horizontal, Brand.edge)
    }
    .navigationTitle(Text("Talk to"))
    .containerBackground(for: .navigation) {
      PixelSky(tones: Palette.night, reach: 0.4)
    }
  }
}
