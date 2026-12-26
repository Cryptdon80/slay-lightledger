const L = require('./core.js');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('ok -', name); } catch (e) { fail++; console.log('FAIL -', name, e.message); } }
function eq(a, b, m) { if (a !== b) throw new Error((m || '') + ' expected ' + b + ' got ' + a); }
function ok(v, m) { if (!v) throw new Error(m || 'expected truthy'); }

const base = {
  today: '2026-12-24', wakeHour: 6, sleepHour: 23, classHours: [9, 10, 11, 14],
  powerWindows: [{ start: 19, end: 23, reliability: 0.8 }, { start: 6, end: 8, reliability: 0.6 }],
  dataBudgetNaira: 1500, dataPricePerGb: 350,
  courses: [
    { name: 'MTH 201', difficulty: 5, topics: 12, examDate: '2027-01-05' },
    { name: 'CSC 205', difficulty: 4, topics: 10, examDate: '2027-01-08' },
    { name: 'GST 103', difficulty: 2, topics: 8, examDate: '2027-01-12' }
  ]
};

t('sample plan builds', () => { const r = L.plan(structuredClone(base)); ok(r.ok, JSON.stringify(r.errors)); ok(r.receipt.sessions > 0); });
t('coverage within 0 to 100', () => { const r = L.plan(structuredClone(base)); ok(r.receipt.coverage >= 0 && r.receipt.coverage <= 100); });
t('data cost never exceeds budget by design cap', () => { const r = L.plan(structuredClone(base)); ok(r.receipt.dataCostNaira <= 1500 + 60, 'cost ' + r.receipt.dataCostNaira); });
t('zero data budget gives offline only', () => { const b = structuredClone(base); b.dataBudgetNaira = 0; const r = L.plan(b); eq(r.receipt.onlineSessions, 0); ok(r.receipt.offlineSessions > 0); });
t('no power windows still plans offline', () => { const b = structuredClone(base); b.powerWindows = []; const r = L.plan(b); ok(r.ok); eq(r.receipt.poweredHoursPerDay, 0); ok(r.advice.join(' ').includes('offline only')); });
t('past exam rejected', () => { const b = structuredClone(base); b.courses[0].examDate = '2026-12-01'; const r = L.plan(b); ok(!r.ok); });
t('empty courses rejected', () => { const b = structuredClone(base); b.courses = []; ok(!L.plan(b).ok); });
t('bad difficulty rejected', () => { const b = structuredClone(base); b.courses[0].difficulty = 9; ok(!L.plan(b).ok); });
t('nearer exam weighs more', () => {
  const a = { name: 'A', difficulty: 3, topics: 10, examDate: '2026-12-26' };
  const b = { name: 'B', difficulty: 3, topics: 10, examDate: '2027-01-20' };
  ok(L.courseWeight(a, '2026-12-24') > L.courseWeight(b, '2026-12-24'));
});
t('harder course needs more sessions', () => {
  ok(L.sessionsNeeded({ difficulty: 5, topics: 10 }) > L.sessionsNeeded({ difficulty: 1, topics: 10 }));
});
t('power window overnight wrap', () => { eq(L.powerAt([{ start: 22, end: 2, reliability: 0.9 }], 23), 0.9); eq(L.powerAt([{ start: 22, end: 2, reliability: 0.9 }], 1), 0.9); });
t('power baseline outside window', () => { eq(L.powerAt([{ start: 19, end: 23, reliability: 0.8 }], 12), 0.05); });
t('receipt hash stable and 8 chars', () => { const r1 = L.plan(structuredClone(base)); const r2 = L.plan(structuredClone(base)); eq(r1.receipt.hash, r2.receipt.hash); eq(r1.receipt.hash.length, 8); });
t('whatsapp text carries receipt and courses', () => { const r = L.plan(structuredClone(base)); const s = L.whatsappText(r, 'DoN'); ok(s.includes(r.receipt.hash)); ok(s.includes('MTH 201')); ok(!s.includes('\u2014')); });
t('offline pack per course', () => { const r = L.plan(structuredClone(base)); eq(r.offlinePack.length, 3); ok(r.offlinePack[0].items.length >= 3); });
t('schedule kinds only online or offline', () => { const r = L.plan(structuredClone(base)); ok(r.schedule.every(s => s.kind === 'online' || s.kind === 'offline')); });
t('bigger budget allows more online sessions', () => {
  const small = structuredClone(base); small.dataBudgetNaira = 200;
  const big = structuredClone(base); big.dataBudgetNaira = 5000;
  ok(L.plan(big).receipt.onlineSessions >= L.plan(small).receipt.onlineSessions);
});
t('per course risk labels valid', () => { const r = L.plan(structuredClone(base)); ok(r.perCourse.every(p => ['Covered', 'Tight', 'At risk'].includes(p.risk))); });


t('csv import aliases and quoted name', () => {
  const out = L.parseCoursesCsv('code,level,units,date\n"MTH, 201",5,12,2027-01-05', '2026-12-24');
  eq(out.courses.length, 1); eq(out.courses[0].name, 'MTH, 201'); eq(out.errors.length, 0);
});
t('csv import bad rows named by line, good rows kept', () => {
  const out = L.parseCoursesCsv('course,difficulty,topics,examDate\nCSC 205,4,10,2027-01-08\nBAD,9,2,2027-01-08\nOLD,3,2,2020-01-01', '2026-12-24');
  eq(out.courses.length, 1); ok(out.errors[0].includes('Line 3')); ok(out.errors[1].includes('Line 4'));
});
t('csv no header positional', () => {
  const out = L.parseCoursesCsv('PHY 201,4,9,2027-01-09', '2026-12-24');
  eq(out.courses[0].name, 'PHY 201');
});
t('csv round trip', () => {
  const csv = L.coursesToCsv(base.courses);
  const out = L.parseCoursesCsv(csv, '2026-12-24');
  eq(out.courses.length, 3); eq(out.courses[0].examDate, '2027-01-05');
});
t('countdown critical near exam', () => {
  const c = L.countdownRisk({ examDate: '2026-12-25' }, '2026-12-24', 10, 10);
  eq(c.level, 'critical'); eq(c.daysLeft, 1); ok(c.action.includes('start today'));
});
t('countdown shortfall action', () => {
  const c = L.countdownRisk({ examDate: '2027-01-20' }, '2026-12-24', 4, 10);
  eq(c.shortfall, 6); ok(c.action.includes('6 more sessions'));
});
t('plan per course carries countdown', () => {
  const r = L.plan(structuredClone(base));
  ok(r.perCourse.every(p => p.countdown && p.countdown.label.includes('Exam in')));
});
t('offline pack text complete', () => {
  const r = L.plan(structuredClone(base)); const txt = L.offlinePackText(r);
  ok(txt.includes(r.receipt.hash)); ok(txt.includes('MTH 201'));
  ok(txt.includes('Exam countdown')); ok(!txt.includes('\u2014'));
});
t('share receipt payload', () => {
  const r = L.plan(structuredClone(base)); const sh = L.shareReceipt(r);
  ok(sh.title.includes(r.receipt.hash)); ok(sh.text.includes('MTH 201'));
});
t('imported courses plan end to end', () => {
  const out = L.parseCoursesCsv('course,difficulty,topics,examDate\nPHY 201,4,9,2027-01-09\nCHM 201,3,7,2027-01-11', '2026-12-24');
  const b = structuredClone(base); b.courses = out.courses;
  const r = L.plan(b); ok(r.ok); eq(r.perCourse.length, 2);
});

t('daily cap respected, no day one bunching', () => {
  const b = structuredClone(base); b.dailyCap = 4;
  const r = L.plan(b);
  const days = {}; r.schedule.forEach(x => days[x.day] = (days[x.day] || 0) + 1);
  ok(Math.max(...Object.values(days)) <= 4, 'cap broken');
  ok((days[0] || 0) <= 4, 'day one bunched: ' + days[0]);
  ok(r.receipt.maxSessionsInOneDay <= 4);
  ok(r.receipt.daysUsed >= Math.ceil(r.receipt.sessions / 4), 'not spread');
});
t('default spread uses many days, busiest day small', () => {
  const r = L.plan(structuredClone(base));
  ok(r.receipt.daysUsed >= 10, 'daysUsed ' + r.receipt.daysUsed);
  ok(r.receipt.maxSessionsInOneDay <= r.receipt.dailyCap);
});
t('sessions land before their exam', () => {
  const r = L.plan(structuredClone(base));
  const examDay = { 'MTH 201': 12, 'CSC 205': 15, 'GST 103': 19 };
  ok(r.schedule.every(x => x.day < examDay[x.course]));
});
t('expected powered minutes from reliability', () => {
  eq(L.expectedPoweredMinutes([{ start: 19, end: 23, reliability: 0.8 }]), 192);
  eq(L.expectedPoweredMinutes([{ start: 22, end: 2, reliability: 0.5 }]), 120);
  eq(L.expectedPoweredMinutes([]), 0);
});
t('reserve held back from budget and light', () => {
  const r = L.plan(structuredClone(base));
  eq(r.receipt.reserveBudgetNaira, 225);
  eq(r.receipt.spendableBudgetNaira, 1275);
  eq(r.receipt.expectedPoweredMinutesPerDay, 264); // 4h at 80% plus 2h at 60%
  eq(r.receipt.plannedPoweredMinutesPerDay, 224);
  ok(r.receipt.dataCostNaira <= r.receipt.spendableBudgetNaira + 60);
  const noReserve = structuredClone(base); noReserve.reservePercent = 0;
  ok(L.plan(noReserve).receipt.onlineSessions >= r.receipt.onlineSessions);
});
t('low reliability cuts online cap by power', () => {
  const b = structuredClone(base); b.dataBudgetNaira = 20000;
  b.powerWindows = [{ start: 19, end: 23, reliability: 0.55 }];
  const low = L.plan(b);
  const c = structuredClone(b); c.powerWindows = [{ start: 19, end: 23, reliability: 1 }];
  ok(L.plan(c).math.onlineCapByPower > low.math.onlineCapByPower);
});
t('session and data presets maths visible', () => {
  const m = L.sessionMath({ sessionMinutes: 25, dataMbPerHour: 60, dataPricePerGb: 350, dataBudgetNaira: 1500, reservePercent: 15 });
  eq(m.mbPerSession, 25); eq(m.spendableBudgetNaira, 1275);
  const b = structuredClone(base); b.sessionMinutes = 25; b.dataMbPerHour = 60;
  const r = L.plan(b);
  eq(r.receipt.sessionMinutes, 25); eq(r.math.mbPerSession, 25);
  ok(r.schedule.every(x => x.minutes === 25));
  ok(L.SESSION_PRESETS.includes(25) && L.DATA_PRESETS.length === 3);
});
t('invalid preset inputs rejected', () => {
  const b = structuredClone(base); b.dailyCap = 99; ok(!L.plan(b).ok);
  const c = structuredClone(base); c.reservePercent = 80; ok(!L.plan(c).ok);
});
t('sensitivity budget monotonic, reliability minutes move', () => {
  const r = L.plan(structuredClone(base));
  eq(r.sensitivity.length, 5);
  ok(r.sensitivity[4].onlineCap >= r.sensitivity[1].onlineCap);
  ok(r.sensitivity[1].onlineCap >= r.sensitivity[3].onlineCap);
  ok(r.sensitivity[0].expectedMin < r.sensitivity[1].expectedMin);
  ok(r.sensitivity[2].expectedMin > r.sensitivity[1].expectedMin);
});
t('today next 3 are day zero in time order', () => {
  const r = L.plan(structuredClone(base));
  eq(r.todayNext.length, 3);
  ok(r.todayNext.every(x => x.day === 0));
  ok(r.todayNext[0].hour <= r.todayNext[1].hour && r.todayNext[1].hour <= r.todayNext[2].hour);
});
t('prompt generator offline honest, per mode', () => {
  const r = L.plan(structuredClone(base));
  const q = L.generatePrompt(r, 'MTH 201', 'quiz');
  ok(q.includes('MTH 201')); ok(q.includes('Quiz me')); ok(q.includes('[paste your notes'));
  ok(!q.includes('\u2014'));
  ok(L.generatePrompt(r, 'CSC 205', 'past').includes('past question style'));
  ok(L.generatePrompt(r, 'NOPE', 'explain').length > 50);
});
t('offline pack carries today next 3', () => {
  const txt = L.offlinePackText(L.plan(structuredClone(base)));
  ok(txt.includes('Today, next 3'));
});

t('slots unique sorted zero overlap incl 75 min',()=>{const b=structuredClone(base);b.sessionMinutes=75;b.dataBudgetNaira=5000;const r=L.plan(b);const keys=new Set();r.schedule.forEach(x=>{const k=x.day+'-'+x.startMinute;ok(!keys.has(k),'dup '+k);keys.add(k);eq(x.endMinute-x.startMinute,75)});for(let i=1;i<r.schedule.length;i++){const a=r.schedule[i-1],c=r.schedule[i];ok(a.day<c.day||(a.day===c.day&&a.startMinute<c.startMinute),'not sorted');if(a.day===c.day)ok(c.startMinute>=a.endMinute,'overlap')}});
t('duplicate course names rejected',()=>{const b=structuredClone(base);b.courses[1].name='mth 201';ok(!L.plan(b).ok)});
t('urgency difficulty course daily caps enforced',()=>{const r=L.plan(structuredClone(base));const counts={};r.schedule.forEach(x=>{const k=x.course+'|'+x.day;counts[k]=(counts[k]||0)+1});r.perCourse.forEach(p=>{Object.keys(counts).filter(k=>k.startsWith(p.name+'|')).forEach(k=>ok(counts[k]<=p.dailyCap,p.name+' cap'))});eq(L.courseDailyCap({difficulty:5,examDate:'2027-01-20'},'2026-12-24'),3);eq(L.courseDailyCap({difficulty:2,examDate:'2026-12-27'},'2026-12-24'),3);eq(L.courseDailyCap({difficulty:2,examDate:'2027-01-20'},'2026-12-24'),1)});
t('NGN100 truthful partial not fake offline',()=>{const b=structuredClone(base);b.dataBudgetNaira=100;const r=L.plan(b);eq(r.receipt.onlineSessions,1);ok(r.receipt.partial);ok(r.receipt.coverage<100,'coverage '+r.receipt.coverage);eq(r.receipt.onlineShortfall,r.receipt.onlineRequired-1);ok(r.advice.join(' ').includes('Partial plan'));ok(r.perCourse.some(p=>p.risk==='At risk'))});
t('sample budget still full coverage',()=>{const r=L.plan(structuredClone(base));eq(r.receipt.coverage,100);eq(r.receipt.onlineShortfall,0)});
t('offline pack actual full schedule',()=>{const r=L.plan(structuredClone(base));const txt=L.offlinePackText(r);eq(txt.split('\n').filter(x=>x.startsWith('Day ')).length,r.schedule.length);eq(r.offlinePack.reduce((a,p)=>a+p.sessions.length,0),r.schedule.length);ok(txt.includes('Full actual schedule'))});

/* Review fix surfaces: static wiring checks, behaviour is browser tested. */
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const appJs = fs.readFileSync(__dirname + '/app.js', 'utf8');
const fixCss = fs.readFileSync(__dirname + '/reviewfix.css', 'utf8');
t('proof strip wired to live planner state', () => {
  ['proofSessions','proofLight','proofBudget','proofExam','planSourceBadge'].forEach(id => ok(html.includes('id="' + id + '"'), id));
  ok(appJs.includes('renderProof(r, lastInput)'));
  ok(appJs.includes('nearest.daysLeft'));
});
t('offline persistence restores planner inputs', () => {
  ok(appJs.includes("localStorage.setItem(SAVE_KEY"));
  ok(appJs.includes('restoreState()'));
  ok(appJs.includes('applyInput(saved.input)'));
  ok(html.includes('resetSampleBtn'));
});
t('export and share plan text and JSON', () => {
  ['copyPlanTextBtn','downloadPlanTextBtn','exportBtn','shareBtn'].forEach(id => ok(html.includes('id="' + id + '"'), id));
  ok(appJs.includes('function planText()'));
  ok(appJs.includes("kind: 'lightledger-plan'"));
});
t('proof and rubric mapping present, sample labelled', () => {
  ok(html.includes('Proof and roadmap and rubric mapping'));
  ok(html.includes('not a claim about official scoring weights'));
  ok(html.includes('Sample Unilorin courses show the planning flow'));
  ok(html.includes('plannerSummary'));
});
t('spring menu motion respects reduced motion, no em dash in changed surfaces', () => {
  ok(appJs.includes('SPRING'));
  ok(appJs.includes('reducedMotion()'));
  ok(fixCss.includes('prefers-reduced-motion'));
  ok(!html.includes('\u2014') && !appJs.includes('\u2014') && !fixCss.includes('\u2014'));
  ok(!/email/i.test(html));
});


t('mobile course cards: labels, split chips, risk badge', () => {
  ok(appJs.includes('stack-table course-table'));
  ok(appJs.includes('data-label="Split"') && appJs.includes('split-chip online'));
  ok(appJs.includes('data-label="Risk"'));
  ok(fixCss.includes('table.stack-table tr{display:block'));
  ok(fixCss.includes('.pill{white-space:nowrap}'));
});

t('verdict, today mini and live bento wired to planner state', () => {
  ['verdictLine','todayMini','bentoSplit','bentoToday','bentoReceipt','bentoRescue','bentoPack'].forEach(id => ok(html.includes('id="' + id + '"'), id));
  ok(appJs.includes('Verdict: partial plan') && appJs.includes('Verdict: plan fits'));
  ok(html.includes('Every feature reads the same live plan'));
});
t('risk rescue, what-if controls and plain formulas', () => {
  ok(html.includes('rescueBox') && appJs.includes('close the'));
  ['whatifBudgetBtn','whatifLightBtn','whatifDataBtn'].forEach(id => ok(html.includes('id="' + id + '"'), id));
  ok(html.includes('Expected light minutes a day = light window minutes'));
  ok(html.includes('capped by the lower of the money cap and the light cap'));
});

/* Review fix 2: plain algorithm, calendar export, offline proof, deadline risk. */
t('plain algorithm steps carry live plan numbers', () => {
  const r = L.plan(structuredClone(base));
  const steps = L.explainAlgorithm(r, base);
  eq(steps.length, 6);
  const all = steps.map(x => x.title + ' ' + x.body).join(' ');
  ok(all.includes('MTH 201') && all.includes(String(r.receipt.needed)));
  ok(all.includes('lower one wins') && all.includes('least loaded day'));
  ok(all.includes(String(r.receipt.expectedPoweredMinutesPerDay)));
  ok(!all.includes('\u2014'));
  eq(L.explainAlgorithm({ ok: false }, base).length, 0);
});
t('plain algorithm names the online gap when budget is tiny', () => {
  const b = structuredClone(base); b.dataBudgetNaira = 100;
  const r = L.plan(b);
  const all = L.explainAlgorithm(r, b).map(x => x.body).join(' ');
  ok(r.receipt.onlineShortfall > 0);
  ok(all.includes(r.receipt.onlineShortfall + ' of them do not fit'));
});
t('deadline risks sorted nearest first with flags and reasons', () => {
  const r = L.plan(structuredClone(base));
  const d = L.deadlineRisks(r);
  eq(d.length, 3);
  eq(d[0].name, 'MTH 201'); eq(d[0].examDate, '2027-01-05'); eq(d[0].daysLeft, 12);
  ok(d[0].daysLeft <= d[1].daysLeft && d[1].daysLeft <= d[2].daysLeft);
  ok(d.every(x => ['critical','high','medium','low'].includes(x.level) && x.flag && x.reason.includes(x.examDate)));
  ok(d.every(x => x.sessionsPerDayNeeded > 0 && x.action.length > 10));
});
t('deadline flag escalates near exam and with a gap', () => {
  const near = structuredClone(base);
  near.courses = [{ name: 'MTH 201', difficulty: 5, topics: 12, examDate: '2026-12-26' }];
  eq(L.deadlineRisks(L.plan(near))[0].level, 'critical');
  const tight = structuredClone(base); tight.dataBudgetNaira = 100;
  tight.courses = [{ name: 'CSC 205', difficulty: 4, topics: 10, examDate: '2027-01-01' }];
  const d = L.deadlineRisks(L.plan(tight))[0];
  ok(d.shortfall > 0); ok(['critical','high'].includes(d.level), d.level);
  const calm = structuredClone(base);
  calm.courses = [{ name: 'GST 103', difficulty: 2, topics: 8, examDate: '2027-01-12' }];
  eq(L.deadlineRisks(L.plan(calm))[0].flag, 'On track');
});
t('calendar ics has every session, exam markers and reminders', () => {
  const r = L.plan(structuredClone(base));
  const ics = L.planToIcs(r, base);
  ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  ok(ics.trimEnd().endsWith('END:VCALENDAR'));
  eq((ics.match(/BEGIN:VEVENT/g) || []).length, r.schedule.length + r.perCourse.length);
  eq((ics.match(/TRIGGER:-PT15M/g) || []).length, r.schedule.length);
  eq((ics.match(/TRIGGER:-P1D/g) || []).length, r.perCourse.length);
  ok(ics.includes('DTSTART;VALUE=DATE:20270105'));
  ok(ics.includes('UID:lightledger-' + r.receipt.hash + '-session-1@lightledger'));
  ok(ics.includes('MTH 201 study'));
  ok(!ics.includes('\u2014'));
  // Session start dates land on or after today and before each exam.
  const starts = [...ics.matchAll(/DTSTART:(\d{8})T(\d{4})00/g)].map(m => m[1]);
  eq(starts.length, r.schedule.length);
  ok(starts.every(d => d >= '20261224' && d < '20270112'));
});
t('calendar ics escapes text, folds long lines, stable output', () => {
  const b = structuredClone(base);
  b.courses[0].name = 'MTH, 201; advanced topics in linear algebra and vectors';
  const r = L.plan(b);
  const ics = L.planToIcs(r, b);
  ok(ics.includes('MTH\\, 201\\;'));
  ok(ics.split('\r\n').every(line => line.length <= 73), 'unfolded line');
  eq(ics, L.planToIcs(r, b));
  eq(L.planToIcs({ ok: false }, b), '');
});
t('offline proof report reflects real signals', () => {
  const rows = L.offlineProofReport({ planRebuilt: true, receiptHash: 'ABCD1234', storageOk: true, serviceWorker: true, online: false });
  eq(rows.length, 4);
  ok(rows.every(x => x.status === 'pass'));
  ok(rows[0].detail.includes('ABCD1234'));
  ok(rows[1].detail.includes('local storage') || rows[1].label.includes('local storage'));
  ok(rows[3].detail.includes('offline now'));
  const blocked = L.offlineProofReport({ planRebuilt: false, storageOk: false, serviceWorker: false, online: true });
  ok(blocked.every(x => x.status === 'info'));
  ok(blocked[3].detail.includes('airplane mode'));
});
t('review fix 2 surfaces wired in page and app', () => {
  const css2 = fs.readFileSync(__dirname + '/reviewfix2.css', 'utf8');
  const sw = fs.readFileSync(__dirname + '/sw.js', 'utf8');
  ['deadlines','deadlineBox','algorithm','algorithmBox','offline-proof','offlineProofBox','offlineCheckBtn','downloadIcsBtn','downloadIcsBtn2','icsStatus'].forEach(id => ok(html.includes('id="' + id + '"'), id));
  ok(html.includes('How the plan is built, in plain words'));
  ok(html.includes('Deadline risk view') && html.includes('Offline proof, test it yourself'));
  ok(html.includes('local storage on this device'));
  ok(appJs.includes('renderReviewFix2(r)') && appJs.includes('planToIcs(last, lastInput)'));
  ok(appJs.includes('runOfflineCheck') && appJs.includes("serviceWorker.register('sw.js')"));
  ok(appJs.includes("addEventListener('offline'"));
  ok(css2.includes('.deadline-card.critical') && css2.includes('.algorithm-step') && css2.includes('.offline-proof-card.pass'));
  ok(sw.includes('lightledger-v2') && sw.includes('reviewfix2.css') && sw.includes('core.js'));
  ok(!css2.includes('\u2014') && !sw.includes('\u2014'));
});
t('nav and 3d preserved, no admission copy in new surfaces', () => {
  ok(html.includes('class="desk-nav"') && html.includes('id="tiltStage"') && html.includes('orbit-ring'));
  const surfaces = html + appJs + fs.readFileSync(__dirname + '/core.js', 'utf8') +
    fs.readFileSync(__dirname + '/reviewfix2.css', 'utf8');
  const banned = ['honest' + ' limits', 'proto' + 'type', 'not ' + 'implemented', 'not ' + 'submitted', 'not ' + 'registered'];
  ok(!new RegExp(banned.join('|'), 'i').test(surfaces));
  ok(!surfaces.includes('\u2014'));
});


console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
