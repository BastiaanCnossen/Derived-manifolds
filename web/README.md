# Derived manifolds on Animarium

The seminar master, program and bibliography remain in the project root.
The web edition uses a separate master in the ignored `web/build` directory.
It keeps the mathematical chapters, conventions and reading guide, replaces
the seminar front matter with `web/title.tex` and omits the talk notices.

Use Node.js 24, LaTeX with latexmk and Biber, dvisvgm, and Poppler's pdfinfo.
The site checkout must be at `../../Animarium` relative to the project root.
From that root run the following in PowerShell.

```powershell
node web/prepare.mjs
Push-Location web/build
latexmk -pdf -interaction=nonstopmode -halt-on-error derived-manifolds.tex
latex -interaction=nonstopmode -halt-on-error figures.tex
dvisvgm --no-fonts --exact --page=1-88 --output=figure-%p.svg figures.dvi
Pop-Location
node web/build.mjs
```

The converter uses this manuscript's environments, cross-references and
chapter numbering. The counts for entries and diagrams guard against dropped
material. Review the counts and the image descriptions when changing these.
The PDF links use physical page numbers from the compiled destinations.

For newly added entries, first run `node web/build.mjs --inventory`, then
`node publication/entry-tags.mjs --allocate derived-manifolds` from Animarium.
Review the changes to the tag registry and rerun `node web/build.mjs` from
the manuscript root. Keep existing tags and addresses stable.

## Local installation and checks

```powershell
Push-Location ../../Animarium
node publication/publish-notes.mjs publication/works/derived-manifolds.json --check
node publication/publish-notes.mjs publication/works/derived-manifolds.json
node publication/entry-tags.mjs --check
node publication/test-bimodules.mjs
Pop-Location
node web/check.mjs
```

The second publisher command installs the candidate in the local checkout.
It also updates the route ledger and PDF shortcut. The browser check uses a
temporary profile with its own consent state and saves two screenshots under
`web/build`. For an interactive preview, run `node publication/serve-local.mjs`
from Animarium and open <http://127.0.0.1:8765/derived-manifolds/>.
