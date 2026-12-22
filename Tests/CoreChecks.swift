import Foundation

@main
struct CoreChecks {
    @MainActor static func main() async throws {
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
