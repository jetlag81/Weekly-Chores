import Foundation
import UserNotifications
import Capacitor

@objc(LocalPushPlugin)
public class LocalPushPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LocalPushPlugin"
    public let jsName = "LocalPush"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "checkPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "notify", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scheduleReminder", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelReminder", returnType: CAPPluginReturnPromise)
    ]

    @objc func checkPermission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let status: String
            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral:
                status = "granted"
            case .denied:
                status = "denied"
            case .notDetermined:
                status = "prompt"
            @unknown default:
                status = "prompt"
            }
            call.resolve(["status": status])
        }
    }

    @objc func requestPermission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            call.resolve(["status": granted ? "granted" : "denied"])
        }
    }

    @objc func notify(_ call: CAPPluginCall) {
        let title = call.getString("title") ?? "Household Hub"
        let body = call.getString("body") ?? ""
        let tag = call.getString("tag") ?? "household_alert"

        UNUserNotificationCenter.current().getNotificationSettings { settings in
            guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else {
                call.resolve(["sent": false])
                return
            }

            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default

            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 0.2, repeats: false)
            let identifier = "\(tag)_\(Int(Date().timeIntervalSince1970 * 1000))"
            let request = UNNotificationRequest(identifier: identifier, content: content, trigger: trigger)

            UNUserNotificationCenter.current().add(request) { error in
                call.resolve(["sent": error == nil])
            }
        }
    }

    @objc func scheduleReminder(_ call: CAPPluginCall) {
        let baseId = call.getString("id") ?? "chore_reminder"
        let title = call.getString("title") ?? "Chore Reminder"
        let body = call.getString("body") ?? ""
        let hour = call.getInt("hour") ?? 16
        let minute = call.getInt("minute") ?? 30
        let recurrence = call.getString("recurrence") ?? "daily"
        let oneTimeDate = call.getString("oneTimeDate")
        let days = (call.getArray("days") as? [Int]) ?? []

        let center = UNUserNotificationCenter.current()
        center.getNotificationSettings { settings in
            guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else {
                call.resolve(["scheduled": false])
                return
            }

            // Clear any prior pending notifications for this chore reminder id
            let idsToRemove = (0...7).map { "rem_\(baseId)_\($0)" } + ["rem_\(baseId)"]
            center.removePendingNotificationRequests(withIdentifiers: idsToRemove)

            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default

            if recurrence == "once", let dateStr = oneTimeDate {
                let parts = dateStr.split(separator: "-").compactMap { Int($0) }
                if parts.count == 3 {
                    var comps = DateComponents()
                    comps.year = parts[0]
                    comps.month = parts[1]
                    comps.day = parts[2]
                    comps.hour = hour
                    comps.minute = minute
                    let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
                    let req = UNNotificationRequest(identifier: "rem_\(baseId)", content: content, trigger: trigger)
                    center.add(req) { error in
                        call.resolve(["scheduled": error == nil])
                    }
                    return
                }
            }

            if recurrence == "daily" {
                var comps = DateComponents()
                comps.hour = hour
                comps.minute = minute
                let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: true)
                let req = UNNotificationRequest(identifier: "rem_\(baseId)", content: content, trigger: trigger)
                center.add(req) { error in
                    call.resolve(["scheduled": error == nil])
                }
                return
            }

            // Weekdays (0..4 -> iOS weekday 2..6) or custom days (0=Mon..6=Sun -> iOS weekday: Mon=2..Sat=7, Sun=1)
            let monIndices = recurrence == "weekdays" ? [0, 1, 2, 3, 4] : (days.isEmpty ? [0] : days)
            let group = DispatchGroup()
            var ok = true
            for (idx, monIdx) in monIndices.enumerated() {
                let iosWeekday = (monIdx == 6) ? 1 : (monIdx + 2)
                var comps = DateComponents()
                comps.weekday = iosWeekday
                comps.hour = hour
                comps.minute = minute
                let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: true)
                let req = UNNotificationRequest(identifier: "rem_\(baseId)_\(idx)", content: content, trigger: trigger)
                group.enter()
                center.add(req) { error in
                    if error != nil { ok = false }
                    group.leave()
                }
            }
            group.notify(queue: .main) {
                call.resolve(["scheduled": ok])
            }
        }
    }

    @objc func cancelReminder(_ call: CAPPluginCall) {
        let baseId = call.getString("id") ?? "chore_reminder"
        let idsToRemove = (0...7).map { "rem_\(baseId)_\($0)" } + ["rem_\(baseId)"]
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: idsToRemove)
        call.resolve(["cancelled": true])
    }
}
