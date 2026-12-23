import SwiftUI

/// Aussehen des Widgets: klein mit zwei Zahlen, mittel und groß mit zwei Listen
struct KellerWidgetView: View {
    enum Size {
        case small, medium, large

        var lines: Int {
            switch self {
            case .small: return 0
            case .medium: return 3
            case .large: return 8
            }
        }
    }

    static let background = Color(red: 0x23 / 255, green: 0x24 / 255, blue: 0x26 / 255)
    private static let warn = Color(red: 1, green: 0.79, blue: 0.25)
    private static let loan = Color(red: 0.72, green: 0.56, blue: 0.95)

    let overview: Overview?
    let size: Size

    var body: some View {
        if let overview {
            content(overview)
        } else {
            VStack(spacing: 6) {
                Image(systemName: "shippingbox")
                    .font(.title2)
                Text("Öffne die App und melde dich an.")
                    .font(.footnote)
                    .multilineTextAlignment(.center)
            }
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    private func content(_ overview: Overview) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            if size == .small {
                number(overview.lowCount, "knapp", icon: "cart", color: Self.warn)
                Spacer(minLength: 0)
                number(overview.loanCount, "verliehen", icon: "arrow.uturn.backward", color: Self.loan)
                Spacer(minLength: 0)
            } else {
                HStack(alignment: .top, spacing: 16) {
                    Link(destination: URL(string: "inventurprogramm://shopping")!) {
                        list("Knapp", overview.lowCount, overview.low, icon: "cart", color: Self.warn)
                    }
                    Link(destination: URL(string: "inventurprogramm://loans")!) {
                        list("Verliehen", overview.loanCount, overview.loans, icon: "arrow.uturn.backward", color: Self.loan)
                    }
                }
                Spacer(minLength: 0)
            }
            if let date = overview.date {
                Text("Stand \(date.formatted(.dateTime.day().month(.defaultDigits).hour().minute().locale(Locale(identifier: "de_AT"))))")
                    .font(.caption2)
                    .foregroundStyle(.white.opacity(0.6))
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
            }
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func number(_ count: Int, _ label: String, icon: String, color: Color) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("\(count)")
                .font(.system(size: 30, weight: .bold, design: .rounded))
                .foregroundStyle(count == 0 ? .white : color)
            Label(label, systemImage: icon)
                .font(.caption)
        }
        .accessibilityElement(children: .combine)
    }

    private func list(_ title: String, _ count: Int, _ lines: [Overview.Line], icon: String, color: Color) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Label("\(title) \(count)", systemImage: icon)
                .font(.subheadline.bold())
                .foregroundStyle(count == 0 ? .white : color)
            if lines.isEmpty {
                Text("Nichts offen")
                    .font(.footnote)
                    .foregroundStyle(.white.opacity(0.7))
            }
            // Passt nicht alles hinein, macht die letzte Zeile Platz für den Rest
            let shown = count > size.lines ? size.lines - 1 : size.lines
            ForEach(Array(lines.prefix(shown).enumerated()), id: \.offset) { _, line in
                HStack(spacing: 6) {
                    Text(line.name).lineLimit(1)
                    Spacer(minLength: 0)
                    Text(line.amount)
                        .foregroundStyle(.white.opacity(0.7))
                        .lineLimit(1)
                        .layoutPriority(1)
                }
                .font(.footnote)
            }
            if count > size.lines {
                Text("und \(count - min(shown, lines.count)) weitere")
                    .font(.footnote)
                    .foregroundStyle(.white.opacity(0.7))
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
