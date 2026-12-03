import bacnet, {
  ApplicationTag,
  ASN1_ARRAY_ALL,
  ConfirmedServiceChoice,
  NpduControlPriority,
  ObjectType,
  PduType,
  PropertyIdentifier,
} from "@bacnet-js/client";
import { encodeAbort } from "@bacnet-js/client/dist/lib/apdu.js";
import { encode as encodeNpdu } from "@bacnet-js/client/dist/lib/npdu.js";
import type { BacnetObjectType } from "@bms/shared/ingest";

import {
  BACNET_WILDCARD_INSTANCE,
  BacnetLibraryTransport,
  realBacnetSocketFactory,
  type BacnetSocketFactory,
} from "../adapters/bacnet-transport.js";

/**
 * A BACnet/IP device for tests (`F1.3` plan P6, T6.5): a second client of the
 * pinned library on its own socket, answering ReadPropertyMultiple,
 * ReadProperty and SubscribeCOV from an object table, and sending unconfirmed
 * COV notifications on demand. ADR 0143 lets this file and
 * `adapters/bacnet-transport.ts` import the library, and no other
 * (`tests/f1.3-bacnet-read-only.test.ts` holds it by name).
 *
 * It listens on `127.0.0.1` and an ephemeral port by default, **never on
 * 47808**: the library drops a service request whose sender string is exactly
 * `"127.0.0.1"`, which is how a loopback peer on 47808 is spelled (spike S2).
 * It never ships: `tsconfig.build.json` excludes `src/testing/**`, and
 * `tests/repo-invariants.test.ts` refuses a runtime import of it.
 *
 * A Reject or an Abort cannot be sent through the library's API, so `refuse`
 * builds one by hand from the library's own encoders (spike S3).
 */

/** The class, under Node's ESM interop (`.default`, spike S1) or Vite's (the class itself). */
const libraryDefault: unknown = bacnet;
const BACnetClient: typeof bacnet.default =
  typeof libraryDefault === "function" ? (libraryDefault as typeof bacnet.default) : bacnet.default;

const OBJECT_TYPE_IDS: Readonly<Record<BacnetObjectType, number>> = {
  "analog-input": ObjectType.ANALOG_INPUT,
  "analog-output": ObjectType.ANALOG_OUTPUT,
  "analog-value": ObjectType.ANALOG_VALUE,
  "binary-input": ObjectType.BINARY_INPUT,
  "binary-output": ObjectType.BINARY_OUTPUT,
  "binary-value": ObjectType.BINARY_VALUE,
  "multi-state-input": ObjectType.MULTI_STATE_INPUT,
  "multi-state-output": ObjectType.MULTI_STATE_OUTPUT,
  "multi-state-value": ObjectType.MULTI_STATE_VALUE,
};

export type BacnetTestFlags = { inAlarm?: boolean; fault?: boolean; overridden?: boolean; outOfService?: boolean };

export type BacnetTestObject = {
  readonly objectType: BacnetObjectType;
  readonly objectInstance: number;
  presentValue: number;
  statusFlags?: BacnetTestFlags;
};

/** How the device answers a ReadPropertyMultiple. */
export type BacnetTestAnswer =
  | { readonly kind: "values" }
  | { readonly kind: "silent" }
  | { readonly kind: "error"; readonly errorClass: number; readonly errorCode: number }
  | { readonly kind: "abort"; readonly reason: number };

export type BacnetTestSubscription = {
  readonly processId: number;
  readonly objectType: number;
  readonly objectInstance: number;
  readonly subscriber: string;
  readonly lifetime: number;
};

export type BacnetTestRequest =
  | { readonly service: "readPropertyMultiple"; readonly objects: number }
  | { readonly service: "readProperty"; readonly objectType: number; readonly property: number }
  | { readonly service: "subscribeCov"; readonly processId: number; readonly cancel: boolean };

export type BacnetTestDevice = {
  readonly port: number;
  readonly objects: BacnetTestObject[];
  /** Every request received, in order. */
  readonly requests: BacnetTestRequest[];
  /** The live subscriptions, by process id. */
  readonly subscriptions: Map<number, BacnetTestSubscription>;
  /** How the next ReadPropertyMultiple is answered. Mutable. */
  answer: BacnetTestAnswer;
  /** When true, nothing is answered at all. */
  silent: boolean;
  /** Who sent each ReadPropertyMultiple, and its invoke id, in order: what a forger would need. */
  readonly rpmSenders: { readonly sender: string; readonly invokeId: number }[];
  /**
   * Sends a ReadPropertyMultiple acknowledgement with every object's values to
   * `receiver` under `invokeId`, unasked: a forged reply from this device's
   * address, for the transport's peer filter (PR 6 security review B1).
   */
  replyAs(receiver: string, invokeId: number): void;
  /** Sends an unconfirmed COV notification for one object to each of its subscribers. */
  notify(objectType: BacnetObjectType, objectInstance: number): void;
  close(): Promise<void>;
};

export type BacnetTestDeviceOptions = {
  readonly deviceInstance: number;
  readonly objects: BacnetTestObject[];
  readonly bindAddress?: string;
  readonly port?: number;
  readonly socketFactory?: BacnetSocketFactory;
};

const flagsBits = (flags: BacnetTestFlags = {}) =>
  (flags.inAlarm ? 1 : 0) | (flags.fault ? 2 : 0) | (flags.overridden ? 4 : 0) | (flags.outOfService ? 8 : 0);

function presentValueOf(object: BacnetTestObject) {
  if (object.objectType.startsWith("analog")) return { type: ApplicationTag.REAL, value: object.presentValue };
  if (object.objectType.startsWith("binary")) return { type: ApplicationTag.ENUMERATED, value: object.presentValue };
  return { type: ApplicationTag.UNSIGNED_INTEGER, value: object.presentValue };
}

const statusFlagsOf = (object: BacnetTestObject) => ({
  type: ApplicationTag.BIT_STRING,
  value: { bitsUsed: 4, value: [flagsBits(object.statusFlags)] },
});

export async function startBacnetTestDevice(options: BacnetTestDeviceOptions): Promise<BacnetTestDevice> {
  const socket = (options.socketFactory ?? realBacnetSocketFactory)();
  const transport = new BacnetLibraryTransport(socket, options.bindAddress ?? "127.0.0.1", options.port ?? 0);
  const listening = new Promise<void>((resolve, reject) => {
    socket.onListening(resolve);
    socket.onError(reject);
  });
  const client = new BACnetClient({ transport });
  client.on("error", () => undefined);
  await listening;

  const find = (type: number, instance: number) =>
    device.objects.find((o) => OBJECT_TYPE_IDS[o.objectType] === type && o.objectInstance === instance);

  const refuse = (receiver: { address?: string }, invokeId: number, reason: number) => {
    const buffer = { buffer: Buffer.alloc(1482), offset: 4 };
    encodeNpdu(buffer, NpduControlPriority.NORMAL_MESSAGE, receiver);
    encodeAbort(buffer, PduType.ABORT | 1, invokeId, reason);
    client.sendBvlc(receiver, buffer);
  };

  const device: BacnetTestDevice = {
    port: socket.localPort(),
    objects: options.objects,
    requests: [],
    subscriptions: new Map(),
    answer: { kind: "values" },
    silent: false,
    rpmSenders: [],
    replyAs(receiver, invokeId) {
      client.readPropertyMultipleResponse(
        { address: receiver },
        invokeId,
        device.objects.map((object) => ({
          objectId: { type: OBJECT_TYPE_IDS[object.objectType], instance: object.objectInstance },
          values: [
            { property: { id: PropertyIdentifier.PRESENT_VALUE, index: ASN1_ARRAY_ALL }, value: [presentValueOf(object)] },
            { property: { id: PropertyIdentifier.STATUS_FLAGS, index: ASN1_ARRAY_ALL }, value: [statusFlagsOf(object)] },
          ],
        })),
      );
    },
    notify(objectType, objectInstance) {
      const object = find(OBJECT_TYPE_IDS[objectType], objectInstance);
      if (object === undefined) return;
      for (const sub of device.subscriptions.values()) {
        if (sub.objectType !== OBJECT_TYPE_IDS[objectType] || sub.objectInstance !== objectInstance) continue;
        client.unconfirmedCOVNotification(
          { address: sub.subscriber },
          sub.processId,
          options.deviceInstance,
          { type: sub.objectType, instance: sub.objectInstance },
          sub.lifetime,
          [
            { property: { id: PropertyIdentifier.PRESENT_VALUE }, value: [presentValueOf(object)] },
            { property: { id: PropertyIdentifier.STATUS_FLAGS }, value: [statusFlagsOf(object)] },
          ],
        );
      }
    },
    close: async () => {
      client.close();
    },
  };

  client.on("readPropertyMultiple", (content) => {
    const receiver = content.header?.sender ?? {};
    const invokeId = content.invokeId ?? 0;
    const specs = content.payload.properties;
    device.requests.push({ service: "readPropertyMultiple", objects: specs.length });
    device.rpmSenders.push({ sender: receiver.address ?? "", invokeId });
    if (device.silent || device.answer.kind === "silent") return;
    if (device.answer.kind === "error") {
      client.errorResponse(receiver, ConfirmedServiceChoice.READ_PROPERTY_MULTIPLE, invokeId, device.answer.errorClass, device.answer.errorCode);
      return;
    }
    if (device.answer.kind === "abort") {
      refuse(receiver, invokeId, device.answer.reason);
      return;
    }
    client.readPropertyMultipleResponse(
      receiver,
      invokeId,
      specs.map((spec) => {
        const object = find(spec.objectId.type, spec.objectId.instance);
        return {
          objectId: spec.objectId,
          values: spec.properties.map((property) => ({
            property,
            value:
              object === undefined
                ? [{ type: ApplicationTag.ERROR, value: { type: "BacnetError", errorClass: 1, errorCode: 31 } }]
                : property.id === PropertyIdentifier.STATUS_FLAGS
                  ? [statusFlagsOf(object)]
                  : [presentValueOf(object)],
          })),
        };
      }),
    );
  });

  client.on("readProperty", (content) => {
    const receiver = content.header?.sender ?? {};
    const invokeId = content.invokeId ?? 0;
    const { objectId, property } = content.payload;
    device.requests.push({ service: "readProperty", objectType: objectId.type, property: property.id });
    if (device.silent) return;
    if (objectId.type === ObjectType.DEVICE && property.id === PropertyIdentifier.OBJECT_IDENTIFIER) {
      if (objectId.instance === BACNET_WILDCARD_INSTANCE || objectId.instance === options.deviceInstance) {
        client.readPropertyResponse(receiver, invokeId, objectId, property, [
          { type: ApplicationTag.OBJECTIDENTIFIER, value: { type: ObjectType.DEVICE, instance: options.deviceInstance } },
        ]);
        return;
      }
    }
    const object = find(objectId.type, objectId.instance);
    if (object === undefined) {
      client.errorResponse(receiver, ConfirmedServiceChoice.READ_PROPERTY, invokeId, 1, 31);
      return;
    }
    client.readPropertyResponse(receiver, invokeId, objectId, property, [
      property.id === PropertyIdentifier.STATUS_FLAGS ? statusFlagsOf(object) : presentValueOf(object),
    ]);
  });

  client.on("subscribeCov", (content) => {
    const receiver = content.header?.sender ?? {};
    const invokeId = content.invokeId ?? 0;
    const payload = content.payload;
    // The decoder sets `cancellationRequest` at runtime; the library's types omit it.
    const cancel = (payload as { cancellationRequest?: unknown }).cancellationRequest === true;
    device.requests.push({ service: "subscribeCov", processId: payload.subscriberProcessId, cancel });
    if (device.silent) return;
    const { type, instance } = payload.monitoredObjectId;
    if (find(type, instance) === undefined) {
      client.errorResponse(receiver, ConfirmedServiceChoice.SUBSCRIBE_COV, invokeId, 1, 31);
      return;
    }
    if (cancel) {
      device.subscriptions.delete(payload.subscriberProcessId);
    } else {
      device.subscriptions.set(payload.subscriberProcessId, {
        processId: payload.subscriberProcessId,
        objectType: type,
        objectInstance: instance,
        subscriber: receiver.address ?? "",
        lifetime: payload.lifetime,
      });
    }
    client.simpleAckResponse(receiver, ConfirmedServiceChoice.SUBSCRIBE_COV, invokeId);
  });

  return device;
}
