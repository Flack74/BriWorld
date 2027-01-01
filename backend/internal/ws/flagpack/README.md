# Offline flag assets

Source: [hampusborgos/country-flags](https://github.com/hampusborgos/country-flags), revision `c09927e63705529bbf59ca6684cd9b23225dddad`. The upstream README identifies the national flag artwork as public domain and notes that other jurisdiction-specific usage restrictions may apply.

The 197 countries in `static/world.json` were rasterized from the source SVGs to PNG using Inkscape, stripped of metadata, and packed as code-to-base64 JSON. These are embedded into the Go server, never sent as a country-indexed collection to game clients. The live route serves only the current round image using an opaque room/round path.
