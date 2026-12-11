# Piece sets

The board's own pieces are react-chessboard's built-in set (MIT, see
`node_modules/react-chessboard/LICENSE`). The sets here are offered in
Settings → Board → Pieces. Each file is the upstream file unchanged, renamed
to the `wK.svg` … `bP.svg` scheme the board uses. Their licence texts are
served with the app from `public/pieces/<set>/`, and Settings names the author
and licence beside the set.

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
