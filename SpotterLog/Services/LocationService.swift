import CoreLocation
import Foundation
import Observation

@MainActor @Observable
final class LocationService: NSObject, @preconcurrency CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private(set) var point: Point?
    private(set) var status = "Málaga"
    private var requested = false

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyKilometer
    }

    func locate() {
        requested = true
        status = "Locating…"
        switch manager.authorizationStatus {
        case .notDetermined: manager.requestWhenInUseAuthorization()
        case .authorizedAlways, .authorizedWhenInUse: manager.requestLocation()
        default: reset("GPS off · Málaga")
        }
    }

    func reset(_ label: String = "Málaga") {
        requested = false
        manager.stopUpdatingLocation()
        point = nil
        status = label
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if manager.authorizationStatus == .denied || manager.authorizationStatus == .restricted {
            reset("GPS off · Málaga")
        } else if requested && manager.authorizationStatus != .notDetermined {
            locate()
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard requested else { return }
        guard let fix = locations.last, fix.horizontalAccuracy >= 0,
              abs(fix.timestamp.timeIntervalSinceNow) < 120 else { reset("No fix · Málaga"); return }
        requested = false
        point = Point(lat: fix.coordinate.latitude, lon: fix.coordinate.longitude)
        status = "Near me"
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: any Error) {
        if requested { reset("No fix · Málaga") }
    }
}
