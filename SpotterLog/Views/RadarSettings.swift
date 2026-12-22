import SwiftUI

enum PlaneTint: String, CaseIterable {
    case white, cyan, gold, green
    var color: Color {
        switch self {
        case .white: .white
        case .cyan: .cyan
        case .gold: .yellow
        case .green: .mint
        }
    }
}

struct RadarPreferences: DynamicProperty {
    @AppStorage("radar.tint") var tint = PlaneTint.white
    @AppStorage("radar.size") var size = 21
    @AppStorage("radar.satellite") var satellite = false
    @AppStorage("radar.highlight") var highlight = false
    @AppStorage("radar.interval") var interval = 10
    @AppStorage("radar.labels") var labels = false
}

struct RadarSettings: View {
    private var preferences = RadarPreferences()
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack(spacing: 16) {
                        Image(systemName: "airplane")
                            .font(.system(size: CGFloat(preferences.size), weight: .bold))
                            .foregroundStyle(preferences.tint.color)
                            .rotationEffect(.degrees(-30))
                            .frame(width: 46, height: 46)
                            .background(.white.opacity(0.08), in: Circle())
                        ForEach(PlaneTint.allCases, id: \.self) { tint in
                            Button { preferences.tint = tint } label: {
                                Circle().fill(tint.color).frame(width: 30, height: 30)
                                    .overlay {
                                        if preferences.tint == tint {
                                            Image(systemName: "checkmark").bold().foregroundStyle(.black)
                                        }
                                    }
                                    .frame(maxWidth: .infinity, minHeight: 44)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(tint.rawValue.capitalized)
                            .accessibilityAddTraits(preferences.tint == tint ? .isSelected : [])
                        }
                    }
                    Picker("Icon size", selection: preferences.$size) {
                        Text("Small").tag(16)
                        Text("Medium").tag(21)
                        Text("Large").tag(28)
                    }
                    Toggle("Highlight rare aircraft in pink", isOn: preferences.$highlight)
                    Toggle("Show callsigns", isOn: preferences.$labels)
                } header: { Text("Aircraft") } footer: {
                    Text("Callsigns appear with up to 60 planes in view. Dense areas use dots when more than 350 aircraft are visible.")
                }
                Section {
                    Toggle("Satellite map", isOn: preferences.$satellite)
                    Picker("Local refresh", selection: preferences.$interval) {
                        ForEach([5, 10, 15], id: \.self) { seconds in
                            Text("\(seconds) seconds").tag(seconds)
                        }
                    }
                } footer: {
                    Text("Faster updates use more data and battery. Worldwide snapshots refresh about once a minute.")
                }
                Button("Restore defaults") {
                    preferences.tint = .white
                    preferences.size = 21
                    preferences.highlight = false
                    preferences.labels = false
                    preferences.satellite = false
                    preferences.interval = 10
                }
            }
            .navigationTitle("Radar settings")
            .toolbar { Button("Done") { dismiss() } }
        }
        .preferredColorScheme(.dark)
    }
}
