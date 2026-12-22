import Cocoa
import UniformTypeIdentifiers
import WebKit

/// Serves the bundled web app at planner://app/… from Contents/Resources/web.
final class WebFiles: NSObject, WKURLSchemeHandler {
    private let root: URL
    private static let types = [
        "html": "text/html", "js": "text/javascript", "css": "text/css", "png": "image/png",
        "svg": "image/svg+xml", "json": "application/json", "webmanifest": "application/manifest+json",
    ]

    init(root: URL) { self.root = root.standardizedFileURL }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        let rel = (url.path.isEmpty || url.path == "/") ? "index.html" : String(url.path.dropFirst())
        let file = root.appendingPathComponent(rel).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!)
            task.didFinish()
            return
        }
        let mime = WebFiles.types[file.pathExtension.lowercased()] ?? "application/octet-stream"
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                        headerFields: ["Content-Type": mime, "Content-Length": String(data.count)])!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

/// The WebKit view plus the `window.plannerNative` bridge the web app uses on the desktop.
final class PlannerWebView: NSObject, WKScriptMessageHandlerWithReply, WKUIDelegate, WKNavigationDelegate {
    let webView: WKWebView
    private let storage: Storage
    private let files: WebFiles
    private let session: URLSession
    var onFirstLoad: (() -> Void)?

    init(storage: Storage, webRoot: URL) {
        self.storage = storage
        files = WebFiles(root: webRoot)

        // Network for Koofr and calendar feeds: no cookies, no disk or memory cache.
        let net = URLSessionConfiguration.ephemeral
        net.urlCache = nil
        net.httpCookieAcceptPolicy = .never
        net.httpShouldSetCookies = false
        net.timeoutIntervalForRequest = 30
        session = URLSession(configuration: net)

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent() // data lives in Storage, not in WebKit
        config.setURLSchemeHandler(files, forURLScheme: "planner")
        config.suppressesIncrementalRendering = false
        webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 1320, height: 860), configuration: config)
        super.init()

        webView.setValue(false, forKey: "drawsBackground") // no white flash in dark mode
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        let ucc = config.userContentController
        ucc.addScriptMessageHandler(self, contentWorld: .page, name: "planner")
        ucc.addUserScript(WKUserScript(source: bridgeScript(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    func load(query: String) {
        let suffix = query.isEmpty ? "" : "?\(query)"
        webView.load(URLRequest(url: URL(string: "planner://app/index.html\(suffix)")!))
    }

    private func bridgeScript() -> String {
        """
        (() => {
          const post = (msg) => window.webkit.messageHandlers.planner.postMessage(msg);
          const data = \(storage.jsonLiteral());
          window.plannerNative = {
            platform: 'webkit',
            os: 'darwin',
            http: (req) => post({ action: 'http', req }),
            storage: {
              get: (key) => (Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null),
              set: (key, value) => { data[key] = String(value); post({ action: 'storage.set', key, value: String(value) }); },
            },
            saveFile: (name, content) => post({ action: 'saveFile', name, content }),
            startWindowDrag: () => post({ action: 'drag' }),
            zoomWindow: () => post({ action: 'zoom' }),
            setAppearance: (value) => post({ action: 'appearance', value }),
          };
        })();
        """
    }

    // MARK: appearance

    /// Settings → Appearance: Light / Dark pin the whole app (window, dialogs, scrollbars, and the page's
    /// prefers-color-scheme); anything else follows macOS.
    static func applyAppearance(_ value: String?) {
        switch value {
        case "light": NSApp.appearance = NSAppearance(named: .aqua)
        case "dark": NSApp.appearance = NSAppearance(named: .darkAqua)
        default: NSApp.appearance = nil
        }
    }

    /// The saved choice, read before the window appears so the first frame already has the right look.
    static func savedAppearance(_ storage: Storage) -> String? {
        guard let raw = storage.values["planner.settings.v1"], let data = raw.data(using: .utf8),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
        return obj["appearance"] as? String
    }

    // MARK: bridge

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let body = message.body as? [String: Any], let action = body["action"] as? String else {
            return replyHandler(nil, "Bad message")
        }
        switch action {
        case "http":
            http(body["req"] as? [String: Any] ?? [:], reply: replyHandler)
        case "storage.set":
            if let key = body["key"] as? String { storage.set(key, body["value"] as? String) }
            replyHandler(true, nil)
        case "saveFile":
            saveFile(name: body["name"] as? String ?? "planner.json", content: body["content"] as? String ?? "", reply: replyHandler)
        case "drag":
            if let window = webView.window, let event = NSApp.currentEvent,
               event.type == .leftMouseDown || event.type == .leftMouseDragged {
                window.performDrag(with: event)
            }
            replyHandler(true, nil)
        case "zoom":
            webView.window?.zoom(nil)
            replyHandler(true, nil)
        case "appearance":
            PlannerWebView.applyAppearance(body["value"] as? String)
            replyHandler(true, nil)
        default:
            replyHandler(nil, "Unknown action \(action)")
        }
    }

    private func http(_ req: [String: Any], reply: @escaping (Any?, String?) -> Void) {
        guard let text = req["url"] as? String, let url = URL(string: text),
              let scheme = url.scheme?.lowercased(), scheme == "https" || scheme == "http" else {
            return reply(nil, "Only http(s) URLs are allowed")
        }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalAndRemoteCacheData, timeoutInterval: 30)
        request.httpMethod = (req["method"] as? String) ?? "GET"
        for (key, value) in (req["headers"] as? [String: String]) ?? [:] { request.setValue(value, forHTTPHeaderField: key) }
        if let body = req["body"] as? String { request.httpBody = Data(body.utf8) }
        session.dataTask(with: request) { data, response, error in
            DispatchQueue.main.async {
                if let error { return reply(nil, error.localizedDescription) }
                let http = response as? HTTPURLResponse
                var headers: [String: String] = [:]
                for (key, value) in http?.allHeaderFields ?? [:] { headers[String(describing: key).lowercased()] = String(describing: value) }
                reply(["status": http?.statusCode ?? 0, "headers": headers, "body": String(decoding: data ?? Data(), as: UTF8.self)], nil)
            }
        }.resume()
    }

    private func saveFile(name: String, content: String, reply: @escaping (Any?, String?) -> Void) {
        guard let window = webView.window else { return reply(false, nil) }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        panel.allowedContentTypes = [.json]
        panel.beginSheetModal(for: window) { response in
            guard response == .OK, let url = panel.url else { return reply(false, nil) }
            do {
                try content.write(to: url, atomically: true, encoding: .utf8)
                reply(true, nil)
            } catch {
                reply(nil, error.localizedDescription)
            }
        }
    }

    // MARK: navigation: keep the app inside planner://, open everything else in the browser

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { return decisionHandler(.cancel) }
        if scheme == "planner" || scheme == "about" || scheme == "blob" || scheme == "data" { return decisionHandler(.allow) }
        if scheme == "http" || scheme == "https" || scheme == "mailto" { NSWorkspace.shared.open(url) }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, ["http", "https", "mailto"].contains(url.scheme?.lowercased() ?? "") {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        onFirstLoad?()
        onFirstLoad = nil
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload() // recover if WebKit's page process is killed (e.g. under memory pressure)
    }

    // MARK: alert / confirm / file picker

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "OK")
        guard let window = webView.window else { alert.runModal(); return completionHandler() }
        alert.beginSheetModal(for: window) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        guard let window = webView.window else { return completionHandler(alert.runModal() == .alertFirstButtonReturn) }
        alert.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        guard let window = webView.window else { return completionHandler(panel.runModal() == .OK ? panel.urls : nil) }
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }
}
