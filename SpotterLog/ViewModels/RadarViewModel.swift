import Foundation
import Observation

@MainActor @Observable
final class RadarViewModel {
    private let service = ADSBService()
    let location = LocationService()
    var mock = false
    var highlight = false
    var selected: Aircraft?
    private(set) var aircraft: [Aircraft] = []
    private(set) var message = "Connecting…"
    private(set) var updated: Date?
    var center: Point { mock ? .malaga : location.point ?? .malaga }
    var runway: String? {
        center.distanceNM(to: .malaga) <= 100 ? Aircraft.runway(aircraft) : nil
    }

    func run() async {
        aircraft = []
        updated = nil
        if mock {
            aircraft = ADSBService.mock
            message = "Demo · Málaga"
            return
        }
        message = "Connecting…"
        while !Task.isCancelled {
            do {
                let (planes, source) = try await service.fetch(center)
                try Task.checkCancellation()
                aircraft = planes
                updated = .now
                message = source
            } catch {
                if Task.isCancelled { return }
                message = "Offline · Try mock data"
                aircraft = []
                updated = nil
            }
            do { try await Task.sleep(for: .seconds(15)) } catch { return }
        }
    }
}
