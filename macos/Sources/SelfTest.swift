import Cocoa
import WebKit

/// PLANNER_SELFTEST=<dir>: checks the bridge and key UI flows inside the real app, saves a screenshot,
/// prints results and process ids (for memory measurement), then quits. Use with PLANNER_STORAGE so
/// real data is never touched.
enum SelfTest {
    static func run(planner: PlannerWebView, storage: Storage, outDir: String, hold: Double) {
        planner.onFirstLoad = {
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { check(planner, storage, outDir, hold) }
        }
    }

    private static let script = """
    const r = {};
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    const waitFor = async (sel, ms = 3000) => { for (let t = 0; t < ms && !document.querySelector(sel); t += 50) await sleep(50); return document.querySelector(sel); };
    r.rendered = !!document.querySelector('.sidebar');
    r.desktopClasses = document.documentElement.className;
    try {
      const f = await window.plannerNative.http({ url: 'https://calendar.google.com/calendar/ical/en.usa%23holiday%40group.v.calendar.google.com/public/basic.ics' });
      r.feed = f.status === 200 && f.body.includes('BEGIN:VCALENDAR');
    } catch (e) { r.feed = 'error: ' + e.message; }
    window.plannerNative.storage.set('planner.selftest', 'ok');
    r.storage = window.plannerNative.storage.get('planner.selftest') === 'ok';
    if (!location.search.includes('demo=1')) {
      [...document.querySelectorAll('.nav-item')].find((b) => b.textContent.includes('Tasks')).click();
      const input = await waitFor('.view.list .quickadd input'); // the Tasks screen's box, not the Planner's
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Report due fri');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await sleep(100);
      input.form.requestSubmit();
      await waitFor('.modal .editor-title');
      r.paneOpens = !!document.querySelector('.modal') && document.querySelector('.editor-title').value === 'Report';
      document.querySelector('.modal-foot .btn-primary').click();
      await sleep(600);
      const saved = JSON.parse(window.plannerNative.storage.get('planner.data.v1') || '{"tasks":[]}');
      r.taskSaved = saved.tasks.some((t) => t.title === 'Report' && t.due);
    }
    r.items = document.querySelectorAll('.gi, .task-row, .tl-row').length;
    return JSON.stringify(r);
    """

    private static func check(_ planner: PlannerWebView, _ storage: Storage, _ outDir: String, _ hold: Double) {
        planner.webView.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
            switch result {
            case .success(let value): print("SELFTEST \(value)")
            case .failure(let error): print("SELFTEST {\"error\":\"\(error.localizedDescription)\"}")
            }
            // Demo runs are for snapshots of a requested screen: don't let the key checks navigate away.
            if planner.webView.url?.query?.contains("demo=1") == true { return finish(planner, storage, outDir, hold) }
            keyTests(planner) { finish(planner, storage, outDir, hold) }
        }
    }

    // Real AppKit key events via the event queue, so menu key equivalents get their chance to interfere.
    private static func press(_ ch: String, _ code: UInt16, _ window: NSWindow, _ mods: NSEvent.ModifierFlags = [.command], repeat isRepeat: Bool = false) {
        for type in [NSEvent.EventType.keyDown, .keyUp] {
            if let e = NSEvent.keyEvent(with: type, location: .zero, modifierFlags: mods, timestamp: ProcessInfo.processInfo.systemUptime,
                                        windowNumber: window.windowNumber, context: nil, characters: ch, charactersIgnoringModifiers: ch,
                                        isARepeat: isRepeat, keyCode: code) {
                NSApp.postEvent(e, atStart: false) // through the normal event queue, like real typing
            }
        }
    }

    private static func keyTests(_ planner: PlannerWebView, done: @escaping () -> Void) {
        guard let window = planner.webView.window else { return done() }
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(planner.webView)
        let web = planner.webView
        let state = "JSON.stringify({ view: document.querySelector('.nav-item.is-active')?.textContent, mode: document.querySelector('.cal-tools [aria-selected=true]')?.textContent || null, tab: document.querySelector('.tabs-wide [aria-selected=true]')?.textContent.replace(/\\d+$/, '') || null, pane: !!document.querySelector('.modal'), slim: !!document.querySelector('.sidebar.is-collapsed'), scroll: (() => { const g = document.querySelector('.view .tg-scroll'); return g ? Math.round(g.scrollTop) + '/' + (g.scrollHeight - g.clientHeight) : null; })() })"
        let arrow: NSEvent.ModifierFlags = [.command, .numericPad, .function]
        let left = "\u{F702}", right = "\u{F703}", up = "\u{F700}", down = "\u{F701}"
        let nav = { (label: String) in "[...document.querySelectorAll('.nav-item')].find((b) => b.textContent.includes('\(label)')).click()" }
        var results: [String] = []
        let steps: [(String, () -> Void)] = [
            ("setup", { web.evaluateJavaScript(nav("Calendar") + "; setTimeout(() => { [...document.querySelectorAll('.cal-tools [role=tab]')].find((b) => b.textContent.includes('3'))?.click(); setTimeout(() => \(nav("Planner")), 100); }, 100)") }),
            ("cmdK", { press("k", 40, window) }),
            ("cmdT", { press("t", 17, window) }),
            ("cmdCstaysCopy", { press("c", 8, window) }),
            ("cmdComma", { press(",", 43, window) }),
            ("cmdP", { press("p", 35, window) }),
            ("keyW", { press("k", 40, window); DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { press("w", 13, window, []) } }),
            ("keyM", { press("m", 46, window, []) }),
            ("keyX", { press("x", 7, window, []) }),
            ("keyD", { press("d", 2, window, []) }),
            // Held keys scroll instantly, so these read exact positions (a hidden test window animates slowly).
            ("scrollDown", { press(down, 125, window, [.numericPad, .function], repeat: true) }),
            ("scrollDownAgain", { press(down, 125, window, [.numericPad, .function], repeat: true) }),
            ("scrollUp", { press(up, 126, window, [.numericPad, .function], repeat: true) }),
            ("scrollCmdDown", { press(down, 125, window, arrow, repeat: true) }),
            ("scrollCmdUp", { press(up, 126, window, arrow, repeat: true) }),
            ("scrollSmooth", { press(down, 125, window, [.numericPad, .function]) }),
            ("scrollSmoothLater", { }),
            ("calCmdRight", { press(right, 124, window, arrow) }),
            ("calCmdLeft", { press(left, 123, window, arrow) }),
            ("calCmdLeftWraps", { press(left, 123, window, arrow) }),
            ("tasksCmdRight", { press("t", 17, window); DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { press(right, 124, window, arrow) } }),
            ("tasksCmd4", { press("4", 21, window) }),
            ("tasksCmdRightWraps", { press(right, 124, window, arrow) }),
            ("cmdBackslashSlim", { press("\\", 42, window) }),
            ("cmdBackslashFull", { press("\\", 42, window) }),
            ("typingKeepsTab", { web.evaluateJavaScript("document.querySelector('.quickadd input').focus()") { _, _ in press(right, 124, window, arrow) } }),
            ("cmdN", { web.evaluateJavaScript("document.activeElement.blur()") { _, _ in press("n", 45, window) } }),
        ]
        func run(_ i: Int) {
            if i == steps.count {
                print("KEYS \(results.joined(separator: " "))")
                web.evaluateJavaScript("document.querySelector('.modal .icon-btn')?.click()") { _, _ in done() }
                return
            }
            steps[i].1()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
                web.evaluateJavaScript(state) { value, _ in
                    results.append("\(steps[i].0)=\(value ?? "?")")
                    run(i + 1)
                }
            }
        }
        run(0)
    }

    private static func finish(_ planner: PlannerWebView, _ storage: Storage, _ outDir: String, _ hold: Double) {
        do {
            storage.flush()
            let text = (try? String(contentsOf: storage.url, encoding: .utf8)) ?? ""
            print("STORAGEFILE \(text.contains("planner.selftest"))")
            let webPid = (planner.webView.value(forKey: "_webProcessIdentifier") as? Int) ?? -1
            print("PIDS \(ProcessInfo.processInfo.processIdentifier):App \(webPid):WebContent")
            fflush(stdout)
            if ProcessInfo.processInfo.environment["PLANNER_SELFTEST_SHOT"] == "0" { // memory runs: no screenshot bitmap
                DispatchQueue.main.asyncAfter(deadline: .now() + hold) { NSApp.terminate(nil) }
                return
            }
            planner.webView.takeSnapshot(with: nil) { image, _ in
                if let image, let tiff = image.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                   let png = rep.representation(using: .png, properties: [:]) {
                    try? FileManager.default.createDirectory(atPath: outDir, withIntermediateDirectories: true)
                    try? png.write(to: URL(fileURLWithPath: outDir).appendingPathComponent("selftest.png"))
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + hold) { NSApp.terminate(nil) }
            }
        }
    }
}
