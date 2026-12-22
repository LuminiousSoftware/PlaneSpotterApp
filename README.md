# AirDex

The active mobile web app is in [airdex](airdex/README.md). Run `cd airdex && npm ci && npm run dev`. See the [Supabase audit and migration plan](airdex/MIGRATION.md).

# SpotterLog · native iOS project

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

- **Radar** opens at Málaga (LEMG), refreshing every 10 seconds after each local response by default. Under the sliders menu, Customize radar saves icon color (white by default), size, callsign labels, rare highlights, satellite imagery and a 5, 10 or 15 second local polling interval. Refresh now requests a new radar session. Local feeds cover 25–250 NM around the map center. A worldwide OpenSky snapshot fills gaps and extends the map beyond that radius. Tap the count to search the current view, all loaded aircraft, or reports without positions. Dense views use one dot per aircraft. Use the location menu for a one-time GPS fix or to return to Málaga. The scope button recenters the camera. Tap a plane or choose a search result to center it and follow its received positions. The location arrow pauses or resumes following. A cyan line connects up to 120 observed positions since selection and resets after long gaps or implausible jumps. Tap Flight details for the photo, aircraft record and route map. The sheet updates with the radar, prefers barometric altitude and labels geometric altitude when used. Missing readings show a dash. Rare highlights widebodies and selected unusual types in pink. Demo mode loads five offline examples. Uncached Apple map tiles still need a connection.
- **New spot** accepts a photo, registration, two to four character aircraft code, four-letter airport ICAO, airline, notes and spotting date. Keep Publish off for a private entry. The app creates an oriented JPEG up to 2048 pixels on its longest edge without copying the original metadata.
- **Feed** includes Community and My log. Publish, unpublish or delete your spots with the ellipsis menu. Deleting a spot leaves your Photos original intact. Community is a device-local preview with fictional sample metadata. Likes persist on this device. SupabaseService is intentionally unconfigured.
- **Storage** uses Application Support/SpotterLog with atomic JSON replacement and UUID-named JPEGs. Uninstalling the app can remove all local spots. Keep originals separately.

## Data and privacy

The radar pauses in the background. Reopening clears suspended readings and requests both local and worldwide updates while respecting provider backoff. The current map area and selected aircraft stay in memory while the app remains open. Live local reports older than 30 seconds are excluded.

Live requests send the search center rounded to four decimal places to adsb.fi and ADSB.lol. Local feeds are merged by ICAO address using position age. The [OpenSky Network](https://opensky-network.org/) global request sends no map coordinates and runs about once a minute while active. It can use substantial mobile data. Anonymous quotas and reception limit coverage. Worldwide snapshots expire after two minutes. Local feeds take priority for matching aircraft. Review OpenSky terms before distribution or commercial use. Opening a live aircraft sheet looks up the transmitted callsign and ICAO address at [ADSBdb](https://www.adsbdb.com/) for the published route and aircraft records. Routes are estimates. The app checks callsign, distance from the direct route, ground status and direction where available. A conflicting match is hidden. These checks can miss a diversion or hide an actual route during a detour. The dashed line on the route map connects the airports and does not represent a filed flight path. Conflicting registry entries are hidden. Destination distance is straight-line, not remaining flight path. The sheet also sends its registration or ICAO address to [Planespotters.net](https://www.planespotters.net/photo/api) to request a credited thumbnail. Tap the image to open the original photo page. Demo mode stops polling and uses a bundled example photo. MapKit uses Apple map services. Photos and captions are never sent to the radar providers. No reverse geocoding is performed.

The badge estimates a Málaga runway from nearby descending approaches and abstains on ties or insufficient evidence. It does not account for NOTAMs, clearances or wind. Reports can be delayed, missing or inaccurate. For spotting only. Never use for navigation or safety decisions.

Review provider terms and attribution before distributing the app. [ADSB.lol](https://www.adsb.lol/) data is available under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). The three sample photographs are covered separately under the [Unsplash License](https://unsplash.com/license) and excluded from the software license. [Airbus](https://images.unsplash.com/photo-1512289984044-071903207f5e?w=1200) · [Air Canada](https://images.unsplash.com/photo-1529074963764-98f45c47344b?w=1200) · [Approach](https://images.unsplash.com/photo-1556388158-158ea5ccacbd?w=1200).

## Build artifact

Push to main or manually run [Build unsigned SpotterLog](https://github.com/LuminiousSoftware/PlaneSpotterApp/actions/workflows/build-ipa.yml). Download SpotterLog-unsigned from the successful run and unzip the artifact to find SpotterLog-unsigned.ipa. It requires signing and provisioning before installation on a regular iPhone.

## Device smoke checks

1. Deny location access and check Málaga remains available. Enable Mock in airplane mode, highlight Rare, and inspect a ground aircraft and an approaching A350. The estimate should read 13.
2. With networking enabled, switch off Mock, request location, then check the selected provider and refresh time. Background and resume the app.
3. Pick a portrait HEIC photo, save privately, relaunch and verify orientation in My log. Publish it, like it and check persistence. Remove it from Community and delete it from My log.
4. Check VoiceOver, larger text, landscape layout, sheet expansion and scrolling tab behavior on a device before distribution.
