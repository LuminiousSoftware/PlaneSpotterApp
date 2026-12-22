import SwiftUI

struct AircraftDetailSheet: View {
    let plane: Aircraft
    @Environment(\.dismiss) private var dismiss

    private func number(_ value: Double?, _ unit: String) -> String {
        guard let value else { return "—" }
        return value.formatted(.number.precision(.fractionLength(0))) + unit
    }

    private var altitude: String {
        switch plane.alt_baro {
        case .ground: "Ground"
        case .feet(let feet): number(feet, " ft")
        case nil: number(plane.alt_geom, " ft")
        }
    }

    var body: some View {
        NavigationStack {
            List {
                LabeledContent("Callsign", value: plane.flight?.trimmingCharacters(in: .whitespaces) ?? "—")
                LabeledContent("Registration", value: plane.r ?? "—")
                LabeledContent("Type · ICAO", value: plane.t ?? "—")
                LabeledContent("Altitude", value: altitude)
                LabeledContent("Ground speed", value: number(plane.gs, " kts"))
                LabeledContent("Heading / track", value: number(plane.heading, "°"))
                LabeledContent("Vertical rate", value: number(plane.rate, " ft/min"))
                LabeledContent("Squawk", value: plane.squawk ?? "—")
            }
            .font(.system(.body, design: .monospaced))
            .navigationTitle(plane.callsign)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
    }
}
