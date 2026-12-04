package main

import "testing"

func TestDefragDoublesContiguousDeepWork(t *testing.T) {
	res := DefragCalendar(sampleFragmentedDay(), "morning")
	if res.AfterLongestDeep < res.BeforeLongestDeep*2 {
		t.Fatalf("expected >=2x deep work block, got before=%d after=%d", res.BeforeLongestDeep, res.AfterLongestDeep)
	}
}

func TestPinnedMeetingsNeverMove(t *testing.T) {
	res := DefragCalendar(sampleFragmentedDay(), "morning")
	for _, m := range res.After {
		if m.ID == "M1" && m.StartMin != 30 {
			t.Fatalf("pinned M1 moved to %d", m.StartMin)
		}
		if m.ID == "M5" && m.StartMin != 420 {
			t.Fatalf("pinned M5 moved to %d", m.StartMin)
		}
	}
}

func TestContextSwitchesStrictlyReduced(t *testing.T) {
	res := DefragCalendar(sampleFragmentedDay(), "morning")
	if res.AfterContextSwitch >= res.BeforeContextSwitch {
		t.Fatalf("expected fewer switches, before=%d after=%d", res.BeforeContextSwitch, res.AfterContextSwitch)
	}
}

func TestAfternoonClusterUnlocksMorningDeepWork(t *testing.T) {
	res := DefragCalendar(sampleFragmentedDay(), "afternoon")
	if res.AfterLongestDeep < 240 {
		t.Fatalf("expected >=240 min contiguous block in afternoon cluster mode, got %d", res.AfterLongestDeep)
	}
}
