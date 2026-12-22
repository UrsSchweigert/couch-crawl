/** Runs on AWS only, as `crawl-mail.service`: see `infra/aws/README.md`. */
import { DailyLimit, startMailer } from "./mailer";
import { sesMail } from "./ses";

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

await startMailer(
  {
    site: need("SITE_URL"),
    limit: new DailyLimit(need("MAIL_COUNT_FILE")),
    send: sesMail({
      region: need("MAIL_REGION"),
      from: need("MAIL_FROM"),
      configurationSet: need("MAIL_CONFIGURATION_SET"),
    }),
  },
  need("MAIL_SOCKET"),
);
console.log("mail: ready");
