import Foundation

/// Zweitkopie der Daten, die nur auf dem Gerät liegen. iOS darf den Speicher einer Webansicht leeren,
/// wenn der Platz knapp wird. Offline gebuchte Entnahmen wären dann verloren.
struct StorageMirror {
    private var folder: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Zweitkopie", isDirectory: true)
    }

    func save(_ value: String, for key: String) throws {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try Data(value.utf8).write(to: file(for: key), options: .atomic)
    }

    func load() -> [String: String] {
        let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
        var values: [String: String] = [:]
        for file in files where file.pathExtension == "json" {
            values[file.deletingPathExtension().lastPathComponent] = try? String(contentsOf: file, encoding: .utf8)
        }
        return values
    }

    func clear() {
        try? FileManager.default.removeItem(at: folder)
    }

    private func file(for key: String) -> URL {
        let safe = key.filter { $0.isLetter || $0.isNumber || $0 == "_" }
        return folder.appendingPathComponent(safe).appendingPathExtension("json")
    }
}
