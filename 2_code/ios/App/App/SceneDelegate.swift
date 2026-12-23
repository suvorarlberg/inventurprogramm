import Capacitor
import UIKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = MainViewController()
        window?.makeKeyAndVisible()
        AppLock.shared.start(in: windowScene)

        if let shortcut = connectionOptions.shortcutItem { KellerApplePlugin.open(shortcut.type) }
        open(connectionOptions.urlContexts)

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    /// Langer Druck aufs App-Symbol, während die App schon läuft
    func windowScene(
        _ windowScene: UIWindowScene,
        performActionFor shortcutItem: UIApplicationShortcutItem,
        completionHandler: @escaping (Bool) -> Void
    ) {
        KellerApplePlugin.open(shortcutItem.type)
        completionHandler(true)
    }

    /// Adressen aus dem Widget, z. B. inventurprogramm://shopping
    private func open(_ contexts: Set<UIOpenURLContext>) {
        for context in contexts where context.url.scheme == "inventurprogramm" {
            if let target = context.url.host { KellerApplePlugin.open(target) }
        }
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        AppLock.shared.didEnterBackground()
    }

    func sceneWillEnterForeground(_ scene: UIScene) {
        AppLock.shared.willEnterForeground()
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        open(URLContexts)
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
