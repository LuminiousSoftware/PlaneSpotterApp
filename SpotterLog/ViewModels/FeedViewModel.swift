import Foundation
import Observation

@MainActor @Observable
final class FeedViewModel {
    let storage: any StorageService
    private(set) var posts: [SpottingPost] = []
    private(set) var loaded = false
    private(set) var busy = false
    var errorMessage: String?

    init(storage: any StorageService = LocalStorageService()) { self.storage = storage }

    func load() async {
        guard !busy, !loaded else { return }
        busy = true
        defer { busy = false }
        do {
            posts = try await storage.load()
            loaded = true
        } catch { errorMessage = "Couldn’t open the log. " + error.localizedDescription }
    }

    enum Change: Sendable {
        case add(SpottingPost, Data), like(UUID), publish(UUID), delete(UUID)
    }

    @discardableResult
    func apply(_ change: Change) async -> Bool {
        guard loaded, !busy else { return false }
        busy = true
        defer { busy = false }
        var result = posts
        var adding: (UUID, Data)?
        var deleting: UUID?
        switch change {
        case let .add(post, jpeg):
            result.insert(post, at: 0)
            adding = (post.id, jpeg)
        case let .like(id):
            guard let index = result.firstIndex(where: { $0.id == id }) else { return false }
            result[index].liked.toggle()
        case let .publish(id):
            guard let index = result.firstIndex(where: { $0.id == id && $0.sample == nil }) else { return false }
            result[index].published.toggle()
        case let .delete(id):
            guard let index = result.firstIndex(where: { $0.id == id && $0.sample == nil }) else { return false }
            result.remove(at: index)
            deleting = id
        }
        do {
            try await storage.save(result, adding: adding, deleting: deleting)
            posts = result
            return true
        } catch {
            errorMessage = "Couldn’t save changes. " + error.localizedDescription
            return false
        }
    }
}
