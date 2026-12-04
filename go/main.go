package main

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"sort"
	"time"
)

// Meeting represents a calendar event in minutes from 09:00 (0..480 = 09:00..17:00).
type Meeting struct {
	ID       string `json:"id"`
	Title    string `json:"title"`
	StartMin int    `json:"start_min"`
	DurMin   int    `json:"dur_min"`
	Pinned   bool   `json:"pinned"` // hard external anchor (cannot move)
}

type DefragResult struct {
	Status              string    `json:"status"`
	BeforeLongestDeep   int       `json:"before_longest_deep_min"`
	AfterLongestDeep    int       `json:"after_longest_deep_min"`
	DeepWorkGainedMin   int       `json:"deep_work_gained_min"`
	BeforeContextSwitch int       `json:"before_context_switches"`
	AfterContextSwitch  int       `json:"after_context_switches"`
	Before              []Meeting `json:"before"`
	After               []Meeting `json:"after"`
	P50Us               float64   `json:"p50_us"`
	P99Us               float64   `json:"p99_us"`
}

func sampleFragmentedDay() []Meeting {
	return []Meeting{
		{ID: "M1", Title: "Client Kickoff (Pinned)", StartMin: 30, DurMin: 30, Pinned: true},   // 09:30-10:00
		{ID: "M2", Title: "Design Check-In", StartMin: 120, DurMin: 30, Pinned: false},         // 11:00-11:30
		{ID: "M3", Title: "Weekly Sync", StartMin: 210, DurMin: 30, Pinned: false},             // 12:30-13:00
		{ID: "M4", Title: "1:1 Catchup", StartMin: 300, DurMin: 30, Pinned: false},             // 14:00-14:30
		{ID: "M5", Title: "Release Standup (Pinned)", StartMin: 420, DurMin: 30, Pinned: true}, // 16:00-16:30
	}
}

func measureDay(ms []Meeting) (longestDeep int, switches int) {
	sorted := append([]Meeting(nil), ms...)
	sort.Slice(sorted, func(i, j int) bool { return sorted[i].StartMin < sorted[j].StartMin })
	cur := 0
	for i, m := range sorted {
		gap := m.StartMin - cur
		if gap > longestDeep {
			longestDeep = gap
		}
		if i > 0 && m.StartMin > sorted[i-1].StartMin+sorted[i-1].DurMin {
			switches++
		}
		if m.StartMin+m.DurMin > cur {
			cur = m.StartMin + m.DurMin
		}
	}
	if 480-cur > longestDeep {
		longestDeep = 480 - cur
	}
	return longestDeep, switches
}

// DefragCalendar packs movable meetings tightly adjacent to the earliest or latest
// pinned anchor to maximize contiguous deep-work blocks while never moving pinned anchors.
func DefragCalendar(ms []Meeting, clusterEdge string) DefragResult {
	beforeDeep, beforeSw := measureDay(ms)
	pinned := make([]Meeting, 0)
	movable := make([]Meeting, 0)
	for _, m := range ms {
		if m.Pinned {
			pinned = append(pinned, m)
		} else {
			movable = append(movable, m)
		}
	}

	occupied := make([]bool, 480)
	for _, p := range pinned {
		for t := p.StartMin; t < p.StartMin+p.DurMin && t < 480; t++ {
			occupied[t] = true
		}
	}

	placed := append([]Meeting(nil), pinned...)
	for _, mv := range movable {
		bestStart := -1
		if clusterEdge == "afternoon" {
			for s := 480 - mv.DurMin; s >= 0; s-- {
				ok := true
				for t := s; t < s+mv.DurMin; t++ {
					if occupied[t] {
						ok = false
						break
					}
				}
				if ok {
					bestStart = s
					break
				}
			}
		} else {
			for s := 0; s <= 480-mv.DurMin; s++ {
				ok := true
				for t := s; t < s+mv.DurMin; t++ {
					if occupied[t] {
						ok = false
						break
					}
				}
				if ok {
					bestStart = s
					break
				}
			}
		}
		if bestStart != -1 {
			for t := bestStart; t < bestStart+mv.DurMin; t++ {
				occupied[t] = true
			}
			mv.StartMin = bestStart
			placed = append(placed, mv)
		}
	}
	sort.Slice(placed, func(i, j int) bool { return placed[i].StartMin < placed[j].StartMin })
	afterDeep, afterSw := measureDay(placed)

	return DefragResult{
		Status:              "DEFRAGGED_OK",
		BeforeLongestDeep:   beforeDeep,
		AfterLongestDeep:    afterDeep,
		DeepWorkGainedMin:   afterDeep - beforeDeep,
		BeforeContextSwitch: beforeSw,
		AfterContextSwitch:  afterSw,
		Before:              ms,
		After:               placed,
	}
}

func main() {
	if len(os.Args) > 1 && os.Args[1] == "--bench" {
		day := sampleFragmentedDay()
		runs := 1000
		lat := make([]float64, runs)
		var last DefragResult
		for i := 0; i < runs; i++ {
			t0 := time.Now()
			last = DefragCalendar(day, "morning")
			lat[i] = float64(time.Since(t0).Nanoseconds()) / 1000.0
		}
		sort.Float64s(lat)
		last.P50Us = math.Round(lat[runs/2]*100) / 100
		last.P99Us = math.Round(lat[int(float64(runs)*0.99)]*100) / 100
		fmt.Println("FOCUSSLAY_GO122_OK")
		b, _ := json.Marshal(last)
		fmt.Println(string(b))
	}
}
