import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

struct AircraftPhoto: Decodable, Sendable {
    struct Thumbnail: Decodable, Sendable { let src: URL }
    let thumbnail_large: Thumbnail
    let link: URL
    let photographer: String

    private struct Response: Decodable { let photos: [AircraftPhoto] }

    static func lookupURL(for aircraft: Aircraft) -> URL? {
        let base = URL(string: "https://api.planespotters.net/pub/photos")!
        if let registration = aircraft.r?.trimmingCharacters(in: .whitespacesAndNewlines),
           registration.wholeMatch(of: #/[A-Za-z0-9-]+/#) != nil {
            return base.appending(path: "reg").appending(component: registration)
        }
        guard aircraft.id.wholeMatch(of: #/[a-f0-9]{6}/#) != nil else { return nil }
        return base.appending(path: "hex").appending(component: aircraft.id)
    }

    static func fetch(_ url: URL) async throws -> AircraftPhoto? {
        var request = URLRequest(url: url, timeoutInterval: 8)
        request.setValue("SpotterLog/1.0 (+https://github.com/LuminiousSoftware/PlaneSpotterApp)",
                         forHTTPHeaderField: "User-Agent")
        let (data, response) = try await URLSession.shared.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { return nil }
        return try JSONDecoder().decode(Response.self, from: data).photos.first {
            $0.thumbnail_large.src.scheme == "https" && $0.link.scheme == "https"
        }
    }
}
