// Enigma TV local launcher for Keenetic. No listeners or internet services.
package main

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"os"
	"path/filepath"
	"time"

	"github.com/gorilla/websocket"
)

const appID = "ru.e2tv.webos"
const prefix = "ssap://"
const powerURI = "com.webos.service.tvpower/power/getPowerState"
const frontURI = "com.webos.applicationManager/getForegroundAppInfo"

type object map[string]any
type auth struct{ Device, Key string }
type message struct {
	ID      string
	Type    string
	Error   string
	Payload struct {
		DeviceUUID  string
		ClientKey   string `json:"client-key"`
		AppID       string
		ID          string
		State       string
		Processing  string
		ReturnValue bool
	}
}
type client struct {
	ws     *websocket.Conn
	serial int
}

var needsPair = errors.New("TV approval required")
var wrongTV = errors.New("TV identity differs")
var denied = errors.New("request denied")

func (c *client) recv(d time.Time) (message, error) {
	var r message
	c.ws.SetReadDeadline(d)
	err := c.ws.ReadJSON(&r)
	return r, err
}
func (c *client) send(m object) error {
	c.ws.SetWriteDeadline(time.Now().Add(4 * time.Second))
	return c.ws.WriteJSON(m)
}
func (c *client) register(a *auth, pair bool) error {
	if err := c.send(object{"type": "hello", "id": "hello", "payload": object{"appName": "Enigma TV LAN", "deviceName": "Enigma TV LAN", "appVersion": "1.0"}}); err != nil {
		return err
	}
	h, err := c.recv(time.Now().Add(5 * time.Second))
	if err != nil {
		return err
	}
	if h.Type != "hello" || h.Payload.DeviceUUID == "" || a.Device != "" && a.Device != h.Payload.DeviceUUID {
		return wrongTV
	}
	if a.Key == "" && !pair {
		return needsPair
	}
	p := object{"pairingType": "PROMPT", "manifest": object{"manifestVersion": 1, "localizedAppNames": object{"": "Enigma TV LAN"}, "permissions": []string{"LAUNCH", "READ_RUNNING_APPS", "READ_POWER_STATE"}}}
	if a.Key != "" {
		p["client-key"] = a.Key
	}
	if err = c.send(object{"id": "reg", "type": "register", "payload": p}); err != nil {
		return err
	}
	d := time.Now().Add(8 * time.Second)
	if pair {
		d = time.Now().Add(75 * time.Second)
	}
	for {
		r, e := c.recv(d)
		if e != nil {
			return e
		}
		if r.Type == "registered" {
			if r.Payload.ClientKey != "" {
				a.Key = r.Payload.ClientKey
			}
			if a.Key == "" {
				return needsPair
			}
			a.Device = h.Payload.DeviceUUID
			return nil
		}
		if r.Type == "error" || !pair {
			return needsPair
		}
		log.Print("Confirm Enigma TV LAN on the LG")
	}
}

func (c *client) call(uri string, payload object) (message, error) {
	c.serial++
	id := fmt.Sprint(c.serial)
	if err := c.send(object{"type": "request", "uri": prefix + uri, "id": id, "payload": payload}); err != nil {
		return message{}, err
	}
	deadline := time.Now().Add(6 * time.Second)
	for {
		r, err := c.recv(deadline)
		if err != nil {
			return r, err
		}
		if r.ID != id {
			continue
		}
		if r.Type == "error" || r.Error != "" {
			return r, denied
		}
		return r, nil
	}
}

func saveAuth(path string, a auth) error {
	b, err := json.Marshal(a)
	if err != nil {
		return err
	}
	f, err := os.CreateTemp(filepath.Dir(path), ".pair-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	if _, err = f.Write(b); err != nil {
		f.Close()
		return err
	}
	if err = f.Close(); err != nil {
		return err
	}
	return os.Rename(f.Name(), path)
}

func (c *client) watch(s *cycle, probe bool) error {
	power := true
	for {
		state, processing := "", ""
		if power {
			r, e := c.call(powerURI, object{})
			if e == denied || e == nil && r.Payload.State == "" {
				power = false
				log.Print("Power state unavailable, observing TV connection")
			}
			if e != nil && e != denied {
				return e
			}
			state, processing = r.Payload.State, r.Payload.Processing
		}
		if !power {
			state = "Active"
		}
		open := false
		if state == "Active" && (!power || probe || s.armed || !s.disconnected.IsZero()) {
			r, e := c.call(frontURI, object{})
			if e != nil {
				return e
			}
			open = r.Payload.AppID == appID
		}
		if probe {
			log.Printf("Connected. Power query supported: %t, active: %t, Enigma foreground: %t", power, state == "Active", open)
			return nil
		}
		if s.observe(time.Now(), state, processing, open) {
			r, e := c.call("system.launcher/launch", object{"id": appID})
			if e != nil {
				return e
			}
			if !r.Payload.ReturnValue || r.Payload.ID != "" && r.Payload.ID != appID {
				return denied
			}
			log.Print("LG accepted Enigma TV launch")
		}
		time.Sleep(2 * time.Second)
	}
}

func run() error {
	host := flag.String("tv", "192.168.1.144", "LG private IPv4 address")
	file := flag.String("key", "/opt/etc/enigma-tv/pair.key", "TV pairing file")
	pair := flag.Bool("pair", false, "allow initial pairing")
	probe := flag.Bool("check", false, "check status without launching")
	flag.Parse()
	ip := net.ParseIP(*host)
	if ip == nil || ip.To4() == nil || !ip.IsPrivate() {
		return errors.New("expected a LAN IPv4 address")
	}
	a := auth{}
	b, err := os.ReadFile(*file)
	if err == nil {
		if json.Unmarshal(b, &a) != nil || a.Device == "" || a.Key == "" {
			return errors.New("invalid pairing file")
		}
	} else if !os.IsNotExist(err) || !*pair {
		return needsPair
	}
	s := cycle{}
	last := ""
	for {
		d := websocket.Dialer{HandshakeTimeout: 4 * time.Second}
		ws, resp, e := d.Dial("ws://"+ip.String()+":3000/", nil)
		if resp != nil && e != nil {
			resp.Body.Close()
		}
		if e == nil {
			ws.SetReadLimit(1024 * 1024)
			c := client{ws: ws}
			prev := a
			e = c.register(&a, *pair && a.Key == "")
			if e == nil && prev != a {
				if err := saveAuth(*file, a); err != nil {
					ws.Close()
					return err
				}
			}
			if e == nil {
				log.Print("TV ready")
				last = ""
				e = c.watch(&s, *probe)
			}
			ws.Close()
		}
		if *probe || e == needsPair || e == wrongTV || e == denied {
			return e
		}
		s.lost(time.Now())
		status := "TV disconnected"
		if last != status {
			log.Print(status)
			last = status
		}
		time.Sleep(3 * time.Second)
	}
}
func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}
