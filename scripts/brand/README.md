# Bao logo, app icon and splash

The art is generated from code, so it can be changed and rebuilt:

- `make-brand.py` writes the SVG sources to `apps/mobile/assets/brand/`: the app icon, the Android
  adaptive icon layers (background, foreground and monochrome for themed icons), and the light
  and dark splash images. It also writes `preview.html`, which shows one image per `#id`.
- The PNGs the app uses (in `apps/mobile/assets/`) are those SVGs rendered at 1024×1024 in a
  browser (the wordmark uses the Fraunces font from Google Fonts), then:
  - `icon.png`: opaque (iOS rejects transparency); iOS rounds the corners itself;
  - `android-icon-*.png`: the foreground and monochrome marks sit inside the adaptive-icon safe circle;
  - `splash-icon.png` / `splash-icon-dark.png`: transparent, on `#F6EFE3` / `#17110C` (see `app.json`);
  - `favicon.png`: the icon with rounded corners at 48×48.

To rebuild:

```sh
python3 scripts/brand/make-brand.py
(cd apps/mobile/assets/brand && python3 -m http.server 8790)
# Render http://127.0.0.1:8790/preview.html#<id> at 1024×1024 with a transparent background
# (e.g. Playwright: page.screenshot({ omitBackground: true })) for each id:
#   icon, adaptive-background, adaptive-foreground, adaptive-monochrome, splash, splash-dark
```

The splash only shows in real builds (EAS preview/production). Expo Go shows the app icon instead.
