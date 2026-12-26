# Downed, revive, run end (M1-12)

- **Downed** at 0 health: no moving, no actions, no healing, on relaxed difficulty too (`enemies.md`).
- **Revive** by standing within 48 units with sight of them; no key. 6 s with one helper, faster with two or three; progress drains slowly when everyone steps away. The hero returns with 30 health and 2 s of invulnerability.
- **Spare Wick** (`merchant.md`): the first who has been down for 4 s gets up alone, once on that floor. While it is there the run does not end.
- **Run end** when every hero is down. The server's phase becomes `over`; the lead starts a new run on the admin page, or restarts from the last boss beaten (`run.md`). In local mode a new run starts after 5 s. If the last ones standing are connected but do nothing, a bot takes over after a warning (`../03-system-design.md`, "When the last one standing does nothing").
- Around them lies a ring of gold light; it fills with green while somebody helps (`quests.md`, "Rings and the column of light").
- The revive progress travels in the aim angle of a downed hero in the snapshot.
