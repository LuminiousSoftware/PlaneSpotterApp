import SwiftUI
import MapKit

struct RouteCard: View {
    var preferences = RadarPreferences()
    let plane: Aircraft
    let current: Bool
    let demo: Bool
    let route: FlightRoute?
    let loading, failed: Bool
    let retry: () -> Void
    let trail: [Point]

    var body: some View {
        let callsign = FlightInfo.callsign(plane)
        VStack(spacing: 12) {
            if !current {
                Text("Route paused until the signal returns").font(.subheadline)
            } else if let route, !demo && route.check(plane) != .plausible {
                Label(route.check(plane).rawValue, systemImage: "exclamationmark.triangle")
                    .font(.subheadline.bold()).foregroundStyle(.orange)
                Text("Airport details hidden because the callsign match is uncertain.")
                    .font(.caption).foregroundStyle(.secondary)
            } else if let route {
                HStack {
                    Text(demo ? "Sample route" : route.airline?.name ?? "Flight route")
                        .font(.subheadline.bold())
                    Spacer()
                    if let number = route.callsign_iata {
                        Text(number).font(.subheadline.monospaced().bold()).foregroundStyle(.yellow)
                    }
                }
                HStack(alignment: .top, spacing: 6) {
                    airport(route.origin, departure: true)
                    Image(systemName: "airplane").font(.title2).foregroundStyle(preferences.tint.color)
                        .padding(.top, 23).accessibilityHidden(true)
                    airport(route.destination, departure: false)
                }
                if let origin = route.origin.point, let destination = route.destination.point {
                    RouteOverview(origin: origin, destination: destination, plane: plane, trail: trail)
                    Text("Dashed line · Direct route     Cyan · Observed trail")
                        .font(.caption2).foregroundStyle(.secondary)
                }
                Divider()
                if current, let distance = route.destination.distance(from: plane) {
                    LabeledContent("Straight-line distance to \(route.destination.code)", value: distance)
                        .font(.caption.monospacedDigit())
                }
                if !demo {
                    Text("Estimated from ADSBdb callsign and position · Unconfirmed")
                        .font(.caption2).foregroundStyle(.secondary)
                }
            } else if loading {
                ProgressView("Looking up route…").font(.caption)
            } else {
                HStack {
                    Label(failed ? "Route lookup failed" : callsign == nil
                          ? "No callsign for route lookup" : "No published route for this callsign",
                          systemImage: "airplane.departure")
                    Spacer()
                    if failed { Button("Retry", action: retry) }
                }
                .font(.subheadline)
            }
        }
        .padding()
        .frame(maxWidth: .infinity)
        .background(.cyan.opacity(0.09), in: .rect(cornerRadius: 18))
    }

    private func airport(_ airport: FlightRoute.Airport, departure: Bool) -> some View {
        VStack(alignment: departure ? .leading : .trailing, spacing: 3) {
            Text(departure ? "FROM" : "TO").font(.caption2.bold()).foregroundStyle(.cyan)
            Text(airport.code).font(.title.bold()).minimumScaleFactor(0.75)
            if let city = airport.municipality { Text(city).font(.subheadline.bold()) }
            Text(airport.name).font(.caption).foregroundStyle(.secondary)
            if let country = airport.country_name { Text(country).font(.caption2).foregroundStyle(.secondary) }
        }
        .multilineTextAlignment(departure ? .leading : .trailing)
        .frame(maxWidth: .infinity, alignment: departure ? .leading : .trailing)
        .accessibilityElement(children: .combine)
    }
}

private extension Point {
    var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lon) }
}

private struct RouteOverview: View {
    let origin, destination: Point
    let plane: Aircraft
    let trail: [Point]

    var body: some View {
        Map(interactionModes: []) {
            MapPolyline(coordinates: [origin.coordinate, destination.coordinate], contourStyle: .geodesic)
                .stroke(.white.opacity(0.8), style: StrokeStyle(lineWidth: 2, dash: [5, 5]))
            if trail.count > 1 {
                MapPolyline(coordinates: trail.map(\.coordinate)).stroke(.cyan, lineWidth: 3)
            }
            Annotation("From", coordinate: origin.coordinate) {
                Circle().fill(.white).frame(width: 9, height: 9)
            }
            Annotation("To", coordinate: destination.coordinate) {
                Circle().fill(.yellow).frame(width: 10, height: 10)
            }
            Annotation(plane.callsign, coordinate: plane.position.coordinate) {
                Image(systemName: "airplane").font(.title3.bold()).foregroundStyle(.white)
                    .rotationEffect(.degrees((plane.heading ?? 90) - 90))
                    .padding(5).background(.blue, in: Circle())
            }
            .annotationTitles(.hidden)
        }
        .mapStyle(.standard(elevation: .flat, pointsOfInterest: .excludingAll))
        .frame(height: 185)
        .clipShape(.rect(cornerRadius: 14))
    }
}
