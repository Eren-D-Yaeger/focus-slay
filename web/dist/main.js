"use strict";
const SAMPLE = [
    { id: "M1", title: "Client Kickoff (Pinned)", start_min: 30, dur_min: 30, pinned: true },
    { id: "M2", title: "Design Check-In", start_min: 120, dur_min: 30, pinned: false },
    { id: "M3", title: "Weekly Sync", start_min: 210, dur_min: 30, pinned: false },
    { id: "M4", title: "1:1 Catchup", start_min: 300, dur_min: 30, pinned: false },
    { id: "M5", title: "Release Standup (Pinned)", start_min: 420, dur_min: 30, pinned: true },
];
function fmt(m) {
    const tot = 9 * 60 + m;
    return `${String(Math.floor(tot / 60)).padStart(2, "0")}:${String(tot % 60).padStart(2, "0")}`;
}
function measure(ms) {
    const s = [...ms].sort((a, b) => a.start_min - b.start_min);
    let best = 0;
    let sw = 0;
    let cur = 0;
    s.forEach((m, i) => {
        best = Math.max(best, m.start_min - cur);
        if (i > 0 && m.start_min > s[i - 1].start_min + s[i - 1].dur_min)
            sw++;
        cur = Math.max(cur, m.start_min + m.dur_min);
    });
    return [Math.max(best, 480 - cur), sw];
}
function localDefrag(edge) {
    const [bDeep, bSw] = measure(SAMPLE);
    const pinned = SAMPLE.filter((m) => m.pinned).map((m) => ({ ...m }));
    const movable = SAMPLE.filter((m) => !m.pinned).map((m) => ({ ...m }));
    const occ = new Array(480).fill(false);
    for (const p of pinned)
        for (let t = p.start_min; t < p.start_min + p.dur_min; t++)
            occ[t] = true;
    const placed = [...pinned];
    for (const mv of movable) {
        if (edge === "afternoon") {
            for (let s = 480 - mv.dur_min; s >= 0; s--) {
                if (occ.slice(s, s + mv.dur_min).every((v) => !v)) {
                    for (let t = s; t < s + mv.dur_min; t++)
                        occ[t] = true;
                    mv.start_min = s;
                    placed.push(mv);
                    break;
                }
            }
        }
        else {
            for (let s = 0; s <= 480 - mv.dur_min; s++) {
                if (occ.slice(s, s + mv.dur_min).every((v) => !v)) {
                    for (let t = s; t < s + mv.dur_min; t++)
                        occ[t] = true;
                    mv.start_min = s;
                    placed.push(mv);
                    break;
                }
            }
        }
    }
    placed.sort((a, b) => a.start_min - b.start_min);
    const [aDeep, aSw] = measure(placed);
    return {
        cluster_edge: edge,
        before_longest_deep_min: bDeep,
        after_longest_deep_min: aDeep,
        deep_work_gained_min: aDeep - bDeep,
        before_context_switches: bSw,
        after_context_switches: aSw,
        before: SAMPLE,
        after: placed,
    };
}
function renderSvg(res) {
    const svg = document.getElementById("cal-svg");
    if (!svg)
        return;
    const x = (min) => 42 + (min / 480) * 688;
    const w = (dur) => (dur / 480) * 688;
    let html = `
    <text x="42" y="34" font-family="JetBrains Mono" font-size="12" font-weight="700" fill="#675e56">BEFORE · Fragmented Swiss-Cheese Day (Max Deep Block: ${res.before_longest_deep_min}m)</text>
    <rect x="42" y="46" width="688" height="62" rx="8" fill="#f5f5f4" stroke="#d6d3d1" stroke-width="1.5" />
    <text x="42" y="154" font-family="JetBrains Mono" font-size="12" font-weight="700" fill="#0d9488">AFTER · FocusSlay Defragged Day (Max Deep Block: ${res.after_longest_deep_min}m · +${res.deep_work_gained_min}m)</text>
    <rect x="42" y="166" width="688" height="62" rx="8" fill="#ccfbf1" stroke="#0d9488" stroke-width="2" />
  `;
    for (const m of res.before) {
        const col = m.pinned ? "#292524" : "#ea580c";
        html += `<rect x="${x(m.start_min)}" y="52" width="${w(m.dur_min)}" height="50" rx="5" fill="${col}" />
             <text x="${x(m.start_min) + w(m.dur_min) / 2}" y="81" text-anchor="middle" font-family="JetBrains Mono" font-size="10.5" font-weight="700" fill="#fff">${m.id}</text>`;
    }
    for (const m of res.after) {
        const col = m.pinned ? "#292524" : "#ea580c";
        html += `<rect x="${x(m.start_min)}" y="172" width="${w(m.dur_min)}" height="50" rx="5" fill="${col}" />
             <text x="${x(m.start_min) + w(m.dur_min) / 2}" y="201" text-anchor="middle" font-family="JetBrains Mono" font-size="10.5" font-weight="700" fill="#fff">${m.id}</text>`;
    }
    for (let h = 0; h <= 8; h += 2) {
        const lx = x(h * 60);
        html += `<text x="${lx}" y="258" text-anchor="middle" font-family="JetBrains Mono" font-size="11" fill="#675e56">${String(9 + h).padStart(2, "0")}:00</text>`;
    }
    svg.innerHTML = html;
}
function render(res) {
    const kd = document.getElementById("k-deep");
    const kg = document.getElementById("k-gain");
    const ksw = document.getElementById("k-sw");
    const gp = document.getElementById("gain-pill");
    const ml = document.getElementById("moves-list");
    if (kd)
        kd.textContent = `${(res.after_longest_deep_min / 60).toFixed(1)} hrs`;
    if (kg)
        kg.textContent = `up from ${(res.before_longest_deep_min / 60).toFixed(1)} hrs`;
    if (ksw)
        ksw.textContent = `${res.before_context_switches} → ${res.after_context_switches}`;
    if (gp)
        gp.textContent = `+${res.deep_work_gained_min} min Deep Work`;
    renderSvg(res);
    if (ml) {
        const beforeMap = new Map(res.before.map((m) => [m.id, m]));
        ml.innerHTML = res.after
            .map((m) => {
            const prev = beforeMap.get(m.id);
            const moved = prev.start_min !== m.start_min;
            return `
          <div class="mrow ${m.pinned ? "pinned" : ""}">
            <strong><span>${m.id} · ${m.title}</span><span>${m.pinned ? "LOCKED" : "MOVED"}</span></strong>
            <span>${fmt(prev.start_min)} → ${fmt(m.start_min)} (${moved ? "clustered" : "unchanged"})</span>
          </div>`;
        })
            .join("");
    }
}
let edge = "morning";
async function run() {
    try {
        const r = await fetch("/api/defrag", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cluster_edge: edge }),
        });
        if (!r.ok)
            throw new Error("offline");
        render((await r.json()));
    }
    catch {
        render(localDefrag(edge));
    }
}
document.querySelectorAll("[data-edge]").forEach((btn) => {
    btn.addEventListener("click", () => {
        edge = btn.dataset.edge || "morning";
        document.querySelectorAll("[data-edge]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        void run();
    });
});
void run();
