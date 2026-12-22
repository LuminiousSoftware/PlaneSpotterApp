import Foundation

extension Aircraft {
    var position: Point { Point(lat: lat, lon: lon) }
}

struct FlightTrack {
    private(set) var points = [Point]()
    private var lastTime: Date?

    mutating func record(_ point: Point, at date: Date) {
        if let lastTime, let last = points.last {
            let elapsed = date.timeIntervalSince(lastTime)
            guard elapsed > 0 else { return }
            if elapsed > 120 || abs(last.lon - point.lon) > 180 ||
                last.distanceNM(to: point) > elapsed * 0.3 + 0.5 {
                points.removeAll()
            }
        }
        lastTime = date
        if points.last != point { points.append(point) }
        if points.count > 120 { points.removeFirst() }
    }
}

extension RadarArea {
    // Movement inside the coverage margin shouldn't interrupt a pending network request.
    func needsSearch(from previous: RadarArea) -> Bool {
        radius != previous.radius ||
        center.distanceNM(to: previous.center) > max(0.5, Double(previous.radius) * 0.10)
    }
}
