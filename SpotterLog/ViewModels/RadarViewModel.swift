import Foundation
import Observation

@MainActor @Observable
final class RadarViewModel {
    private let service = ADSBService()
    let location = LocationService()
    var mock = false {
        didSet {
            if oldValue != mock {
                selected = nil
                suspend()
            }
        }
    }
    private(set) var session = 0
    private var worldRetry = Date.distantPast
    private var recentLocal = [String: Date]()
    private(set) var refreshing = true

    // Invalidate in-flight responses even if iOS suspends before cancellation completes.
    func suspend() {
        session += 1
        trail = FlightTrack()
        local = []
        world = nil
        updated = nil
        nextWorldRequest = worldRetry
        refreshing = true
        message = "Refreshing radar…"
        worldStatus = worldRetry > .now ? "OpenSky · Rate limited" : "Loading worldwide…"
        combine()
    }

    var selected: Aircraft? {
        didSet {
            if oldValue?.id != selected?.id {
                trail = FlightTrack()
                following = selected != nil
                recordSelected()
            }
        }
    }
    var following = false
    private(set) var trail = FlightTrack()
    var current: Aircraft? {
        guard let id = selected?.id else { return nil }
        return aircraft.first { $0.id == id }
    }

    func fixTime(_ plane: Aircraft) -> Date? {
        let stamp = localIDs.contains(plane.id) ? updated : worldDate
        return stamp?.addingTimeInterval(-max(0, plane.seen_pos ?? 0))
    }

    private func recordSelected() {
        guard let plane = current, let time = fixTime(plane) else { return }
        trail.record(plane.position, at: time)
    }

    private(set) var searchArea = RadarArea(center: .malaga)
    var area = RadarArea(center: .malaga) {
        didSet {
            if area.needsSearch(from: searchArea) { searchArea = area }
        }
    }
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
        defer { recordSelected() }
        // Prefer the higher-cadence local feeds and keep every other worldwide ID.
        localIDs = Set(local.map(\.id))
        aircraft = local
        unlocated = []
        guard !mock, let world else { return }
        let now = Date.now
        aircraft.append(contentsOf: world.planes.filter { plane in
            guard !localIDs.contains(plane.id) else { return false }
            let fix = world.timestamp.addingTimeInterval(-max(0, plane.seen_pos ?? 0))
            return now.timeIntervalSince(fix) <= 120 && fix > (recentLocal[plane.id] ?? .distantPast)
        })
        let positioned = Set(aircraft.map(\.id))
        unlocated = world.unlocated.filter { !positioned.contains($0.id) }
    }

    func runWorld(session token: Int) async {
        while !Task.isCancelled && !mock && token == session {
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
                    guard token == session else { return }
                    guard abs(result.timestamp.timeIntervalSinceNow) <= 120 else {
                        throw ADSBService.Failure.unavailable
                    }
                    world = result
                    worldStatus = "OpenSky"
                    combine()
                } catch {
                    guard !Task.isCancelled, token == session else { return }
                    if let limit = error as? WorldTraffic.Throttled {
                        worldRetry = Date.now.addingTimeInterval(limit.seconds)
                        nextWorldRequest = worldRetry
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

    func run(session token: Int, interval: Int) async {
        guard token == session, !Task.isCancelled else { return }
        if mock {
            local = ADSBService.mock
            combine()
            updated = nil
            refreshing = false
            message = "Demo · Málaga"
            return
        }
        if updated == nil { local = []; combine() }
        message = "Updating…"
        if updated != nil {
            do { try await Task.sleep(for: .milliseconds(500)) } catch { return }
        }
        while !Task.isCancelled && token == session {
            do {
                let requestedArea = searchArea
                let (planes, source) = try await service.fetch(requestedArea)
                try Task.checkCancellation()
                guard token == session, requestedArea == searchArea else { return }
                let now = Date.now
                recentLocal = recentLocal.filter { now.timeIntervalSince($0.value) < 120 }
                local = planes.filter { plane in
                    let fix = now.addingTimeInterval(-(plane.seen_pos ?? 0))
                    guard fix >= (recentLocal[plane.id] ?? .distantPast).addingTimeInterval(-1) else { return false }
                    recentLocal[plane.id] = fix
                    return true
                }
                refreshing = false
                updated = now
                combine()
                message = source
            } catch {
                guard !Task.isCancelled, token == session else { return }
                refreshing = false
                if let updated, Date.now.timeIntervalSince(updated) < 30 {
                    message = "Last known · Retrying"
                } else {
                    message = "Local feeds offline"
                    local = []
                    combine()
                    updated = nil
                }
            }
            do { try await Task.sleep(for: .seconds(interval)) } catch { return }
        }
    }
}
