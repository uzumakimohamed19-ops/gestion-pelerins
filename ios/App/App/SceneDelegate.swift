import UIKit
import Capacitor

/// Contrôleur Capacitor optimisé pour verrouiller l'échelle d'affichage iOS,
/// désactiver le rebond élastique parasite et relayer les raccourcis d'icône (Quick Actions).
final class AgenceProBridgeViewController: CAPBridgeViewController {
    private var pendingShortcutRoute: String?

    override func viewDidLoad() {
        super.viewDidLoad()
        configureNativeWebView()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        configureNativeWebView()
        flushPendingShortcut()
    }

    func queueShortcutRoute(_ route: String) {
        pendingShortcutRoute = route
        flushPendingShortcut()
    }

    private func flushPendingShortcut() {
        guard let route = pendingShortcutRoute, let webView = self.webView else { return }
        let safeRoute = route
            .replacingOccurrences(of: "\\", with: "")
            .replacingOccurrences(of: "'", with: "")
            .replacingOccurrences(of: "\"", with: "")
        let js = """
        window.__apPendingShortcutRoute='\(safeRoute)';
        window.dispatchEvent(new CustomEvent('agencepro:native-shortcut',{detail:{route:'\(safeRoute)'}}));
        """
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
            webView.evaluateJavaScript(js, completionHandler: nil)
        }
        pendingShortcutRoute = nil
    }

    private func configureNativeWebView() {
        guard let webView = self.webView else { return }
        webView.scrollView.bounces = false
        webView.scrollView.alwaysBounceVertical = false
        webView.scrollView.alwaysBounceHorizontal = false
        webView.scrollView.showsVerticalScrollIndicator = false
        webView.scrollView.showsHorizontalScrollIndicator = false
        webView.scrollView.minimumZoomScale = 1.0
        webView.scrollView.maximumZoomScale = 1.0
        webView.allowsBackForwardNavigationGestures = false
        webView.isOpaque = false
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    private func resolveShortcutRoute(_ item: UIApplicationShortcutItem) -> String? {
        if let userInfoRoute = item.userInfo?["route"] as? String, userInfoRoute.hasPrefix("/") {
            return userInfoRoute
        }
        switch item.type {
        case "com.agencepro.shortcut.scan":
            return "/hajj/ajouter-pelerin"
        case "com.agencepro.shortcut.pilgrims":
            return "/hajj/liste-pelerins"
        case "com.agencepro.shortcut.compta":
            return "/hajj/comptabilite"
        default:
            return nil
        }
    }

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        let controller = AgenceProBridgeViewController()
        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = controller
        window?.makeKeyAndVisible()

        if let shortcutItem = connectionOptions.shortcutItem,
           let route = resolveShortcutRoute(shortcutItem) {
            controller.queueShortcutRoute(route)
        }

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func windowScene(_ windowScene: UIWindowScene,
                     performActionFor shortcutItem: UIApplicationShortcutItem,
                     completionHandler: @escaping (Bool) -> Void) {
        guard let route = resolveShortcutRoute(shortcutItem),
              let controller = window?.rootViewController as? AgenceProBridgeViewController else {
            completionHandler(false)
            return
        }
        controller.queueShortcutRoute(route)
        completionHandler(true)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
