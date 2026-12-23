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
   distance, then allocates 50 minute sessions. Hard courses get the
   powered online slots first. The data budget caps online hours, so
   the plan can never quietly overspend.
5. You get a receipt: sessions, coverage, data cost, budget left, a
   stable fingerprint, per course risk labels, a first days schedule,
   an offline download pack, a WhatsApp summary and JSON export.

## Run it

Open index.html in any browser. No build step, no server, no account.
It works offline after first load. Sample Unilorin courses load by
default so judges can test in one tap.

Run the tests with Node:

    node tests.js

28 tests cover the planner, CSV import, countdown risk, offline pack text, share receipt, budget cap, zero budget offline mode, no
power mode, invalid inputs, urgency weighting, overnight power windows,
receipt stability and the WhatsApp summary.

## Honest proof

Implemented and tested: deterministic planner in core.js, power window
model, data budget cap, risk labels, exam countdown risk, course CSV
import with line errors, receipt fingerprint, offline pack text
download, share receipt, exports, skip link and focus states.

Sample or estimated: the Unilorin courses are illustrative. Data use
is estimated at 180 MB per online hour and labelled in the receipt.
Light reliability is student reported, not measured from the grid.

Not yet implemented: live AI tutor chat, automatic power schedule feed
per hostel, WhatsApp reminders, automatic timetable sync.

Responsible AI: the agent is transparent and rule based. Every
allocation traces back to difficulty, exam distance, light probability
and budget. No marks are promised.

## Design

White fintech ledger style, violet identity, left headline, live
device dashboard, 3D motion with reduced motion support.
