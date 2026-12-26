/** The how-to guides as files. Which of them goes with which mail is the service's to say. */
import { byId, element } from "../account/ui";
import type { OperatorApi } from "./api";
import type { Panel } from "./panel";

const GUIDES = [
  { id: "lead", name: "Team lead", about: "Booking, inviting, running the session." },
  { id: "player", name: "Players", about: "Joining and playing. The team lead passes it on." },
  {
    id: "host",
    name: "Host",
    about: "Send it to the booked host yourself, with the host link. Not for customers.",
  },
  { id: "operator", name: "Operator", about: "This panel. For you only." },
];

function download({ name, pdf }: { name: string; pdf: string }): void {
  const bytes = Uint8Array.from(atob(pdf), (character) => character.charCodeAt(0));
  const link = element("a");
  link.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  link.download = name;
  link.click();
  // Not at once: the browser may not have begun to read it.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export function guidePanel(api: OperatorApi, panel: Panel): void {
  byId("guides").replaceChildren(
    ...GUIDES.map(({ id, name, about }) => {
      const item = element("li");
      const button = element("button", "Download PDF");
      button.type = "button";
      button.setAttribute("aria-label", `Download PDF: ${name}`);
      button.onclick = () => {
        const still = panel.still();
        void panel.act(button, async () => {
          const guide = await api.guide(id);
          if (still()) download(guide);
        });
      };
      item.append(element("h4", name), element("p", about), button);
      return item;
    }),
  );
}
