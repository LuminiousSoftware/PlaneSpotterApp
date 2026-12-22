import Foundation

struct SpottingPost: Identifiable, Codable, Sendable {
    var id = UUID()
    let registration, type, airline, airport, caption: String
    let date: Date
    var published: Bool
    var sample: String?
    var baseLikes = 0
    var liked = false
    var likes: Int { baseLikes + (liked ? 1 : 0) }

    static func examples() -> [Self] {
        [
            Self(registration: "F-WWCF", type: "A359", airline: "Airbus", airport: "LFBO",
                 caption: "Carbon livery in a clear sky over Toulouse.", date: .now.addingTimeInterval(-3600),
                 published: true, sample: "1512289984044-071903207f5e", baseLikes: 42),
            Self(registration: "C-FIUA", type: "B77W", airline: "Air Canada", airport: "CYYZ",
                 caption: "Gear down on the afternoon arrival.", date: .now.addingTimeInterval(-13900),
                 published: true, sample: "1529074963764-98f45c47344b", baseLikes: 27),
            Self(registration: "HB-JLT", type: "A320", airline: "Swiss", airport: "LSZH",
                 caption: "A little evening light left on the mountains.", date: .now.addingTimeInterval(-86700),
                 published: true, sample: "1556388158-158ea5ccacbd", baseLikes: 68)
        ]
    }
}
