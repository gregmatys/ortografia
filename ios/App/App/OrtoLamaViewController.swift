import UIKit
import WebKit
import Capacitor

final class OrtoLamaViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(OrtoLamaNativePlugin())
        webView?.scrollView.bounces = false
        webView?.scrollView.alwaysBounceVertical = false
        webView?.scrollView.alwaysBounceHorizontal = false
        webView?.scrollView.contentInsetAdjustmentBehavior = .never
        webView?.allowsBackForwardNavigationGestures = false
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}
