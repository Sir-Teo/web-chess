# Piece sets

The sets offered in Settings → Board → Pieces, twelve files each, named
`wK.svg` … `bP.svg`.

`standard/` is the set the board starts with, and loads with the app. It is the
one built into react-chessboard 5.12.4 (© 2022 Ryan Gregory, MIT; the notice is
in the top-level `LICENSE`), the board library this app used before its own
board. The files leave out attributes that repeat a default, and draw the same
pixels.

For the other sets each file is the upstream file unchanged, only renamed. Their
licence texts are served with the app from `public/pieces/<set>/`, and Settings
names the author and licence beside the set.

| Set | Author | Licence | Source |
|---|---|---|---|
| `chessnut/` | Alexis Luengas, © 2015 | Apache License 2.0 (`public/pieces/chessnut/LICENSE.txt`, `COPYRIGHT.txt`) | https://github.com/LexLuengas/chessnut-pieces at `2b8eaf14a31edad7e9deb53b1473e1d4857868a9`, the 12 files at the root |
| `firi/` | James Faure | Creative Commons Attribution 4.0 International (`public/pieces/firi/LICENSE.txt`) | https://github.com/jfaure/Firi-pieceset at `96601832ed6b8cde006ef15d60d3933bc5e0dc75`, `out/{w,b}{k,q,r,b,n,p}.svg` |

Only sets whose licence lets this MIT app ship and modify them are taken:
permissive licences and CC BY, not GPL, AGPL or non-commercial ones. Before
adding a set, read the licence in the upstream repository itself rather than a
list that quotes it, record it here and in the top-level `LICENSE`, and add
it to `src/engine/pieceSets.ts`, whose test checks that every set has its 12
files and its licence text.
