import SwiftUI

struct AircraftDetailSheet: View {
    let selection: Aircraft
    let model: RadarViewModel
    let route: FlightRoute?
    let loading, failed: Bool
    let retry: () -> Void
    @State private var record: Airframe?
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        // The sheet item is a snapshot. Read the latest report on each radar update.
        let report = model.aircraft.first { $0.id == selection.id }
        let plane = report ?? selection
        let airframe = record?.agrees(with: plane) == true ? record : nil
        let local = model.localIDs.contains(plane.id)
        VStack(spacing: 0) {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    Text(plane.callsign).font(.title2.bold()).foregroundStyle(.yellow)
                    Text(plane.r ?? airframe?.registration ?? plane.hex.uppercased()).font(.subheadline.monospaced())
                }
                if let type = plane.t ?? airframe?.icao_type {
                    Text(type).font(.caption.bold()).padding(6)
                        .background(.cyan.opacity(0.2), in: .rect(cornerRadius: 6))
                }
                Spacer()
                Button("Close", systemImage: "xmark") { dismiss() }
                    .labelStyle(.iconOnly)
                    .buttonStyle(.bordered)
                    .buttonBorderShape(.circle)
                    .controlSize(.large)
            }
            .padding(.horizontal)
            .padding(.top, 20)
            .padding(.bottom, 10)

            ScrollView {
                VStack(spacing: 14) {
                    PlanePicture(lookup: model.mock ? nil : AircraftPhoto.lookupURL(for: plane),
                                 demo: model.mock)
                    RouteCard(plane: plane, current: report != nil, demo: model.mock,
                              route: route, loading: loading, failed: failed, retry: retry, trail: model.trail.points)
                    if let report {
                        Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 14) {
                            GridRow {
                                reading(report.alt_baro == nil && report.alt_geom != nil
                                        ? "Geometric altitude" : "Altitude", report.altitudeText)
                                reading("Ground speed", report.speedText)
                            }
                            Divider().gridCellUnsizedAxes(.horizontal)
                            GridRow {
                                reading(report.track == nil ? "True heading" : "Track",
                                        Aircraft.reading(report.heading, "°"), large: false)
                                reading("Vertical rate", Aircraft.reading(report.rate, " ft/min"), large: false)
                            }
                        }
                        .padding()
                        .background(.white.opacity(0.08), in: .rect(cornerRadius: 18))
                    } else {
                        if model.refreshing {
                            ProgressView("Refreshing flight data…")
                        } else {
                            Label("Signal lost · No current readings", systemImage: "antenna.radiowaves.left.and.right.slash")
                                .foregroundStyle(.yellow)
                        }
                    }
                    VStack(spacing: 10) {
                        Label("Aircraft details", systemImage: "airplane")
                            .font(.headline).frame(maxWidth: .infinity, alignment: .leading)
                        if record != nil && airframe == nil {
                            Text("Registry conflict · Showing radar data only").font(.caption).foregroundStyle(.orange)
                        }
                        if let manufacturer = airframe?.manufacturer {
                            LabeledContent("Manufacturer", value: manufacturer)
                        }
                        LabeledContent("Model", value: airframe?.type ?? plane.desc ?? plane.t ?? "—")
                        LabeledContent("Registration", value: plane.r ?? airframe?.registration ?? "—")
                        if let owner = airframe?.registered_owner {
                            LabeledContent("Registered owner", value: owner)
                        }
                        if let country = airframe?.registered_owner_country_name {
                            LabeledContent("Owner country", value: country)
                        }
                        LabeledContent("ICAO address", value: plane.hex.uppercased())
                        if let report {
                            Divider()
                            Label("Position & signal", systemImage: "antenna.radiowaves.left.and.right")
                                .font(.headline).frame(maxWidth: .infinity, alignment: .leading)
                            LabeledContent("Coordinates", value: String(format: "%.4f°, %.4f°", report.lat, report.lon))
                            if report.alt_baro != nil, let geometric = report.alt_geom {
                                LabeledContent("Geometric altitude", value: Aircraft.reading(geometric, " ft"))
                            }
                            if report.track != nil, let heading = report.true_heading {
                                LabeledContent("True heading", value: Aircraft.reading(heading, "°"))
                            }
                            LabeledContent("Squawk", value: report.squawk ?? "—")
                        }
                        Divider()
                        HStack {
                            Text(local ? model.message : model.worldStatus)
                            Spacer()
                            if report != nil, let updated = model.fixTime(plane) {
                                Text("\(updated, style: .relative) ago")
                            }
                        }
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    }
                    .font(.subheadline.monospacedDigit())
                    .padding()
                    .background(.white.opacity(0.06), in: .rect(cornerRadius: 18))
                }
                .padding(.horizontal)
                .padding(.bottom)
            }
        }
        .background(Color(red: 0.045, green: 0.085, blue: 0.14))
        .environment(\.colorScheme, .dark)
        .task(id: plane.id) {
            guard !model.mock else { return }
            record = try? await FlightInfo.airframe(plane.id)
        }
        .presentationDetents([.fraction(0.82), .large])
        .presentationDragIndicator(.visible)
    }

    private func reading(_ label: String, _ value: String, large: Bool = true) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption).foregroundStyle(.secondary)
            Text(value)
                .font(large ? .title2.bold() : .headline)
                .monospacedDigit()
                .foregroundStyle(large ? Color.cyan : Color.white)
                .contentTransition(.numericText())
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

private struct PlanePicture: View {
    let lookup: URL?
    let demo: Bool
    @State private var photo: AircraftPhoto?
    @State private var loading = true

    var body: some View {
        Color.white.opacity(0.06)
            .frame(height: 164)
            .overlay {
                if demo {
                    Color.clear
                        .overlay { Image("1512289984044-071903207f5e.jpg").resizable().scaledToFill() }
                        .overlay(alignment: .bottomTrailing) { credit("Demo photo · Unsplash") }
                } else if let photo {
                    AsyncImage(url: photo.thumbnail_large.src) { phase in
                        switch phase {
                        case .success(let image):
                            Link(destination: photo.link) {
                                image.resizable().scaledToFit()
                            }
                            .overlay(alignment: .bottomTrailing) {
                                Link(destination: photo.link) {
                                    credit("© \(photo.photographer) · Planespotters.net ↗")
                                }
                            }
                        case .empty: ProgressView()
                        default: unavailable
                        }
                    }
                } else if loading {
                    ProgressView()
                } else {
                    unavailable
                }
            }
            .clipShape(.rect(cornerRadius: 18))
            .task(id: lookup) {
                photo = nil
                loading = true
                if let lookup {
                    let result = try? await AircraftPhoto.fetch(lookup)
                    guard !Task.isCancelled else { return }
                    photo = result
                }
                loading = false
            }
    }

    private var unavailable: some View {
        Label("Photo unavailable", systemImage: "airplane").foregroundStyle(.secondary)
    }

    private func credit(_ text: String) -> some View {
        Text(text).font(.caption2).foregroundStyle(.white)
            .padding(8).background(.black.opacity(0.75), in: Capsule()).padding(8)
    }
}
