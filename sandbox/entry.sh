#!/bin/sh
set -eu
# Docker clients can otherwise inject authenticated proxy URLs into submissions.
unset HTTP_PROXY HTTPS_PROXY ALL_PROXY NO_PROXY FTP_PROXY http_proxy https_proxy all_proxy no_proxy ftp_proxy
# Rootless daemons may silently ignore resource flags. Check actual cgroup v2
# limits before reading any source, compiling, or starting the test process.
refuse() {
    echo "Sandbox limits unavailable. Enable cgroup v2 CPU, memory and PID limits in Docker." >&2
    exit 125
}
cg=/sys/fs/cgroup
[ "$(id -u)" = 65534 ] || refuse
[ "$(cat "$cg/memory.max")" = 805306368 ] || refuse
[ "$(cat "$cg/pids.max")" = 96 ] || refuse
[ "$(cat "$cg/cpu.max")" = "100000 100000" ] || refuse
cd /tmp
cp -R /opt/cache /tmp/cache
mkdir /tmp/src
cd /tmp/src
tar -xf - --no-same-owner
case "$1" in
  run) exec timeout -k 1s 16s go run main.go ;;
  test) shift; exec timeout -k 1s 16s go test -json -vet=off -count=1 -timeout=4s "$@" . ;;
  *) exit 125 ;;
esac
