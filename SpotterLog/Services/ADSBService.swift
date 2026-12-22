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
    private struct Response: Decodable { let ac: [Row] }

    static func decode(_ data: Data) throws -> [Aircraft] {
        let rows = try JSONDecoder().decode(Response.self, from: data).ac
        var seen = Set<String>()
        return rows.compactMap(\.plane).filter {
            abs($0.lat) <= 90 && abs($0.lon) <= 180 && !$0.hex.isEmpty && seen.insert($0.id).inserted
        }
    }

    func fetch(_ center: Point) async throws -> ([Aircraft], String) {
        for host in ["api.airplanes.live", "api.adsb.one", "api.adsb.lol"] {
            try Task.checkCancellation()
            if let next = retryAfter[host], next > Date.now { continue }
            let path = String(format: "/v2/point/%.4f/%.4f/100", locale: Locale(identifier: "en_US_POSIX"),
                              center.lat, center.lon)
            guard let url = URL(string: "https://\(host)\(path)") else { continue }
            do {
                let request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
                let (data, response) = try await URLSession.shared.data(for: request)
                guard let http = response as? HTTPURLResponse else { continue }
                switch http.statusCode {
                case 200: break
                case 401, 403:
                    retryAfter[host] = Date.now.addingTimeInterval(900)
                    continue
                case 429:
                    let delay = http.value(forHTTPHeaderField: "Retry-After").flatMap(Double.init) ?? 60
                    retryAfter[host] = Date.now.addingTimeInterval(max(delay, 60))
                    continue
                default: continue
                }
                return (try Self.decode(data), host)
            } catch { try Task.checkCancellation() }
        }
        throw Failure.unavailable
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
