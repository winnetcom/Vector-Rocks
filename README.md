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
