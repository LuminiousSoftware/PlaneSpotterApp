import Foundation

protocol StorageService: Sendable {
    func load() async throws -> [SpottingPost]
    func photo(for post: SpottingPost) async throws -> Data
    func save(_ posts: [SpottingPost], adding: (UUID, Data)?, deleting: UUID?) async throws
}
