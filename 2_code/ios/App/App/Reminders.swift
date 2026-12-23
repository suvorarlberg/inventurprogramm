import Foundation
import UserNotifications

/// Erinnerungen auf dem Gerät, ohne Server. Was wann kommt, rechnet src/logic/appleOverview.ts aus.
final class Reminders {
    private static let enabledKey = "remindersEnabled"

    struct Item {
        let id: String
        let title: String
        let body: String
        let date: Date
    }

    /// Letzter Stand der App, damit das Einschalten sofort wirkt
    private var items: [Item] = []

    var isEnabled: Bool { UserDefaults.standard.bool(forKey: Self.enabledKey) }

    func update(_ items: [Item]) {
        self.items = items
        schedule()
    }

    /// Fragt beim ersten Einschalten nach der Erlaubnis. Der Rückruf kommt auf dem Haupt-Thread.
    func setEnabled(_ enabled: Bool, completion: @escaping (AppleProblem?) -> Void) {
        guard enabled else {
            UserDefaults.standard.set(false, forKey: Self.enabledKey)
            schedule()
            return completion(nil)
        }
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
            DispatchQueue.main.async { [weak self] in
                guard granted else {
                    completion(AppleProblem(code: "DENIED", message: "Mitteilungen sind nicht erlaubt."))
                    return
                }
                UserDefaults.standard.set(true, forKey: Self.enabledKey)
                self?.schedule()
                completion(nil)
            }
        }
    }

    private func schedule() {
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        guard isEnabled else { return }
        for item in items {
            let content = UNMutableNotificationContent()
            content.title = item.title
            content.body = item.body
            content.sound = .default
            let when = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: item.date)
            let trigger = UNCalendarNotificationTrigger(dateMatching: when, repeats: false)
            center.add(UNNotificationRequest(identifier: item.id, content: content, trigger: trigger))
        }
    }
}
