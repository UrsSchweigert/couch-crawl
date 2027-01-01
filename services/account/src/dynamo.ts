/**
 * The database on AWS: all of the state is one item of a DynamoDB table, gzipped, and each invoice
 * an item of its own. A transaction reads the item, runs, and writes it back on condition that
 * nobody else has written meanwhile; else it runs again on what is there now.
 */
import { randomUUID } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  decodeData,
  emptyData,
  encodeData,
  over,
  shedHistory,
  shedMails,
  shedPlayed,
  shedReports,
  shedTalks,
  type Database,
  type Tx,
} from "./database";
import { Refusal } from "./refusal";
import { LARGE_BYTES, type Watched, type WatchStore } from "./watch";

export interface Stored {
  version: number;
  data: Buffer;
}

/** The little that is needed of the table. */
export interface Table {
  get(key: string): Promise<Stored | undefined>;
  /**
   * Writes the state if its version is still `seen` (0: not there yet) and the documents if they
   * are not there yet, all or nothing. False: somebody else was first.
   */
  write(state: Stored, seen: number, documents: [string, Buffer][]): Promise<boolean>;
  /** Writes the item `key`, which is not the state, on the same condition. */
  put(key: string, item: Stored, seen: number): Promise<boolean>;
}

/** DynamoDB takes 400 KB an item, names included. */
export const MAX_STATE_BYTES = 390_000;
const WARN_BYTES = LARGE_BYTES;
const TRIES = 8;

export class DynamoDatabase implements Database {
  bytes: number | undefined;

  constructor(private readonly table: Pick<Table, "get" | "write">) {}

  async atomically<T>(work: (tx: Tx) => T): Promise<T> {
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const found = await this.table.get("state");
      this.bytes = found?.data.length;
      const before = found ? gunzipSync(found.data).toString() : encodeData(emptyData());
      const data = decodeData(before);
      const documents = new Map<string, Buffer>();
      const result = work(over(data, documents));
      const after = encodeData(data);
      if (after === before && documents.size === 0) return result;
      let packed = gzipSync(after);
      // Kept mails never stand in the way of a booking, those of strangers least of all.
      while (packed.length > WARN_BYTES && shedTalks(data)) packed = gzipSync(encodeData(data));
      while (packed.length > WARN_BYTES && shedMails(data)) packed = gzipSync(encodeData(data));
      // Nor does what is written down about bookings; it is little, so only when there is no room.
      if (packed.length > MAX_STATE_BYTES && shedPlayed(data)) packed = gzipSync(encodeData(data));
      while (packed.length > MAX_STATE_BYTES && shedHistory(data)) {
        packed = gzipSync(encodeData(data));
      }
      while (packed.length > MAX_STATE_BYTES && shedReports(data)) {
        packed = gzipSync(encodeData(data));
      }
      // What makes it smaller may always be written.
      if (packed.length > MAX_STATE_BYTES && packed.length >= (found?.data.length ?? 0)) {
        console.error(`account: THE STORE IS FULL (${packed.length} bytes); nothing is written`);
        throw new Refusal(503, "store-full");
      }
      if (packed.length > WARN_BYTES) {
        console.error(`account: the store is getting full (${packed.length} bytes)`);
      }
      const seen = found?.version ?? 0;
      const next = { version: seen + 1, data: packed };
      if (await this.table.write(next, seen, [...documents])) {
        this.bytes = packed.length;
        return result;
      }
      await new Promise((done) => setTimeout(done, Math.random() * 50 * (attempt + 1)));
    }
    console.error("account: the store was busy");
    throw new Refusal(503, "busy");
  }

  async document(key: string): Promise<Buffer | undefined> {
    return (await this.table.get(key))?.data;
  }
}

/** What the service knows of trouble (`watch.ts`): a small item beside the state. */
export class DynamoWatch implements WatchStore {
  constructor(private readonly table: Pick<Table, "get" | "put">) {}

  async load() {
    const found = await this.table.get("watch");
    if (!found) return undefined;
    return { version: found.version, data: JSON.parse(found.data.toString()) as Watched };
  }

  save(data: Watched, seen: number): Promise<boolean> {
    return this.table.put(
      "watch",
      { version: seen + 1, data: Buffer.from(JSON.stringify(data)) },
      seen,
    );
  }
}

interface Attributes {
  version?: { N: string };
  data?: { B: Uint8Array };
  by?: { S: string };
}

/** The table through the AWS SDK, which the Lambda runtime brings. */
export async function dynamoTable(name: string): Promise<Table> {
  const sdk = "@aws-sdk/client-dynamodb";
  const { DynamoDBClient, GetItemCommand, PutItemCommand, TransactWriteItemsCommand } =
    await import(/* @vite-ignore */ sdk);
  const client = new DynamoDBClient({});
  const read = async (key: string): Promise<Attributes> => {
    const answer = (await client.send(
      new GetItemCommand({ TableName: name, Key: { pk: { S: key } }, ConsistentRead: true }),
    )) as { Item?: Attributes };
    return answer.Item ?? {};
  };
  const item = (key: string, version: number, data: Buffer) => ({
    pk: { S: key },
    version: { N: String(version) },
    data: { B: data },
  });
  /** On condition that nobody has written since `seen`. */
  const still = (seen: number) =>
    seen === 0
      ? { ConditionExpression: "attribute_not_exists(pk)" }
      : {
          ConditionExpression: "version = :seen",
          ExpressionAttributeValues: { ":seen": { N: String(seen) } },
        };
  return {
    async get(key) {
      const { version, data } = await read(key);
      return data && { version: Number(version?.N), data: Buffer.from(data.B) };
    },
    async put(key, { version, data }, seen) {
      try {
        await client.send(
          new PutItemCommand({ TableName: name, Item: item(key, version, data), ...still(seen) }),
        );
        return true;
      } catch (error) {
        if ((error as Error).name === "ConditionalCheckFailedException") return false;
        throw error;
      }
    },
    async write({ version, data }, seen, documents) {
      // Says whose write it is: the SDK sends again when an answer is lost, and the second try
      // is then refused although the first one was written.
      const by = randomUUID();
      const state = {
        TableName: name,
        Item: { ...item("state", version, data), by: { S: by } },
        ...still(seen),
      };
      const others = documents.map(([key, bytes]) => ({
        Put: {
          TableName: name,
          Item: item(key, 1, bytes),
          ConditionExpression: "attribute_not_exists(pk)",
        },
      }));
      try {
        await client.send(
          others.length === 0
            ? new PutItemCommand(state)
            : new TransactWriteItemsCommand({ TransactItems: [{ Put: state }, ...others] }),
        );
        return true;
      } catch (error) {
        const kind = (error as Error).name;
        if (kind === "ConditionalCheckFailedException" || kind === "TransactionCanceledException") {
          return (await read("state")).by?.S === by;
        }
        throw error;
      }
    },
  };
}
