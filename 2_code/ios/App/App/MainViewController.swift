import Capacitor
import UIKit

/// Zeigt die eingepackte App an und meldet die eigenen Apple-Funktionen bei Capacitor an.
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(KellerApplePlugin())
    }
}
