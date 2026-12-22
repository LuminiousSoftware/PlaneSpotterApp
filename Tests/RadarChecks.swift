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

func checkFlightDetails() throws {
    let flights = try ADSBService.decode(Data("""
    {"ac":[
      {"hex":"1","flight":"TST10","lat":0,"lon":3,"track":90,"gs":300},
      {"hex":"2","flight":"TST10","lat":0,"lon":3,"track":270,"gs":300},
      {"hex":"3","flight":"TST10","lat":10,"lon":3,"track":90,"gs":300},
      {"hex":"4","flight":"TST20","lat":0,"lon":3,"track":90,"gs":300},
      {"hex":"5","flight":"TST10","lat":0,"lon":3,"alt_baro":"ground"},
      {"hex":"6","flight":"TST10","lat":0,"lon":3}
    ]}
    """.utf8))
    let parsed = try FlightInfo.decodeRoute(Data("""
    {"response":{"flightroute":{"callsign_icao":"TST10",
    "origin":{"name":"A","latitude":0,"longitude":0},
    "destination":{"name":"B","latitude":0,"longitude":6}}}}
    """.utf8))
    guard let route = parsed else { fatalError("Missing test route") }
    precondition(flights.map { route.check($0) } ==
        [.plausible, .direction, .position, .mismatch, .position, .missing])
    let record = try FlightInfo.decodeAirframe(Data("""
    {"response":{"aircraft":{"mode_s":"341001","registration":"ECMXV","icao_type":"A359"}}}
    """.utf8))
    precondition(record?.agrees(with: ADSBService.mock[0]) == true)
    precondition(record?.agrees(with: ADSBService.mock[1]) == false)
    var track = FlightTrack()
    let time = Date.now
    track.record(.malaga, at: time)
    track.record(Point(lat: 36.68, lon: -4.5), at: time.addingTimeInterval(10))
    track.record(Point(lat: 0, lon: 0), at: time)
    precondition(track.points.count == 2)
    track.record(Point(lat: 36.69, lon: -4.5), at: time.addingTimeInterval(200))
    precondition(track.points.count == 1)
    track.record(Point(lat: 0, lon: 0), at: time.addingTimeInterval(201))
    precondition(track.points.count == 1)
}
