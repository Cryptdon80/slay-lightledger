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
t('whatsapp text carries receipt and courses', () => { const r = L.plan(structuredClone(base)); const s = L.whatsappText(r, 'DoN'); ok(s.includes(r.receipt.hash)); ok(s.includes('MTH 201')); ok(!s.includes('—')); });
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
  ok(txt.includes('Exam countdown')); ok(!txt.includes('—'));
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

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
