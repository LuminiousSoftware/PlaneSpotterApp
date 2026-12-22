import SwiftUI

struct RadarView: View {
    @State private var model = RadarViewModel()
    @State private var recenter = 0
    @State private var showList = false
    @Environment(\.scenePhase) private var phase

    private struct Query: Equatable {
        let area: RadarArea
        let mock, active: Bool
    }

    var body: some View {
        @Bindable var model = model
        let query = Query(area: model.area, mock: model.mock, active: phase == .active)
        RadarMap(model: model, planes: model.aircraft, highlight: model.highlight,
                 target: model.center, recenter: recenter)
            .ignoresSafeArea()
            .overlay(alignment: .top) {
                HStack(spacing: 10) {
                    Button { showList = true } label: {
                        HStack(spacing: 10) {
                            Image(systemName: "airplane").foregroundStyle(.yellow)
                            VStack(alignment: .leading, spacing: 3) {
                                Text("\(model.aircraft.count) aircraft").font(.headline.monospacedDigit())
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
                        Toggle("Highlight rare aircraft in pink", isOn: $model.highlight)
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
                        Text(model.mock ? "Málaga demo" : model.area.radius == 250
                             ? "250 NM limit · Zoom in" : "\(model.area.radius) NM radius")
                            .font(.subheadline.bold())
                        if let runway = model.runway {
                            Text("AGP · Est. runway \(runway)").font(.caption)
                        } else if let date = model.updated {
                            Text("Updated \(date, style: .relative) ago").font(.caption)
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
            .sheet(isPresented: $showList) { AircraftList(model: model) }
            .sheet(item: $model.selected) { AircraftDetailSheet(selection: $0, model: model) }
            .task(id: query) {
                guard query.active, !Task.isCancelled else { return }
                await model.run()
            }
    }
}

private struct AircraftList: View {
    let model: RadarViewModel
    @State private var search = ""
    @State private var chosen: Aircraft?
    @Environment(\.dismiss) private var dismiss

    private var results: [Aircraft] {
        model.aircraft.filter {
            search.isEmpty || [$0.callsign, $0.r ?? "", $0.t ?? "", $0.hex]
                .contains { $0.localizedCaseInsensitiveContains(search) }
        }.sorted { $0.callsign < $1.callsign }
    }

    var body: some View {
        NavigationStack {
            List(results) { plane in
                Button { chosen = plane } label: {
                    HStack {
                        Image(systemName: "airplane")
                            .foregroundStyle(model.highlight && plane.rare ? Color.pink : .yellow)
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
                if results.isEmpty { ContentUnavailableView("No aircraft found", systemImage: "airplane") }
            }
            .navigationTitle("Aircraft in range")
            .searchable(text: $search, prompt: "Callsign, registration, type or hex")
            .toolbar { Button("Done") { dismiss() } }
            .sheet(item: $chosen) { AircraftDetailSheet(selection: $0, model: model) }
        }
        .preferredColorScheme(.dark)
    }
}
