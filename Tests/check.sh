#!/bin/bash
set -euo pipefail
if [[ "$(uname)" == Darwin ]]; then export MACOSX_DEPLOYMENT_TARGET=14.0; fi
cd "$(dirname "$0")/.."
temp=$(mktemp -d)
trap 'rm -f "$temp/check"; rmdir "$temp"' EXIT
swiftc -parse SpotterLog/*/*.swift
swiftc -swift-version 6 -strict-concurrency=complete SpotterLog/Models/*.swift \
  SpotterLog/Services/{ADSBService,WorldTraffic,FlightInfo,AircraftPhoto,StorageService,LocalStorageService,SupabaseService}.swift \
  SpotterLog/ViewModels/{FeedViewModel,RadarViewModel}.swift Tests/{CoreChecks,RadarChecks}.swift -o "$temp/check"
"$temp/check"
