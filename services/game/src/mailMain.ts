/** Runs on AWS only, as `crawl-mail.service`: see `infra/aws/README.md`. */
import { readFileSync } from "node:fs";
import { DailyLimit, startMailer } from "./mailer";
import { decodeInvitationText } from "./mailText";
import { sesMail } from "./ses";

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

/** The operator's words, as `setup.sh` put them down at boot; without them the program's own. */
function written(): ReturnType<typeof decodeInvitationText> {
  try {
    return decodeInvitationText(readFileSync(need("MAIL_TEXT_FILE"), "utf8"));
  } catch {
    return undefined;
  }
}

await startMailer(
  {
    site: need("SITE_URL"),
    limit: new DailyLimit(need("MAIL_COUNT_FILE")),
    text: written(),
    send: sesMail({
      region: need("MAIL_REGION"),
      from: need("MAIL_FROM"),
      configurationSet: need("MAIL_CONFIGURATION_SET"),
    }),
  },
  need("MAIL_SOCKET"),
);
console.log(`mail: ready, Node.js ${process.versions.node}`);
