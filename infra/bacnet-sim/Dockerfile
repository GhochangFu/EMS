# The BACnet/IP simulator for the local stack (F1.3, ADR 0143 decision 17, plan PR 10).
#
# `bacserv` from bacnet-stack, built from the pinned release tag below, plus the
# value driver `drive-values.sh` in the same container. The repository's own
# Dockerfile builds 1.0.0, so this one is ours. LOCAL ONLY: CI never builds it
# (plan M13, ruling P10 (a)); `tests/f4.61-ingest-network-isolation.test.ts`
# pins the tag and the commit hash below by text.
#
# Build (from the repository root):
#   docker build -t bacnet-sim -f infra/bacnet-sim/Dockerfile infra/bacnet-sim
#
# Pinned by tag AND commit hash (owner ruling P10 amended 2026-12-03): the
# build fetches the tag shallowly and stops unless it resolves to
# BACNET_STACK_COMMIT, so a moved or replaced tag fails the build. git exists
# in this build stage only.
FROM debian:bookworm-slim AS build

ARG BACNET_STACK_TAG=bacnet-stack-1.7.0
ARG BACNET_STACK_COMMIT=03acade70f4586b4f9aacd77c13d63f6192a021c

RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential ca-certificates git \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /src
RUN git init -q . \
 && git fetch --depth 1 https://github.com/bacnet-stack/bacnet-stack "refs/tags/${BACNET_STACK_TAG}" \
 && test "$(git rev-parse 'FETCH_HEAD^{commit}')" = "${BACNET_STACK_COMMIT}" \
 && git checkout --detach "${BACNET_STACK_COMMIT}"

# `server` is `bacserv`; `writepropm` is `bacwpm`, the one write tool, used only
# by drive-values.sh. Both land in ./bin.
RUN make -s server \
 && make -s writepropm \
 && test -x bin/bacserv && test -x bin/bacwpm

FROM debian:bookworm-slim AS runtime

COPY --from=build /src/bin/bacserv /src/bin/bacwpm /usr/local/bin/
COPY drive-values.sh /usr/local/bin/drive-values.sh
RUN chmod 0755 /usr/local/bin/drive-values.sh \
 && useradd -r -u 10001 -s /usr/sbin/nologin bacnet

# Non-root: UDP 47808 (bacserv) and 47809 (the write tool) are above 1024.
USER 10001

# No EXPOSE and no published port: the ingest host reaches UDP 47808 over the
# internal `bacnet-sim` network alone (docker-proxy drops BACnet/IP UDP across
# a published port, ADR 0143 decision 17).
CMD ["/usr/local/bin/drive-values.sh"]
