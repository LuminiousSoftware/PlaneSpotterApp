"""Check an unsigned device IPA against the matching Vite build."""
from pathlib import Path
import plistlib
import struct
import sys
import zipfile

root = "Payload/AirDex.app/"
with zipfile.ZipFile(sys.argv[1]) as archive:
    assert archive.testzip() is None
    info = plistlib.loads(archive.read(root + "Info.plist"))
    assert info["CFBundleIdentifier"] == "com.luminioussoftware.airdex"
    assert not any("_CodeSignature/" in f or f.endswith("embedded.mobileprovision")
                   for f in archive.namelist())
    binary = archive.getinfo(root + info["CFBundleExecutable"])
    assert (binary.external_attr >> 16) & 0o111 == 0o111
    data = archive.read(binary)
    magic, cpu, _, kind, count = struct.unpack_from("<5I", data)
    assert (magic, cpu, kind) == (0xfeedfacf, 0x100000c, 2)
    offset = 32
    device = False
    for _ in range(count):
        command, size = struct.unpack_from("<II", data, offset)
        assert command != 0x1d, "Unexpected signature"
        if command == 0x32:
            platform, minimum = struct.unpack_from("<II", data, offset + 8)
            device = platform == 2 and minimum == (17 << 16)
        offset += size
    assert device, "Expected iOS 17 device target"
    dist = Path(__file__).resolve().parents[1] / "dist"
    assert (dist / "index.html").exists()
    for path in dist.rglob("*"):
        if path.is_file():
            assert archive.read(root + "www/" + path.relative_to(dist).as_posix()) == path.read_bytes()
    print("Verified unsigned iOS 17 arm64 AirDex and all bundled web assets")
