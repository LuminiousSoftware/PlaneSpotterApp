import Foundation
import Observation

@MainActor @Observable
final class RadarViewModel {
    private let service = ADSBService()
    let location = LocationService()
    var mock = false
    var highlight = false
    var selected: Aircraft?
    var area = RadarArea(center: .malaga)
    private(set) var aircraft: [Aircraft] = []
    private(set) var message = "Connecting…"
    private(set) var updated: Date?
    var center: Point { mock ? .malaga : location.point ?? .malaga }
    var runway: String? {
        area.center.distanceNM(to: .malaga) <= Double(area.radius) ? Aircraft.runway(aircraft) : nil
    }

    func run() async {
        if mock {
            aircraft = ADSBService.mock
            updated = nil
            message = "Demo · Málaga"
            return
        }
        if updated == nil { aircraft = [] }
        message = "Updating…"
        do { try await Task.sleep(for: .seconds(1)) } catch { return }
        while !Task.isCancelled {
            do {
                let (planes, source) = try await service.fetch(area)
                try Task.checkCancellation()
                aircraft = planes
                updated = .now
                message = source
            } catch {
                if Task.isCancelled { return }
                if let updated, Date.now.timeIntervalSince(updated) < 30 {
                    message = "Last known · Retrying"
                } else {
                    message = "Offline · Retrying"
                    aircraft = []
                    updated = nil
                }
            }
            do { try await Task.sleep(for: .seconds(10)) } catch { return }
        }
    }
}
