import SwiftUI
import UIKit

struct FeedView: View {
    @Environment(FeedViewModel.self) private var feed
    @Binding var mine: Bool
    @State private var pending: SpottingPost?

    var body: some View {
        let posts = feed.posts.filter { mine ? $0.sample == nil : $0.published }
        NavigationStack {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing: 24) {
                        Picker("Show spots", selection: $mine) {
                            Text("Community").tag(false)
                            Text("My log").tag(true)
                        }
                        .pickerStyle(.segmented).padding(.horizontal).id("feed-top")
                        if !feed.loaded {
                            if feed.busy { ProgressView() }
                            else { Button("Retry") { Task { await feed.load() } } }
                        } else if posts.isEmpty {
                            ContentUnavailableView("No spots yet", systemImage: "camera",
                                                   description: Text("Add your first photo in New spot."))
                        }
                        ForEach(posts) { post in
                            SpotCard(post: post) { pending = post }
                            Divider()
                        }
                    }
                    .padding(.vertical)
                }
                .onChange(of: feed.posts.count) { old, new in
                    guard new > old else { return }
                    proxy.scrollTo("feed-top", anchor: .top)
                }
                .onChange(of: mine) { _, _ in
                    proxy.scrollTo("feed-top", anchor: .top)
                }
            }
            .navigationTitle(mine ? "My log" : "Community")
            .alert("Delete this spot?", isPresented: Binding(get: { pending != nil },
                set: { if !$0 { pending = nil } }), presenting: pending) { post in
                Button("Delete", role: .destructive) { Task { await feed.apply(.delete(post.id)) } }
                Button("Cancel", role: .cancel) {}
            } message: { _ in
                Text("This removes the saved photo and its details from your log and feed.")
            }
        }
    }
}

private struct SpotCard: View {
    @Environment(FeedViewModel.self) private var feed
    let post: SpottingPost
    let delete: () -> Void
    @State private var photo: UIImage?
    @State private var failed = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(post.registration).font(.headline.monospaced())
                    .padding(.vertical, 5).padding(.horizontal, 10)
                    .background(.tint.opacity(0.14), in: Capsule())
                Text(post.type).font(.subheadline.monospaced())
                    .padding(.vertical, 5).padding(.horizontal, 10)
                    .background(.quaternary, in: Capsule())
                Spacer()
                Label(post.airport, systemImage: "mappin").font(.subheadline.bold())
            }
            .padding(.horizontal)
            if let photo {
                Image(uiImage: photo).resizable().scaledToFit()
            } else {
                ZStack {
                    Rectangle().fill(.quaternary).aspectRatio(1.5, contentMode: .fit)
                    if failed { Label("Photo unavailable", systemImage: "photo") }
                    else { ProgressView() }
                }
            }
            HStack {
                Button {
                    Task { await feed.apply(.like(post.id)) }
                } label: {
                    Label("\(post.likes)", systemImage: post.liked ? "heart.fill" : "heart")
                        .contentTransition(.numericText())
                }
                .accessibilityLabel("\(post.likes) likes, " + (post.liked ? "unlike" : "like"))
                .tint(post.liked ? Color.pink : Color.primary)
                .buttonStyle(.bordered)
                Text(post.date, style: .relative).font(.caption).foregroundStyle(.secondary)
                Spacer()
                if post.sample != nil {
                    Text("Sample").font(.caption).foregroundStyle(.secondary)
                } else {
                    Image(systemName: post.published ? "person.2" : "lock")
                        .accessibilityLabel(post.published ? "Published" : "Private")
                    Menu {
                        Button(post.published ? "Remove from feed" : "Publish to feed") {
                            Task { await feed.apply(.publish(post.id)) }
                        }
                        Button("Delete spot", role: .destructive, action: delete)
                    } label: {
                        Label("Manage spot", systemImage: "ellipsis.circle").labelStyle(.iconOnly)
                    }
                }
            }
            .disabled(feed.busy).padding(.horizontal)
            VStack(alignment: .leading, spacing: 4) {
                if !post.airline.isEmpty { Text(post.airline).bold() }
                if !post.caption.isEmpty { Text(post.caption) }
                Text(post.date.formatted(date: .abbreviated, time: .shortened))
                    .font(.caption).foregroundStyle(.secondary)
            }
            .padding(.horizontal)
        }
        .task(id: post.id) {
            do {
                let data = try await feed.storage.photo(for: post)
                guard !Task.isCancelled else { return }
                photo = UIImage(data: data)
                failed = photo == nil
            } catch { failed = true }
        }
        .onDisappear { photo = nil }
    }
}
