package main

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

func TestSession(t *testing.T) {
	for _, test := range []string{"pair", "resume", "other TV", "power unsupported", "wake", "manual exit"} {
		t.Run(test, func(t *testing.T) {
			up := websocket.Upgrader{}
			calls := make(chan string, 16)
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				ws, e := up.Upgrade(w, r, nil)
				if e != nil {
					t.Error(e)
					return
				}
				defer ws.Close()
				for {
					var req struct {
						ID, Type, URI string
						Payload       object
					}
					if ws.ReadJSON(&req) != nil {
						return
					}
					typ := "response"
					payload := object{"returnValue": true}
					if req.Type == "hello" {
						typ = "hello"
						payload["deviceUUID"] = "first"
					} else if req.Type == "register" {
						if test == "other TV" {
							t.Error("wrong TV received credentials")
						}
						if test == "pair" {
							ws.WriteJSON(object{"type": "response", "id": "reg", "payload": object{"pairingType": "PROMPT"}})
						} else if req.Payload["client-key"] != "test-key" {
							t.Error("missing existing key")
						}
						typ = "registered"
						payload["client-key"] = "test-key"
					} else {
						calls <- req.URI
						switch req.URI {
						case prefix + powerURI:
							if test == "power unsupported" {
								typ = "error"
							} else {
								payload["state"] = "Active"
							}
						case prefix + frontURI:
							payload["appId"] = "other"
						case prefix + "system.launcher/launch":
							if req.Payload["id"] != appID {
								t.Error("wrong launch target")
							}
							payload["id"] = appID
						default:
							t.Error("unexpected request")
						}
					}
					if ws.WriteJSON(object{"type": typ, "id": req.ID, "payload": payload}) != nil {
						return
					}
					if req.URI == prefix+"system.launcher/launch" || test == "manual exit" && req.URI == prefix+powerURI {
						return
					}
				}
			}))
			defer srv.Close()
			ws, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(srv.URL, "http"), nil)
			if err != nil {
				t.Fatal(err)
			}
			defer ws.Close()
			c := client{ws: ws}
			a := auth{"first", "test-key"}
			if test == "pair" {
				a = auth{}
			}
			if test == "other TV" {
				a.Device = "second"
			}
			e := c.register(&a, test == "pair")
			if test == "other TV" {
				if !errors.Is(e, wrongTV) {
					t.Error("identity check")
				}
				return
			}
			if e != nil || a.Device != "first" || a.Key != "test-key" {
				t.Fatal("pairing")
			}
			s := cycle{}
			if test == "wake" {
				s.armed = true
				s.ready = time.Now().Add(-4 * time.Second)
			}
			e = c.watch(&s, test != "wake" && test != "manual exit")
			if e != nil && test != "wake" && test != "manual exit" {
				t.Fatal(e)
			}
			launches := 0
			for len(calls) > 0 {
				if <-calls == prefix+"system.launcher/launch" {
					launches++
				}
			}
			if test == "wake" && launches != 1 || test != "wake" && launches != 0 {
				t.Errorf("%d launches", launches)
			}
		})
	}
}
