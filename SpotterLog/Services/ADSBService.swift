import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

actor ADSBService {
    private var retryAfter: [String: Date] = [:]

    enum Failure: Error { case unavailable }
    private struct Row: Decodable {
        let plane: Aircraft?
        init(from decoder: Decoder) throws { plane = try? Aircraft(from: decoder) }
    }
    private struct Response: Decodable {
        let ac, aircraft: [Row]?
        let now: Double?
    }

    static func decode(_ data: Data, received: Date? = nil) throws -> [Aircraft] {
        let response = try JSONDecoder().decode(Response.self, from: data)
        guard let rows = response.ac ?? response.aircraft else { throw Failure.unavailable }
        // ADSB.lol reports milliseconds and adsb.fi reports seconds.
        let epoch = response.now.map { $0 > 1e11 ? $0 / 1000 : $0 }
        let delay = max(0, (received?.timeIntervalSince1970 ?? 0) - (epoch ?? .infinity))
        guard delay <= 30 else { throw Failure.unavailable }
        var seen = Set<String>()
        return rows.compactMap(\.plane).compactMap { plane in
            var adjusted = plane
            if received != nil {
                let age = delay + max(0, plane.seen_pos ?? 0)
                guard age <= 30 else { return nil }
                adjusted.seen_pos = age
            }
            return adjusted
        }.filter {
            abs($0.lat) <= 90 && abs($0.lon) <= 180 && !$0.hex.isEmpty && seen.insert($0.id).inserted
        }
    }

    static func merge(_ groups: [[Aircraft]]) -> [Aircraft] {
        var planes = [String: Aircraft]()
        for group in groups {
            for plane in group {
                if let old = planes[plane.id], (old.seen_pos ?? .infinity) <= (plane.seen_pos ?? .infinity) {
                    continue
                }
                planes[plane.id] = plane
            }
        }
        return planes.values.sorted { $0.id < $1.id }
    }

    private func request(_ host: String, path: String) async -> (Data, Date)? {
        if let next = retryAfter[host], next > .now { return nil }
        guard !Task.isCancelled, let url = URL(string: "https://\(host)\(path)") else { return nil }
        do {
            let request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 7)
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse else { return nil }
            switch http.statusCode {
            case 200: return (data, .now)
            case 401, 403: retryAfter[host] = Date.now.addingTimeInterval(900)
            case 429:
                let delay = http.value(forHTTPHeaderField: "Retry-After").flatMap(Double.init) ?? 60
                retryAfter[host] = Date.now.addingTimeInterval(max(delay, 60))
            default: break
            }
        } catch { return nil }
        return nil
    }

    func fetch(_ area: RadarArea) async throws -> ([Aircraft], String) {
        let lat = String(format: "%.4f", locale: Locale(identifier: "en_US_POSIX"), area.center.lat)
        let lon = String(format: "%.4f", locale: Locale(identifier: "en_US_POSIX"), area.center.lon)
        async let fi = request("opendata.adsb.fi", path: "/api/v2/lat/\(lat)/lon/\(lon)/dist/\(area.radius)")
        async let lol = request("api.adsb.lol", path: "/v2/point/\(lat)/\(lon)/\(area.radius)")
        let (a, b) = await (fi, lol)
        try Task.checkCancellation()
        // Compare both feeds at one instant, even if a provider was slow to respond.
        let now = Date.now
        func reports(_ input: (Data, Date)?) -> [Aircraft]? {
            guard let (data, received) = input, let rows = try? Self.decode(data, received: received) else { return nil }
            let wait = max(0, now.timeIntervalSince(received))
            return rows.compactMap { row in
                var plane = row
                let age = (row.seen_pos ?? 0) + wait
                guard age <= 30 else { return nil }
                plane.seen_pos = age
                return plane
            }
        }
        let first = reports(a), second = reports(b)
        guard first != nil || second != nil else { throw Failure.unavailable }
        let source = first == nil ? "ADSB.lol" : second == nil ? "adsb.fi" : "adsb.fi + ADSB.lol"
        return (Self.merge([first, second].compactMap { $0 }), source)
    }

    static let mock: [Aircraft] = {
        let json = """
        {"ac":[
        {"hex":"341001","flight":"IBE317","r":"EC-MXV","t":"A359","lat":36.721,"lon":-4.569,"track":132,"gs":147,"alt_baro":1450,"baro_rate":-650,"squawk":"4321"},
        {"hex":"341002","flight":"AEA54","r":"EC-MSZ","t":"B789","lat":36.762,"lon":-4.629,"track":131,"gs":164,"alt_baro":2650,"baro_rate":-810,"squawk":"2401"},
        {"hex":"341003","flight":"RYR34K","r":"EI-DAP","t":"B738","lat":36.58,"lon":-4.41,"track":98,"gs":231,"alt_baro":4700,"baro_rate":1700,"squawk":"0633"},
        {"hex":"341004","flight":"UAE202","r":"A6-EOB","t":"A388","lat":36.75,"lon":-4.27,"track":260,"gs":454,"alt_baro":35000,"baro_rate":0,"squawk":"4710"},
        {"hex":"341005","flight":"VLG19","r":"EC-NDC","t":"A20N","lat":36.6749,"lon":-4.4991,"track":310,"gs":8,"alt_baro":"ground","baro_rate":0,"squawk":"2000"}
        ]}
        """
        return (try? decode(Data(json.utf8))) ?? []
    }()
}
