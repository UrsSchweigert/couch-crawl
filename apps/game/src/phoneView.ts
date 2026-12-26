/**
 * What a phone shows in place of the game: that it is played on a computer, and ways to get the link
 * there. It connects to nothing, so an invitation opened here takes no seat. A tablet shows it first,
 * with a way on to the game.
 */
import { isHosted } from "@couch-crawl/admin/config";
import { codeIn } from "./link";
import { controlsPage, mailWith } from "./phone";

/** The team lead's controls: at /admin/ of a public site, on their own port in development. */
function controlsAddress(): string | undefined {
  const { DEV, VITE_ACCOUNT_URL, VITE_ACCOUNT_PORT, VITE_ADMIN_PORT } = import.meta.env;
  const code = codeIn(window.location.href);
  // Without an account service nobody has a booking to run from here.
  if (isHosted()) return VITE_ACCOUNT_URL ? controlsPage("/admin/", code) : undefined;
  // The playtest build on GitHub Pages has none.
  if (!DEV) return undefined;
  const local = `http://${window.location.hostname}:${VITE_ADMIN_PORT || 5174}/`;
  return VITE_ACCOUNT_PORT ? controlsPage(local, code) : local;
}

/** `play`: only on a tablet, for whoever wants to play there all the same. */
export function showPhonePage(play?: () => void): void {
  const page = document.querySelector<HTMLElement>("#phone")!;
  const find = <T extends HTMLElement>(selector: string): T => page.querySelector<T>(selector)!;
  const link = window.location.href;
  const field = find<HTMLInputElement>("input");
  const note = find(".note");
  const send = find<HTMLButtonElement>(".send");
  const mail = find<HTMLAnchorElement>(".mail");

  find(".invited").hidden = !new URL(link).searchParams.has("code");
  field.value = link;
  field.onfocus = () => field.select();

  const data = { title: "Wickwardens", url: link };
  const canShare = typeof navigator.share === "function";
  send.hidden = !canShare;
  mail.hidden = canShare;
  mail.href = mailWith(link);
  send.onclick = () => {
    navigator.share(data).catch((error: unknown) => {
      // Closing the sheet is not a failure.
      if (error instanceof DOMException && error.name === "AbortError") return;
      send.hidden = true;
      mail.hidden = false;
      note.textContent = "Sharing did not work here. Mail or copy the link instead.";
    });
  };
  find<HTMLButtonElement>(".copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(link);
      note.textContent = "Copied. Paste it into a message to yourself.";
    } catch {
      // Not allowed, or no secure context: the selected text can be copied by hand.
      field.focus();
      field.select();
      note.textContent = "Hold the selected link to copy it.";
    }
  };

  const controls = controlsAddress();
  find(".lead").hidden = controls === undefined;
  if (controls) find<HTMLAnchorElement>(".lead a").href = controls;

  const { classList } = document.documentElement;
  find(".on-phone").hidden = play !== undefined;
  find(".on-tablet").hidden = find(".anyway").hidden = play === undefined;
  find(".device").textContent = play ? "tablet" : "phone";
  find<HTMLButtonElement>(".anyway").onclick = () => {
    classList.remove("phone");
    page.hidden = true;
    play?.();
  };
  classList.add("phone");
  page.hidden = false;
}
