import Foundation

struct Point: Equatable, Sendable {
    let lat: Double
    let lon: Double
    static let malaga = Point(lat: 36.6749, lon: -4.4991)

    func distanceNM(to other: Point) -> Double {
        let radians = Double.pi / 180
        let a = pow(sin((other.lat - lat) * radians / 2), 2)
            + cos(lat * radians) * cos(other.lat * radians)
            * pow(sin((other.lon - lon) * radians / 2), 2)
        return 6880.13 * asin(min(1, sqrt(a)))
    }
}

struct Aircraft: Identifiable, Codable, Sendable {
    let hex: String
    let lat, lon: Double
    let flight, r, t, squawk: String?
    let seen_pos: Double?
    let desc: String?
    let alt_baro: Altitude?
    let alt_geom, gs, track, true_heading, baro_rate, geom_rate: Double?
    var id: String { hex.lowercased() }
    var heading: Double? { track ?? true_heading }
    var rate: Double? { baro_rate ?? geom_rate }
    var callsign: String {
        let value = flight?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return value.isEmpty ? (r ?? hex.uppercased()) : value
    }
    var rare: Bool {
        let code = t?.uppercased() ?? ""
        return ["A35","A38","A33","A34","B78","B77","B74","B76","MD11","A124","A225","A3ST","A3LO"]
            .contains { code.hasPrefix($0) }
    }

    enum Altitude: Codable, Sendable {
        case ground
        case feet(Double)

        init(from decoder: Decoder) throws {
            let value = try decoder.singleValueContainer()
            if let number = try? value.decode(Double.self) {
                self = .feet(number)
            } else if try value.decode(String.self) == "ground" {
                self = .ground
            } else {
                throw DecodingError.dataCorruptedError(in: value, debugDescription: "Invalid altitude")
            }
        }

        func encode(to encoder: Encoder) throws {
            var value = encoder.singleValueContainer()
            switch self {
            case .ground: try value.encode("ground")
            case .feet(let feet): try value.encode(feet)
            }
        }
    }

    // Only infer a direction where the airport center and runway axes are known.
    static func runway(_ aircraft: [Aircraft]) -> String? {
        var votes = [Int: Int]()
        for plane in aircraft {
            guard case .feet(let altitude) = plane.alt_baro, (80...3500).contains(altitude),
                  let heading = plane.heading, (0...360).contains(heading),
                  (plane.rate ?? 0) < -100, (80...220).contains(plane.gs ?? 0),
                  Point.malaga.distanceNM(to: Point(lat: plane.lat, lon: plane.lon)) < 10
            else { continue }
            let bearing = atan2((Point.malaga.lon - plane.lon) * 0.802,
                                Point.malaga.lat - plane.lat) * 180 / .pi
            guard cos((heading - bearing) * .pi / 180) > 0.94 else { continue }
            for number in [12, 13, 30, 31] where abs(Double(number * 10) - heading) <= 5 {
                votes[number, default: 0] += 1
            }
        }
        let sorted = votes.sorted { $0.value > $1.value }
        guard let best = sorted.first, best.value > (sorted.dropFirst().first?.value ?? 0) else { return nil }
        return String(best.key)
    }
}

extension Aircraft {
    static func reading(_ value: Double?, _ unit: String) -> String {
        guard let value else { return "—" }
        return value.formatted(.number.precision(.fractionLength(0))) + unit
    }

    var altitudeText: String {
        switch alt_baro {
        case .ground: "On ground"
        case .feet(let feet): Self.reading(feet, " ft")
        case nil: Self.reading(alt_geom, " ft")
        }
    }

    var speedText: String { Self.reading(gs, " kt") }
}

struct RadarArea: Equatable, Sendable {
    let center: Point
    let radius: Int

    let north, south, longitudeSpan: Double

    func contains(_ plane: Aircraft) -> Bool {
        let delta = abs(center.lon - plane.lon)
        return plane.lat >= south && plane.lat <= north && min(delta, 360 - delta) <= longitudeSpan / 2
    }

    init(center: Point, cornerDistance: Double = 25, north: Double = 90,
         south: Double = -90, longitudeSpan: Double = 360) {
        self.north = north
        self.south = south
        self.longitudeSpan = longitudeSpan
        self.center = center
        radius = min(250, max(25, Int(ceil(cornerDistance * 1.15))))
    }
}

// A missing or malformed optional field must not erase a valid position.
extension Aircraft {
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        func number(_ key: CodingKeys) -> Double? {
            if let value = try? c.decode(Double.self, forKey: key) { return value }
            guard let text = try? c.decode(String.self, forKey: key),
                  let value = Double(text), value.isFinite else { return nil }
            return value
        }
        func text(_ key: CodingKeys) -> String? {
            try? c.decode(String.self, forKey: key)
        }
        hex = try c.decode(String.self, forKey: .hex).trimmingCharacters(in: .whitespacesAndNewlines)
        guard let latitude = number(.lat), let longitude = number(.lon) else {
            throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "No position"))
        }
        lat = latitude
        lon = longitude
        flight = text(.flight)
        r = text(.r)
        t = text(.t)
        desc = text(.desc)
        squawk = text(.squawk) ?? (try? c.decode(Int.self, forKey: .squawk)).map { String(format: "%04d", $0) }
        seen_pos = number(.seen_pos)
        alt_baro = text(.alt_baro) == "ground" ? .ground : number(.alt_baro).map(Altitude.feet)
        alt_geom = number(.alt_geom)
        gs = number(.gs)
        track = number(.track)
        true_heading = number(.true_heading)
        baro_rate = number(.baro_rate)
        geom_rate = number(.geom_rate)
    }
}
