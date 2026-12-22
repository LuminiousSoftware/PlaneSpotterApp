import SwiftUI

struct MainTabView: View {
    private enum Section: Hashable { case radar, upload, feed }
    @State private var tab = Section.radar
    @State private var mine = false
    @Environment(FeedViewModel.self) private var feed

    var body: some View {
        TabView(selection: $tab) {
            Tab("Radar", systemImage: "airplane", value: Section.radar) {
                RadarView()
            }
            Tab("New spot", systemImage: "plus.circle.fill", value: Section.upload) {
                UploadView { published in
                    mine = !published
                    tab = .feed
                }
            }
            Tab("Feed", systemImage: "photo.stack", value: Section.feed) {
                FeedView(mine: $mine)
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .task { await feed.load() }
        .alert("SpotterLog", isPresented: Binding(get: { feed.errorMessage != nil },
            set: { if !$0 { feed.errorMessage = nil } })) {
            Button("OK") { feed.errorMessage = nil }
        } message: { Text(feed.errorMessage ?? "") }
    }
}
