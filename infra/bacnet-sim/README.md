# BACnet/IP simulator (`F1.3`, ADR 0143 decision 17)

`bacserv` (bacnet-stack, built from the pinned tag `bacnet-stack-1.7.0`, commit
`03acade70f4586b4f9aacd77c13d63f6192a021c`) as BACnet/IP device instance 1234,
plus `drive-values.sh`, a small value driver in the same container. Compose
service `bacnet-sim`, profile `bacnet`, internal network `bacnet-sim` shared
with `ingest` alone, no published port, no database URL. How to start it and
bind a demo RTU: `docs/local-setup.md`.

**Local only.** It is a C build and a GitHub download, so CI never builds it
(plan ruling P10 (a)); `tests/f4.61-ingest-network-isolation.test.ts` pins the
tag, the SHA-256 and the compose shape by text, and nothing runs the image.

## The digest (owed once)

The Dockerfile verifies the downloaded archive with `sha256sum -c` against
`BACNET_STACK_SHA256`. While that line carries the marker
`OWED-COMPUTE-BEFORE-BUILD` the build stops there, on purpose. Compute the value
once, on a machine that can reach GitHub, and replace the marker:

```bash
curl -fsSL https://github.com/bacnet-stack/bacnet-stack/archive/refs/tags/bacnet-stack-1.7.0.tar.gz | sha256sum
```

Never take a digest from a mirror or from a `git archive`: GitHub's tag archive
is the artefact the Dockerfile downloads.

## What `bacserv` serves (spike S5, 1.7.0)

Device instance is the first argument (`bacserv 1234 BACnet-Sim`); the device
answers a Device read with the wildcard instance 4194303. The object list holds
one of each BACnet object type the demo stack creates, instance 1, plus Device
1234; those the adapter reads are the nine below. `bacserv` listens on UDP
47808 and its objects never change by themselves.

| Object | Instance | Writable present value | COV | Units |
|---|---|---|---|---|
| analog-input | 1 | no (write-access-denied) | yes | percent |
| analog-output | 1 | yes, priority array | yes | no-units |
| analog-value | 1 | yes | yes | percent |
| binary-input | 1 | no | yes | |
| binary-output | 1 | yes, priority array | yes | |
| binary-value | 1 | yes | yes | |
| multi-state-input | 1 | no | yes | 3 states |
| multi-state-output | 1 | yes, priority array | yes | 3 states |
| multi-state-value | 1 | yes | yes | 3 states |

Out-of-service is false on all of them. The COV increment is 1.0 on every analog
object. At most 128 subscriptions are held, shared by every subscriber; a full
table answers error class 3, code 19 (no space to add list element).

## The driver

`drive-values.sh` starts `bacserv`, then every `BACNET_SIM_STEP_S` seconds (3)
writes the six writable objects through `bacwpm` (the one write tool in the
image) at priority 16. The tool shares the container, so it binds
`BACNET_IP_PORT=47809` (the server holds 47808) with
`BACNET_IP_BROADCAST_PORT=47808` so its Who-Is reaches the server, and finds the
device by instance (`BACNET_SIM_DEVICE`, 1234). The writes are the simulator's
own: they never come from, and never pass through, the adapter, which is
read-only; no file outside this directory may name the tool (the static test
checks).

| Variable | Default | Meaning |
|---|---|---|
| `BACNET_SIM_DEVICE` | 1234 | the device instance |
| `BACNET_SIM_STEP_S` | 3 | seconds between steps |
| `BACNET_SIM_BIN_DIR` | /usr/local/bin | where `bacserv` and `bacwpm` are |
| `BACNET_SIM_START` | 1 | 0 uses a `bacserv` already running |
| `BACNET_SIM_STEPS` | 0 | steps to run, 0 = until stopped |
| `BACNET_IFACE` | eth0 | interface the tools bind |

If `bacserv` exits the script exits 1 and the container stops.

## Build and check by hand

```bash
docker build -t bacnet-sim -f infra/bacnet-sim/Dockerfile infra/bacnet-sim
docker run --rm -d --name bacnet-sim-try bacnet-sim
docker logs bacnet-sim-try            # silent while healthy
docker rm -f bacnet-sim-try
```
