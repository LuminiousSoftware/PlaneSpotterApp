import MapKit
import SwiftUI

private final class PlanePin: MKPointAnnotation {
    var plane: Aircraft
    init(_ plane: Aircraft) {
        self.plane = plane
        super.init()
        coordinate = .init(latitude: plane.lat, longitude: plane.lon)
    }
}

struct RadarMap: UIViewRepresentable {
    let model: RadarViewModel
    let planes: [Aircraft]
    let highlight: Bool
    let target: Point
    let recenter: Int

    func makeCoordinator() -> Coordinator { Coordinator(model) }

    func makeUIView(context: Context) -> MKMapView {
        let map = MKMapView()
        map.overrideUserInterfaceStyle = .dark
        map.isRotateEnabled = false
        map.isPitchEnabled = false
        map.pointOfInterestFilter = .excludingAll
        map.delegate = context.coordinator
        return map
    }

    func updateUIView(_ map: MKMapView, context: Context) {
        let delegate = context.coordinator
        if delegate.recenter != recenter || delegate.target != target {
            delegate.recenter = recenter
            delegate.target = target
            map.setRegion(.init(center: .init(latitude: target.lat, longitude: target.lon),
                                latitudinalMeters: 56000, longitudinalMeters: 56000), animated: false)
        }
        delegate.highlight = highlight
        let ids = Set(planes.map(\.id))
        for id in delegate.pins.keys.filter({ !ids.contains($0) }) {
            if let pin = delegate.pins.removeValue(forKey: id) { map.removeAnnotation(pin) }
        }
        for plane in planes {
            if let pin = delegate.pins[plane.id] {
                pin.plane = plane
                pin.coordinate = .init(latitude: plane.lat, longitude: plane.lon)
                if let view = map.view(for: pin) { delegate.style(view, plane) }
            } else {
                let pin = PlanePin(plane)
                delegate.pins[plane.id] = pin
                map.addAnnotation(pin)
            }
        }
    }

    @MainActor final class Coordinator: NSObject, MKMapViewDelegate {
        let model: RadarViewModel
        var target: Point?
        var recenter = 0
        var highlight = false
        fileprivate var pins = [String: PlanePin]()
        init(_ model: RadarViewModel) { self.model = model }

        func mapView(_ map: MKMapView, regionDidChangeAnimated animated: Bool) {
            let center = Point(lat: map.centerCoordinate.latitude, lon: map.centerCoordinate.longitude)
            let corners = [CGPoint.zero, CGPoint(x: 0, y: map.bounds.height)]
            let distance = corners.map {
                let point = map.convert($0, toCoordinateFrom: map)
                return center.distanceNM(to: Point(lat: point.latitude, lon: point.longitude))
            }.max() ?? 25
            guard distance.isFinite else { return }
            let area = RadarArea(center: center, cornerDistance: distance)
            Task { @MainActor in self.model.area = area }
        }

        func mapView(_ map: MKMapView, viewFor annotation: any MKAnnotation) -> MKAnnotationView? {
            guard let pin = annotation as? PlanePin else { return nil }
            let view = map.dequeueReusableAnnotationView(withIdentifier: "plane")
                ?? MKAnnotationView(annotation: pin, reuseIdentifier: "plane")
            view.annotation = pin
            view.displayPriority = .required
            view.image = UIImage(systemName: "airplane", withConfiguration:
                UIImage.SymbolConfiguration(pointSize: 21, weight: .bold))?.withRenderingMode(.alwaysTemplate)
            view.layer.shadowOpacity = 0.9
            view.layer.shadowRadius = 2
            view.layer.shadowOffset = .zero
            view.isAccessibilityElement = true
            view.accessibilityTraits = .button
            style(view, pin.plane)
            return view
        }

        func style(_ view: MKAnnotationView, _ plane: Aircraft) {
            view.tintColor = highlight && plane.rare ? .systemPink : .systemYellow
            view.transform = CGAffineTransform(rotationAngle: CGFloat((plane.heading ?? 90) - 90) * .pi / 180)
            view.accessibilityLabel = "\(plane.callsign), \(plane.altitudeText), \(plane.speedText)"
        }

        func mapView(_ map: MKMapView, didSelect view: MKAnnotationView) {
            guard let pin = view.annotation as? PlanePin else { return }
            map.deselectAnnotation(pin, animated: false)
            model.selected = pin.plane
        }
    }
}
