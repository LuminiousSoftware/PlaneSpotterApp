import Foundation
import ImageIO
import Observation
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

@MainActor @Observable
final class UploadViewModel {
    var selection: PhotosPickerItem?
    private(set) var jpeg: Data?
    private(set) var importing = false
    var registration = ""
    var type = ""
    var airline = ""
    var airport = ""
    var caption = ""
    var date = Date()
    var publish = true
    var message: String?

    private func clean(_ value: String) -> String {
        value.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    var valid: Bool {
        jpeg != nil && !importing && !clean(registration).isEmpty &&
        clean(type).uppercased().range(of: "^[A-Z0-9]{2,4}$", options: .regularExpression) != nil &&
        clean(airport).uppercased().range(of: "^[A-Z]{4}$", options: .regularExpression) != nil
    }

    func read(_ item: PhotosPickerItem) async {
        importing = true
        jpeg = nil
        message = nil
        defer { if selection == item { importing = false } }
        do {
            guard let data = try await item.loadTransferable(type: Data.self) else {
                throw CocoaError(.fileReadCorruptFile)
            }
            let result = try await Self.convert(data)
            guard !Task.isCancelled, selection == item else { return }
            jpeg = result
        } catch {
            if !Task.isCancelled && selection == item { message = "Couldn’t open this photo. Try another image." }
        }
    }

    // Downsample before decoding a full camera frame. Export only pixels, without EXIF GPS.
    nonisolated private static func convert(_ data: Data) async throws -> Data {
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: 2048
        ]
        let buffer = NSMutableData()
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
              let writer = CGImageDestinationCreateWithData(buffer as CFMutableData,
                  UTType.jpeg.identifier as CFString, 1, nil) else { throw CocoaError(.fileReadCorruptFile) }
        CGImageDestinationAddImage(writer, image, [kCGImageDestinationLossyCompressionQuality: 0.88] as CFDictionary)
        guard CGImageDestinationFinalize(writer) else { throw CocoaError(.fileWriteUnknown) }
        return buffer as Data
    }

    func save(to feed: FeedViewModel) async -> Bool {
        guard valid, let jpeg else { return false }
        let post = SpottingPost(registration: clean(registration).uppercased(), type: clean(type).uppercased(),
                                airline: clean(airline), airport: clean(airport).uppercased(),
                                caption: clean(caption), date: date, published: publish)
        return await feed.apply(.add(post, jpeg))
    }
}
