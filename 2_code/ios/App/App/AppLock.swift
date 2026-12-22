import LocalAuthentication
import UIKit

/// Freiwillige Sperre: Die App lässt sich nur mit Face ID, Touch ID oder dem Gerätecode öffnen.
/// Der Sperrbildschirm liegt in einem eigenen Fenster über allem, auch in der App-Übersicht.
final class AppLock {
    static let shared = AppLock()

    private static let enabledKey = "appLockEnabled"
    /// So lange darf man kurz in eine andere App wechseln, ohne sich neu auszuweisen
    private static let gracePeriod: TimeInterval = 60

    private weak var scene: UIWindowScene?
    private var window: UIWindow?
    private var isUnlocked = false
    private var isAsking = false
    private var hiddenAt: Date?

    var isEnabled: Bool { UserDefaults.standard.bool(forKey: Self.enabledKey) }

    /// Name für den Knopf, je nachdem, was das Gerät kann
    var methodName: String {
        let context = LAContext()
        _ = context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
        switch context.biometryType {
        case .faceID: return "Face ID"
        case .touchID: return "Touch ID"
        case .opticID: return "Optic ID"
        default: return "Gerätecode"
        }
    }

    func setEnabled(_ enabled: Bool, completion: @escaping (AppleProblem?) -> Void) {
        guard enabled != isEnabled else { return completion(nil) }
        authenticate(reason: enabled ? "Sperre einschalten" : "Sperre ausschalten") { [weak self] problem in
            if problem == nil {
                UserDefaults.standard.set(enabled, forKey: Self.enabledKey)
                self?.isUnlocked = true
            }
            completion(problem)
        }
    }

    // MARK: Ablauf der App (SceneDelegate)

    func start(in scene: UIWindowScene) {
        self.scene = scene
        guard isEnabled else { return }
        showCover()
    }

    func didEnterBackground() {
        guard isEnabled else { return }
        if isUnlocked { hiddenAt = Date() }
        showCover()
    }

    func willEnterForeground() {
        guard isEnabled else { return hideCover() }
        if isUnlocked, let hiddenAt {
            // Eine zurückgestellte Uhr verlängert die Frist nicht
            let away = Date().timeIntervalSince(hiddenAt)
            isUnlocked = (0...Self.gracePeriod).contains(away)
        }
        if isUnlocked {
            hideCover()
        } else {
            unlock()
        }
    }

    private func unlock() {
        guard !isAsking else { return }
        isAsking = true
        authenticate(reason: "Inventurprogramm öffnen") { [weak self] problem in
            guard let self else { return }
            self.isAsking = false
            // Ohne Gerätecode gibt es nichts mehr zu prüfen, sonst käme man nie wieder hinein
            if problem == nil || problem?.code == "NO_PASSCODE" {
                if problem != nil { UserDefaults.standard.set(false, forKey: Self.enabledKey) }
                self.isUnlocked = true
                self.hideCover()
            }
        }
    }

    private func authenticate(reason: String, completion: @escaping (AppleProblem?) -> Void) {
        let context = LAContext()
        var error: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else {
            let noPasscode = (error as? LAError)?.code == .passcodeNotSet
            completion(
                noPasscode
                    ? AppleProblem(code: "NO_PASSCODE", message: "Auf diesem Gerät ist kein Code eingerichtet.")
                    : AppleProblem(code: "FAILED", message: "Entsperren ist gerade nicht möglich.")
            )
            return
        }
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { success, _ in
            DispatchQueue.main.async {
                completion(success ? nil : AppleProblem(code: "CANCELLED", message: "Nicht bestätigt."))
            }
        }
    }

    // MARK: Sperrbildschirm

    private func showCover() {
        guard window == nil, let scene else { return }
        let cover = UIWindow(windowScene: scene)
        cover.windowLevel = .alert + 1
        cover.rootViewController = LockViewController { [weak self] in self?.unlock() }
        cover.isHidden = false
        window = cover
    }

    private func hideCover() {
        window?.isHidden = true
        window = nil
    }
}

private final class LockViewController: UIViewController {
    private let onUnlock: () -> Void

    init(onUnlock: @escaping () -> Void) {
        self.onUnlock = onUnlock
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Wird nur im Code erstellt") }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(named: "Hintergrund")

        let logo = UIImageView(image: UIImage(named: "Splash"))
        logo.contentMode = .scaleAspectFit

        var style = UIButton.Configuration.filled()
        style.title = "Entsperren"
        style.image = UIImage(systemName: "lock.open")
        style.imagePadding = 8
        style.buttonSize = .large
        style.baseBackgroundColor = .white
        style.baseForegroundColor = .black
        let button = UIButton(configuration: style, primaryAction: UIAction { [weak self] _ in self?.onUnlock() })

        let stack = UIStackView(arrangedSubviews: [logo, button])
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = 40
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor)
        ])
    }
}
