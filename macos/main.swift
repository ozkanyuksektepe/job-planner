// jobPlanner as a Mac app: one window showing the local web UI. The Go server is started
// with the app and stopped when the window is closed; nothing stays in the background.
import Cocoa
import WebKit

let env = ProcessInfo.processInfo.environment
let home = FileManager.default.homeDirectoryForCurrentUser

/// The Go server as a child process. It stops when its stdin closes, so it cannot outlive the app.
final class Server {
    private let process = Process()
    private let input = Pipe()
    private let output = Pipe()
    let port: Int
    var onExit: (() -> Void)?

    init(port: Int, db: String, log: FileHandle?) {
        self.port = port
        process.executableURL = Bundle.main.bundleURL.appendingPathComponent("Contents/MacOS/jobplanner-server")
        process.arguments = ["-addr", "127.0.0.1:\(port)", "-db", db, "-with-parent"]
        process.standardInput = input
        process.standardOutput = output
        if let log { process.standardError = log }
    }

    /// Returns once the server is listening, or false if it exited first (port taken, bad database).
    func start() -> Bool {
        process.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async { self?.onExit?() }
        }
        do { try process.run() } catch { return false }
        try? output.fileHandleForWriting.close()
        return !output.fileHandleForReading.availableData.isEmpty
    }

    func stop() {
        onExit = nil
        try? input.fileHandleForWriting.close()
        process.waitUntilExit()
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private var server: Server?
    private var window: NSWindow!
    private var web: WKWebView!
    private var quitting = false
    private var downloads: [ObjectIdentifier: URL] = [:]
    private let logURL = home.appendingPathComponent("Library/Logs/jobPlanner.log")

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMenu()
        guard startServer(), let server else {
            fail("jobPlanner başlatılamadı", "Ayrıntılar: \(logURL.path)")
            return
        }
        server.onExit = { [weak self] in
            self?.server = nil
            self?.fail("jobPlanner beklenmedik şekilde durdu", "Uygulamayı yeniden açın. Ayrıntılar: \(self?.logURL.path ?? "")")
        }
        buildWindow()
        web.load(URLRequest(url: URL(string: "http://127.0.0.1:\(server.port)/")!))
        NSApp.activate(ignoringOtherApps: true)
    }

    private func startServer() -> Bool {
        let fm = FileManager.default
        let db = env["JOBPLANNER_DB"]
            ?? home.appendingPathComponent("Library/Application Support/jobPlanner/jobplanner.db").path
        try? fm.createDirectory(atPath: (db as NSString).deletingLastPathComponent, withIntermediateDirectories: true)
        fm.createFile(atPath: logURL.path, contents: nil)
        let log = try? FileHandle(forWritingTo: logURL)
        // The port is fixed because theme and view settings are stored per address;
        // the next ones are only used when it is taken.
        let first = Int(env["JOBPLANNER_PORT"] ?? "") ?? 48620
        for port in first..<(first + 5) {
            let s = Server(port: port, db: db, log: log)
            if s.start() {
                server = s
                return true
            }
        }
        return false
    }

    private func fail(_ title: String, _ text: String) {
        let alert = NSAlert()
        alert.alertStyle = .critical
        alert.messageText = title
        alert.informativeText = text
        alert.addButton(withTitle: "Kapat")
        alert.runModal()
        quitting = true
        NSApp.terminate(nil)
    }

    // MARK: Window

    private func buildWindow() {
        // Keep what is typed or pasted as it is: macOS would turn the --- of a table or rule into a
        // long dash and straight quotes into curly ones.
        UserDefaults.standard.register(defaults: [
            "WebAutomaticDashSubstitutionEnabled": false,
            "WebAutomaticQuoteSubstitutionEnabled": false,
        ])
        let config = WKWebViewConfiguration()
        // Counts running requests so quitting can wait for the last save.
        config.userContentController.addUserScript(WKUserScript(source: """
            (() => {
              // No desktop notifications in a web view: without this the page would offer them.
              delete window.Notification
              const original = window.fetch
              window.__pendingRequests = 0
              window.fetch = (...args) => {
                window.__pendingRequests++
                return original.apply(window, args).finally(() => { window.__pendingRequests-- })
              }
            })()
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "jobPlanner"
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width: 400, height: 500)
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("main")
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(web)
    }

    // MARK: Quitting

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if quitting || web == nil || server == nil { return .terminateNow }
        quitting = true
        var replied = false
        let finish = {
            if replied { return }
            replied = true
            NSApp.reply(toApplicationShouldTerminate: true)
        }
        // Leaving a field saves it, and "pagehide" carries out deletes still waiting for undo.
        web.callAsyncJavaScript("""
            const wait = (ms) => new Promise((r) => setTimeout(r, ms))
            document.activeElement?.blur()
            await wait(100)
            window.dispatchEvent(new Event('pagehide'))
            await wait(100)
            for (let i = 0; i < 60 && window.__pendingRequests > 0; i++) await wait(50)
            """, arguments: [:], in: nil, in: .page) { _ in finish() }
        DispatchQueue.main.asyncAfter(deadline: .now() + 5, execute: finish)
        return .terminateLater
    }

    func applicationWillTerminate(_ notification: Notification) {
        server?.stop()
    }

    // MARK: Links and downloads

    private func isLocal(_ url: URL) -> Bool {
        url.host == "127.0.0.1" && url.port == server?.port
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if action.shouldPerformDownload { return decisionHandler(.download) }
        if isLocal(url) || url.scheme == "about" { return decisionHandler(.allow) }
        openOutside(url)
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .download)
    }

    /// Links that ask for a new tab: web and mail links go to the default apps, our own pages stay here.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if isLocal(url) { webView.load(action.request) } else { openOutside(url) }
        }
        return nil
    }

    private func openOutside(_ url: URL) {
        if ["http", "https", "mailto"].contains(url.scheme ?? "") { NSWorkspace.shared.open(url) }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        panel.beginSheetModal(for: window) { result in
            guard result == .OK, let url = panel.url else { return completionHandler(nil) }
            // The panel already asked about replacing; WebKit refuses to write over a file.
            try? FileManager.default.removeItem(at: url)
            self.downloads[ObjectIdentifier(download)] = url
            completionHandler(url)
        }
    }

    func downloadDidFinish(_ download: WKDownload) {
        if let url = downloads.removeValue(forKey: ObjectIdentifier(download)) {
            NSWorkspace.shared.activateFileViewerSelecting([url])
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

    // MARK: Menu (also what makes ⌘C, ⌘V, ⌘Z work inside the page)

    @objc private func reload(_ sender: Any?) { web?.reload() }

    private func buildMenu() {
        let bar = NSMenu()
        func add(_ title: String, _ items: [(String, Selector?, String)]) -> NSMenu {
            let menu = NSMenu(title: title)
            for (name, action, key) in items {
                menu.addItem(name == "-" ? .separator() : NSMenuItem(title: name, action: action, keyEquivalent: key))
            }
            let item = NSMenuItem()
            item.submenu = menu
            bar.addItem(item)
            return menu
        }
        _ = add("jobPlanner", [
            ("jobPlanner’ı Gizle", #selector(NSApplication.hide(_:)), "h"),
            ("-", nil, ""),
            ("jobPlanner’dan Çık", #selector(NSApplication.terminate(_:)), "q"),
        ])
        _ = add("Düzen", [
            ("Geri Al", Selector(("undo:")), "z"),
            ("Yinele", Selector(("redo:")), "Z"),
            ("-", nil, ""),
            ("Kes", #selector(NSText.cut(_:)), "x"),
            ("Kopyala", #selector(NSText.copy(_:)), "c"),
            ("Yapıştır", #selector(NSText.paste(_:)), "v"),
            ("Tümünü Seç", #selector(NSText.selectAll(_:)), "a"),
        ])
        _ = add("Görüntü", [("Yenile", #selector(reload(_:)), "r")])
        NSApp.windowsMenu = add("Pencere", [
            ("Küçült", #selector(NSWindow.performMiniaturize(_:)), "m"),
            ("Kapat", #selector(NSWindow.performClose(_:)), "w"),
        ])
        NSApp.mainMenu = bar
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
