import Foundation

actor LocalStorageService: StorageService {
    private let folder: URL
    private var index: URL { folder.appendingPathComponent("spots.json") }

    init(folder: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("SpotterLog")) {
        self.folder = folder
    }

    private func image(_ id: UUID) -> URL {
        folder.appendingPathComponent(id.uuidString + ".jpg")
    }

    func load() throws -> [SpottingPost] {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        guard FileManager.default.fileExists(atPath: index.path) else {
            let posts = SpottingPost.examples()
            try save(posts, adding: nil, deleting: nil)
            return posts
        }
        let posts = try JSONDecoder().decode([SpottingPost].self, from: Data(contentsOf: index))
        // Reclaim files left behind by an interrupted add or delete.
        let keep = Set(posts.map { $0.id.uuidString + ".jpg" })
        for url in try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)
        where url.pathExtension == "jpg" && !keep.contains(url.lastPathComponent) {
            try? FileManager.default.removeItem(at: url)
        }
        return posts
    }

    func photo(for post: SpottingPost) throws -> Data {
        if let name = post.sample {
            guard let url = Bundle.main.url(forResource: name, withExtension: "jpg") else {
                throw CocoaError(.fileNoSuchFile)
            }
            return try Data(contentsOf: url)
        }
        return try Data(contentsOf: image(post.id))
    }

    func save(_ posts: [SpottingPost], adding: (UUID, Data)?, deleting: UUID?) throws {
        let data = try JSONEncoder().encode(posts)
        if let (id, jpeg) = adding {
            try jpeg.write(to: image(id), options: .atomic)
        }
        do {
            try data.write(to: index, options: .atomic)
        } catch {
            if let (id, _) = adding { try? FileManager.default.removeItem(at: image(id)) }
            throw error
        }
        if let deleting { try? FileManager.default.removeItem(at: image(deleting)) }
    }
}
