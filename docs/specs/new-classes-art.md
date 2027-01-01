# Pictures of the Battlemage and the dagger rogue (#168)

The owner saw the figures on 2027-01-01: "they look very good". The models are `tools/blender/battlemage.py` and
`rogue.py`, the entries `battlemage` and `rogue` in `tools/art/manifest.json`: 8 directions, standing, running,
the blow and down, and five layers each (three weapons, two armours), like the other heroes. They are one
source for the browser game and the app.

- **Loaded only when somebody plays them**, and what that costs: `limits.md`, "Five classes".
- **Faces** for the corner of the screen and the phone: `tools/art/faces.py` cuts them out of the large pictures
  `site-battlemage` and `site-rogue` (`tools/blender/site.py`).
- **Team lead app:** `tools/art/lead_app.py` makes its small figures from the same pictures.
- **Paintings** for the app's start screen: `docs/art/keyart/README.md`.
