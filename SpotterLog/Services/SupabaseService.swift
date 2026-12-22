import Foundation

struct SupabaseService: StorageService {
    // TODO: Supply the Project URL through build configuration.
    // TODO: Supply the Anon Key, never a service-role key.
    // TODO: Configure a private Storage bucket name and authenticated owner policies.
    // TODO: Sync only explicitly published posts. Keep private log entries local.
    enum Failure: Error { case unconfigured }
    func load() async throws -> [SpottingPost] { throw Failure.unconfigured }
    func photo(for post: SpottingPost) async throws -> Data { throw Failure.unconfigured }
    func save(_ posts: [SpottingPost], adding: (UUID, Data)?, deleting: UUID?) async throws {
        throw Failure.unconfigured
    }
}
