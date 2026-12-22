/**
 * The start function (Lambda with a function URL): with the create key it starts the game server
 * if it is stopped, and says what state it is in. CORS is set on the function URL, not here.
 */
import { Buffer } from "node:buffer";
import console from "node:console";
import { createHash, timingSafeEqual } from "node:crypto";
import process from "node:process";

const digest = (text) =>
  createHash("sha256")
    .update(Buffer.from(String(text)))
    .digest();
const reply = (statusCode, body) => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: JSON.stringify(body),
});

/** `ec2.find()` gives `{ id, state }` or undefined; `ec2.start(id)` starts it. */
export function createHandler({ key, ec2 }) {
  return async (event) => {
    if (event.requestContext?.http?.method !== "POST") return reply(405, { error: "method" });
    // Function URLs give header names in lower case.
    const given = event.headers?.["x-create-key"];
    if (!key || given === undefined || !timingSafeEqual(digest(given), digest(key))) {
      return reply(403, { error: "key" });
    }
    const server = await ec2.find();
    if (!server) return reply(500, { error: "no server" });
    if (server.state !== "stopped") return reply(200, { state: server.state });
    await ec2.start(server.id);
    console.log("started the game server");
    return reply(200, { state: "pending" });
  };
}

async function awsEc2() {
  // Part of the Lambda runtime, not of this repository.
  const sdk = "@aws-sdk/client-ec2";
  const { EC2Client, DescribeInstancesCommand, StartInstancesCommand } = await import(
    /* @vite-ignore */ sdk
  );
  const client = new EC2Client({});
  return {
    async find() {
      const found = await client.send(
        new DescribeInstancesCommand({
          Filters: [
            { Name: "tag:Name", Values: ["crawl-game"] },
            { Name: "tag:Project", Values: ["crawl"] },
            { Name: "instance-state-name", Values: ["pending", "running", "stopping", "stopped"] },
          ],
        }),
      );
      const instance = found.Reservations?.flatMap((r) => r.Instances ?? [])[0];
      return instance && { id: instance.InstanceId, state: instance.State.Name };
    },
    async start(id) {
      await client.send(new StartInstancesCommand({ InstanceIds: [id] }));
    },
  };
}

let real;
export async function handler(event) {
  real ??= createHandler({ key: process.env.CREATE_KEY, ec2: await awsEc2() });
  return real(event);
}
