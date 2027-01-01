import SwiftUI
import WebKit

enum VectorRocksLaunch {
    private static var cached: Bool?

    static var wantsGameplayScreenshot: Bool {
        if let cached { return cached }
        var flag = ProcessInfo.processInfo.arguments.contains("-screenshotGameplay")
            || ProcessInfo.processInfo.environment["VECTOR_ROCKS_SCREENSHOT"] == "gameplay"
            || UserDefaults.standard.bool(forKey: "screenshotGameplay")
        let marker = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first?
            .appendingPathComponent("screenshot-gameplay")
        if let marker, FileManager.default.fileExists(atPath: marker.path) {
            flag = true
            try? FileManager.default.removeItem(at: marker)
        }
        if flag {
            UserDefaults.standard.set(false, forKey: "screenshotGameplay")
        }
        fputs("VECTOR_ROCKS screenshot flag=\(flag)\n", stderr)
        cached = flag
        return flag
    }
}

struct GameWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.javaScriptCanOpenWindowsAutomatically = false

        let prefs = WKWebpagePreferences()
        prefs.allowsContentJavaScript = true
        config.defaultWebpagePreferences = prefs

        if VectorRocksLaunch.wantsGameplayScreenshot {
            let boot = WKUserScript(
                source: "try{localStorage.setItem('vector-rocks-shot','gameplay');}catch(e){}",
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true
            )
            config.userContentController.addUserScript(boot)
        }

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.scrollView.backgroundColor = .black
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsBackForwardNavigationGestures = false
#if DEBUG
        if #available(iOS 16.4, *) {
            webView.isInspectable = true
        }
#endif

        loadBundle(into: webView)
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    private func loadBundle(into webView: WKWebView) {
        let bundle = Bundle.main
        let folder = bundle.resourceURL?.appendingPathComponent("WebBundle", isDirectory: true)
            ?? bundle.url(forResource: "WebBundle", withExtension: nil)
        guard let folder else { return }
        let index = folder.appendingPathComponent("index.html")
        webView.loadFileURL(index, allowingReadAccessTo: folder)
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        private var shotWorkItem: DispatchWorkItem?

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            guard VectorRocksLaunch.wantsGameplayScreenshot else { return }
            shotWorkItem?.cancel()
            var attempts = 0
            func tryInject() {
                attempts += 1
                webView.evaluateJavaScript(
                    """
                    (function(){
                      try {
                        if (window.__vectorRocks && typeof window.__vectorRocks.prepareScreenshotGameplay === 'function') {
                          window.__vectorRocks.prepareScreenshotGameplay();
                          return 'ok';
                        }
                        return 'missing';
                      } catch (e) {
                        return String(e);
                      }
                    })()
                    """
                ) { result, error in
                    fputs("VECTOR_ROCKS inject attempt=\(attempts) result=\(String(describing: result)) err=\(String(describing: error))\n", stderr)
                    if (result as? String) == "ok" { return }
                    if attempts < 30 {
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { tryInject() }
                    }
                }
            }
            let work = DispatchWorkItem { tryInject() }
            shotWorkItem = work
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: work)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            fputs("VECTOR_ROCKS web load failed: \(error.localizedDescription)\n", stderr)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            fputs("VECTOR_ROCKS web provisional failed: \(error.localizedDescription)\n", stderr)
        }
    }
}
