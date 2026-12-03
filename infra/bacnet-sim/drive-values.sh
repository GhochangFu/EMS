#!/bin/sh
# The BACnet simulator's value driver (ADR 0143 decision 17, plan PR 10).
#
# Starts `bacserv` (bacnet-stack 1.7.0) and then, every BACNET_SIM_STEP_S
# seconds, writes a changing present value to its writable objects, because
# `bacserv`'s objects never change by themselves: without this, COV fires once
# at subscribe and stays silent (spike S5/S4).
#
# What may be written (spike S5, bacnet-stack-1.7.0, out-of-service false):
#   accepted   analog-output, analog-value, binary-output, binary-value,
#              multi-state-output, multi-state-value  (instance 1 of each)
#   refused    analog-input, binary-input, multi-state-input  (write-access-denied)
# so the three inputs stay static and are poll-only points in the demo profile.
# Present-value tags: real = 4 (analog), enumerated = 9 (binary: 0/1),
# unsigned = 2 (multi-state: 1..3, `number-of-states` is 3). Analog COV
# increment is 1.0 on every analog object, so each analog step is at least 25.
#
# Priority 16 is written explicitly: the outputs keep a priority array and take
# the lowest priority when none is sent; the values have none and ignore it.
#
# These writes are the simulator's own. They never come from, and never pass
# through, the ingest adapter, which is read-only (decision 17).
#
# The write tool sits in the same container as `bacserv`, so it needs a UDP
# port of its own: BACNET_IP_PORT=47809 (the server holds 47808), with
# BACNET_IP_BROADCAST_PORT=47808 so its Who-Is reaches the server. It finds the
# server by device instance (Who-Is / I-Am), not by address.
#
# Environment (defaults in brackets):
#   BACNET_SIM_DEVICE    device instance of the simulator [1234]
#   BACNET_SIM_STEP_S    seconds between steps [3]
#   BACNET_SIM_BIN_DIR   where `bacserv` and the write tool live [/usr/local/bin]
#   BACNET_SIM_START     1 starts `bacserv` here, 0 uses one already running [1]
#   BACNET_SIM_STEPS     steps to run, 0 = until stopped [0]
#   BACNET_IFACE         the network interface the tools bind [eth0]

set -u

DEVICE="${BACNET_SIM_DEVICE:-1234}"
STEP="${BACNET_SIM_STEP_S:-3}"
BIN="${BACNET_SIM_BIN_DIR:-/usr/local/bin}"
START="${BACNET_SIM_START:-1}"
STEPS="${BACNET_SIM_STEPS:-0}"

# The integer settings are checked once, here, before anything starts.
for setting in "$DEVICE" "$STEP" "$STEPS"; do
  case "$setting" in
    '' | *[!0-9]*)
      echo "drive-values: BACNET_SIM_DEVICE, BACNET_SIM_STEP_S and BACNET_SIM_STEPS must be non-negative integers" >&2
      exit 2
      ;;
  esac
done
case "$START" in
  0 | 1) ;;
  *)
    echo "drive-values: BACNET_SIM_START must be 0 or 1" >&2
    exit 2
    ;;
esac

export BACNET_IFACE="${BACNET_IFACE:-eth0}"
export BACNET_IP_PORT=47809
export BACNET_IP_BROADCAST_PORT=47808
export BACNET_APDU_TIMEOUT=1500

SERVER_PID=""
# Installed unconditionally; it kills the server only when this script started one.
trap '[ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null; exit 0' TERM INT
if [ "$START" = "1" ]; then
  # The server keeps the default port 47808; it takes no BACNET_IP_PORT here.
  # Its stdout is one "WPM: Sending Ack!" line per write; errors stay on stderr.
  (unset BACNET_IP_PORT BACNET_IP_BROADCAST_PORT; exec "$BIN/bacserv" "$DEVICE" "BACnet-Sim" >/dev/null) &
  SERVER_PID=$!
  sleep 1
fi

# write <object-type> <tag> <value>: present-value of instance 1 at priority 16.
write() {
  timeout 10 "$BIN/bacwpm" "$DEVICE" "$1" 1 85 16 "$2" "$3" >/dev/null 2>&1 \
    || echo "drive-values: write $1 1 = $3 failed" >&2
}

i=0
while :; do
  # A server that died takes the container with it, so compose shows it.
  if [ -n "$SERVER_PID" ] && ! kill -0 "$SERVER_PID" 2>/dev/null; then
    echo "drive-values: bacserv exited" >&2
    exit 1
  fi
  phase=$((i % 8))
  case "$phase" in
    0) av=0 ;; 1) av=25 ;; 2) av=50 ;; 3) av=75 ;;
    4) av=100 ;; 5) av=75 ;; 6) av=50 ;; *) av=25 ;;
  esac
  ao=$((100 - av))
  bin=$((i % 2))
  ms=$((i % 3 + 1))
  write analog-value 4 "$av"
  write analog-output 4 "$ao"
  write binary-value 9 "$bin"
  write binary-output 9 $((1 - bin))
  write multi-state-value 2 "$ms"
  write multi-state-output 2 $((4 - ms))
  i=$((i + 1))
  if [ "$STEPS" -gt 0 ] && [ "$i" -ge "$STEPS" ]; then
    break
  fi
  sleep "$STEP" &
  wait $!
done

if [ -n "$SERVER_PID" ]; then
  kill "$SERVER_PID" 2>/dev/null
  wait "$SERVER_PID" 2>/dev/null
fi
exit 0
