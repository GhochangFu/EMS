# The BACnet/IP simulator for the local stack (F1.3, ADR 0143 decision 17, plan PR 10).
#
# `bacserv` from bacnet-stack, built from the pinned release tag below, plus the
# value driver `drive-values.sh` in the same container. The repository's own
# Dockerfile builds 1.0.0, so this one is ours. LOCAL ONLY: CI never builds it
# (plan M13, ruling P10 (a)); `tests/f4.61-ingest-network-isolation.test.ts`
# pins the tag and the digest below by text.
#
# Build (from the repository root):
#   docker build -t bacnet-sim -f infra/bacnet-sim/Dockerfile infra/bacnet-sim
#
# BACNET_STACK_SHA256 is the SHA-256 of the archive GitHub serves for the tag.
# When it is the marker OWED-COMPUTE-BEFORE-BUILD the build stops at
# `sha256sum -c` (fail closed): compute it once and replace the marker:
#   curl -fsSL https://github.com/bacnet-stack/bacnet-stack/archive/refs/tags/bacnet-stack-1.7.0.tar.gz | sha256sum
# (tag bacnet-stack-1.7.0 is commit 03acade70f4586b4f9aacd77c13d63f6192a021c).
FROM debian:bookworm-slim AS build

ARG BACNET_STACK_TAG=bacnet-stack-1.7.0
ARG BACNET_STACK_SHA256=OWED-COMPUTE-BEFORE-BUILD

RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /src
RUN curl -fsSL -o bacnet-stack.tar.gz \
      "https://github.com/bacnet-stack/bacnet-stack/archive/refs/tags/${BACNET_STACK_TAG}.tar.gz" \
 && echo "${BACNET_STACK_SHA256}  bacnet-stack.tar.gz" | sha256sum -c - \
 && tar -xzf bacnet-stack.tar.gz --strip-components=1 \
 && rm bacnet-stack.tar.gz

# `server` is `bacserv`; `writepropm` is `bacwpm`, the one write tool, used only
# by drive-values.sh. Both land in ./bin.
RUN make -s server \
 && make -s writepropm \
 && test -x bin/bacserv && test -x bin/bacwpm

FROM debian:bookworm-slim AS runtime

COPY --from=build /src/bin/bacserv /src/bin/bacwpm /usr/local/bin/
COPY drive-values.sh /usr/local/bin/drive-values.sh
RUN chmod 0755 /usr/local/bin/drive-values.sh

# No EXPOSE and no published port: the ingest host reaches UDP 47808 over the
# internal `bacnet-sim` network alone (docker-proxy drops BACnet/IP UDP across
# a published port, ADR 0143 decision 17).
CMD ["/usr/local/bin/drive-values.sh"]
