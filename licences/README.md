# Licence texts that travel with the app

Notices and licence texts that every copy of Earshot must carry. `node tools/build-licences.mjs` copies them into
`js/ui/licence-texts.js`, which About → Credits shows (offline, in the single file and in sandboxed previews).

- `APACHE-2.0.txt`: the Apache License 2.0, for the measured room responses (Aachen Impulse Response database as
  packaged in OpenSLR 28; see LICENSES-ASSETS.md, Measured rooms) and the Kokoro-82M voices.
- `SCOWL.txt`, `WORDNET-1.6.txt`: the notices for the word lists in `data/phon.js` (see LICENSES-ASSETS.md, Notices).
