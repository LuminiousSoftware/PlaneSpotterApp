import SwiftUI

@main
struct SpotterLogApp: App {
    @State private var feed = FeedViewModel()

    var body: some Scene {
        WindowGroup {
            MainTabView().environment(feed)
        }
    }
}
