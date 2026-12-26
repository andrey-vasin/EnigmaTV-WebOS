#!/bin/sh
set -eu
cd "$(dirname "$0")"
out=../builds/enigma-tv-keenetic.tar.gz
mkdir -p ../builds
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/etc/init.d" "$tmp/share/licenses/enigma-tv"
go mod verify
go test ./...
go vet ./...
CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -trimpath -ldflags="-s -w" -o "$tmp/bin/enigma-tv" .
install -m 755 S99enigma doinstall "$tmp/etc/init.d"
cp "$(go env GOROOT)/LICENSE" "$tmp/share/licenses/enigma-tv/go.txt"
cp "$(go list -m -f '{{.Dir}}' github.com/gorilla/websocket)/LICENSE" "$tmp/share/licenses/enigma-tv/websocket.txt"
tar --format=ustar --owner=0 --group=0 -czf "$out" -C "$tmp" bin etc share
tar -tzf "$out"
