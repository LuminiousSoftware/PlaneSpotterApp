import PhotosUI
import SwiftUI
import UIKit

struct UploadView: View {
    @Environment(FeedViewModel.self) private var feed
    @State private var draft = UploadViewModel()
    let saved: (Bool) -> Void

    var body: some View {
        @Bindable var draft = draft
        // PhotosPicker uses a Sendable label builder. Snapshot UI state on the main actor.
        let preview = draft.jpeg
        let isImporting = draft.importing
        NavigationStack {
            Form {
                Section {
                    PhotosPicker(selection: $draft.selection, matching: .images) {
                        VStack(spacing: 12) {
                            if let data = preview, let image = UIImage(data: data) {
                                Image(uiImage: image).resizable().scaledToFit()
                                    .clipShape(.rect(cornerRadius: 16))
                            } else if isImporting {
                                ProgressView()
                            } else {
                                Image(systemName: "photo.badge.plus").font(.largeTitle)
                            }
                            Text(preview == nil ? "Choose a photo" : "Change photo")
                        }
                        .frame(maxWidth: .infinity).padding(.vertical)
                    }
                    if let message = draft.message { Text(message).foregroundStyle(.red) }
                }
                Section("Aircraft") {
                    TextField("Registration · EC-MXV", text: $draft.registration)
                    TextField("ICAO type · A359", text: $draft.type)
                    TextField("Airport ICAO · LEMG", text: $draft.airport)
                    TextField("Airline (optional)", text: $draft.airline).textInputAutocapitalization(.words)
                }
                .textInputAutocapitalization(.characters)
                .autocorrectionDisabled()
                Section {
                    DatePicker("Spotted", selection: $draft.date, in: ...Date.now)
                    TextField("Notes or caption", text: $draft.caption, axis: .vertical)
                        .lineLimit(2...6)
                    Toggle("Publish to Community", isOn: $draft.publish)
                } footer: {
                    Text("All spots stay on this device. Published photos also appear in your local Community feed.")
                }
                Section {
                    Button {
                        Task {
                            let shared = draft.publish
                            if await draft.save(to: feed) {
                                self.draft = UploadViewModel()
                                saved(shared)
                            }
                        }
                    } label: {
                        Label(draft.publish ? "Save and publish" : "Save to my log", systemImage: "checkmark")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(!draft.valid || !feed.loaded)
                }
            }
            .disabled(feed.busy)
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle("New spot")
            .task(id: draft.selection) {
                if let item = draft.selection, draft.jpeg == nil { await draft.read(item) }
            }
        }
    }
}
