# Hisab Kitab — Android APK & Cross-Platform Install Guide

Because **Hisab Kitab** is built as a responsive **Progressive Web App (PWA)** with `base: './'`, it runs natively on:
- **Android**: Install directly from Chrome ("Add to Home screen" / "Install app") OR wrap the live GitHub Pages URL into a Play-Store-ready **APK** using **Bubblewrap (TWA)** or **Capacitor**.
- **iOS (iPhone / iPad)**: Open in Safari → Share → **Add to Home Screen**.
- **Windows & MacBook**: Open in Chrome / Edge → Click the **Install** icon in the address bar (or "Install Desktop / App" in the sidebar) to launch as a standalone desktop window.

## Generate Android `.apk` from Live GitHub Pages URL (TWA / Bubblewrap)
Once GitHub Pages is live at `https://founder-svg.github.io/hisab-kitab/` (or your custom domain):

```bash
npm install -g @bubblewrap/cli
bubblewrap init --manifest https://founder-svg.github.io/hisab-kitab/manifest.json
bubblewrap build
```
This outputs `app-release-signed.apk` which you can upload to `APK/hisab-kitab.apk` in `founder-svg/hisab-kitab`.
