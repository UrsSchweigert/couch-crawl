"""The crypt: tiles, walls, doors, props, breakables and finds, built with stonework.py. The
picture of each comes with its normal map."""


def render_entry(entry, out, only):
    jobs = [(f"floor{u}{v}", lambda u=u, v=v: floor_tile(u, v)) for u in range(PATCH) for v in range(PATCH)]
    jobs += [(f"wall{a}{p}{look}", lambda a=a, p=p, k=k: wall_run(a, p, k))
             for a in "xy" for p in range(PHASES) for k, look in enumerate("ab")]
    jobs += [(f"wall{m}", lambda m=m: wall_joint(m)) for m in range(1, 16) if m not in (3, 12)]
    # The door is on the side of growing s (0) or shrinking s (1).
    jobs += [(f"jamb{a}{k}", lambda a=a, side=side: jamb(a, side)) for a in "xy" for k, side in enumerate((1, -1))]
    jobs += [("pillar", pillar)]
    jobs += [(f"door{a}", lambda a=a: door(a)) for a in range(0, 91, 15)]
    jobs += [(f"{b.__name__}{a}", lambda a=a, b=b: b(a)) for b in (torch, banner, chains) for a in "xy"]
    jobs += [("brazier", fire_bowl), ("cobweb", cobweb), ("urn1", broken_urn), ("stump", stump),
             ("candles", candles), ("bones0", bones), ("bones1", ribs), ("grate", grate),
             ("rubble0", lambda: rubble(1, 26, 0.26)), ("rubble1", lambda: rubble(2, 15, 0.30)),
             ("rubble2", lambda: rubble(3, 9, 0.34)),
             ("moss0", lambda: moss_patch(1)), ("moss1", lambda: moss_patch(5)),
             ("dirt0", lambda: stain((0.115, 0.08, 0.05), 0.72, 0.8, 1)),
             ("dirt1", lambda: stain((0.10, 0.075, 0.055), 0.66, 0.8, 8)),
             ("damp0", lambda: stain((0.035, 0.04, 0.045), 0.55, 0.75, 3)),
             ("damp1", lambda: stain((0.035, 0.04, 0.045), 0.42, 0.75, 9))]
    # What the simulation places; the client draws these by name.
    jobs += [("barrel", barrel), ("barrelBroken", lambda: splinters("barrel")),
             ("crate", crate), ("crateBroken", lambda: splinters("crate")),
             ("dropPotion", drop_potion), ("dropGold", drop_gold), ("dropItem", drop_item),
             ("trapSpikesArmed", lambda: spike_trap(False)), ("trapSpikesUp", lambda: spike_trap(True))]
    for name, build in jobs:
        if only and not only.fullmatch(name):
            continue
        clear()
        build()
        colour_shot(os.path.join(out, name + ".png"))
        normal_shot(os.path.join(out, name + "_n.png"))
