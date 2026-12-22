import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

struct FlightRoute: Decodable, Sendable {
    struct Airport: Decodable, Sendable {
        let iata_code, icao_code, municipality, country_name: String?
        let name: String
        let latitude, longitude: Double?

        var code: String {
            [iata_code, icao_code].compactMap { $0 }.first { !$0.isEmpty } ?? "—"
        }

        var point: Point? {
            guard let latitude, let longitude, abs(latitude) <= 90, abs(longitude) <= 180 else { return nil }
            return Point(lat: latitude, lon: longitude)
        }

        func distance(from plane: Aircraft) -> String? {
            guard let point else { return nil }
            return Aircraft.reading(point.distanceNM(to: Point(lat: plane.lat, lon: plane.lon)), " NM")
        }
    }

    struct Airline: Decodable, Sendable { let name: String }
    let callsign, callsign_icao, callsign_iata: String?
    let airline: Airline?
    let origin, destination: Airport

    static func demo(_ id: String) -> FlightRoute {
        let agp = Airport(iata_code: "AGP", icao_code: "LEMG", municipality: "Málaga",
                          country_name: "Spain", name: "Málaga–Costa del Sol Airport",
                          latitude: 36.6749, longitude: -4.4991)
        let mad = Airport(iata_code: "MAD", icao_code: "LEMD", municipality: "Madrid",
                          country_name: "Spain", name: "Adolfo Suárez Madrid–Barajas Airport",
                          latitude: 40.4722, longitude: -3.5608)
        let inbound = ["341001", "341002"].contains(id)
        return FlightRoute(callsign: nil, callsign_icao: nil, callsign_iata: nil, airline: nil, origin: inbound ? mad : agp,
                           destination: inbound ? agp : mad)
    }
}

struct Airframe: Decodable, Sendable {
    let mode_s, type, icao_type, manufacturer, registration, registered_owner, registered_owner_country_name: String?

    func agrees(with plane: Aircraft) -> Bool {
        if let mode_s, mode_s.lowercased() != plane.id { return false }
        if let type = plane.t, let icao_type, type.uppercased() != icao_type.uppercased() { return false }
        if let r = plane.r, let registration {
            func clean(_ text: String) -> String { text.uppercased().filter { $0.isLetter || $0.isNumber } }
            return clean(r) == clean(registration)
        }
        return true
    }
}

enum FlightInfo {
    private struct Result: Decodable {
        let flightroute: FlightRoute?
        let aircraft: Airframe?
    }
    private struct Envelope: Decodable { let response: Result }

    static func callsign(_ plane: Aircraft) -> String? {
        guard let value = plane.flight?.trimmingCharacters(in: .whitespacesAndNewlines).uppercased(),
              value.wholeMatch(of: #/[A-Z0-9]{2,8}/#) != nil else { return nil }
        return value
    }

    static func decodeRoute(_ data: Data) throws -> FlightRoute? {
        try JSONDecoder().decode(Envelope.self, from: data).response.flightroute
    }

    static func decodeAirframe(_ data: Data) throws -> Airframe? {
        try JSONDecoder().decode(Envelope.self, from: data).response.aircraft
    }

    private static func request(_ path: String) async throws -> Data? {
        let url = URL(string: "https://api.adsbdb.com/v0/")!.appending(path: path)
        let (data, response) = try await URLSession.shared.data(for: URLRequest(url: url, timeoutInterval: 8))
        guard let http = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        if http.statusCode == 404 { return nil }
        guard http.statusCode == 200 else { throw URLError(.badServerResponse) }
        return data
    }

    static func route(for callsign: String) async throws -> FlightRoute? {
        guard let data = try await request("callsign/\(callsign)") else { return nil }
        return try decodeRoute(data)
    }

    static func airframe(_ id: String) async throws -> Airframe? {
        guard id.wholeMatch(of: #/[a-fA-F0-9]{6}/#) != nil,
              let data = try await request("aircraft/\(id.uppercased())") else { return nil }
        return try decodeAirframe(data)
    }
}

extension Point {
    func bearing(to other: Point) -> Double {
        let factor = Double.pi / 180
        let delta = (other.lon - lon) * factor
        let a = lat * factor
        let b = other.lat * factor
        return atan2(sin(delta) * cos(b), cos(a) * sin(b) - sin(a) * cos(b) * cos(delta)) / factor
    }
}

extension FlightRoute {
    enum Check: String {
        case plausible = "Estimated route"
        case missing = "Route can’t be checked"
        case mismatch = "Callsign mismatch"
        case position = "Position conflicts with published route"
        case direction = "Track conflicts with published route"
    }

    // Reject implausible database matches. Geometry cannot confirm a filed flight plan.
    func check(_ plane: Aircraft) -> Check {
        guard let code = FlightInfo.callsign(plane),
              [callsign, callsign_icao, callsign_iata].compactMap({ $0?.uppercased() }).contains(code)
        else { return .mismatch }
        guard let a = origin.point, let b = destination.point else { return .missing }
        let length = a.distanceNM(to: b)
        guard length > 2 else { return .missing }
        let p = plane.position
        let start = a.distanceNM(to: p), end = b.distanceNM(to: p)
        if case .ground = plane.alt_baro { return min(start, end) <= 5 ? .plausible : .position }
        if min(start, end) <= 20 { return .plausible }
        let radians = Double.pi / 180
        let delta = (a.bearing(to: p) - a.bearing(to: b)) * radians
        let cross = abs(asin(sin(start / 3440.065) * sin(delta))) * 3440.065
        let margin = min(300, max(35, length * 0.12))
        guard cross <= margin, max(start, end) <= length + min(60, margin) else { return .position }
        guard let track = plane.track, (0...360).contains(track), (plane.gs ?? 0) > 60 else { return .missing }
        return cos((track - p.bearing(to: b)) * radians) > 0 ? .plausible : .direction
    }
}
