import { expect, it } from "vitest";
import { ApiError, failure, reasonOf, step } from "../src/account/api";
import { problemText } from "../src/account/words";

const caught = (work: Promise<unknown>): Promise<unknown> => work.catch((error: unknown) => error);

it("says which part of a page could not be loaded, and why", async () => {
  const error = await caught(step("the invoices", Promise.reject(new ApiError("busy"))));
  expect(reasonOf(error)).toBe("busy");
  expect(failure(error, problemText)).toBe(`Could not load the invoices. ${problemText("busy")}`);
  await expect(step("the invoices", Promise.resolve(3))).resolves.toBe(3);
});

it("does not blame the server for a fault of the page, and gives words to send on", async () => {
  const error = await caught(step("the bookings", Promise.reject(new TypeError("x is not y"))));
  expect(reasonOf(error)).toBeUndefined();
  expect(failure(error, problemText)).toMatch(/the bookings.*Reload.*TypeError: x is not y/);
});
