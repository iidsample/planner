import Foundation

/// Planner's saved data: one JSON file of key → string in Application Support, written atomically
/// shortly after each change (and on quit).
final class Storage {
    let url: URL
    private(set) var values: [String: String] = [:]
    private var pending: DispatchWorkItem?
    private let queue = DispatchQueue(label: "planner.storage", qos: .utility)

    init(url: URL) {
        self.url = url
        if let data = try? Data(contentsOf: url),
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: String] {
            values = obj
        }
    }

    static func defaultURL() -> URL {
        if let path = ProcessInfo.processInfo.environment["PLANNER_STORAGE"] {
            return URL(fileURLWithPath: path)
        }
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return support.appendingPathComponent("Planner", isDirectory: true).appendingPathComponent("planner-storage.json")
    }

    /// Main thread only.
    func set(_ key: String, _ value: String?) {
        if let value { values[key] = value } else { values.removeValue(forKey: key) }
        pending?.cancel()
        let snapshot = values
        let target = url
        let item = DispatchWorkItem { Storage.write(snapshot, to: target) }
        pending = item
        queue.asyncAfter(deadline: .now() + 0.3, execute: item)
    }

    /// Writes any pending change now (called on quit).
    func flush() {
        pending?.cancel()
        pending = nil
        let snapshot = values
        let target = url
        queue.sync { Storage.write(snapshot, to: target) }
    }

    /// The saved values as a JSON object literal, injected into the page before its scripts run.
    func jsonLiteral() -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: values),
              let text = String(data: data, encoding: .utf8) else { return "{}" }
        return text
    }

    private static func write(_ values: [String: String], to url: URL) {
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            let data = try JSONSerialization.data(withJSONObject: values, options: [.sortedKeys])
            try data.write(to: url, options: .atomic)
        } catch {
            NSLog("Planner: could not save data: \(error)")
        }
    }
}
