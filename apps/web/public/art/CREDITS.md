# Artwork sources

Every drawing here is a public-domain work from the open collection of the Art Institute of Chicago (CC0 images, served by the museum's image API). Nothing else may be added: a new file needs a source whose licence allows redistribution, recorded in this table.

The files are not the scans themselves. `apps/web/scripts/art/make-plates.py` turns each scan into a one-colour mask: the paper becomes transparent, the artist's marks become opacity, collection stamps, captions and paper stains are removed, and the edges are faded. The site then paints the mask in its own ink colour. Run the script to rebuild every file.

| Files | Work | Museum record |
| --- | --- | --- |
| `pier.webp`, `pier-2x.webp` | Edward William Cooke, *Dieppe, West Pier*, 6 May 1854, graphite | https://www.artic.edu/artworks/82766 |
| `spot-quay.webp`, `spot-quay-2x.webp` | Detail of Edward William Cooke, *Dieppe*, about 1850, graphite | https://www.artic.edu/artworks/82761 |
| `spot-frigate`, `spot-yachts`, `spot-sails`, `spot-cloud` (each `.webp` and `-2x.webp`) | Details of James McNeill Whistler, *The Turret Ship*, 1887, etching and drypoint | https://www.artic.edu/artworks/14350 |
| `spot-talkers.webp`, `spot-talkers-2x.webp` | Detail of Francis Seymour Haden, *Whistler's House, Old Chelsea*, 1863, etching with drypoint | https://www.artic.edu/artworks/28544 |
| `basin.webp`, `basin-2x.webp`, `basin-lights.webp`, `basin-lights-2x.webp` | Henri Charles Guérard, *The Basin at Dieppe*, 1883/89, etching and aquatint. The `basin-lights` files hold only the lamps and their reflections; the pencilled signature under the plate is removed. | https://www.artic.edu/artworks/181346 |
| `auth-ship.webp` | The three-masted ship from Henri Charles Guérard, *The Basin at Dieppe*, 1883/89, etching and aquatint: the sky's tone taken out, the hull cut from the quay behind it. Printed in dots on the sign-in and sign-up screens. | https://www.artic.edu/artworks/181346 |
| `spot-lugger`, `spot-rowers` (each `.webp` and `-2x.webp`) | Details of Maxime Lalanne, *View of Bordeaux*, 1866, etching | https://www.artic.edu/artworks/77652 |
| `spot-lantern`, `spot-villa` (each `.webp` and `-2x.webp`) | Details of Elizabeth Murray, *Genoa from the Croce di Malta*, 1841, watercolour and gouache over graphite. The sky wash is removed. | https://www.artic.edu/artworks/115209 |
| `sea-water.webp` | A passage of open water from David Young Cameron, *Robin Hood's Bay*, 1907, etching and drypoint. It is the ink of buttons and links. | https://www.artic.edu/artworks/72289 |

The `spot-` files are small details cut from a drawing, with their edges faded and, where a neighbouring mark ran into the crop, that mark wiped.

Drawn by this project, in code, and not from any source: the lamp light and its rays, the gulls, the stars and the underline in `apps/web/src/components/art/pier.tsx` and `apps/web/src/components/coast/welcome.tsx`; the thought cloud, the wooden bridge (`bridge-lines.ts`) and the wave line under the ship in `apps/web/src/components/coast/`; the Seamark mark in `apps/web/src/components/brand/wordmark.tsx`; and the wash of watercolour for the water under the bridge, `paint-c.webp`, which `apps/web/scripts/art/make-plates.py` paints from random numbers, with no picture as its source.

## Typefaces

Loaded through `next/font/google`; no font file is stored in this repository.

| Face | Use | Licence |
| --- | --- | --- |
| IM Fell DW Pica (Igino Marini) | Headings, the wordmark and the notes set in italic | SIL Open Font License 1.1 |
| Geist (Vercel) | Body and interface text | SIL Open Font License 1.1 |
