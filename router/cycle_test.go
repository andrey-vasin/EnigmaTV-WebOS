package main

import (
	"testing"
	"time"
)

func TestCycles(t *testing.T) {
	cases := []struct {
		name  string
		steps []string
		want  string
	}{
		{"already running", []string{"active", "active", "active"}, ""},
		{"TV turns on", []string{"off", "active", "active", "active", "active"}, "3"},
		{"manual exit", []string{"off", "active", "active", "active", "app", "active", "active", "active"}, "3"},
		{"short disconnect", []string{"active", "down", "down", "active", "active", "active"}, ""},
		{"sustained shutdown", []string{"active", "down", "wait", "active", "active", "active", "active"}, "5"},
		{"app resumes automatically", []string{"off", "active", "app", "active", "active", "active"}, ""},
		{"repeat power cycles", []string{"off", "active", "active", "active", "off", "active", "active", "active"}, "37"},
		{"power off processing", []string{"prepare", "down", "active", "active", "active"}, "4"},
		{"screensaver", []string{"sleep", "active", "active", "active"}, ""},
		{"no launch in standby", []string{"off", "off", "off", "off"}, ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			var c cycle
			now := time.Now()
			got := ""
			for i, s := range tc.steps {
				now = now.Add(2 * time.Second)
				state, p := "Active", ""
				switch s {
				case "off":
					state = "Active Standby"
				case "prepare":
					p = "Request Power Off Logo"
				case "sleep":
					state = "Screen Off"
				case "down":
					c.lost(now)
					continue
				case "wait":
					now = now.Add(25 * time.Second)
					continue
				}
				if c.observe(now, state, p, s == "app") {
					got += string(rune('0' + i))
				}
			}
			if got != tc.want {
				t.Fatalf("launch steps %q want %q", got, tc.want)
			}
		})
	}
}
