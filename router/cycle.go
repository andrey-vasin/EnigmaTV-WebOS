package main

import (
	"strings"
	"time"
)

// An app exit or a new connection to an already active TV isn't a power-on.
type cycle struct {
	armed        bool
	disconnected time.Time
	ready        time.Time
}

func (c *cycle) lost(now time.Time) {
	if c.disconnected.IsZero() {
		c.disconnected = now
	}
	c.ready = time.Time{}
}

func (c *cycle) observe(now time.Time, state, processing string, alreadyOpen bool) bool {
	p := strings.ToLower(processing)
	if state == "Power Off" || state == "Suspend" || state == "Active Standby" ||
		strings.Contains(p, "power off") || strings.Contains(p, "standby") {
		c.armed = true
		c.ready = time.Time{}
		c.disconnected = time.Time{}
		return false
	}
	// On older webOS builds the socket may just disappear at shutdown.
	if !c.disconnected.IsZero() && now.Sub(c.disconnected) >= 25*time.Second {
		c.armed = true
	}
	c.disconnected = time.Time{}
	if state != "Active" {
		c.ready = time.Time{}
		return false
	}
	if alreadyOpen {
		c.armed = false
	}
	if !c.armed {
		return false
	}
	if c.ready.IsZero() {
		c.ready = now
	}
	if now.Sub(c.ready) < 3*time.Second {
		return false
	}
	c.armed = false
	c.ready = time.Time{}
	return true
}
