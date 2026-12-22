# SpotterLog

Native iPhone app for iOS 26. Swift 6, SwiftUI, MapKit and PhotosPicker. No account or API key is needed for the local log.

## Run

Install Xcode 26 and Homebrew on macOS, then run

```sh
brew install xcodegen
xcodegen generate
open SpotterLog.xcodeproj
```

Choose the SpotterLog scheme and an iOS 26 simulator. For a physical phone, choose your development team and a unique bundle ID in project.yml. Regenerate after changing project settings. Run `Tests/check.sh` on macOS to parse all Swift sources and exercise the portable core with Swift 6.

## Use

- **Radar** opens at Málaga (LEMG), refreshing every 10 seconds after each response while active. Pan and zoom to search around the map center within 25–250 NM. Zoom in for coverage beyond the 250 NM limit. Tap the count to search aircraft in range. Use the location menu for a one-time GPS fix or to return to Málaga. The scope button recenters the camera. Tap an aircraft to follow its altitude in feet and ground speed in knots. The sheet updates with the radar, prefers barometric altitude and labels geometric altitude when used. Missing readings show a dash. Rare highlights widebodies and selected unusual types in pink. Demo mode loads five offline examples. Uncached Apple map tiles still need a connection.
- **New spot** accepts a photo, registration, two to four character aircraft code, four-letter airport ICAO, airline, notes and spotting date. Keep Publish off for a private entry. The app creates an oriented JPEG up to 2048 pixels on its longest edge without copying the original metadata.
- **Feed** includes Community and My log. Publish, unpublish or delete your spots with the ellipsis menu. Deleting a spot leaves your Photos original intact. Community is a device-local preview with fictional sample metadata. Likes persist on this device. SupabaseService is intentionally unconfigured.
- **Storage** uses Application Support/SpotterLog with atomic JSON replacement and UUID-named JPEGs. Uninstalling the app can remove all local spots. Keep originals separately.

## Data and privacy

Live requests send the search center rounded to four decimal places to adsb.fi and ADSB.lol. Matching ICAO addresses are combined using the most recently seen position. Opening a live aircraft sheet sends its registration or ICAO address to [Planespotters.net](https://www.planespotters.net/photo/api) to request a credited thumbnail. Tap the image to open the original photo page. Demo mode stops polling and uses a bundled example photo. MapKit uses Apple map services. Photos and captions are never sent to the radar providers. No reverse geocoding is performed.

The badge estimates a Málaga runway from nearby descending approaches and abstains on ties or insufficient evidence. It does not account for NOTAMs, clearances or wind. Reports can be delayed, missing or inaccurate. For spotting only. Never use for navigation or safety decisions.

Review provider terms and attribution before distributing the app. [ADSB.lol](https://www.adsb.lol/) data is available under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). The three sample photographs are covered separately under the [Unsplash License](https://unsplash.com/license) and excluded from the software license. [Airbus](https://images.unsplash.com/photo-1512289984044-071903207f5e?w=1200) · [Air Canada](https://images.unsplash.com/photo-1529074963764-98f45c47344b?w=1200) · [Approach](https://images.unsplash.com/photo-1556388158-158ea5ccacbd?w=1200).

## Build artifact

Push to main or manually run [Build unsigned SpotterLog](https://github.com/LuminiousSoftware/PlaneSpotterApp/actions/workflows/build-ipa.yml). Download SpotterLog-unsigned from the successful run and unzip the artifact to find SpotterLog-unsigned.ipa. It requires signing and provisioning before installation on a regular iPhone.

## Device smoke checks

1. Deny location access and check Málaga remains available. Enable Mock in airplane mode, highlight Rare, and inspect a ground aircraft and an approaching A350. The estimate should read 13.
2. With networking enabled, switch off Mock, request location, then check the selected provider and refresh time. Background and resume the app.
3. Pick a portrait HEIC photo, save privately, relaunch and verify orientation in My log. Publish it, like it and check persistence. Remove it from Community and delete it from My log.
4. Check VoiceOver, larger text, landscape layout, sheet expansion and scrolling tab behavior on a device before distribution.
