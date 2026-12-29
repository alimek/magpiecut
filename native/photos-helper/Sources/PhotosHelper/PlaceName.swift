import CoreLocation
import Foundation
import MapKit

private struct PlaceMessage: Encodable {
  let type = "place"
  let name: String
  let timeZone: String?
}

/// The desktop sends a rounded point. Never return a street address or house number.
func placeName(_ arguments: Arguments) async throws {
  guard let latitude = Double(try arguments.text("latitude")),
    let longitude = Double(try arguments.text("longitude")),
    CLLocationCoordinate2DIsValid(.init(latitude: latitude, longitude: longitude))
  else { throw Failure(.invalidArguments, "Invalid position") }
  let location = CLLocation(latitude: latitude, longitude: longitude)
  let locale = Locale(identifier: try arguments.text("language"))
  #if compiler(>=6.2)
    if #available(macOS 26, *) {
      guard let request = MKReverseGeocodingRequest(location: location) else { return }
      request.preferredLocale = locale
      guard let item = try await request.mapItems.first else { return }
      // Address representations omit water, islands and sometimes the region.
      // The structured placemark also avoids sending a street address from item.name.
      reportPlace(item.placemark, zone: item.timeZone)
      return
    }
  #endif
  let marks = try await CLGeocoder().reverseGeocodeLocation(location, preferredLocale: locale)
  if let mark = marks.first { reportPlace(mark, zone: mark.timeZone) }
}

private func reportPlace(_ mark: CLPlacemark, zone: TimeZone?) {
  let parts: [String?] =
    (mark.areasOfInterest ?? []) + [
      mark.inlandWater, mark.ocean, mark.subLocality, mark.locality, mark.subAdministrativeArea,
      mark.administrativeArea, mark.country,
    ]
  var names: [String] = []
  for case let part? in parts where !part.isEmpty && !names.contains(part) {
    names.append(part)
  }
  emit(PlaceMessage(name: names.joined(separator: ", "), timeZone: zone?.identifier))
}
