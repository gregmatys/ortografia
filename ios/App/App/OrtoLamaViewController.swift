import UIKit
import WebKit
import Capacitor

final class OrtoLamaViewController: CAPBridgeViewController {
    private weak var launchCover: UIView?

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(OrtoLamaNativePlugin())
        webView?.scrollView.bounces = false
        webView?.scrollView.alwaysBounceVertical = false
        webView?.scrollView.alwaysBounceHorizontal = false
        webView?.scrollView.contentInsetAdjustmentBehavior = .never
        webView?.allowsBackForwardNavigationGestures = false

        // Zachowaj dokładnie ten sam kadr do chwili odtworzenia lokalnego profilu.
        guard let webView, let cover = UIStoryboard(name: "LaunchScreen", bundle: nil)
            .instantiateInitialViewController()?.view else { return }
        cover.isUserInteractionEnabled = false
        cover.accessibilityElementsHidden = true
        cover.frame = webView.bounds
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.addSubview(cover)
        launchCover = cover
        // Nie zasłaniaj komunikatu o błędzie, jeśli sam most się nie uruchomi.
        DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak self] in
            self?.finishLaunch()
        }
    }

    func finishLaunch() {
        guard let cover = launchCover else { return }
        launchCover = nil
        if UIAccessibility.isReduceMotionEnabled {
            cover.removeFromSuperview()
            return
        }
        UIView.animate(withDuration: 0.22, delay: 0, options: [.curveEaseOut]) {
            cover.alpha = 0
        } completion: { _ in
            cover.removeFromSuperview()
        }
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}
