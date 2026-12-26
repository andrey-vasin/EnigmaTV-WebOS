#!/bin/sh
# Extract only the shell and dependencies from Keenetic's documented AArch64 installer.
set -eu
cd "$(dirname "$0")"
mkdir -p ../builds
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
curl -fsSL --max-time 60 https://bin.entware.net/aarch64-k3.10/installer/aarch64-installer.tar.gz -o "$tmp/installer.tgz"
tar -C "$tmp" -xzf "$tmp/installer.tgz" bin/busybox bin/sh bin/mkdir bin/chmod bin/readlink bin/sleep bin/rm lib/ld-2.27.so lib/ld-linux-aarch64.so.1 lib/libc.so.6 lib/libc-2.27.so lib/libm.so.6 lib/libm-2.27.so lib/libgcc_s.so.1
test -f "$tmp/lib/libgcc_s.so.1"
readelf -d "$tmp/bin/busybox" | grep -E 'NEEDED|RPATH|RUNPATH'
tar --format=ustar --owner=0 --group=0 -czf ../builds/enigma-shell.tar.gz -C "$tmp" bin lib
tar -tvzf ../builds/enigma-shell.tar.gz
