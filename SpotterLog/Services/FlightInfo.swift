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

        func distance(from plane: Aircraft) -> String? {
            guard let latitude, let longitude, abs(latitude) <= 90, abs(longitude) <= 180 else { return nil }
            let point = Point(lat: latitude, lon: longitude)
            return Aircraft.reading(point.distanceNM(to: Point(lat: plane.lat, lon: plane.lon)), " NM")
        }
    }

    struct Airline: Decodable, Sendable { let name: String }
    let callsign_iata: String?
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
        return FlightRoute(callsign_iata: nil, airline: nil, origin: inbound ? mad : agp,
                           destination: inbound ? agp : mad)
    }
}

struct Airframe: Decodable, Sendable {
    let type, icao_type, manufacturer, registration, registered_owner, registered_owner_country_name: String?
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
