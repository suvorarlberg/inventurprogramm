import Foundation

/// Was das Widget anzeigt. Die App rechnet es aus (src/logic/appleOverview.ts) und legt es in den
/// gemeinsamen Ordner von App und Widget.
struct Overview: Codable, Equatable {
    struct Line: Codable, Equatable {
        let name: String
        let amount: String
    }

    let updatedAt: String
    let lowCount: Int
    let low: [Line]
    let loanCount: Int
    let loans: [Line]

    var date: Date? {
        let format = ISO8601DateFormatter()
        format.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return format.date(from: updatedAt)
    }

    static let example = Overview(
        updatedAt: "2026-12-23T16:00:00.000Z",
        lowCount: 5,
        low: [
            Line(name: "Cola", amount: "5 L"),
            Line(name: "Servietten", amount: "1 Packung"),
            Line(name: "Müllsäcke", amount: "0 Rollen"),
            Line(name: "Becher", amount: "12 Stück")
        ],
        loanCount: 2,
        loans: [Line(name: "Beamer", amount: "1 Stück"), Line(name: "Kabeltrommel", amount: "2 Stück")]
    )
}

enum OverviewStore {
    /// Muss auch in App.entitlements und KellerWidget.entitlements stehen
    private static let group = "group.de.vereinskeller.inventur"

    private static var file: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?
            .appendingPathComponent("overview.json")
    }

    static func load() -> Overview? {
        guard let file, let data = try? Data(contentsOf: file) else { return nil }
        return try? JSONDecoder().decode(Overview.self, from: data)
    }

    /// `nil` nach dem Abmelden: Dann zeigt das Widget nichts mehr
    static func save(_ json: String?) throws {
        guard let file else { throw CocoaError(.fileNoSuchFile) }
        if let json {
            try Data(json.utf8).write(to: file, options: .atomic)
        } else if FileManager.default.fileExists(atPath: file.path) {
            try FileManager.default.removeItem(at: file)
        }
    }
}
