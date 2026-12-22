import MapKit
import SwiftUI

private extension Point {
    var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lon) }
    var camera: MapCameraPosition {
        .region(.init(center: coordinate, latitudinalMeters: 56000, longitudinalMeters: 56000))
    }
}

struct RadarView: View {
    @State private var model = RadarViewModel()
    @State private var camera = Point.malaga.camera
    @Environment(\.scenePhase) private var phase

    private struct Query: Equatable {
        let center: Point
        let mock, active: Bool
    }

    var body: some View {
        @Bindable var model = model
        let query = Query(center: model.center, mock: model.mock, active: phase == .active)
        Map(position: $camera, interactionModes: [.pan, .zoom]) {
            if !model.mock, let point = model.location.point {
                Marker("Search center", systemImage: "location.fill", coordinate: point.coordinate)
            }
            ForEach(model.aircraft) { plane in
                Annotation(plane.callsign, coordinate: .init(latitude: plane.lat, longitude: plane.lon)) {
                    Button { model.selected = plane } label: {
                        Image(systemName: "airplane")
                            .font(.title2.bold())
                            .rotationEffect(.degrees((plane.heading ?? 90) - 90))
                            .foregroundStyle(model.highlight && plane.rare ? Color.orange : Color.cyan)
                            .shadow(color: .black, radius: 2)
                            .frame(width: 44, height: 44)
                            .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(plane.callsign + " " + (plane.t ?? ""))
                }
                .annotationTitles(.hidden)
            }
        }
        .mapStyle(.standard(elevation: .flat, pointsOfInterest: .excludingAll))
        .environment(\.colorScheme, .dark)
        .safeAreaInset(edge: .top) {
            VStack(spacing: 10) {
                HStack {
                    Menu {
                        Button("Use my location", systemImage: "location") { model.location.locate() }
                        Button("Málaga Airport", systemImage: "airplane") { model.location.reset() }
                    } label: {
                        Label(model.mock ? "Málaga" : model.location.status, systemImage: "location.fill")
                    }
                    .disabled(model.mock)
                    Spacer()
                    Button("Recenter", systemImage: "scope") { camera = model.center.camera }
                        .labelStyle(.iconOnly)
                    Menu {
                        Toggle("Mock data", isOn: $model.mock)
                        Toggle("Highlight rare aircraft", isOn: $model.highlight)
                    } label: {
                        Label("Radar settings", systemImage: "slider.horizontal.3").labelStyle(.iconOnly)
                    }
                }
                HStack {
                    Label("\(model.aircraft.count)", systemImage: "airplane")
                    Text(model.message)
                    Spacer()
                    if let updated = model.updated { Text(updated, style: .time) }
                }
                .font(.caption.monospacedDigit())
                HStack {
                    Text("AGP · Est. RWY " + (model.runway ?? "—"))
                        .font(.caption.monospaced().bold())
                    Spacer()
                    Button("Rare", systemImage: "sparkles") { model.highlight.toggle() }
                        .tint(model.highlight ? .orange : .primary)
                    Button("Mock") { model.mock.toggle() }
                        .tint(model.mock ? .orange : .primary)
                }
                .buttonStyle(.bordered)
                .controlSize(.small)
            }
            .padding()
            .glassEffect(.regular, in: .rect(cornerRadius: 28))
            .padding(.horizontal)
        }
        .sheet(item: $model.selected) { AircraftDetailSheet(selection: $0, model: model) }
        .task(id: query) {
            guard query.active, !Task.isCancelled else { return }
            camera = query.center.camera
            await model.run()
        }
    }
}
