import { createSocket } from "node:dgram";
import { lookup as dnsLookup } from "node:dns/promises";
import { EventEmitter } from "node:events";

import bacnet, { ApplicationTag, ASN1_ARRAY_ALL, ObjectType, PropertyIdentifier } from "@bacnet-js/client";
import type { BacnetObjectType } from "@bms/shared/ingest";

/**
 * `F1.3` plan C5, C6, T6.3 / ADR 0143 decisions 2, 5, Amendment 1 (b) — the
 * only runtime file that imports `@bacnet-js/client` (3.3.2, pinned; its COV
 * code is beta). Everything the adapter sees is a type of this file: no
 * library type crosses it, so the beta code is wrapped in one place a static
 * test can hold (`tests/f1.3-bacnet-read-only.test.ts`).
 *
 * - **Its own socket.** The library turns a local port of 0 into 47808, so
 *   this file binds its own `node:dgram` `udp4` socket on `0.0.0.0:0` and
 *   hands the library a transport over it (decision 5, spike S2). Replies come
 *   back to that ephemeral port. Nothing here ever binds 47808.
 * - **Unicast only.** A send with no receiver (a broadcast) is dropped.
 * - **Host names.** `open()` resolves the host once, IPv4 only; the result is
 *   the receiver of every request and the sender a notification must carry
 *   (Amendment 1 (b)). A failed lookup rejects `open()`.
 * - **Read only.** The client is asked for `readProperty`,
 *   `readPropertyMultiple` and `subscribeCov` (with its cancellation), and
 *   nothing else.
 * - **Failures** (spike S3), mapped by the library's fixed messages: an Error
 *   PDU is `"BacnetError - Class:c - Code:n"`; a Reject and an Abort are both
 *   `"BacnetAbort - Reason:n"`; no answer is `"ERR_TIMEOUT"`, after up to about
 *   twice `apduTimeout`. A request that timed out is sent again up to
 *   `retries` times, one after another; no other failure is retried.
 *
 * Timers: none of ours. The library's request manager holds one one-shot
 * timer per pending request batch; `close()` clears it.
 */

/**
 * The library's class from its default import. Under Node's ESM loader, which
 * the shipped build runs on, the default import of this CommonJS package is
 * `module.exports`, whose `.default` is the class (spike S1); Vite's interop,
 * which the test runner uses, hands over the class itself. The tests run the
 * second shape; `bacnet-transport.spec.ts` R10 holds this selector on both and
 * shows, in a child Node process, that the first is what the build gets.
 */
export function bacnetClientClassOf(imported: unknown): typeof bacnet.default {
  if (typeof imported === "function") return imported as typeof bacnet.default;
  const inner = (imported as { default?: unknown } | null | undefined)?.default;
  if (typeof inner === "function") return inner as typeof bacnet.default;
  throw new Error("@bacnet-js/client exports no client class");
}

const BACnetClient = bacnetClientClassOf(bacnet);
type Client = InstanceType<typeof BACnetClient>;

/** The BACnet/IP port. A sender on it is reported by its bare address (spike S2). */
const BACNET_PORT = 47_808;
/** The largest BVLC frame the library may build: one Ethernet MTU less the IP and UDP headers. */
const MAX_PAYLOAD = 1_482;
/** The wildcard Device instance (Amendment 1 (c)). */
export const BACNET_WILDCARD_INSTANCE = 4_194_303;

/** An object the adapter names: a point's type, or the Device object. */
export type BacnetObjectKind = BacnetObjectType | "device";
export type BacnetObjectRef = { readonly objectType: BacnetObjectKind; readonly objectInstance: number };
export type BacnetPropertyName = "present-value" | "status-flags" | "object-identifier";

/** One decoded property value, in this file's terms. */
export type BacnetDatum =
  | { readonly kind: "number"; readonly value: number }
  | {
      readonly kind: "flags";
      readonly inAlarm: boolean;
      readonly fault: boolean;
      readonly overridden: boolean;
      readonly outOfService: boolean;
    }
  | { readonly kind: "object"; readonly objectType: BacnetObjectKind | null; readonly objectInstance: number }
  | { readonly kind: "property-error"; readonly errorClass: number; readonly errorCode: number }
  | { readonly kind: "other" };

/**
 * A whole request that failed. `error` and `reject-or-abort` are answers from
 * the device; `timeout`, `closed` and `failed` (the library threw anything
 * else) are not.
 */
export type BacnetFailure =
  | { readonly kind: "error"; readonly errorClass: number; readonly errorCode: number }
  | { readonly kind: "reject-or-abort"; readonly reason: number }
  | { readonly kind: "timeout" }
  | { readonly kind: "closed" }
  | { readonly kind: "failed" };

export type BacnetObjectValues = {
  readonly object: BacnetObjectRef;
  readonly presentValue?: BacnetDatum;
  readonly statusFlags?: BacnetDatum;
};

export type BacnetReadMultipleResult = { readonly kind: "values"; readonly objects: readonly BacnetObjectValues[] } | BacnetFailure;
export type BacnetReadResult = { readonly kind: "value"; readonly datum: BacnetDatum } | BacnetFailure;
export type BacnetAckResult = { readonly kind: "ack" } | BacnetFailure;

/** An unconfirmed COV notification. `null` where the payload did not carry a usable value. */
export type BacnetNotification = {
  readonly sender: string;
  readonly processId: number;
  readonly objectType: BacnetObjectKind | null;
  readonly objectInstance: number;
  readonly initiatingDeviceInstance: number | null;
  readonly presentValue?: BacnetDatum;
  readonly statusFlags?: BacnetDatum;
};

/** One open endpoint: a socket, a library client, and the resolved device address. */
export type BacnetLink = {
  /** The receiver of every request, and the sender a notification must carry: `ip`, or `ip:port` off 47808. */
  readonly address: string;
  /** `present-value` and `status-flags` of each object, in one ReadPropertyMultiple. */
  readPropertyMultiple(objects: readonly BacnetObjectRef[]): Promise<BacnetReadMultipleResult>;
  readProperty(object: BacnetObjectRef, property: BacnetPropertyName): Promise<BacnetReadResult>;
  /** An unconfirmed-notification subscription for `lifetimeSeconds`. */
  subscribeCov(object: BacnetObjectRef, processId: number, lifetimeSeconds: number): Promise<BacnetAckResult>;
  /** Cancels the subscription `processId` holds on `object`. */
  cancelCov(object: BacnetObjectRef, processId: number): Promise<BacnetAckResult>;
  onCovNotification(listener: (notification: BacnetNotification) => void): void;
  /** The local socket failed. Carries nothing: an OS error can name addresses. */
  onSocketError(listener: () => void): void;
  /** Rejects every pending request and closes the socket. Idempotent. */
  close(): void;
};

export type BacnetTransportOptions = {
  readonly host: string;
  readonly port: number;
  readonly timeoutMs: number;
  readonly retries: number;
};

export type BacnetTransport = { open(options: BacnetTransportOptions): Promise<BacnetLink> };

/** The UDP socket this file needs, narrowed so a test can fake it. */
export type BacnetUdpSocket = {
  bind(port: number, address: string): void;
  send(data: Uint8Array, length: number, port: number, address: string): void;
  onMessage(listener: (data: Buffer, from: { readonly address: string; readonly port: number }) => void): void;
  onError(listener: (error: Error) => void): void;
  onListening(listener: () => void): void;
  close(): void;
  localPort(): number;
};

export type BacnetSocketFactory = () => BacnetUdpSocket;
/** Resolves a host to one IPv4 address. */
export type BacnetLookup = (host: string) => Promise<string>;

/** A failed lookup. Fixed text: the host is configuration, but the resolver's message is not ours. */
export class BacnetLookupError extends Error {
  constructor() {
    super("BACnet host did not resolve to an IPv4 address");
    this.name = "BacnetLookupError";
  }
}

/** The local socket failed before it was listening. */
export class BacnetSocketError extends Error {
  constructor() {
    super("BACnet local socket failed to bind");
    this.name = "BacnetSocketError";
  }
}

export const realBacnetSocketFactory: BacnetSocketFactory = () => {
  const socket = createSocket({ type: "udp4" });
  return {
    bind: (port, address) => socket.bind(port, address),
    send: (data, length, port, address) => socket.send(data, 0, length, port, address),
    onMessage: (listener) => socket.on("message", (data, rinfo) => listener(data, rinfo)),
    onError: (listener) => socket.on("error", listener),
    onListening: (listener) => socket.on("listening", listener),
    close: () => socket.close(),
    localPort: () => socket.address().port,
  };
};

export const realBacnetLookup: BacnetLookup = async (host) => (await dnsLookup(host, { family: 4 })).address;

/** `ip` on 47808, `ip:port` otherwise: the library's own spelling of a peer (spike S2). */
export function bacnetPeerAddress(address: string, port: number): string {
  return port === BACNET_PORT ? address : `${address}:${port}`;
}

/**
 * The six members the library calls on `ClientOptions.transport` (plan M16),
 * over our socket bound to `bindAddress:bindPort`. Exported for the loopback
 * test device; it carries no library type.
 *
 * **`peer`** (security review B1): the library matches a reply to a pending
 * request by invoke id alone, from any sender, so anything that can reach our
 * port could answer for the device. With `peer` set, every datagram whose
 * sender is not exactly that address and port is dropped before the library
 * sees it. The adapter always sets it; the test device, which answers anyone,
 * leaves it unset.
 */
export class BacnetLibraryTransport extends EventEmitter {
  constructor(
    private readonly socket: BacnetUdpSocket,
    private readonly bindAddress: string,
    private readonly bindPort: number,
    peer?: string,
  ) {
    super();
    socket.onMessage((data, from) => {
      const sender = bacnetPeerAddress(from.address, from.port);
      if (peer !== undefined && sender !== peer) return;
      this.emit("message", data, sender);
    });
    socket.onError((error) => this.emit("error", error));
    socket.onListening(() => this.emit("listening"));
  }

  open(): void {
    this.socket.bind(this.bindPort, this.bindAddress);
  }

  getMaxPayload(): number {
    return MAX_PAYLOAD;
  }

  send(buffer: Uint8Array, length: number, receiver?: string): void {
    if (receiver === undefined || receiver === "") {
      return; // no broadcast from a unicast reader (decision 3)
    }
    const [address = "", port] = receiver.split(":");
    this.socket.send(buffer, length, port === undefined ? BACNET_PORT : Number.parseInt(port, 10), address);
  }

  close(): void {
    this.socket.close();
  }
}

const OBJECT_TYPE_IDS: Readonly<Record<BacnetObjectKind, number>> = {
  "analog-input": ObjectType.ANALOG_INPUT,
  "analog-output": ObjectType.ANALOG_OUTPUT,
  "analog-value": ObjectType.ANALOG_VALUE,
  "binary-input": ObjectType.BINARY_INPUT,
  "binary-output": ObjectType.BINARY_OUTPUT,
  "binary-value": ObjectType.BINARY_VALUE,
  "multi-state-input": ObjectType.MULTI_STATE_INPUT,
  "multi-state-output": ObjectType.MULTI_STATE_OUTPUT,
  "multi-state-value": ObjectType.MULTI_STATE_VALUE,
  device: ObjectType.DEVICE,
};

const OBJECT_KINDS = new Map<number, BacnetObjectKind>(
  Object.entries(OBJECT_TYPE_IDS).map(([kind, id]) => [id, kind as BacnetObjectKind]),
);

const PROPERTY_IDS: Readonly<Record<BacnetPropertyName, number>> = {
  "present-value": PropertyIdentifier.PRESENT_VALUE,
  "status-flags": PropertyIdentifier.STATUS_FLAGS,
  "object-identifier": PropertyIdentifier.OBJECT_IDENTIFIER,
};

const NUMBER_TAGS: readonly number[] = [
  ApplicationTag.BOOLEAN,
  ApplicationTag.UNSIGNED_INTEGER,
  ApplicationTag.SIGNED_INTEGER,
  ApplicationTag.REAL,
  ApplicationTag.DOUBLE,
  ApplicationTag.ENUMERATED,
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const toObjectId = (object: BacnetObjectRef) => ({ type: OBJECT_TYPE_IDS[object.objectType], instance: object.objectInstance });

function objectOf(raw: unknown): { objectType: BacnetObjectKind | null; objectInstance: number } | null {
  if (!isRecord(raw) || typeof raw.type !== "number" || typeof raw.instance !== "number") {
    return null;
  }
  return { objectType: OBJECT_KINDS.get(raw.type) ?? null, objectInstance: raw.instance };
}

/** One property's first application value, decoded into a `BacnetDatum`. */
export function decodeBacnetDatum(values: unknown): BacnetDatum {
  const first: unknown = Array.isArray(values) ? values[0] : undefined;
  if (!isRecord(first) || typeof first.type !== "number") {
    return { kind: "other" };
  }
  const { type, value } = first;
  if (type === ApplicationTag.ERROR) {
    const error = isRecord(value) ? value : {};
    return {
      kind: "property-error",
      errorClass: typeof error.errorClass === "number" ? error.errorClass : -1,
      errorCode: typeof error.errorCode === "number" ? error.errorCode : -1,
    };
  }
  if (NUMBER_TAGS.includes(type)) {
    if (typeof value === "boolean") return { kind: "number", value: value ? 1 : 0 };
    return typeof value === "number" ? { kind: "number", value } : { kind: "other" };
  }
  if (type === ApplicationTag.BIT_STRING && isRecord(value) && Array.isArray(value.value)) {
    // The library stores bit n of the string as bit n of its first byte (`byteReverseBits`).
    const byte = typeof value.value[0] === "number" ? value.value[0] : 0;
    const bit = (n: number) => ((byte >> n) & 1) === 1;
    return { kind: "flags", inAlarm: bit(0), fault: bit(1), overridden: bit(2), outOfService: bit(3) };
  }
  if (type === ApplicationTag.OBJECTIDENTIFIER) {
    const object = objectOf(value);
    return object === null ? { kind: "other" } : { kind: "object", ...object };
  }
  return { kind: "other" };
}

/** A rejection from the library, by its fixed message (spike S3). */
export function classifyBacnetFailure(error: unknown, closed: boolean): BacnetFailure {
  const message = error instanceof Error ? error.message : "";
  const bacnetError = /^BacnetError - Class:(\d+) - Code:(\d+)$/.exec(message);
  if (bacnetError !== null) {
    return { kind: "error", errorClass: Number(bacnetError[1]), errorCode: Number(bacnetError[2]) };
  }
  const abort = /^BacnetAbort - Reason:(\d+)$/.exec(message);
  if (abort !== null) {
    return { kind: "reject-or-abort", reason: Number(abort[1]) };
  }
  // `close()` rejects every pending request with ERR_TIMEOUT too.
  if (closed) {
    return { kind: "closed" };
  }
  return message === "ERR_TIMEOUT" ? { kind: "timeout" } : { kind: "failed" };
}

/** Pulls `present-value` and `status-flags` out of the property list of one object. */
function propertiesOf(values: unknown): { presentValue?: BacnetDatum; statusFlags?: BacnetDatum } {
  const out: { presentValue?: BacnetDatum; statusFlags?: BacnetDatum } = {};
  if (!Array.isArray(values)) return out;
  for (const entry of values as unknown[]) {
    if (!isRecord(entry)) continue;
    // A read acknowledgement carries `{ id, value }`; a notification `{ property: { id }, value }`.
    const id = isRecord(entry.property) ? entry.property.id : entry.id;
    if (id === PropertyIdentifier.PRESENT_VALUE) out.presentValue = decodeBacnetDatum(entry.value);
    if (id === PropertyIdentifier.STATUS_FLAGS) out.statusFlags = decodeBacnetDatum(entry.value);
  }
  return out;
}

/** `initiatingDeviceId` decodes as `{ type: 8, instance }`, not the number the library's types claim (spike S4). */
function initiatingInstanceOf(raw: unknown): number | null {
  if (typeof raw === "number") return raw;
  const object = objectOf(raw);
  return object !== null && object.objectType === "device" ? object.objectInstance : null;
}

class Link implements BacnetLink {
  private closed = false;
  private readonly receiver: { address: string };

  constructor(
    private readonly client: Client,
    private readonly socket: BacnetUdpSocket,
    readonly address: string,
    private readonly retries: number,
  ) {
    this.receiver = { address };
  }

  /** Sends `request` again while it times out, up to `retries` more times. */
  private async attempt<T>(request: () => Promise<T>): Promise<{ ok: T } | { failure: BacnetFailure }> {
    let failure: BacnetFailure = { kind: "closed" };
    for (let attempt = 0; attempt <= this.retries && !this.closed; attempt += 1) {
      try {
        return { ok: await request() };
      } catch (error) {
        failure = classifyBacnetFailure(error, this.closed);
        if (failure.kind !== "timeout") break;
      }
    }
    return { failure: this.closed ? { kind: "closed" } : failure };
  }

  async readPropertyMultiple(objects: readonly BacnetObjectRef[]): Promise<BacnetReadMultipleResult> {
    const properties = [
      { id: PropertyIdentifier.PRESENT_VALUE, index: ASN1_ARRAY_ALL },
      { id: PropertyIdentifier.STATUS_FLAGS, index: ASN1_ARRAY_ALL },
    ];
    const result = await this.attempt(() =>
      this.client.readPropertyMultiple(
        this.receiver,
        objects.map((object) => ({ objectId: toObjectId(object), properties })),
      ),
    );
    if ("failure" in result) return result.failure;
    const decoded: BacnetObjectValues[] = [];
    for (const entry of result.ok.values as unknown[]) {
      if (!isRecord(entry)) continue;
      const object = objectOf(entry.objectId);
      if (object === null || object.objectType === null) continue;
      decoded.push({ object: { objectType: object.objectType, objectInstance: object.objectInstance }, ...propertiesOf(entry.values) });
    }
    return { kind: "values", objects: decoded };
  }

  async readProperty(object: BacnetObjectRef, property: BacnetPropertyName): Promise<BacnetReadResult> {
    // The third argument is a numeric property id (spike S4); an object encodes no property.
    const result = await this.attempt(() => this.client.readProperty(this.receiver, toObjectId(object), PROPERTY_IDS[property]));
    if ("failure" in result) return result.failure;
    return { kind: "value", datum: decodeBacnetDatum(result.ok.values) };
  }

  async subscribeCov(object: BacnetObjectRef, processId: number, lifetimeSeconds: number): Promise<BacnetAckResult> {
    // Unconfirmed notifications (decision 4): the library does not acknowledge confirmed ones itself.
    const result = await this.attempt(() =>
      this.client.subscribeCov(this.receiver, toObjectId(object), processId, false, false, lifetimeSeconds),
    );
    return "failure" in result ? result.failure : { kind: "ack" };
  }

  async cancelCov(object: BacnetObjectRef, processId: number): Promise<BacnetAckResult> {
    const result = await this.attempt(() =>
      this.client.subscribeCov(this.receiver, toObjectId(object), processId, true, false, 0),
    );
    return "failure" in result ? result.failure : { kind: "ack" };
  }

  onCovNotification(listener: (notification: BacnetNotification) => void): void {
    this.client.on("covNotifyUnconfirmed", (content) => {
      const payload: unknown = content.payload;
      if (this.closed || !isRecord(payload) || typeof payload.subscriberProcessId !== "number") return;
      const object = objectOf(payload.monitoredObjectId);
      if (object === null) return;
      listener({
        sender: content.header?.sender?.address ?? "",
        processId: payload.subscriberProcessId,
        objectType: object.objectType,
        objectInstance: object.objectInstance,
        initiatingDeviceInstance: initiatingInstanceOf(payload.initiatingDeviceId),
        ...propertiesOf(payload.values),
      });
    });
  }

  onSocketError(listener: () => void): void {
    this.client.on("error", () => {
      if (!this.closed) listener();
    });
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      // Rejects every pending request, clears the request timer, and closes our socket.
      this.client.close();
    } catch {
      this.socket.close();
    }
  }
}

/** Opens one endpoint over an injected socket factory and lookup. */
export function createBacnetTransport(deps: {
  readonly socketFactory: BacnetSocketFactory;
  readonly lookup: BacnetLookup;
}): BacnetTransport {
  return {
    async open(options) {
      let resolved: string;
      try {
        resolved = await deps.lookup(options.host);
      } catch {
        throw new BacnetLookupError();
      }
      const peer = bacnetPeerAddress(resolved, options.port);
      const socket = deps.socketFactory();
      const transport = new BacnetLibraryTransport(socket, "0.0.0.0", 0, peer);
      let client: Client | undefined;
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        socket.onListening(() => {
          if (!settled) {
            settled = true;
            resolve();
          }
        });
        socket.onError(() => {
          if (!settled) {
            settled = true;
            reject(new BacnetSocketError());
          }
        });
        // The constructor calls `transport.open()`, which binds the socket.
        client = new BACnetClient({ transport, apduTimeout: options.timeoutMs });
        // An `error` event with no listener throws; the link adds the real one.
        client.on("error", () => undefined);
      }).catch((error: unknown) => {
        client?.close();
        throw error;
      });
      return new Link(client as Client, socket, peer, options.retries);
    },
  };
}

/** The transport the adapter uses in production: a real `udp4` socket and `dns.lookup`. */
export const realBacnetTransport: BacnetTransport = createBacnetTransport({
  socketFactory: realBacnetSocketFactory,
  lookup: realBacnetLookup,
});
