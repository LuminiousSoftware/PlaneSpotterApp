import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

struct WorldTraffic: Sendable {
    struct Unlocated: Identifiable, Sendable {
        let id: String
        let callsign: String
    }
    let timestamp: Date
    let planes: [Aircraft]
    let unlocated: [Unlocated]

    // OpenSky state vectors use longitude first and SI units.
    static func decode(_ data: Data) throws -> WorldTraffic {
        guard let object = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let time = object["time"] as? Double, let rows = object["states"] as? [Any] else {
            throw ADSBService.Failure.unavailable
        }
        var planes = [Aircraft]()
        var missing = [Unlocated]()
        var ids = Set<String>()
        var missingIDs = Set<String>()
        for case let row as [Any] in rows {
            guard row.count >= 7, let hex = row[0] as? String, !hex.isEmpty else { continue }
            let callsign = (row[1] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
            guard let lon = row[5] as? Double, let lat = row[6] as? Double,
                  abs(lat) <= 90, abs(lon) <= 180 else {
                guard missingIDs.insert(hex.lowercased()).inserted else { continue }
                missing.append(Unlocated(id: hex.lowercased(), callsign: callsign ?? ""))
                continue
            }
            guard ids.insert(hex.lowercased()).inserted else { continue }
            func number(_ index: Int) -> Double? { row.count > index ? row[index] as? Double : nil }
            let ground = row.count > 8 && row[8] as? Bool == true
            let altitude = number(7).map { Aircraft.Altitude.feet($0 / 0.3048) }
            planes.append(Aircraft(hex: hex, lat: lat, lon: lon, flight: callsign, r: nil, t: nil,
                squawk: row.count > 14 ? row[14] as? String : nil,
                seen_pos: number(3).map { max(0, time - $0) }, desc: nil,
                alt_baro: ground ? .ground : altitude, alt_geom: number(13).map { $0 / 0.3048 },
                gs: number(9).map { $0 * 3600 / 1852 }, track: number(10), true_heading: nil,
                baro_rate: nil, geom_rate: number(11).map { $0 * 60 / 0.3048 }))
        }
        return WorldTraffic(timestamp: Date(timeIntervalSince1970: time), planes: planes, unlocated: missing)
    }

    static func fetch() async throws -> WorldTraffic {
        let url = URL(string: "https://opensky-network.org/api/states/all")!
        let request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 18)
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw ADSBService.Failure.unavailable }
        if http.statusCode == 429 {
            let delay = Double(http.value(forHTTPHeaderField: "X-Rate-Limit-Retry-After-Seconds")
                ?? http.value(forHTTPHeaderField: "Retry-After") ?? "") ?? 900
            throw Throttled(seconds: max(60, delay))
        }
        guard http.statusCode == 200 else { throw ADSBService.Failure.unavailable }
        return try decode(data)
    }

    struct Throttled: Error { let seconds: Double }
}
