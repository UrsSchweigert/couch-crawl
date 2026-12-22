import { describe, expect, it } from "vitest";
import { chooseIdentity } from "../src/identity";

const locks = (held: string[]) => async (token: string) => !held.includes(token);
const noLocks = async () => undefined;

describe("rejoin identity", () => {
  it("takes over after a reload or a reopened link", async () => {
    expect(await chooseIdentity("a", "a", locks([]))).toEqual({ token: "a", takeover: true });
    expect(await chooseIdentity(undefined, "a", locks([]))).toEqual({
      token: "a",
      takeover: true,
    });
  });

  it("joins as a new player beside an open tab, also when that tab was duplicated", async () => {
    const fresh = { token: undefined, takeover: false };
    expect(await chooseIdentity(undefined, "a", locks(["a"]))).toEqual(fresh);
    expect(await chooseIdentity("a", "a", locks(["a"]))).toEqual(fresh);
    expect(await chooseIdentity(undefined, undefined, locks([]))).toEqual(fresh);
  });

  it("trusts only the tab's own storage for a takeover without locks", async () => {
    expect(await chooseIdentity("a", "b", noLocks)).toEqual({ token: "a", takeover: true });
    expect(await chooseIdentity(undefined, "b", noLocks)).toEqual({
      token: "b",
      takeover: false,
    });
  });
});
