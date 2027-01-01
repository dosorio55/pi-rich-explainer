# Working on Rich Explainer

## Product boundaries

- Rich Explainer is a standalone Pi extension for static figures inline in a conversation. Use a figure when it clarifies the answer. Keep prose, code, and tables in native Markdown; they must not launch Chrome.
- The model supplies compact tags, not drawings. Validate against the allowlist in [`visual-source.mjs`](visual-source.mjs) before drawing. Do not accept arbitrary HTML, SVG, CSS, Mermaid, scripts, external resources, animation, or replay. If a figure fails, keep the surrounding answer readable and do not echo raw markup or internal errors.
- Reuse the Visual Explainer kit for native flows and charts; draw sequence and class SVG locally in [`draw-uml.mjs`](draw-uml.mjs). Both paths share the offline HTML/SVG-to-PNG capture in [`render-demo.mjs`](render-demo.mjs). Don't patch the kit or require the separate Visual Explainer Pi plugin, Orbit Rich Content, or Herdr configuration changes.
- [`visual-guidance.txt`](visual-guidance.txt) is the model-facing tag guide. Keep it short, with one small input example per diagram family and no galleries. Inject it only when inline terminal images are available. [`index.ts`](index.ts) hooks Pi's internal Markdown renderer; avoid loading another extension that patches the same hook during testing.

## Validation

- Run targeted tests for parser, drawing, and capture changes. See the [README](README.md) for setup and `npm test` for the whole suite.
- For a local Herdr check, load the checkout with `pi --no-extensions -e "$PWD"` from this repository root so the installed version doesn't interfere. Ask a natural question without telling the model to draw, then verify whether the result renders inline. For layout changes, check both normal and narrow panes.

See [project status](docs/project-status.md) for release history, known issues, and links to future ideas. Proposed features are not implementation requirements.
