# Rich Explainer

Inline diagrams for Pi. Turn compact Visual Explainer markup into images inside the terminal conversation while keeping prose, code, and tables as native Markdown. No Mermaid or separate viewer.

## Try it locally

Requires Pi, Node.js (tested with Node 24), Google Chrome or Chromium, and an image-capable terminal such as Herdr. The default browser path is `/usr/bin/google-chrome`; set `RICH_EXPLAINER_CHROME` to your browser executable if it lives elsewhere. No separate Visual Explainer or Orbit Rich Content extension is required. Leave other transcript renderers disabled for the first test.

From the repository root:

```sh
npm ci --legacy-peer-deps
pi -e "$PWD"
```

Run `bash demo.sh` for an offline example with a diagram between two paragraphs and a native Markdown table. It does not call a model. Run `npm test` to check the parser and the Chrome renderer.

## Install from GitHub

Once the release tag exists, use a pinned Git source. For example, for `v0.1.0`:

```sh
pi -e git:github.com/dosorio55/pi-rich-explainer@v0.1.0       # one session
pi install git:github.com/dosorio55/pi-rich-explainer@v0.1.0  # persistent
```

The first release (`0.1.0`) accepts basic static `<ve-flow>` diagrams. The current checkout adds the kit’s static flow options (three columns, regions, subtitles, database nodes and styles) plus `<ve-bars>`, `<ve-waffle>` and `<ve-stack>`. Nothing is rendered from arbitrary HTML, SVG or Mermaid. See [the handoff](docs/HANDOFF.md) for release status and remaining checks.

## Credits and third-party licenses

Rich Explainer uses the rendering kit from [Visual Explainer](https://github.com/nicobailon/visual-explainer) by Nico Bailon as a pinned npm dependency. Visual Explainer is copyright © 2025 Nico Bailon and distributed under the [MIT License](https://github.com/nicobailon/visual-explainer/blob/916b21212eac7ed002d00ef5dd12695099775521/LICENSE). The dependency ships its own license and is not vendored in this repository.
