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

private final class PlaneView: MKAnnotationView {
    lazy var callsign: UILabel = {
        let label = UILabel()
        label.font = .monospacedSystemFont(ofSize: 11, weight: .semibold)
        label.backgroundColor = UIColor.black.withAlphaComponent(0.78)
        label.textColor = .white
        label.textAlignment = .center
        label.layer.cornerRadius = 4
        label.clipsToBounds = true
        addSubview(label)
        return label
    }()

    func setLabel(_ text: String?, angle: CGFloat) {
        guard let text else {
            if showingLabel { callsign.isHidden = true; showingLabel = false }
            return
        }
        showingLabel = true
        callsign.isHidden = false
        callsign.text = text
        callsign.bounds.size = CGSize(width: callsign.intrinsicContentSize.width + 10, height: 18)
        callsign.center = CGPoint(x: bounds.midX, y: bounds.midY)
        callsign.transform = CGAffineTransform(rotationAngle: -angle).translatedBy(x: 0, y: bounds.height / 2 + 11)
    }
    private var showingLabel = false
}

struct RadarMap: UIViewRepresentable {
    let model: RadarViewModel
    let planes: [Aircraft]
    let highlight: Bool
    let tint: PlaneTint
    let size: Int
    let satellite, labels: Bool
    let target: Point
    let recenter: Int
    let selectedID: String?
    let follow: Aircraft?
    let trail: [Point]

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
        delegate.selectedID = selectedID
        delegate.updateTrail(map, points: trail)
        delegate.focus(map, on: follow)
        let type: MKMapType = satellite ? .hybrid : .standard
        if map.mapType != type { map.mapType = type }
        delegate.tint = UIColor(tint.color)
        delegate.labels = labels && planes.count <= 60
        if delegate.size != size {
            delegate.size = size
            delegate.planeImage = UIImage(systemName: "airplane", withConfiguration:
                UIImage.SymbolConfiguration(pointSize: CGFloat(size), weight: .bold))?.withRenderingMode(.alwaysTemplate)
        }
        delegate.highlight = highlight
        delegate.compact = planes.count > 350
        let ids = Set(planes.map(\.id))
        let removed = delegate.pins.keys.filter { !ids.contains($0) }
        if !removed.isEmpty { map.removeAnnotations(removed.compactMap { delegate.pins.removeValue(forKey: $0) }) }
        var additions = [PlanePin]()
        for plane in planes {
            if let pin = delegate.pins[plane.id] {
                pin.plane = plane
                if pin.coordinate.latitude != plane.lat || pin.coordinate.longitude != plane.lon {
                    pin.coordinate = .init(latitude: plane.lat, longitude: plane.lon)
                }
                if let view = map.view(for: pin) { delegate.style(view, plane) }
            } else {
                let pin = PlanePin(plane)
                delegate.pins[plane.id] = pin
                additions.append(pin)
            }
        }
        if !additions.isEmpty { map.addAnnotations(additions) }
    }

    @MainActor final class Coordinator: NSObject, MKMapViewDelegate {
        let model: RadarViewModel
        var target: Point?
        var recenter = 0
        var selectedID: String?
        private var focusedID: String?
        private var lastFocus: Point?
        private var path: MKPolyline?
        private var previousTrail = [Point]()

        func focus(_ map: MKMapView, on plane: Aircraft?) {
            guard let plane else { focusedID = nil; lastFocus = nil; return }
            guard focusedID != plane.id || lastFocus != plane.position else { return }
            let coordinate = CLLocationCoordinate2D(latitude: plane.lat, longitude: plane.lon)
            let first = focusedID != plane.id
            focusedID = plane.id
            lastFocus = plane.position
            if first && (!map.visibleMapRect.contains(MKMapPoint(coordinate)) || map.region.span.latitudeDelta > 2) {
                map.setRegion(.init(center: coordinate, latitudinalMeters: 56000, longitudinalMeters: 56000),
                              animated: false)
            } else {
                map.setCenter(coordinate, animated: !first)
            }
        }

        func updateTrail(_ map: MKMapView, points: [Point]) {
            guard points != previousTrail else { return }
            previousTrail = points
            if let path { map.removeOverlay(path); self.path = nil }
            guard points.count > 1 else { return }
            let coordinates = points.map { CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon) }
            let line = MKPolyline(coordinates: coordinates, count: coordinates.count)
            path = line
            map.addOverlay(line)
        }

        func mapView(_ map: MKMapView, rendererFor overlay: any MKOverlay) -> MKOverlayRenderer {
            guard let line = overlay as? MKPolyline else { return MKOverlayRenderer(overlay: overlay) }
            let renderer = MKPolylineRenderer(polyline: line)
            renderer.strokeColor = .systemCyan
            renderer.lineWidth = 3
            renderer.lineJoin = .round
            return renderer
        }

        func mapView(_ map: MKMapView, regionWillChangeAnimated animated: Bool) {
            let dragging = map.subviews.contains { view in
                view.gestureRecognizers?.contains { $0 is UIPanGestureRecognizer &&
                    ($0.state == .began || $0.state == .changed) } == true
            }
            if dragging { Task { @MainActor in self.model.following = false } }
        }

        var highlight = false
        var compact = false
        var tint = UIColor.white
        var labels = false
        var size = 0
        var planeImage: UIImage?
        private let dotImage = UIImage(systemName: "circle.fill", withConfiguration:
            UIImage.SymbolConfiguration(pointSize: 6))?.withRenderingMode(.alwaysTemplate)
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
            let area = RadarArea(center: center, cornerDistance: distance,
                north: map.convert(CGPoint.zero, toCoordinateFrom: map).latitude,
                south: map.convert(CGPoint(x: 0, y: map.bounds.height), toCoordinateFrom: map).latitude,
                longitudeSpan: map.region.span.longitudeDelta)
            Task { @MainActor in self.model.area = area }
        }

        func mapView(_ map: MKMapView, viewFor annotation: any MKAnnotation) -> MKAnnotationView? {
            guard let pin = annotation as? PlanePin else { return nil }
            let view = map.dequeueReusableAnnotationView(withIdentifier: "plane")
                ?? PlaneView(annotation: pin, reuseIdentifier: "plane")
            view.annotation = pin
            view.displayPriority = .required
            view.layer.shadowRadius = 2
            view.layer.shadowOffset = .zero
            view.isAccessibilityElement = true
            view.accessibilityTraits = .button
            style(view, pin.plane)
            return view
        }

        func style(_ view: MKAnnotationView, _ plane: Aircraft) {
            view.transform = .identity
            let picked = plane.id == selectedID
            let dot = compact && !picked
            view.zPriority = picked ? .max : .defaultUnselected
            view.image = dot ? dotImage : planeImage
            view.layer.shadowColor = (picked ? UIColor.systemCyan : UIColor.black).cgColor
            view.layer.shadowRadius = picked ? 8 : 2
            view.layer.shadowOpacity = dot ? 0 : 1
            view.tintColor = highlight && plane.rare ? .systemPink : tint
            let angle = dot ? 0 : CGFloat((plane.heading ?? 90) - 90) * .pi / 180
            view.transform = CGAffineTransform(rotationAngle: angle)
            (view as? PlaneView)?.setLabel((picked || labels) ? plane.callsign : nil, angle: angle)
            view.accessibilityLabel = "\(plane.callsign), \(plane.altitudeText), \(plane.speedText)"
        }

        func mapView(_ map: MKMapView, didSelect view: MKAnnotationView) {
            guard let pin = view.annotation as? PlanePin else { return }
            map.deselectAnnotation(pin, animated: false)
            model.selected = pin.plane
            model.following = true
        }
    }
}
