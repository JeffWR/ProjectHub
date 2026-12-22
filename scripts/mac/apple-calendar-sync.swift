// Apple Calendar -> ProjectHub Calendar. Runs on Jeff's Mac every 15 minutes (launchd).
//
// Reads events from Apple Calendar (EventKit) for 7 days back to 120 days ahead and sends
// them to cal_device_sync with the HQ device token. Events deleted in Apple Calendar
// disappear from the hub on the next run. Nothing is ever written to Apple Calendar here.
//
// Setup: docs/calendar.md. Settings come from ~/.projecthub/calendar.env:
//   SUPABASE_URL=https://<project>.supabase.co
//   SUPABASE_ANON_KEY=<the public anon key>
//   HQ_DEVICE_TOKEN=<the Mac's HQ device token, same one the overnight agent uses>
//   CALENDARS=Courses,Study,Work,LIFE        (optional; default: every calendar)
//
// Run by hand once first so macOS asks for Calendar access:  swift apple-calendar-sync.swift
import EventKit
import Foundation

func env() -> [String: String] {
    var out = ProcessInfo.processInfo.environment
    let path = (NSHomeDirectory() as NSString).appendingPathComponent(".projecthub/calendar.env")
    if let text = try? String(contentsOfFile: path, encoding: .utf8) {
        for line in text.split(separator: "\n") {
            let s = line.trimmingCharacters(in: .whitespaces)
            if s.isEmpty || s.hasPrefix("#") { continue }
            let parts = s.split(separator: "=", maxSplits: 1).map(String.init)
            if parts.count == 2 { out[parts[0]] = parts[1] }
        }
    }
    return out
}

func fail(_ msg: String) -> Never {
    FileHandle.standardError.write((msg + "\n").data(using: .utf8)!)
    exit(1)
}

let cfg = env()
guard let base = cfg["SUPABASE_URL"], let anon = cfg["SUPABASE_ANON_KEY"], let token = cfg["HQ_DEVICE_TOKEN"] else {
    fail("Missing SUPABASE_URL, SUPABASE_ANON_KEY or HQ_DEVICE_TOKEN (see docs/calendar.md)")
}
let wanted = Set((cfg["CALENDARS"] ?? "").split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty })

let store = EKEventStore()
let sem = DispatchSemaphore(value: 0)
var granted = false
if #available(macOS 14.0, *) {
    store.requestFullAccessToEvents { ok, _ in granted = ok; sem.signal() }
} else {
    store.requestAccess(to: .event) { ok, _ in granted = ok; sem.signal() }
}
sem.wait()
if !granted { fail("No Calendar access. Allow it in System Settings > Privacy & Security > Calendars.") }

let now = Date()
let from = Calendar.current.date(byAdding: .day, value: -7, to: Calendar.current.startOfDay(for: now))!
let to = Calendar.current.date(byAdding: .day, value: 120, to: from)!
var calendars = store.calendars(for: .event)
if !wanted.isEmpty { calendars = calendars.filter { wanted.contains($0.title) } }
let events = store.events(matching: store.predicateForEvents(withStart: from, end: to, calendars: calendars))

let iso = ISO8601DateFormatter()
var items: [[String: Any]] = []
for e in events {
    guard let start = e.startDate, let end = e.endDate else { continue }
    // a repeating event shares one identifier, so add the start time to keep each date apart
    let uid = "\(e.calendarItemExternalIdentifier ?? e.eventIdentifier ?? UUID().uuidString)@\(Int(start.timeIntervalSince1970))"
    var it: [String: Any] = [
        "uid": uid,
        "title": (e.title ?? "").isEmpty ? "Busy" : e.title!,
        "start": iso.string(from: start),
        "end": iso.string(from: end),
        "all_day": e.isAllDay,
        "calendar": e.calendar.title,
    ]
    if let l = e.location, !l.isEmpty { it["location"] = l }
    items.append(it)
}

var req = URLRequest(url: URL(string: base + "/rest/v1/rpc/cal_device_sync")!)
req.httpMethod = "POST"
req.setValue("application/json", forHTTPHeaderField: "Content-Type")
req.setValue(anon, forHTTPHeaderField: "apikey")
req.setValue("Bearer " + anon, forHTTPHeaderField: "Authorization")
req.httpBody = try! JSONSerialization.data(withJSONObject: [
    "p_token": token, "p_from": iso.string(from: from), "p_to": iso.string(from: to), "p_items": items,
])
let done = DispatchSemaphore(value: 0)
URLSession.shared.dataTask(with: req) { data, res, err in
    let code = (res as? HTTPURLResponse)?.statusCode ?? 0
    let body = data.flatMap { String(data: $0, encoding: .utf8) } ?? (err?.localizedDescription ?? "")
    print("[\(iso.string(from: Date()))] \(items.count) events from \(calendars.count) calendars -> HTTP \(code) \(body)")
    if code >= 300 { exit(2) }
    done.signal()
}.resume()
done.wait()
