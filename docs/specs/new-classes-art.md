# Pictures of the Battlemage and the dagger rogue (#168)

The owner saw them on 2027-01-01: "they look very good". The models are `tools/blender/battlemage.py` and
`rogue.py`. The entries below go into `tools/art/manifest.json` together with the game's wiring: the atlas
tests ask for the pictures of every figure listed there. With five classes the graphics memory budget of the
atlas test does not hold; that is decided with the wiring.

```json
[
  {
    "id": "battlemage",
    "kind": "character",
    "milestone": "later",
    "script": "battlemage.py",
    "prompt": "tall gaunt man in a long midnight coat, open in front over a blackened breast plate: high flared collar, ash-grey hair swept back, pointed beard, one plated shoulder, a heavy book on the hip, a war staff with a moon-shaped blade round a violet crystal, a spell turning over the left hand; collar, cuffs, sash and the lining and hem of the coat in the player's colour",
    "scale": 0.55,
    "sharp": 2,
    "samples": 32,
    "directions": 8,
    "layers": [
      "w0",
      "w1",
      "w2",
      "a1",
      "a2"
    ],
    "animations": {
      "idle": 4,
      "run": 8,
      "swing": 8,
      "down": 4
    },
    "status": "pending"
  },
  {
    "id": "rogue",
    "kind": "character",
    "milestone": "later",
    "script": "rogue.py",
    "prompt": "slight quick woman in slate leather with bone-white wrappings, always half crouched: copper ponytail, a thick scarf with two long ends streaming behind, scaled guard on one shoulder, a dagger in each hand, the left one point down; scarf, hip wrap and arm bands in the player's colour",
    "scale": 0.55,
    "sharp": 2,
    "samples": 32,
    "directions": 8,
    "layers": [
      "w0",
      "w1",
      "w2",
      "a1",
      "a2"
    ],
    "animations": {
      "idle": 4,
      "run": 8,
      "swing": 8,
      "down": 4
    },
    "status": "pending"
  }
]
```
