import Capacitor
import UIKit
import WidgetKit

/// Die Apple-Funktionen für den gemeinsamen Code. Gegenstück: src/utils/apple.ts
@objc(KellerApplePlugin)
class KellerApplePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "KellerApplePlugin"
    let jsName = "KellerApple"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "scanQr", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "printPage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "haptic", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getLock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setLock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getReminders", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setReminders", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updateOverview", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mirrorSave", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mirrorLoad", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mirrorClear", returnType: CAPPluginReturnPromise)
    ]

    private let mirror = StorageMirror()
    private let reminders = Reminders()

    // MARK: Öffnen über App-Symbol und Widget

    private static weak var current: KellerApplePlugin?
    private static var pendingTarget: String?

    override func load() {
        Self.current = self
        if let target = Self.pendingTarget { Self.open(target) }
    }

    /// Bis die Web-App zuhört, hebt Capacitor das Ereignis auf (`retainUntilConsumed`)
    static func open(_ target: String) {
        guard let current else {
            pendingTarget = target
            return
        }
        pendingTarget = nil
        current.notifyListeners("open", data: ["target": target], retainUntilConsumed: true)
    }

    // MARK: QR-Code

    /// Liefert `{ code }`, ohne `code`, wenn abgebrochen wurde
    @objc func scanQr(_ call: CAPPluginCall) {
        QrScannerViewController.requestCamera { [weak self] problem in
            if let problem {
                call.reject(problem.message, problem.code)
                return
            }
            guard let presenter = self?.bridge?.viewController, presenter.presentedViewController == nil else {
                call.reject("Es ist schon ein Fenster offen.", "BUSY")
                return
            }
            let scanner = QrScannerViewController { code in
                call.resolve(code.map { ["code": $0] } ?? [:])
            }
            scanner.modalPresentationStyle = .fullScreen
            presenter.present(scanner, animated: true)
        }
    }

    // MARK: Teilen und Drucken

    @objc func shareFile(_ call: CAPPluginCall) {
        guard let filename = call.getString("filename"), let content = call.getString("content") else {
            call.reject("Dateiname oder Inhalt fehlt.")
            return
        }
        // Eigener Ordner je Datei, damit sie im Teilen-Fenster ihren richtigen Namen behält
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let file = folder.appendingPathComponent((filename as NSString).lastPathComponent)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try Data(content.utf8).write(to: file, options: .completeFileProtection)
        } catch {
            call.reject("Die Datei konnte nicht erstellt werden.", nil, error)
            return
        }

        DispatchQueue.main.async { [weak self] in
            guard let controller = self?.bridge?.viewController, controller.presentedViewController == nil else {
                try? FileManager.default.removeItem(at: folder)
                call.reject("Es ist schon ein Fenster offen.", "BUSY")
                return
            }
            let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            sheet.completionWithItemsHandler = { activity, completed, _, _ in
                // Ohne `activity` ist das Fenster zu. Mit, aber nicht fertig, ist es noch offen.
                guard completed || activity == nil else { return }
                try? FileManager.default.removeItem(at: folder)
                call.resolve()
            }
            Self.anchor(sheet.popoverPresentationController, in: controller.view)
            controller.present(sheet, animated: true)
        }
    }

    /// Druckt die Seite so, wie das Druck-Layout (`@media print`) sie zeigt
    @objc func printPage(_ call: CAPPluginCall) {
        let title = call.getString("title") ?? "Inventurprogramm"
        DispatchQueue.main.async { [weak self] in
            guard let webView = self?.bridge?.webView else {
                call.reject("Drucken ist gerade nicht möglich.")
                return
            }
            let info = UIPrintInfo(dictionary: nil)
            info.outputType = .general
            info.jobName = title
            let printer = UIPrintInteractionController.shared
            printer.printInfo = info
            printer.printFormatter = webView.viewPrintFormatter()
            let done: UIPrintInteractionController.CompletionHandler = { _, _, error in
                if let error {
                    call.reject("Drucken ist fehlgeschlagen.", nil, error)
                } else {
                    call.resolve()
                }
            }
            let shown: Bool
            if webView.traitCollection.userInterfaceIdiom == .pad {
                shown = printer.present(from: Self.middle(of: webView), in: webView, animated: true, completionHandler: done)
            } else {
                shown = printer.present(animated: true, completionHandler: done)
            }
            if !shown { call.reject("Drucken ist auf diesem Gerät nicht möglich.") }
        }
    }

    /// iPad und Mac zeigen solche Fenster an einer Stelle verankert, ohne Anker stürzt die App ab
    private static func anchor(_ popover: UIPopoverPresentationController?, in view: UIView) {
        popover?.sourceView = view
        popover?.sourceRect = middle(of: view)
        popover?.permittedArrowDirections = []
    }

    private static func middle(of view: UIView) -> CGRect {
        CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
    }

    // MARK: Vibration

    @objc func haptic(_ call: CAPPluginCall) {
        let type: UINotificationFeedbackGenerator.FeedbackType =
            call.getString("type") == "error" ? .error : .success
        DispatchQueue.main.async {
            UINotificationFeedbackGenerator().notificationOccurred(type)
            call.resolve()
        }
    }

    // MARK: Sperre mit Face ID

    @objc func getLock(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["enabled": AppLock.shared.isEnabled, "method": AppLock.shared.methodName])
        }
    }

    /// Ein- und Ausschalten geht nur, wenn man sich gerade ausweist
    @objc func setLock(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? false
        DispatchQueue.main.async {
            AppLock.shared.setEnabled(enabled) { problem in
                if let problem {
                    call.reject(problem.message, problem.code)
                } else {
                    call.resolve(["enabled": AppLock.shared.isEnabled, "method": AppLock.shared.methodName])
                }
            }
        }
    }

    // MARK: Erinnerungen und Widget

    @objc func getReminders(_ call: CAPPluginCall) {
        call.resolve(["enabled": reminders.isEnabled])
    }

    @objc func setReminders(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? false
        DispatchQueue.main.async { [reminders] in
            reminders.setEnabled(enabled) { problem in
                if let problem {
                    call.reject(problem.message, problem.code)
                } else {
                    call.resolve(["enabled": reminders.isEnabled])
                }
            }
        }
    }

    @objc func updateOverview(_ call: CAPPluginCall) {
        let format = ISO8601DateFormatter()
        format.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let items = (call.getArray("reminders") ?? []).compactMap { entry -> Reminders.Item? in
            guard let entry = entry as? JSObject,
                  let id = entry["id"] as? String,
                  let title = entry["title"] as? String,
                  let body = entry["body"] as? String,
                  let date = (entry["at"] as? String).flatMap(format.date)
            else { return nil }
            return Reminders.Item(id: id, title: title, body: body, date: date)
        }
        let overview = call.getString("overview")
        DispatchQueue.main.async { [reminders] in
            reminders.update(items)
            do {
                try OverviewStore.save(overview)
                WidgetCenter.shared.reloadAllTimelines()
                call.resolve()
            } catch {
                call.reject("Das Widget konnte nicht aktualisiert werden.", nil, error)
            }
        }
    }

    // MARK: Zweitkopie der Buchungen

    @objc func mirrorSave(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), let value = call.getString("value") else {
            call.reject("Schlüssel oder Wert fehlt.")
            return
        }
        do {
            try mirror.save(value, for: key)
            call.resolve()
        } catch {
            call.reject("Die Zweitkopie konnte nicht gespeichert werden.", nil, error)
        }
    }

    @objc func mirrorLoad(_ call: CAPPluginCall) {
        call.resolve(["values": mirror.load()])
    }

    @objc func mirrorClear(_ call: CAPPluginCall) {
        mirror.clear()
        call.resolve()
    }
}

/// Fehler mit einem Code, an dem der gemeinsame Code den Fall erkennt
struct AppleProblem {
    let code: String
    let message: String
}
