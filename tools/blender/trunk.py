"""Weights for clothes on a narrow body, shared by battlemage.py and rogue.py. Beside sculpt.py and
not in it, so that the first three heroes need not be rendered again."""


def trunk(b, sleeves=False):
    """Weights of what lies on a narrow body: `auto` would let the raised arm take the ribs along."""
    def weights(v):
        w = auto(v, b)
        p = [np.abs(v[:, 0]), v[:, 1], v[:, 2]]
        # what is nearer to the body than to the arm stays with the body
        share = step(-0.035, 0.030, arms(p, b) - torso(p, b)) if sleeves else 1 - 0.35 * step(1.30, 1.40, p[2]) * step(0.10, 0.17, p[0])
        z = v[:, 2]
        a, c, n = step(0.96, 1.07, z), step(1.08, 1.21, z), step(1.40, 1.475, z)
        off = np.zeros(len(v), F)
        for s in "lr":
            for name in ("upper.", "lower.", "hand."):
                off += w[:, INDEX[name + s]] * share
                w[:, INDEX[name + s]] *= 1 - share
        for name, part in (("hips", 1 - a), ("spine", a * (1 - c)), ("chest", c * (1 - n)), ("neck", n)):
            w[:, INDEX[name]] += off * part
        return w
    return weights
