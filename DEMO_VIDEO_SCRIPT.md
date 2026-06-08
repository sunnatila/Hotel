# Demo Video Script — 3-minute screencast

A shot-by-shot walkthrough for the portfolio demo video. The goal is a
**single take** — no cuts, no narration overdubs, recorded at
**1920×1080** with the staff dashboard in one tab and the in-room
tablet in a second window side-by-side so the real-time fan-out is
visible.

**Tooling**

- Recording: OBS Studio or QuickTime
- Cursor highlighter: [Keypress OSD](https://github.com/keycastr/keycastr) (mac) or `keyviz` (Windows)
- Audio: optional voice-over recorded separately and mixed in post; the
  silent visual flow should stand on its own

**Pre-flight**

```bash
docker compose down -v          # clean slate
docker compose up -d --wait
make seed                       # demo data
```

Open two browser windows:

1. **Left half** — http://localhost (logged in as `admin` / `admin123`)
2. **Right half** — http://localhost:5174 (tablet bound to room **101**)

---

## Timeline

### 0:00 – 0:15 — Dashboard opening

- Land on `/dashboard` in the staff view.
- Camera lingers on the KPI cards: **Active stays**, **Occupancy %**,
  **Today's revenue**, **Pending orders**.
- In the tablet window, place a quick test order — watch the
  "Pending orders" KPI tick up live without a page refresh.

> *Visual hook for the viewer: the numbers move on their own.*

### 0:15 – 0:45 — Check-in flow (TS-01)

- Click **Check-in** in the sidebar.
- Fill in: `Anvar Karimov` / `AB1234567` / `+998901234567` /
  Room type **Double** / Preferred floor **2**.
- Submit → toast "Checked into Room 202".
- Sidebar **Rooms** badge increments; in the **Rooms** grid, room 202
  flips from green (available) to blue (occupied) — **without** a
  refresh.
- Briefly show the audit log entry under Settings → Audit Log.

### 0:45 – 1:15 — Order from the guest tablet (TS-04)

- Switch focus to the tablet window (Room 101).
- Tap into the **Menu** screen.
- Add `Espresso` + `Cappuccino` to the cart.
- Tap **Send order**.
- Switch back to the staff dashboard → **Kitchen** view shows the new
  order at the top of the list, with a soft chime + red badge.
- Click the order → mark it `accepted` → `in_progress` → `ready` →
  `served`. Each click updates the badge counter live.
- Switch to the tablet → the order status reflects each transition in
  real time.

### 1:15 – 1:45 — Housekeeping Kanban (TS-03)

- Navigate to **Housekeeping**.
- The kanban shows columns: **Dirty** | **Cleaning** | **Clean**.
- Drag the previously-checked-out room (202 from a seeded stay) from
  **Dirty** into **Cleaning** — the timer starts (mm:ss visible on the
  card).
- Briefly hover the timer to show the live countdown.
- Drag the card to **Clean** → toast "Room 202 ready".
- Open the **Rooms** grid in a new tab to show the colour flipped back
  to green.

### 1:45 – 2:15 — Critical maintenance (TS-05)

- From the tablet (Room 101), tap the **Report issue** action.
- Pick urgency **Critical**, type "Water leak in bathroom".
- Submit.
- Switch to staff dashboard → top-right notification bell flashes red,
  audible alert, badge increments.
- Open **Maintenance** → the ticket is at the top, auto-assigned to
  the on-shift technician with a red **CRITICAL** chip.
- Mark `in_progress` → `resolved`. Notification badge clears.

### 2:15 – 2:45 — Check-out with invoice (TS-02)

- Open **Rooms** → click the occupied room 202.
- Hit **Check out** in the side drawer.
- Modal opens: **Invoice preview** — nightly rate × nights + order
  charges − discount = total.
- Confirm → toast "Invoice #N issued. Room set to dirty for
  housekeeping."
- The room flips orange (dirty) live; the **Housekeeping** count
  increments.

### 2:45 – 3:00 — Settings and audit log

- Click **Settings**.
- Quick pan across the tabs: **Users**, **Rooms & Tariffs**, **Menu**,
  **Integrations**, **Audit log**.
- Land on **Audit log** — show the chronological list of every
  privileged action that just happened during this demo.
- Fade out.

---

## Post-production checklist

- [ ] Add a 2-second title card at 0:00 (`HotelOS — Real-time Hotel Management`)
- [ ] Add a 3-second end card at 2:57 (GitLab URL, license)
- [ ] Verify audio cues (kitchen chime, maintenance alarm) are audible
- [ ] Background music: lo-fi instrumental, ducked to −18 dB so it
      sits behind any voice-over
- [ ] Burn-in captions for every action — viewers may watch muted
- [ ] Export H.264, 8 Mbps, 1080p30, mp4. Upload to GitLab Pages and
      embed in the project README under a new "Demo" section.
