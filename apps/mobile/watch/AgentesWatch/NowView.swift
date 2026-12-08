import SwiftUI

/// The app's pages, one under the other (the Digital Crown moves between them): now (the night sky with the agents at
/// work standing on its horizon, how many work and the first thing waiting on you), what waits on you, the work under
/// way, and who you can talk to. Each page carries its own backdrop, which the system blends as the pages turn.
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

/// The first page: the agents at work on the night sky's horizon, in their auras; the count; what waits on you first.
private struct HeroPage: View {
  @Environment(WatchStore.self) private var store

  var body: some View {
    let snapshot = store.snapshot
    let working = snapshot.working
    let waiting = snapshot.waiting
    VStack(spacing: 6) {
      Spacer(minLength: 0)
      Horizon(working: working, team: snapshot.team)
      if working.isEmpty {
        Text(waiting.isEmpty ? "All caught up" : "Nobody working now")
          .font(Brand.name)
          .foregroundStyle(.white)
      } else {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
          Text("\(working.count)")
            .font(Brand.count(38))
            .foregroundStyle(.white)
            .contentTransition(.numericText())
          Text("working")
            .font(Brand.name)
            .foregroundStyle(.white.opacity(0.75))
        }
        .accessibilityElement(children: .combine)
      }
      if let first = waiting.first {
        NavigationLink(value: Route.request(first.id)) {
          HStack(spacing: 8) {
            AgentFaceView(look: first.look, size: 22, framed: true, seed: AgentEngine.seed(first.agentId))
            Text(askWords(first))
              .font(Brand.line)
              .foregroundStyle(Palette.waiting)
              .lineLimit(2)
              .fixedSize(horizontal: false, vertical: true)
              .frame(maxWidth: .infinity, alignment: .leading)
            if waiting.count > 1 {
              Text("+\(waiting.count - 1)")
                .font(Brand.small)
                .foregroundStyle(.secondary)
            }
          }
          .padding(.horizontal, 10)
          .padding(.vertical, 8)
          .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Palette.card.opacity(0.92)))
        }
        .buttonStyle(.plain)
      } else if !store.reachable {
        Text("Can't reach the server")
          .font(Brand.small)
          .foregroundStyle(.secondary)
      }
    }
    .padding(.bottom, 4)
    .containerBackground(for: .tabView) {
      PixelSky(tones: Palette.night, reach: 0.78, stars: true)
    }
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        NavigationLink(value: Route.talkPicker) {
          Image(systemName: "mic.fill")
        }
        .accessibilityLabel(Text("Talk to an agent"))
      }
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

/// The agents at work standing on the horizon, in their auras (at most three; the rest counted). With nobody at work,
/// the team's first few, idle, looking around.
private struct Horizon: View {
  @Environment(WatchStore.self) private var store
  var working: [WatchItem]
  var team: [WatchAgent]

  private struct Standing: Identifiable {
    var id: String
    var look: AgentLook
    var working: Bool
  }

  var body: some View {
    let standing: [Standing] =
      working.isEmpty
      ? team.prefix(3).map { Standing(id: $0.id, look: $0.look, working: false) }
      : working.prefix(3).map { Standing(id: $0.agentId, look: $0.look, working: true) }
    let side: CGFloat = standing.count <= 1 ? 52 : standing.count == 2 ? 44 : 38
    HStack(alignment: .bottom, spacing: 16) {
      ForEach(standing) { agent in
        NavigationLink(value: Route.agent(agent.id)) {
          AgentFaceView(
            look: agent.look, size: side, mode: agent.working ? .run : .idle, seed: AgentEngine.seed(agent.id),
            formingSince: store.formingSince("hero:\(agent.id)")
          )
          .aura(agent.working, color: agent.look.color, side: side, phase: AgentEngine.seed(agent.id))
        }
        .buttonStyle(.plain)
      }
      if working.count > 3 {
        Text("+\(working.count - 3)")
          .font(Brand.name)
          .foregroundStyle(.white.opacity(0.7))
          .padding(.bottom, 4)
      }
    }
    .frame(height: 60, alignment: .bottom)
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
      .padding(.horizontal, 2)
    }
    .containerBackground(for: .tabView) {
      PixelSky(tones: Palette.glow(items.first?.look.color ?? "sky"), reach: 0.38)
    }
  }
}

/// One request or work: the agent's face (in its aura while at work), its name, its line, and when or where.
struct ItemRow: View {
  var item: WatchItem

  var body: some View {
    let seed = AgentEngine.seed(item.agentId)
    HStack(alignment: .top, spacing: 10) {
      AgentFaceView(
        look: item.look, size: 30, mode: item.kind == "working" ? .run : .idle, framed: true,
        live: item.kind == "working", seed: seed
      )
      .aura(item.kind == "working", color: item.look.color, side: 30, phase: seed)
      .padding(.top, 2)
      VStack(alignment: .leading, spacing: 2) {
        Text(item.agentName)
          .font(Brand.name)
          .lineLimit(1)
        Text(item.line)
          .font(Brand.line)
          .foregroundStyle(.secondary)
          .lineLimit(3)
        ItemState(item: item)
      }
      Spacer(minLength: 0)
    }
    .padding(10)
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
    }
    .navigationTitle(Text("Talk to"))
    .containerBackground(for: .navigation) {
      PixelSky(tones: Palette.night, reach: 0.4)
    }
  }
}
