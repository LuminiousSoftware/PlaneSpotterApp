import Foundation

// The portable test target has no CoreLocation or phone permissions.
@MainActor final class LocationService {
    var point: Point?
}

@MainActor func checkRadarResume() async throws {
    let model = RadarViewModel()
    model.mock = true
    let previous = model.session
    await model.run(session: previous, interval: 10)
    precondition(model.aircraft.count == 5)
    let selected = model.aircraft[0]
    model.selected = selected
    let area = RadarArea(center: Point(lat: 51, lon: 0))
    model.area = area
    model.suspend()
    precondition(model.aircraft.isEmpty && model.refreshing && model.updated == nil)
    precondition(model.area == area && model.selected?.id == selected.id)
    await model.run(session: previous, interval: 10)
    precondition(model.aircraft.isEmpty)
    await model.run(session: model.session, interval: 10)
    precondition(!model.refreshing && model.aircraft.count == 5)

    let now = Date(timeIntervalSince1970: 1_800_000_010)
    for epoch in ["1800000000", "1800000000000"] {
        let data = Data("""
        {"now":\(epoch),"ac":[{"lat":1,"lon":3,"hex":"abc","seen_pos":2},
        {"lat":2,"lon":4,"hex":"def","seen_pos":25}]}
        """.utf8)
        let fresh = try ADSBService.decode(data, received: now)
        precondition(fresh.count == 1 && fresh.first?.seen_pos == 12)
        let stale = try? ADSBService.decode(data, received: now.addingTimeInterval(30))
        precondition(stale == nil)
    }
}
