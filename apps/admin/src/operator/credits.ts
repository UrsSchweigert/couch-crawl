/** Credits given and taken back by hand. */
import { PRODUCTS, type Product } from "@couch-crawl/protocol";
import { byId, confirmer, element } from "../account/ui";
import { PRODUCT_NAMES } from "../account/words";
import type { OperatorApi } from "./api";
import type { Panel } from "./panel";

export function creditPanel(api: OperatorApi, panel: Panel) {
  const form = byId<HTMLFormElement>("credit-form");
  const result = byId("credit-result");
  const email = byId<HTMLInputElement>("credit-email");
  const count = byId<HTMLInputElement>("credit-count");
  const product = byId<HTMLSelectElement>("credit-product");
  const takeBack = byId<HTMLButtonElement>("take-back");
  const confirm = confirmer(() => render());

  function render(): void {
    const what = `take:${email.value.trim()}:${product.value}:${count.value}`;
    confirm.twice(takeBack, what, "Take back", () => give(-1, takeBack));
  }

  function give(sign: 1 | -1, button: HTMLButtonElement): void {
    result.textContent = "";
    if (!form.reportValidity()) return;
    const address = email.value.trim();
    const change = sign * Number(count.value);
    const chosen = product.value as Product;
    void panel.act(button, async () => {
      const still = panel.still();
      const { credits } = await api.grant(address, chosen, change);
      if (!still()) return;
      result.textContent = `${address} now has ${credits[chosen]} × ${PRODUCT_NAMES[chosen]}.`;
    });
  }

  function reset(): void {
    result.textContent = "";
    confirm.reset();
    render();
  }

  form.onsubmit = (event) => {
    event.preventDefault();
    give(1, byId<HTMLButtonElement>("grant"));
  };
  for (const id of PRODUCTS) {
    const option = element("option", PRODUCT_NAMES[id]);
    option.value = id;
    product.append(option);
  }
  for (const field of [email, count, product]) field.oninput = reset;
  render();

  return {
    /** For the team lead of a booking. */
    open(address: string): void {
      email.value = address;
      reset();
      form.scrollIntoView({ block: "center" });
      count.focus({ preventScroll: true });
    },
    forget(): void {
      email.value = "";
      reset();
    },
  };
}
