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
    private var local: [Aircraft] = []
    private var world: WorldTraffic?
    private var nextWorldRequest = Date.distantPast
    private(set) var aircraft: [Aircraft] = []
    private(set) var unlocated: [WorldTraffic.Unlocated] = []
    private(set) var localIDs = Set<String>()
    private(set) var worldStatus = "Loading worldwide…"
    var worldDate: Date? { world?.timestamp }
    var visible: [Aircraft] { aircraft.filter { area.contains($0) } }

    private func combine() {
        // Prefer the higher-cadence local feeds and keep every other worldwide ID.
        localIDs = Set(local.map(\.id))
        aircraft = local
        unlocated = []
        guard !mock, let world else { return }
        aircraft.append(contentsOf: world.planes.filter { !localIDs.contains($0.id) })
        let positioned = Set(aircraft.map(\.id))
        unlocated = world.unlocated.filter { !positioned.contains($0.id) }
    }

    func runWorld() async {
        while !Task.isCancelled && !mock {
            if let world, Date.now.timeIntervalSince(world.timestamp) > 120 {
                self.world = nil
                worldStatus = "Worldwide unavailable"
                combine()
            }
            if Date.now >= nextWorldRequest {
                nextWorldRequest = Date.now.addingTimeInterval(60)
                do {
                    let result = try await WorldTraffic.fetch()
                    try Task.checkCancellation()
                    guard abs(result.timestamp.timeIntervalSinceNow) <= 120 else {
                        throw ADSBService.Failure.unavailable
                    }
                    world = result
                    worldStatus = "OpenSky"
                    combine()
                } catch {
                    if Task.isCancelled { nextWorldRequest = .now; return }
                    if let limit = error as? WorldTraffic.Throttled {
                        nextWorldRequest = Date.now.addingTimeInterval(limit.seconds)
                    }
                    worldStatus = world == nil ? "Worldwide unavailable" : "OpenSky · Last known"
                }
            }
            do { try await Task.sleep(for: .seconds(5)) } catch { return }
        }
    }
    private(set) var message = "Connecting…"
    private(set) var updated: Date?
    var center: Point { mock ? .malaga : location.point ?? .malaga }
    var runway: String? {
        area.center.distanceNM(to: .malaga) <= Double(area.radius) ? Aircraft.runway(aircraft) : nil
    }

    func run() async {
        if mock {
            local = ADSBService.mock
            combine()
            updated = nil
            message = "Demo · Málaga"
            return
        }
        if updated == nil { local = []; combine() }
        message = "Updating…"
        do { try await Task.sleep(for: .seconds(1)) } catch { return }
        while !Task.isCancelled {
            do {
                let (planes, source) = try await service.fetch(area)
                try Task.checkCancellation()
                local = planes
                combine()
                updated = .now
                message = source
            } catch {
                if Task.isCancelled { return }
                if let updated, Date.now.timeIntervalSince(updated) < 30 {
                    message = "Last known · Retrying"
                } else {
                    message = "Local feeds offline"
                    local = []
                    combine()
                    updated = nil
                }
            }
            do { try await Task.sleep(for: .seconds(10)) } catch { return }
        }
    }
}
