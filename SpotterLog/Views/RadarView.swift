import SwiftUI

struct RadarView: View {
    @State private var model = RadarViewModel()
    @State private var recenter = 0
    var preferences = RadarPreferences()
    @State private var showSettings = false
    @State private var showList = false
    @Environment(\.scenePhase) private var phase

    private struct Query: Equatable {
        let area: RadarArea
        let live: LiveSession
        let interval: Int
    }

    private struct LiveSession: Equatable {
        let mock, active: Bool
        let token: Int
    }

    var body: some View {
        @Bindable var model = model
        let live = LiveSession(mock: model.mock, active: phase == .active, token: model.session)
        let query = Query(area: model.area, live: live, interval: preferences.interval)
        let visible = model.visible
        RadarMap(model: model, planes: visible, highlight: preferences.highlight,
                 tint: preferences.tint, size: preferences.size, satellite: preferences.satellite,
                 labels: preferences.labels,
                 target: model.center, recenter: recenter)
            .ignoresSafeArea()
            .overlay(alignment: .top) {
                HStack(spacing: 10) {
                    Button { showList = true } label: {
                        HStack(spacing: 10) {
                            if model.refreshing {
                                ProgressView()
                            } else {
                                Image(systemName: "airplane").foregroundStyle(preferences.tint.color)
                            }
                            VStack(alignment: .leading, spacing: 3) {
                                Text("\(visible.count) in view").font(.headline.monospacedDigit())
                                Text(model.message).font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Image(systemName: "magnifyingglass")
                        }
                        .padding(.horizontal, 16).frame(height: 60)
                        .glassEffect(.regular)
                    }
                    Menu {
                        Button("Use my location", systemImage: "location") { model.location.locate() }
                            .disabled(model.mock)
                        Button("Málaga Airport", systemImage: "airplane") {
                            model.location.reset()
                            recenter += 1
                        }
                        Divider()
                        Button("Customize radar", systemImage: "paintpalette") { showSettings = true }
                        Button("Refresh now", systemImage: "arrow.clockwise") { model.suspend() }
                            .disabled(model.mock || model.refreshing)
                        Toggle("Demo aircraft", isOn: $model.mock)
                    } label: {
                        Image(systemName: "slider.horizontal.3").frame(width: 50, height: 50)
                            .glassEffect(.regular)
                    }
                    .accessibilityLabel("Radar settings")
                }
                .buttonStyle(.plain)
                .padding(.horizontal)
                .padding(.top, 6)
            }
            .overlay(alignment: .bottom) {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(model.mock ? "Málaga demo" : model.worldStatus)
                            .font(.subheadline.bold())
                        if let runway = model.runway {
                            Text("AGP · Est. runway \(runway)").font(.caption)
                        } else if let date = model.worldDate, !model.mock {
                            Text("Snapshot \(date, style: .relative) ago").font(.caption)
                        }
                    }
                    .padding(.horizontal, 16).padding(.vertical, 10).glassEffect(.regular)
                    Spacer()
                    Button { recenter += 1 } label: {
                        Label(model.mock ? "Málaga" : model.location.status, systemImage: "scope")
                            .font(.subheadline.bold()).padding(.horizontal, 14).frame(height: 46)
                            .glassEffect(.regular)
                    }
                    .buttonStyle(.plain)
                }
                .padding(.horizontal).padding(.bottom, 26)
            }
            .environment(\.colorScheme, .dark)
            .sheet(isPresented: $showSettings) { RadarSettings() }
            .sheet(isPresented: $showList) { AircraftList(model: model) }
            .sheet(item: $model.selected) { AircraftDetailSheet(selection: $0, model: model) }
            .onChange(of: phase) { _, next in
                if next == .background { model.suspend() }
            }
            .onDisappear { model.suspend() }
            .task(id: live) {
                guard live.active && !live.mock else { return }
                await model.runWorld(session: live.token)
            }
            .task(id: query) {
                guard live.active, !Task.isCancelled else { return }
                await model.run(session: live.token, interval: query.interval)
            }
    }
}

private struct AircraftList: View {
    let model: RadarViewModel
    var preferences = RadarPreferences()
    @State private var scope = 0
    @State private var search = ""
    @State private var chosen: Aircraft?
    @Environment(\.dismiss) private var dismiss

    private var results: [Aircraft] {
        (scope == 0 ? model.visible : model.aircraft).filter {
            search.isEmpty || [$0.callsign, $0.r ?? "", $0.t ?? "", $0.hex]
                .contains { $0.localizedCaseInsensitiveContains(search) }
        }.sorted { $0.callsign < $1.callsign }
    }

    var body: some View {
        NavigationStack {
            VStack {
                Picker("Coverage", selection: $scope) {
                    Text("In view").tag(0)
                    Text("All (\(model.aircraft.count))").tag(1)
                    Text("No position (\(model.unlocated.count))").tag(2)
                }
                .pickerStyle(.segmented)
                .padding(.horizontal)
                if scope == 2 {
                    List(model.unlocated.filter {
                        search.isEmpty || $0.callsign.localizedCaseInsensitiveContains(search)
                            || $0.id.localizedCaseInsensitiveContains(search)
                    }) { item in
                        LabeledContent(item.callsign.isEmpty ? "Unknown callsign" : item.callsign,
                                       value: item.id.uppercased())
                    }
                } else {
                    positioned
                }
            }
            .navigationTitle("Aircraft")
            .searchable(text: $search, prompt: "Callsign, registration, type or hex")
            .toolbar { Button("Done") { dismiss() } }
            .sheet(item: $chosen) { AircraftDetailSheet(selection: $0, model: model) }
        }
        .preferredColorScheme(.dark)
    }

    private var positioned: some View {
        let matches = results
        return List(matches) { plane in
            Button { chosen = plane } label: {
                HStack {
                    Image(systemName: "airplane")
                        .foregroundStyle(preferences.highlight && plane.rare ? Color.pink : preferences.tint.color)
                    VStack(alignment: .leading) {
                        Text(plane.callsign).font(.headline)
                        Text([plane.t, plane.r].compactMap { $0 }.joined(separator: " · "))
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer()
                    VStack(alignment: .trailing) {
                        Text(plane.altitudeText)
                        Text(plane.speedText).foregroundStyle(.secondary)
                    }
                    .font(.subheadline.monospacedDigit())
                }
            }
            .buttonStyle(.plain)
        }
        .overlay {
            if matches.isEmpty { ContentUnavailableView("No aircraft found", systemImage: "airplane") }
        }
    }
}
