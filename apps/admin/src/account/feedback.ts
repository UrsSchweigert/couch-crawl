/**
 * The screen on which a team lead tells us how it was. What follows a testimonial is said only once
 * one was sent, so that nobody writes one for it: its words are here and not in the page.
 */
import { MAX_FEEDBACK, MAX_SHOWN_AS, MAX_TESTIMONIAL } from "@couch-crawl/protocol";
import { line } from "../look";
import { goTo } from "../route";
import type { Account, AccountApi } from "./api";
import { byId, element } from "./ui";
import { dayName, germanDay } from "./words";

type Said = NonNullable<Account["feedback"]>;

/** Above the form, for whoever has written before. */
export const beforeText = ({ sent }: Said): string =>
  sent
    ? `You wrote to us on ${dayName(germanDay(Date.parse(sent)))}, thank you. You can write again.`
    : "";

export const giftText = ({ percent, months }: NonNullable<Said["gift"]>): string =>
  `Thank you for your testimonial. We would like to thank you with a discount: ${percent}% off every ` +
  `paid session, host included, for ${months} months from today. Which email address should get it?`;

export const givenText = (address: string, until: string, own: boolean, mailed: boolean): string =>
  `${address} gets the discount on paid sessions requested until ${dayName(until)}. It counts by ` +
  "itself after a sign-in with that address. " +
  (mailed
    ? `We mailed you a confirmation${own ? "" : ", which you can forward: we do not write to that address"}.`
    : `We could not mail you the confirmation${own ? "" : ", and we do not write to that address"}. ` +
      "Please note this down; the discount counts all the same.");

/** On the first screen; undefined where there is nothing to write about. */
export function feedbackLine({ feedback }: Account): HTMLButtonElement | undefined {
  if (!feedback) return undefined;
  const { gift } = feedback;
  const [words, sub] = gift
    ? ["Our thank-you", `${gift.percent}% off, for an email address of your choice`]
    : ["How was it?", "Tell us what your team liked and what it missed"];
  return line("heart", words!, sub!, () => goTo("feedback"), "further");
}

export function feedbackScreen(options: {
  api: AccountApi;
  act(button: HTMLButtonElement | null, work: () => Promise<void>): Promise<void>;
  /** Asks for the account again and draws the page. */
  load(): Promise<void>;
}) {
  const { api, act, load } = options;
  const form = byId<HTMLFormElement>("feedback-form");
  const send = byId<HTMLButtonElement>("feedback-send");
  const before = byId("feedback-before");
  const after = byId("feedback-after");
  const publish = byId<HTMLInputElement>("feedback-publish");
  const field = (name: string) => byId<HTMLInputElement | HTMLTextAreaElement>(`feedback-${name}`);
  const words = field("words");
  const testimonial = field("testimonial");
  const [name, role, company] = [field("name"), field("role"), field("company")];
  const texts = [words, testimonial, name, role, company];
  words.maxLength = MAX_FEEDBACK;
  testimonial.maxLength = MAX_TESTIMONIAL;
  for (const shown of [name, role, company]) shown.maxLength = MAX_SHOWN_AS;
  /** What was just done, until the lead goes on. */
  let done = "";
  /** What is drawn below the form's place, so that a refresh leaves what is typed there alone. */
  let drawn = "";

  function home(label: string): HTMLButtonElement {
    const button = element("button", label);
    button.type = "button";
    button.onclick = () => goTo("");
    return button;
  }

  function giftForm(account: Account, gift: NonNullable<Said["gift"]>): HTMLElement[] {
    const choose = element("form");
    choose.id = "gift-form";
    const label = element("label", "Email address for the discount");
    label.htmlFor = "gift-email";
    const email = element("input");
    Object.assign(email, { id: "gift-email", type: "email", required: true, value: account.email });
    const button = element("button", "Give it to this address");
    button.type = "submit";
    choose.append(label, email, button, home("Not now"));
    choose.onsubmit = (event) => {
      event.preventDefault();
      void act(button, async () => {
        const address = email.value.trim();
        const { until, mailed } = await api.gift(address);
        const own = address.toLowerCase() === account.email;
        done = givenText(address, until, own, mailed);
        await load();
      });
    };
    return [
      element("p", giftText(gift)),
      element(
        "p",
        "It can be yours or somebody else's. You choose once. It does not add up with other " +
          "discounts: the largest one of an address counts. We do not write to the address: we mail you " +
          "a confirmation that you can forward. We keep the address with the discount until 30 days " +
          "after its end. If you would rather decide later, you find this on your first screen.",
        "about",
      ),
      choose,
    ];
  }

  function again(): HTMLButtonElement {
    const button = element("button", "Write something else");
    button.type = "button";
    button.onclick = () => {
      done = "";
      void act(null, load);
    };
    return button;
  }

  form.onsubmit = (event) => {
    event.preventDefault();
    void act(send, async () => {
      const own = testimonial.value.trim() !== "";
      await api.sendFeedback({
        ...{ feedback: words.value, testimonial: testimonial.value, publish: publish.checked },
        ...{ name: name.value, role: role.value, company: company.value },
      });
      done = own ? "Thank you. We have your testimonial." : "Thank you for telling us.";
      clear();
      await load();
      window.scrollTo(0, 0);
    });
  };

  function clear(): void {
    for (const text of texts) text.value = "";
    publish.checked = false;
  }

  return {
    render(account: Account): void {
      const said = account.feedback;
      const gift = said?.gift;
      form.hidden = !said || !!gift || done !== "";
      before.hidden = form.hidden && !!said;
      before.textContent = said
        ? beforeText(said)
        : "Once your team has played, you can tell us here how it was.";
      const state = gift ? "gift" : done;
      if (state === drawn) return;
      drawn = state;
      after.hidden = state === "";
      after.replaceChildren(
        ...(gift
          ? giftForm(account, gift)
          : done
            ? [element("p", done), again(), home("Your bookings")]
            : []),
      );
    },
    /** Somebody else may sign in here next. */
    forget(): void {
      done = drawn = "";
      clear();
      after.hidden = true;
      after.replaceChildren();
    },
  };
}
