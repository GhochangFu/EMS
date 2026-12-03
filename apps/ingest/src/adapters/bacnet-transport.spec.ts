import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { expect } from "vitest";

import { startBacnetTestDevice, type BacnetTestDevice } from "../testing/bacnet-test-device.js";
import {
  BacnetLookupError,
  BacnetSocketError,
  bacnetClientClassOf,
  classifyBacnetFailure,
  createBacnetTransport,
  decodeBacnetDatum,
  type BacnetLink,
  type BacnetNotification,
  type BacnetSocketFactory,
  type BacnetUdpSocket,
} from "./bacnet-transport.js";

/**
 * `F1.3` plan T6.3 / ADR 0143 decision 5, Amendment 1 (b) — the transport
 * over an injected socket factory and lookup. The "network" is in memory: each
 * fake socket registers its port, and a send is delivered on the next turn to
 * the socket bound there, with the sender's address and port. The device on
 * the other side is the loopback test device (plan P6) over the same fake, so
 * every frame is the library's own encoding.
 *
 * Assertions live here; `bacnet-transport.test.ts` is the vitest entry point.
 */

const DEVICE_IP = "192.0.2.10";
const LOCAL_IP = "192.0.2.1";

type FakeSocket = BacnetUdpSocket & {
  bound?: { port: number; address: string };
  closes: number;
  failBind: boolean;
  emitError(): void;
};

function memoryNet() {
  const byPort = new Map<number, { address: string; deliver: (data: Buffer, from: { address: string; port: number }) => void }>();
  let nextPort = 50_000;
  const sockets: FakeSocket[] = [];
  const factory: BacnetSocketFactory = () => {
    // Many listeners per event, as a real `dgram` socket has.
    const messageListeners: ((data: Buffer, from: { address: string; port: number }) => void)[] = [];
    const errorListeners: ((error: Error) => void)[] = [];
    const listeningListeners: (() => void)[] = [];
    const onError = (error: Error) => errorListeners.forEach((l) => l(error));
    const socket: FakeSocket = {
      closes: 0,
      failBind: false,
      bind(port, address) {
        if (socket.failBind) {
          setImmediate(() => onError(new Error("EADDRINUSE 192.0.2.1")));
          return;
        }
        const actual = port === 0 ? nextPort++ : port;
        socket.bound = { port: actual, address };
        byPort.set(actual, { address, deliver: (data, from) => messageListeners.forEach((l) => l(data, from)) });
        setImmediate(() => listeningListeners.forEach((l) => l()));
      },
      send(data, length, port, address) {
        const copy = Buffer.from(data.subarray(0, length));
        const from = { address: socket.bound?.address === "0.0.0.0" ? LOCAL_IP : (socket.bound?.address ?? ""), port: socket.bound?.port ?? 0 };
        setImmediate(() => {
          const target = byPort.get(port);
          if (target !== undefined && (target.address === "0.0.0.0" || target.address === address)) {
            target.deliver(copy, from);
          }
        });
      },
      onMessage: (l) => messageListeners.push(l),
      onError: (l) => errorListeners.push(l),
      onListening: (l) => listeningListeners.push(l),
      close() {
        socket.closes += 1;
        if (socket.bound !== undefined) byPort.delete(socket.bound.port);
      },
      localPort: () => socket.bound?.port ?? 0,
      emitError: () => onError(new Error("ENETDOWN 192.0.2.1")),
    };
    sockets.push(socket);
    return socket;
  };
  return { factory, sockets };
}

async function setUp(options: { retries?: number; timeoutMs?: number; port?: number } = {}) {
  const net = memoryNet();
  const device = await startBacnetTestDevice({
    deviceInstance: 1234,
    bindAddress: DEVICE_IP,
    port: options.port ?? 47_808,
    socketFactory: net.factory,
    objects: [
      { objectType: "analog-value", objectInstance: 1, presentValue: 21.5 },
      { objectType: "binary-input", objectInstance: 2, presentValue: 1, statusFlags: { fault: true } },
    ],
  });
  const lookups: string[] = [];
  const transport = createBacnetTransport({
    socketFactory: net.factory,
    lookup: async (host) => {
      lookups.push(host);
      return DEVICE_IP;
    },
  });
  const link = await transport.open({
    host: "controller.local",
    port: options.port ?? 47_808,
    timeoutMs: options.timeoutMs ?? 1_000,
    retries: options.retries ?? 1,
  });
  const socket = net.sockets[1] as FakeSocket;
  return { net, device, link, socket, lookups };
}

async function tearDown(link: BacnetLink, device: BacnetTestDevice): Promise<void> {
  link.close();
  await device.close();
}

const rpmCount = (device: BacnetTestDevice) => device.requests.filter((r) => r.service === "readPropertyMultiple").length;

/** R1 — the socket binds port 0; the receiver is the resolved IPv4 address, bare on 47808. */
export async function assertTheSocketBindsAnEphemeralPortAndSendsToTheResolvedAddress(): Promise<void> {
  const { device, link, socket, lookups } = await setUp();
  try {
    expect(socket.bound?.address).toBe("0.0.0.0");
    expect(socket.bound?.port).not.toBe(47_808);
    expect(lookups).toEqual(["controller.local"]);
    expect(link.address).toBe(DEVICE_IP);
    const result = await link.readPropertyMultiple([
      { objectType: "analog-value", objectInstance: 1 },
      { objectType: "binary-input", objectInstance: 2 },
    ]);
    expect(result).toEqual({
      kind: "values",
      objects: [
        {
          object: { objectType: "analog-value", objectInstance: 1 },
          presentValue: { kind: "number", value: 21.5 },
          statusFlags: { kind: "flags", inAlarm: false, fault: false, overridden: false, outOfService: false },
        },
        {
          object: { objectType: "binary-input", objectInstance: 2 },
          presentValue: { kind: "number", value: 1 },
          statusFlags: { kind: "flags", inAlarm: false, fault: true, overridden: false, outOfService: false },
        },
      ],
    });
    expect(device.requests).toEqual([{ service: "readPropertyMultiple", objects: 2 }]);
  } finally {
    await tearDown(link, device);
  }
  // Off 47808 the receiver carries the port.
  const other = await setUp({ port: 47_809 });
  try {
    expect(other.link.address).toBe(`${DEVICE_IP}:47809`);
    expect((await other.link.readProperty({ objectType: "device", objectInstance: 4_194_303 }, "object-identifier")).kind).toBe("value");
  } finally {
    await tearDown(other.link, other.device);
  }
}

/** R2 — each failure of spike S3 maps to its kind; a property error stays inside its object. */
export async function assertEachLibraryFailureMapsToItsKind(): Promise<void> {
  const { device, link } = await setUp({ retries: 0, timeoutMs: 30 });
  const ask = () => link.readPropertyMultiple([{ objectType: "analog-value", objectInstance: 1 }]);
  try {
    device.answer = { kind: "error", errorClass: 5, errorCode: 29 };
    expect(await ask()).toEqual({ kind: "error", errorClass: 5, errorCode: 29 });
    device.answer = { kind: "abort", reason: 4 };
    expect(await ask()).toEqual({ kind: "reject-or-abort", reason: 4 });
    device.answer = { kind: "abort", reason: 9 };
    expect(await ask()).toEqual({ kind: "reject-or-abort", reason: 9 });
    device.answer = { kind: "silent" };
    expect(await ask()).toEqual({ kind: "timeout" });
    device.answer = { kind: "values" };
    const unknown = await link.readPropertyMultiple([{ objectType: "analog-input", objectInstance: 99 }]);
    expect(unknown).toEqual({
      kind: "values",
      objects: [
        {
          object: { objectType: "analog-input", objectInstance: 99 },
          presentValue: { kind: "property-error", errorClass: 1, errorCode: 31 },
          statusFlags: { kind: "property-error", errorClass: 1, errorCode: 31 },
        },
      ],
    });
    // The wildcard Device read answers the instance (Amendment 1 (c)).
    expect(await link.readProperty({ objectType: "device", objectInstance: 4_194_303 }, "object-identifier")).toEqual({
      kind: "value",
      datum: { kind: "object", objectType: "device", objectInstance: 1234 },
    });
    expect(await link.readProperty({ objectType: "analog-input", objectInstance: 99 }, "present-value")).toEqual({
      kind: "error",
      errorClass: 1,
      errorCode: 31,
    });
  } finally {
    await tearDown(link, device);
  }
  // The messages themselves, as spike S3 and S4 recorded them.
  expect(classifyBacnetFailure(new Error("BacnetError - Class:3 - Code:19"), false)).toEqual({ kind: "error", errorClass: 3, errorCode: 19 });
  expect(classifyBacnetFailure(new Error("BacnetAbort - Reason:11"), false)).toEqual({ kind: "reject-or-abort", reason: 11 });
  expect(classifyBacnetFailure(new Error("ERR_TIMEOUT"), false)).toEqual({ kind: "timeout" });
  expect(classifyBacnetFailure(new Error("ERR_TIMEOUT"), true)).toEqual({ kind: "closed" });
  expect(classifyBacnetFailure(new Error("Invalid receiver"), false)).toEqual({ kind: "failed" });
}

/** R3 — a timeout is sent again `retries` times, one after another; no other failure is. */
export async function assertOnlyATimeoutIsRetried(): Promise<void> {
  const { device, link } = await setUp({ retries: 2, timeoutMs: 20 });
  const ask = () => link.readPropertyMultiple([{ objectType: "analog-value", objectInstance: 1 }]);
  try {
    device.answer = { kind: "silent" };
    expect(await ask()).toEqual({ kind: "timeout" });
    expect(rpmCount(device)).toBe(3);
    device.answer = { kind: "error", errorClass: 5, errorCode: 29 };
    expect((await ask()).kind).toBe("error");
    expect(rpmCount(device)).toBe(4);
    device.answer = { kind: "abort", reason: 4 };
    expect((await ask()).kind).toBe("reject-or-abort");
    expect(rpmCount(device)).toBe(5);
  } finally {
    await tearDown(link, device);
  }
}

/** R4 — a socket error reaches onSocketError, and nothing after close(). */
export async function assertASocketErrorReachesTheListener(): Promise<void> {
  const { device, link, socket } = await setUp();
  let errors = 0;
  link.onSocketError(() => {
    errors += 1;
  });
  socket.emitError();
  expect(errors).toBe(1);
  await tearDown(link, device);
  socket.emitError();
  expect(errors).toBe(1);
}

/** R5 — close() closes the socket once, and a request after it reads closed. */
export async function assertCloseClosesTheSocketOnce(): Promise<void> {
  const { device, link, socket } = await setUp();
  link.close();
  link.close();
  expect(socket.closes).toBe(1);
  expect(await link.readPropertyMultiple([{ objectType: "analog-value", objectInstance: 1 }])).toEqual({ kind: "closed" });
  expect(await link.subscribeCov({ objectType: "analog-value", objectInstance: 1 }, 1, 300)).toEqual({ kind: "closed" });
  await device.close();
}

/** R6 — a failed lookup rejects open(), and so does a socket that cannot bind; neither echoes a host. */
export async function assertAFailedLookupOrBindRejectsOpen(): Promise<void> {
  const net = memoryNet();
  const failing = createBacnetTransport({
    socketFactory: net.factory,
    lookup: () => Promise.reject(new Error("getaddrinfo ENOTFOUND secret-host.example")),
  });
  const lookupError = await failing.open({ host: "secret-host.example", port: 47_808, timeoutMs: 100, retries: 0 }).catch((e: unknown) => e);
  expect(lookupError).toBeInstanceOf(BacnetLookupError);
  expect(String((lookupError as Error).message)).not.toContain("secret-host");
  expect(net.sockets).toHaveLength(0);

  const unbindable: BacnetSocketFactory = () => {
    const socket = net.factory() as FakeSocket;
    socket.failBind = true;
    return socket;
  };
  const bindError = await createBacnetTransport({ socketFactory: unbindable, lookup: async () => DEVICE_IP })
    .open({ host: DEVICE_IP, port: 47_808, timeoutMs: 100, retries: 0 })
    .catch((e: unknown) => e);
  expect(bindError).toBeInstanceOf(BacnetSocketError);
  expect((net.sockets[0] as FakeSocket).closes).toBe(1);
}

/** R7 — SubscribeCOV, a notification decoded in our terms, and a cancellation. */
export async function assertCovRoundTripsInOurTerms(): Promise<void> {
  const { device, link } = await setUp();
  const notes: BacnetNotification[] = [];
  link.onCovNotification((n) => notes.push(n));
  try {
    expect(await link.subscribeCov({ objectType: "analog-value", objectInstance: 1 }, 7, 300)).toEqual({ kind: "ack" });
    expect(device.subscriptions.get(7)?.lifetime).toBe(300);
    device.notify("analog-value", 1);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(notes).toEqual([
      {
        sender: DEVICE_IP,
        processId: 7,
        objectType: "analog-value",
        objectInstance: 1,
        initiatingDeviceInstance: 1234,
        presentValue: { kind: "number", value: 21.5 },
        statusFlags: { kind: "flags", inAlarm: false, fault: false, overridden: false, outOfService: false },
      },
    ]);
    expect(await link.cancelCov({ objectType: "analog-value", objectInstance: 1 }, 7)).toEqual({ kind: "ack" });
    expect(device.subscriptions.has(7)).toBe(false);
    expect(device.requests.filter((r) => r.service === "subscribeCov")).toEqual([
      { service: "subscribeCov", processId: 7, cancel: false },
      { service: "subscribeCov", processId: 7, cancel: true },
    ]);
    // A refusal of an object the device does not hold: Class 1 Code 31 (spike S4).
    expect(await link.subscribeCov({ objectType: "analog-input", objectInstance: 99 }, 8, 300)).toEqual({
      kind: "error",
      errorClass: 1,
      errorCode: 31,
    });
  } finally {
    await tearDown(link, device);
  }
}

async function turns(ready: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !ready(); i += 1) await new Promise((resolve) => setImmediate(resolve));
  if (!ready()) throw new Error("condition never held");
}

/**
 * R9 — security review B1: the library matches a reply to a pending request by
 * invoke id alone, from any sender. A reply from any address but the device's
 * is dropped before the library sees it, so a forged acknowledgement leaves the
 * read timed out (not answered).
 */
export async function assertAReplyFromAnotherPeerIsDropped(): Promise<void> {
  const { net, device, link } = await setUp({ retries: 0, timeoutMs: 50 });
  const forgers = [
    await startBacnetTestDevice({ deviceInstance: 1234, bindAddress: DEVICE_IP, port: 47_900, socketFactory: net.factory, objects: device.objects }),
    await startBacnetTestDevice({ deviceInstance: 1234, bindAddress: "192.0.2.66", port: 47_901, socketFactory: net.factory, objects: device.objects }),
  ];
  try {
    device.silent = true;
    for (const [i, forger] of forgers.entries()) {
      const pending = link.readPropertyMultiple([{ objectType: "analog-value", objectInstance: 1 }]);
      await turns(() => device.rpmSenders.length === i + 1);
      const { sender, invokeId } = device.rpmSenders[i] as { sender: string; invokeId: number };
      forger.replyAs(sender, invokeId);
      expect(await pending, `forger ${i}`).toEqual({ kind: "timeout" });
    }
    // The device itself is still heard.
    device.silent = false;
    expect((await link.readPropertyMultiple([{ objectType: "analog-value", objectInstance: 1 }])).kind).toBe("values");
  } finally {
    for (const forger of forgers) await forger.close();
    await tearDown(link, device);
  }
}

/**
 * R10 — review SHOULD-FIX 3, the library's default import. Node's ESM loader
 * hands this CommonJS package over as `module.exports`, whose `.default` is
 * the class (spike S1); Vite's interop, which runs these tests, hands over the
 * class itself. The selector takes either and refuses anything else, and a
 * child Node process (no Vite) shows the shape the shipped build gets.
 */
export function assertTheLibraryClassIsFoundUnderEitherInterop(): void {
  class Stand {}
  expect(bacnetClientClassOf(Stand)).toBe(Stand);
  expect(bacnetClientClassOf({ default: Stand })).toBe(Stand);
  for (const shape of [{}, { default: {} }, null, undefined, "client"]) {
    expect(() => bacnetClientClassOf(shape), JSON.stringify(shape)).toThrow("@bacnet-js/client exports no client class");
  }
  // Vite's shape is the one every other test here constructs a client through. Node's own
  // loader, in a child process with no Vite, gives the `.default` shape the build ships with.
  const ingestRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const probe = [
    'import imported from "@bacnet-js/client";',
    "const inner = imported?.default;",
    "process.stdout.write(JSON.stringify({",
    "  top: typeof imported,",
    "  inner: typeof inner,",
    "  constructs: typeof inner === 'function' && typeof inner.prototype?.readPropertyMultiple === 'function',",
    "}));",
  ].join("\n");
  const child = spawnSync(process.execPath, ["--input-type=module", "-e", probe], { cwd: ingestRoot, encoding: "utf8", timeout: 20_000 });
  expect(child.stderr).toBe("");
  expect(JSON.parse(child.stdout)).toEqual({ top: "object", inner: "function", constructs: true });
}

/** R8 — the values bacserv sent in spike S4 decode to our terms. */
export function assertTheS4CapturedValuesDecode(): void {
  // `values[].value` of the captured AV 1 notification (s4-results.md).
  expect(decodeBacnetDatum([{ type: 4, value: 0 }])).toEqual({ kind: "number", value: 0 });
  expect(decodeBacnetDatum([{ type: 8, value: { value: [0], bitsUsed: 4 } }])).toEqual({
    kind: "flags",
    inAlarm: false,
    fault: false,
    overridden: false,
    outOfService: false,
  });
  // Binary present value is enumerated (9), multi-state unsigned (2); the Device read an object id (12).
  expect(decodeBacnetDatum([{ type: 9, value: 1 }])).toEqual({ kind: "number", value: 1 });
  expect(decodeBacnetDatum([{ type: 2, value: 3 }])).toEqual({ kind: "number", value: 3 });
  expect(decodeBacnetDatum([{ type: 12, value: { type: 8, instance: 1234 } }])).toEqual({
    kind: "object",
    objectType: "device",
    objectInstance: 1234,
  });
  // A per-property error in an RPM acknowledgement is type 105 (spike S3).
  expect(decodeBacnetDatum([{ type: 105, value: { errorClass: 1, errorCode: 31 } }])).toEqual({
    kind: "property-error",
    errorClass: 1,
    errorCode: 31,
  });
  // Bit 3 is out-of-service; bit 2 overridden; bit 0 in-alarm.
  expect(decodeBacnetDatum([{ type: 8, value: { value: [0b1101], bitsUsed: 4 } }])).toEqual({
    kind: "flags",
    inAlarm: true,
    fault: false,
    overridden: true,
    outOfService: true,
  });
  expect(decodeBacnetDatum([{ type: 7, value: "text" }])).toEqual({ kind: "other" });
  expect(decodeBacnetDatum([])).toEqual({ kind: "other" });
}
