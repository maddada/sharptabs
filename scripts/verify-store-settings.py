#!/usr/bin/env python3
"""Verify the public build settings in a ZIP or CRX before publishing."""

import hashlib
import json
import re
import sys
from zipfile import BadZipFile, ZipFile


# SHA-256 fingerprints extracted from the public Sharp Tabs 3.3.1 store CRX
# for item ooagakphldicpdeamgchdkpfbehcdjjk. Keep the raw settings out of Git.
BASELINE = {
    "VITE_APP_FIREBASE_API_KEY": "85bc7e57ced60c6006994d321174ebb89dbe7ab3270cf67c7919810ba4a141a6",
    "VITE_APP_FIREBASE_APP_ID": "e92c3100759173a379329ca292628914e4150b0f2f0c4795ea1f912f70aab583",
    "VITE_APP_FIREBASE_AUTH_DOMAIN": "b964236128dde1d2be846f30876e6a7a68be33c0fb44d92556f34ab78dd239b1",
    "VITE_APP_FIREBASE_MESSAGING_SENDER_ID": "4413ed90f34cc7bb6e4a87a51d8a76b351c2707fa5daf0824864887a6f40de91",
    "VITE_APP_FIREBASE_PROJECT_ID": "f141f7f6e55eb2b8ba2b116dd137ebc1cd43070a3192a009f92d1958fd892715",
    "VITE_APP_FIREBASE_STORAGE_BUCKET": "2020b970e9e470e59a8e632bb717adbc454fbcf1dd60ace6d4bb50dbad5f03f5",
    "VITE_CONVEX_URL": "9918eb67cfac0320e94f29f92cbed002094c856dde7786147c33b4cb056dfa7a",
    "VITE_EXTENSION_KEY": "aaf1d3f3a1db4eac0e27fa2a1025fbe9807dda8870277183caf8f8addc1651dc",
    "VITE_OAUTH_CLIENT_ID": "d99e0caefebfffbe76aedb413da2e5d54b3b8104c62adae6980100f4de627bd9",
    "VITE_PEXELS_API_KEY": "c4d68f64450e1c9f5044fd10601882d99b1c6a090d98fd0b8c324e40635fece3",
    "VITE_PUBLIC_CONVEX_URL": "c83c49426c0bd686bd420bf9fb22cdd9ab51d04960f5be3f66248886c30e991d",
}
BUNDLE_SETTINGS = {
    "assets/firebase.js": (
        "VITE_APP_FIREBASE_API_KEY",
        "VITE_APP_FIREBASE_APP_ID",
        "VITE_APP_FIREBASE_AUTH_DOMAIN",
        "VITE_APP_FIREBASE_MESSAGING_SENDER_ID",
        "VITE_APP_FIREBASE_PROJECT_ID",
        "VITE_APP_FIREBASE_STORAGE_BUCKET",
    ),
    "assets/settings.js": ("VITE_PEXELS_API_KEY",),
    "assets/SettingsProvider.js": ("VITE_CONVEX_URL",),
    "assets/globals.js": ("VITE_PUBLIC_CONVEX_URL",),
}
# Every setting in the baseline is an ASCII token Vite emits as a quoted literal.
TOKEN = re.compile(rb"(?<=[\"'])[A-Za-z0-9:/._+=-]+(?=[\"'])")


def fingerprint(value):
    return hashlib.sha256(value).hexdigest()


def manifest_fingerprint(value):
    return fingerprint(value.encode()) if isinstance(value, str) else None


def mismatches(package):
    with ZipFile(package) as archive:
        manifest = json.loads(archive.read("manifest.json"))
        oauth = manifest.get("oauth2")
        manifest_settings = {
            "VITE_EXTENSION_KEY": manifest.get("key"),
            "VITE_OAUTH_CLIENT_ID": oauth.get("client_id") if isinstance(oauth, dict) else None,
        }
        for name, value in manifest_settings.items():
            if manifest_fingerprint(value) != BASELINE[name]:
                yield name

        for bundle, names in BUNDLE_SETTINGS.items():
            try:
                fingerprints = {fingerprint(token) for token in TOKEN.findall(archive.read(bundle))}
            except KeyError:
                fingerprints = set()
            for name in names:
                if BASELINE[name] not in fingerprints:
                    yield name


def main(package):
    try:
        differences = list(mismatches(package))
    except (BadZipFile, KeyError, OSError, UnicodeError, ValueError, AttributeError):
        print("::error::Could not read the packaged extension settings", file=sys.stderr)
        return 1

    for name in differences:
        print(f"::error::Packaged setting differs from Chrome Web Store 3.3.1: {name}", file=sys.stderr)
    if differences:
        return 1

    print("All 11 packaged settings match Chrome Web Store 3.3.1.")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: verify-store-settings.py <extension.crx-or-zip>")
    sys.exit(main(sys.argv[1]))
