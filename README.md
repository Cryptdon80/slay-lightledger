# LightLedger

Your timetable assumes light. Your hostel does not.

LightLedger is a study agent for Nigerian students. It plans revision
around hostel power windows and a real data budget. Download heavy work
goes inside powered hours. Offline recall fills the dark hours. Every
plan ends with a costed receipt, so the student sees exactly what the
plan costs in naira before starting.

Built for SLAY HACKS 2026 by a University of Ilorin student. Education
and intelligent agents track.

## The problem

Study apps assume constant power and cheap data. A Nigerian student
reading for exams faces hostel light that comes and goes, data that
costs real money, and exam dates that do not move. Generic planners
ignore all three, so the plan dies on the first dark evening.

## How it works

1. Enter courses, difficulty, topic count and exam dates.
2. Enter your typical light window and how reliable it is.
3. Enter your data budget and your price per GB.
4. The agent weights each course by difficulty, topic load and exam
   distance, then allocates sessions under a daily cap, spread across days with no day one bunching. Session length presets are 25, 50 or 75 minutes. Data presets are 60, 180 or 350 MB per online hour, with the maths shown. Hard courses get the
   powered online slots first. The data budget caps online hours, so
   the plan can never quietly overspend.
5. You get a receipt: sessions, coverage, data cost, budget left, a
   stable fingerprint, per course risk labels, a first days schedule,
   an offline download pack, a WhatsApp summary and JSON export.
6. Read the plan three more ways: deadline risk flags per exam date
   (nearest first, with the session gap and next step), the algorithm
   in plain words with your live numbers, and calendar reminders as an
   .ics download (one event per session with a 15 minute alert, plus
   an all day exam marker with a day before alert).
7. Offline proof section: run the check on the page to see the plan
   rebuild on this device, local storage write and read back, the
   offline app copy registered by the service worker, and your live
   network state. Airplane mode test steps are listed on the page.

## Run it

Open index.html in any browser. No build step, no server, no account.
It works offline after first load. Sample Unilorin courses load by
default so judges can test in one tap.

Run the tests with Node:

    node tests.js

63 tests cover the planner, CSV import, countdown risk, offline pack text, share receipt, budget cap, zero budget offline mode, no
power mode, invalid inputs, urgency weighting, overnight power windows,
receipt stability, daily cap spread, reliability expected minutes and reserve, preset maths, sensitivity, today next 3, offline prompt generator, the WhatsApp summary, and the review fix surfaces (proof strip, persistence, export, limits, spring menu), plain words algorithm steps with live numbers, deadline risk flags, calendar .ics export with reminders and exam markers, and the offline proof report.

## Proof

Implemented and tested: deterministic planner in core.js, power window
model with reliability expected minutes and reserve, data budget cap,
daily cap spread, session and data presets with visible maths, budget
sensitivity, today next 3, risk labels, exam countdown risk, course CSV
import with line errors, receipt fingerprint, offline pack text
download, share receipt, exports, optional AI prompt generator that
runs offline and calls no model, skip link and focus states, live proof strip in the first screen (sessions, light window and reliability, data budget left, nearest exam countdown from planner state), planner inputs saved in localStorage on the device and restored after refresh, copy and download plan text, download plan JSON, share plan, proof and roadmap and rubric mapping section, spring menu that closes then lands and stays closed, plain words algorithm steps, deadline risk view, calendar .ics reminders export, offline proof check with service worker offline copy (sw.js).

Sample courses: the Unilorin courses show the planning flow, ready to replace with your own. Data use
presets are 60, 180 or 350 MB per online hour and labelled in the receipt maths.
Light reliability is student reported, not measured from the grid.

Roadmap: live AI tutor chat, automatic power schedule feed
per hostel, WhatsApp reminders, automatic timetable sync, account or cloud sync. Saved inputs live only in this browser on this device.

Responsible AI: the agent is transparent and rule based. Every
allocation traces back to difficulty, exam distance, light probability
and budget. No marks are promised.

## Design

White fintech ledger style, violet identity, left headline, live
device dashboard, 3D motion with reduced motion support.
