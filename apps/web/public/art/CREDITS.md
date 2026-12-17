# Artwork sources

Every drawing here is a public-domain work from the open collection of the Art Institute of Chicago (CC0 images, served by the museum's image API). Nothing else may be added: a new file needs a source whose licence allows redistribution, recorded in this table.

The files are not the scans themselves. `apps/web/scripts/art/make-plates.py` turns each scan into a one-colour mask: the paper becomes transparent, the artist's marks become opacity, collection stamps, captions and paper stains are removed, and the edges are faded. The site then paints the mask in its own ink colour. Run the script to rebuild every file.

| Files | Work | Museum record |
| --- | --- | --- |
| `pier.webp`, `pier-2x.webp` | Edward William Cooke, *Dieppe, West Pier*, 6 May 1854, graphite | https://www.artic.edu/artworks/82766 |
| `harbour.webp`, `harbour-2x.webp` | Edward William Cooke, *Dieppe*, about 1850, graphite | https://www.artic.edu/artworks/82761 |
| `fleet.webp`, `fleet-2x.webp` | James McNeill Whistler, *The Turret Ship*, 1887, etching and drypoint | https://www.artic.edu/artworks/14350 |
| `waterfront.webp`, `waterfront-2x.webp` | Francis Seymour Haden, *Whistler's House, Old Chelsea*, 1863, etching with drypoint | https://www.artic.edu/artworks/28544 |
| `street.webp`, `street-2x.webp` | James McNeill Whistler, *Grande Rue, Dieppe* (one of two trial sketches on the sheet), probably 1891, transfer lithograph | https://www.artic.edu/artworks/139491 |
| `basin.webp`, `basin-2x.webp`, `basin-lights.webp`, `basin-lights-2x.webp` | Henri Charles Guérard, *The Basin at Dieppe*, 1883/89, etching and aquatint. The `basin-lights` files hold only the lamps and their reflections. | https://www.artic.edu/artworks/181346 |
| `port.webp`, `port-2x.webp` | Maxime Lalanne, *View of Bordeaux*, 1866, etching | https://www.artic.edu/artworks/77652 |
| `village.webp`, `village-2x.webp` | David Young Cameron, *Robin Hood's Bay*, 1907, etching and drypoint | https://www.artic.edu/artworks/72289 |
| `genoa.webp`, `genoa-2x.webp` | Elizabeth Murray, *Genoa from the Croce di Malta*, 1841, watercolour and gouache over graphite. The sky wash is removed. | https://www.artic.edu/artworks/115209 |

Drawn by this project, in code, and not from any source: the lamp light and its rays, the gulls, the stars and the underline in `apps/web/src/components/art/pier.tsx` and `apps/web/src/components/coast/welcome.tsx`.
