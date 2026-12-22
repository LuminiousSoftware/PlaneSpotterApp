import SwiftUI

struct FlightPanel: View {
    let model: RadarViewModel
    let selection: Aircraft
    @State private var route: FlightRoute?
    @State private var loading = true
    @State private var failed = false
    @State private var expanded = false
    @State private var retry = 0

    var body: some View {
        let report = model.current
        let plane = report ?? selection
        let code = FlightInfo.callsign(plane)
        VStack(spacing: 10) {
            HStack(spacing: 10) {
                Image(systemName: "airplane")
                    .font(.title2.bold()).foregroundStyle(.white)
                    .rotationEffect(.degrees((plane.heading ?? 90) - 90))
                    .frame(width: 42, height: 42)
                    .background(.cyan.opacity(0.18), in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text(plane.callsign).font(.title3.bold())
                    Text([plane.t, plane.r ?? plane.hex.uppercased()].compactMap { $0 }.joined(separator: " · "))
                        .font(.caption.monospaced()).foregroundStyle(.secondary)
                }
                Spacer()
                Button {
                    model.following.toggle()
                } label: {
                    Image(systemName: model.following ? "location.fill" : "location")
                        .foregroundStyle(model.following ? Color.cyan : .white)
                        .frame(width: 42, height: 42).background(.white.opacity(0.09), in: Circle())
                }
                .accessibilityLabel(model.following ? "Stop following" : "Follow plane")
                Button { model.selected = nil } label: {
                    Image(systemName: "xmark").frame(width: 42, height: 42)
                }.accessibilityLabel("Close flight")
            }
            if let report {
                HStack {
                    if loading { ProgressView().controlSize(.small) }
                    else if let route {
                        if model.mock || route.check(report) == .plausible {
                            Text(model.mock ? "Sample" : "Est.").foregroundStyle(.secondary)
                            Text(route.origin.code).bold()
                            Image(systemName: "arrow.right").foregroundStyle(.cyan)
                            Text(route.destination.code).bold()
                        } else {
                            Text("Route uncertain").foregroundStyle(.orange)
                        }
                    } else if failed {
                        Button("Retry route") { retry += 1 }
                    } else { Text("No route match").foregroundStyle(.secondary) }
                    Spacer()
                    if let date = model.fixTime(report) {
                        Text("Fix \(date, style: .relative) ago").foregroundStyle(.secondary)
                    }
                }
                .font(.subheadline)
                HStack(spacing: 8) {
                    metric("Altitude", report.altitudeText)
                    metric("Speed", report.speedText)
                    metric("Track", Aircraft.reading(report.track, "°"))
                }
            } else {
                Text(model.refreshing ? "Refreshing position…" : "Signal lost · Waiting for a new position")
                    .font(.subheadline).foregroundStyle(.orange)
            }
            Button { expanded = true } label: {
                HStack {
                    Text("Flight details").font(.subheadline.bold())
                    Spacer()
                    Image(systemName: "chevron.up")
                }
                .foregroundStyle(.cyan)
                .padding(.horizontal, 12).frame(height: 40)
                .background(.cyan.opacity(0.12), in: .rect(cornerRadius: 12))
            }
        }
        .buttonStyle(.plain)
        .padding(14)
        .background(Color(red: 0.045, green: 0.085, blue: 0.14).opacity(0.96), in: .rect(cornerRadius: 24))
        .overlay { RoundedRectangle(cornerRadius: 24).stroke(.white.opacity(0.16)) }
        .task(id: "\(code ?? "")-\(retry)") {
            route = nil
            failed = false
            loading = true
            if model.mock {
                route = FlightRoute.demo(plane.id)
            } else if let code {
                do {
                    let result = try await FlightInfo.route(for: code)
                    guard !Task.isCancelled else { return }
                    route = result
                } catch {
                    guard !Task.isCancelled else { return }
                    failed = true
                }
            }
            loading = false
        }
        .sheet(isPresented: $expanded) {
            AircraftDetailSheet(selection: selection, model: model, route: route, loading: loading,
                                failed: failed, retry: { retry += 1 })
        }
    }

    private func metric(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption).foregroundStyle(.secondary)
            Text(value).font(.headline.monospacedDigit()).lineLimit(1).minimumScaleFactor(0.68)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}
