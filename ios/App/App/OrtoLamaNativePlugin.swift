import Foundation
import UIKit
import WebKit
import AVFoundation
import Capacitor

// Delegat przenosi na główną kolejkę tylko identyfikator wypowiedzi i jej wynik.
// Syntezator i wywołania Capacitor pozostają w tej samej kolejce.
private final class SpeechDelegate: NSObject, AVSpeechSynthesizerDelegate {
    private let complete: @MainActor @Sendable (ObjectIdentifier, Bool) -> Void

    init(complete: @escaping @MainActor @Sendable (ObjectIdentifier, Bool) -> Void) {
        self.complete = complete
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        let id = ObjectIdentifier(utterance)
        DispatchQueue.main.async { self.complete(id, false) }
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        let id = ObjectIdentifier(utterance)
        DispatchQueue.main.async { self.complete(id, true) }
    }
}

// Wyłącznie integracje systemowe. Reguły i interfejs gry pozostają w JavaScript.
@objc(OrtoLamaNativePlugin)
public final class OrtoLamaNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "OrtoLamaNativePlugin"
    public let jsName = "OrtoLamaNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "finishLaunch", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopSpeech", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openExternal", returnType: CAPPluginReturnPromise)
    ]
    private lazy var speechDelegate = SpeechDelegate { [weak self] id, cancelled in
        guard let call = self?.speechCalls.removeValue(forKey: id) else { return }
        if cancelled { call.resolve(["cancelled": true]) } else { call.resolve() }
    }
    private lazy var synthesizer: AVSpeechSynthesizer = {
        let voice = AVSpeechSynthesizer()
        voice.delegate = speechDelegate
        return voice
    }()
    private var speechCalls: [ObjectIdentifier: CAPPluginCall] = [:]
    private var observers: [NSObjectProtocol] = []
    private var gateVisible = false
    private let allowedHosts: Set<String> = ["ortolama.pl", "elevenlabs.io"]

    public override func load() {
        observers.append(NotificationCenter.default.addObserver(
            forName: UIApplication.willResignActiveNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.suspend() })
        observers.append(NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification, object: nil, queue: .main
        ) { [weak self] notification in
            guard let value = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt else { return }
            if value == AVAudioSession.InterruptionType.began.rawValue {
                self?.suspend()
            } else if value == AVAudioSession.InterruptionType.ended.rawValue {
                DispatchQueue.main.async { [weak self] in
                    guard UIApplication.shared.applicationState == .active else { return }
                    self?.webView?.evaluateJavaScript("window.dispatchEvent(new Event('ortolama:resume'))", completionHandler: nil)
                }
            }
        })
        observers.append(NotificationCenter.default.addObserver(
            forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.prepareAudio() })
        prepareAudio()
    }

    deinit { observers.forEach(NotificationCenter.default.removeObserver) }

    private func prepareAudio() {
        // Lokalne nagrania oraz polski głos bez mikrofonu i uprawnień użytkownika.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [.mixWithOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
    }

    private func suspend() {
        stopCurrentSpeech()
        webView?.evaluateJavaScript("window.dispatchEvent(new Event('ortolama:suspend'))", completionHandler: nil)
    }

    private func stopCurrentSpeech() {
        guard !speechCalls.isEmpty else { return }
        let pending = Array(speechCalls.values)
        speechCalls.removeAll()
        synthesizer.stopSpeaking(at: .immediate)
        pending.forEach { $0.resolve(["cancelled": true]) }
    }

    @objc func finishLaunch(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            (self.bridge?.viewController as? OrtoLamaViewController)?.finishLaunch()
            call.resolve()
        }
    }

    @objc func speak(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.stopCurrentSpeech()
            guard let text = call.getString("text"), !text.isEmpty, text.count <= 2000 else {
                call.reject("Nieprawidłowy tekst."); return
            }
            // Wyłącznie głosy już zainstalowane. Bez pobierania lub usługi sieciowej.
            guard let voice = AVSpeechSynthesisVoice.speechVoices().first(where: {
                $0.language.lowercased().hasPrefix("pl-")
            }) else {
                call.reject("Brak zainstalowanego polskiego głosu."); return
            }
            self.prepareAudio()
            let utterance = AVSpeechUtterance(string: text)
            utterance.voice = voice
            utterance.rate = AVSpeechUtteranceDefaultSpeechRate * 0.88
            self.speechCalls[ObjectIdentifier(utterance)] = call
            self.synthesizer.speak(utterance)
        }
    }

    @objc func stopSpeech(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.stopCurrentSpeech(); call.resolve() }
    }

    private func allowed(_ url: URL) -> Bool {
        url.scheme == "https" && allowedHosts.contains(url.host ?? "") &&
            url.user == nil && url.password == nil && (url.port == nil || url.port == 443)
    }

    @objc func openExternal(_ call: CAPPluginCall) {
        guard let value = call.getString("url"), let url = URL(string: value), allowed(url) else {
            call.reject("Ten adres jest niedostępny w aplikacji."); return
        }
        DispatchQueue.main.async { self.parentGate(url) { opened in call.resolve(["opened": opened]) } }
    }

    public override func shouldOverrideLoad(_ navigationAction: WKNavigationAction) -> NSNumber? {
        guard let url = navigationAction.request.url else { return true }
        if url.scheme == "capacitor" && url.host == "localhost" { return nil }
        // Blokuje także window.open i zmianę location omijające obsługę linków JS.
        if navigationAction.navigationType == .linkActivated && allowed(url) {
            DispatchQueue.main.async { self.parentGate(url) { _ in } }
        }
        return true
    }

    private func parentGate(_ url: URL, completion: @escaping (Bool) -> Void) {
        guard !gateVisible, let controller = bridge?.viewController,
              controller.presentedViewController == nil else { completion(false); return }
        gateVisible = true
        suspend()
        let first = Int.random(in: 21...49)
        let second = Int.random(in: 6...9)
        let alert = UIAlertController(title: "Strefa rodzica", message:
            "Przekaż urządzenie osobie dorosłej. Aby otworzyć \(url.host ?? "stronę") poza grą, wpisz wynik: \(first) × \(second).", preferredStyle: .alert)
        alert.addTextField { field in
            field.placeholder = "Wynik"
            field.keyboardType = .numberPad
            field.accessibilityLabel = "Wynik mnożenia dla rodzica"
        }
        alert.addAction(UIAlertAction(title: "Anuluj", style: .cancel) { _ in
            self.gateVisible = false
            completion(false)
        })
        alert.addAction(UIAlertAction(title: "Otwórz stronę", style: .default) { _ in
            self.gateVisible = false
            guard Int(alert.textFields?.first?.text ?? "") == first * second else {
                completion(false); return
            }
            UIApplication.shared.open(url, options: [:], completionHandler: completion)
        })
        controller.present(alert, animated: true)
    }
}
