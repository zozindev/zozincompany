# Custom Office Assets

zozincompany can load user-provided image assets from the local app data `assets` directory.

When running with `npm run desktop`, the directory is:

```text
%APPDATA%\zozincompany\assets
```

Supported file names:

```text
office-bg.png
boss.png
pm.png
developer.png
reviewer.png
```

Recommended formats:

- `office-bg.png`: 1600x900 or larger background image.
- `boss.png`: transparent PNG, square or portrait.
- `pm.png`, `developer.png`, `reviewer.png`: transparent PNG character sprites.

If a character asset is missing, the app uses the built-in pixel-art SVG fallback in `public/default-assets`.

The bundled default assets are:

```text
public/default-assets/office-bg.svg
public/default-assets/boss.svg
public/default-assets/pm.svg
public/default-assets/developer.svg
public/default-assets/reviewer.svg
```

Do not put private screenshots, secrets, tokens, or client assets in a repository. User assets should stay local.
