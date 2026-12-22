import Foundation

@main
struct CoreChecks {
    @MainActor static func main() async throws {
        try await checkRadarResume()
        try checkFlightDetails()
        let planes = ADSBService.mock
        precondition(planes.count == 5 && planes.filter(\.rare).count == 3)
        precondition(Aircraft.runway(planes) == "13")
        precondition(Aircraft.runway([]) == nil)
        let bytes = try JSONEncoder().encode(["ac": planes])
        let decoded = try ADSBService.decode(bytes)
        guard case .ground = decoded.last?.alt_baro else { fatalError("Ground altitude") }
        let mixed = Data("""
        {"ac":[{},{"hex":"A","lat":1,"lon":3,"flight":" ABC  "},
        {"hex":"a","lat":2,"lon":3},{"hex":"b","lat":91,"lon":5}]}
        """.utf8)
        let valid = try ADSBService.decode(mixed)
        precondition(valid.count == 1 && valid[0].callsign == "ABC")

        precondition(planes[0].speedText == "147 kt")
        precondition(planes[4].altitudeText == "On ground" && planes[4].speedText == "8 kt")
        precondition(valid[0].speedText == "—" && valid[0].altitudeText == "—")
        precondition(AircraftPhoto.lookupURL(for: planes[0])?.path == "/pub/photos/reg/EC-MXV")
        precondition(AircraftPhoto.lookupURL(for: valid[0]) == nil)
        let reports = try ADSBService.decode(Data("""
        {"ac":[{"hex":"3C6444","lat":1,"lon":3,"alt_geom":850,"gs":0},
               {"hex":"abcdef","lat":1,"lon":3,"alt_geom":850,"alt_baro":800,"gs":98.7}]}
        """.utf8))
        precondition(AircraftPhoto.lookupURL(for: reports[0])?.path == "/pub/photos/hex/3c6444")
        precondition(reports[0].altitudeText == "850 ft" && reports[0].speedText == "0 kt")
        precondition(reports[1].altitudeText == "800 ft" && reports[1].speedText == "99 kt")

        let additional = try ADSBService.decode(Data("""
        {"aircraft":[{"hex":"3c6444","lat":4,"lon":3,"seen_pos":1},
                     {"hex":"aaaaaa","lat":5,"lon":3},{}]}
        """.utf8))
        let merged = ADSBService.merge([reports, additional])
        precondition(merged.count == 3 && merged.first?.lat == 4)
        precondition(ADSBService.merge([additional, reports]).first?.lat == 4)
        precondition(RadarArea(center: .malaga, cornerDistance: 1).radius == 25)
        precondition(RadarArea(center: .malaga, cornerDistance: 150).radius > 150)
        precondition(RadarArea(center: .malaga, cornerDistance: 800).radius == 250)

        let world = try WorldTraffic.decode(Data("""
        {"time":100,"states":[["abc123",null,"",99,100,179.5,12,304.8,false,51.444,90,0,null,320,"1200"],
        ["b","TEST ","",null,100,null,null],["c",null,"",100,100,0,0,null,true],[]]}
        """.utf8))
        precondition(world.planes.count == 2 && world.unlocated.first?.callsign == "TEST")
        precondition(world.planes[0].speedText == "100 kt" && world.planes[0].seen_pos == 1)
        precondition(world.planes[1].altitudeText == "On ground")
        let edge = RadarArea(center: Point(lat: 12, lon: -179), north: 13, south: 10, longitudeSpan: 4)
        precondition(edge.contains(world.planes[0]) && !edge.contains(world.planes[1]))
        let partial = try ADSBService.decode(Data("""
        {"ac":[{"hex":"~abc","lat":"12.5","lon":-5,"gs":"N/A","squawk":12,"alt_baro":"unknown"}]}
        """.utf8))
        precondition(partial.count == 1 && partial[0].squawk == "0012" && partial[0].gs == nil)

        precondition(FlightInfo.callsign(valid[0]) == "ABC")
        precondition(FlightInfo.callsign(reports[0]) == nil)
        let route = try FlightInfo.decodeRoute(Data("""
        {"response":{"flightroute":{"callsign_iata":"BA117",
        "origin":{"name":"Heathrow","iata_code":"LHR"},
        "destination":{"name":"Kennedy","icao_code":"KJFK","latitude":1,"longitude":3}}}}
        """.utf8))
        precondition(route?.origin.code == "LHR" && route?.destination.code == "KJFK")
        precondition(route?.destination.distance(from: valid[0]) == "0 NM")
        precondition(route?.origin.distance(from: valid[0]) == nil)
        let airframe = try FlightInfo.decodeAirframe(Data("""
        {"response":{"aircraft":{"manufacturer":"Airbus","registration":"D-AIBD"}}}
        """.utf8))
        precondition(airframe?.registration == "D-AIBD" && airframe?.manufacturer == "Airbus")

        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: dir) }
        let feed = FeedViewModel(storage: LocalStorageService(folder: dir))
        await feed.load()
        precondition(feed.posts.count == 3)
        let post = SpottingPost(registration: "TEST", type: "A359", airline: "", airport: "LEMG",
                                caption: "Test", date: .now, published: false)
        let photo = try Data(contentsOf: URL(fileURLWithPath: "SpotterLog/Resources/1512289984044-071903207f5e.jpg"))
        await feed.apply(.add(post, photo))
        precondition(feed.posts.first?.published == false)
        await feed.apply(.like(post.id))
        await feed.apply(.publish(post.id))
        let reopened = FeedViewModel(storage: LocalStorageService(folder: dir))
        await reopened.load()
        precondition(reopened.posts.count == 4 && reopened.posts.first?.likes == 1)
        precondition(reopened.posts.first?.published == true)
        let saved = try await reopened.storage.photo(for: post)
        precondition(saved == photo)
        await reopened.apply(.delete(post.id))
        let after = try await reopened.storage.load()
        precondition(after.count == 3)
        precondition(!FileManager.default.fileExists(atPath: dir.appendingPathComponent(post.id.uuidString + ".jpg").path))
        print("Radar and local log checks passed.")
    }
}
