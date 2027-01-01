# Vector Rocks

Vintage 1979-style vector asteroid shooter for iPhone and web. Pure black-and-white line art, inertia, wrap-around space, saucers, hyperspace — a focused homage (not affiliated with Atari).

## Web

```bash
npm install
npm run dev          # local Vite server
npm run build        # typecheck + production build → dist/
npm run preview      # serve dist/
```

`vite` uses `base: './'` so `dist/` works from a GitHub Pages subpath such as `/Vector-Rocks/`.

Production builds emit content-hashed JS (`assets/index-<hash>.js`) plus a small `version.json`. On https (GitHub Pages / Add to Home Screen), the app fetches `version.json` with a cache-busting query on launch and resume; if it differs from the running build, it reloads once with a cache-busted document URL so a stale cached `index.html` cannot stick. The check is skipped on `file://` (iOS WKWebView). Offline fetch failures are ignored.

When publishing `WebBundle/` (or `dist/`) to `gh-pages`, replace the published tree (or at least overwrite `index.html`, `version.json`, and `assets/`). Old hashed files may linger harmlessly if you only copy over; clearing `assets/` on each publish keeps the branch tidy but is not required for correctness. Do not rely on an unhashed `assets/index.js` anymore.

Add to Home Screen on iPhone for a full-screen standalone web app (manifest + apple-touch-icon included).

## iOS (Simulator)

```bash
npm run build:ios-web   # builds web assets into ios/VectorRocks/WebBundle/
open ios/VectorRocks.xcodeproj
```

In Xcode, pick an iPhone Simulator and Run. Bundle id: `com.winnetcom.VectorRocks`. No signing required for Simulator (`CODE_SIGNING_ALLOWED = NO`).

The SwiftUI shell loads `WebBundle/index.html` offline in a full-screen `WKWebView` (status bar and home indicator hidden; portrait + landscape).

## Controls

**Touch (iPhone)**  
- Left side: floating virtual joystick — drag to rotate toward that heading; push past ~60% radius to thrust  
- Right side: large **FIRE** (hold for auto-fire), smaller **HYP** hyperspace above it  
- Top-right tap: pause · Top-left: mute  

**Keyboard (desktop)**  
- ←/→ or A/D — rotate  
- ↑ or W — thrust  
- Space — fire  
- Shift or H — hyperspace  
- P — pause · M — mute  
