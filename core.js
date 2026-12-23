/* LightLedger core engine. Deterministic, testable, no network.
   Plans study sessions around hostel power windows and a data budget.
   Online heavy work goes where light is likely. Offline reading fills
   the dark hours. Every plan ends with a costed receipt. */
(function (root) {
  'use strict';

  var DATA_MB_PER_ONLINE_HOUR = 180; // video plus slides, labelled estimate
  var SESSION_MINUTES = 50;
  var BREAK_MINUTES = 10;

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function isNum(n) { return typeof n === 'number' && isFinite(n); }

  function validateCourse(c, today) {
    var errors = [];
    if (!c || !String(c.name || '').trim()) errors.push('Course name is required.');
    if (!c || !isNum(c.difficulty) || c.difficulty < 1 || c.difficulty > 5) errors.push('Difficulty must be 1 to 5.');
    if (!c || !isNum(c.topics) || c.topics < 1) errors.push('Topics must be at least 1.');
    if (!c || !c.examDate || isNaN(Date.parse(c.examDate))) errors.push('Exam date is invalid.');
    else if (Date.parse(c.examDate) < Date.parse(today)) errors.push('Exam date is in the past.');
    return errors;
  }

  function daysBetween(a, b) {
    return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  }

  /* Urgency rises as the exam nears. Weight blends difficulty, topic
     load and urgency so scarce powered hours go where marks are at risk. */
  function courseWeight(c, today) {
    var days = Math.max(0, daysBetween(today, c.examDate));
    var urgency = 1 + 14 / (days + 2); // exam tomorrow weighs far more
    return c.difficulty * Math.sqrt(c.topics) * urgency;
  }

  function sessionsNeeded(c) {
    // One focused session per topic, plus revision passes for hard courses.
    return Math.ceil(c.topics * (1 + (c.difficulty - 1) * 0.18));
  }

  /* Power model: student reports typical light windows, e.g.
     [{start:19,end:23,reliability:0.8}]. Probability light is on at hour h. */
  function powerAt(windows, hour) {
    var p = 0.05; // baseline, generator or neighbour inverter chance
    (windows || []).forEach(function (w) {
      var inside = w.start <= w.end ? (hour >= w.start && hour < w.end)
                                    : (hour >= w.start || hour < w.end);
      if (inside) p = Math.max(p, clamp(w.reliability, 0, 1));
    });
    return p;
  }

  function slotKind(windows, hour) {
    return powerAt(windows, hour) >= 0.5 ? 'online' : 'offline';
  }

  /* Build day slots from wake to sleep, skipping class hours. */
  function daySlots(opts) {
    var slots = [];
    for (var h = opts.wakeHour; h < opts.sleepHour; h++) {
      if (opts.classHours && opts.classHours.indexOf(h) !== -1) continue;
      slots.push({ hour: h, kind: slotKind(opts.powerWindows, h), power: powerAt(opts.powerWindows, h) });
    }
    return slots;
  }

  function plan(input) {
    var today = input.today;
    var errors = [];
    (input.courses || []).forEach(function (c) {
      validateCourse(c, today).forEach(function (e) { errors.push(c.name + ': ' + e); });
    });
    if (!input.courses || !input.courses.length) errors.push('Add at least one course.');
    if (!isNum(input.dataBudgetNaira) || input.dataBudgetNaira < 0) errors.push('Data budget must be zero or more.');
    if (!isNum(input.dataPricePerGb) || input.dataPricePerGb <= 0) errors.push('Data price per GB must be above zero.');
    if (errors.length) return { ok: false, errors: errors };

    var horizon = Math.min(21, Math.max.apply(null, input.courses.map(function (c) {
      return daysBetween(today, c.examDate);
    })));
    horizon = Math.max(1, horizon);

    var slotsPerDay = daySlots(input);
    var onlineSlots = slotsPerDay.filter(function (s) { return s.kind === 'online'; });
    var offlineSlots = slotsPerDay.filter(function (s) { return s.kind === 'offline'; });

    // Data budget caps online hours. This is the fintech constraint.
    var affordableOnlineHours = (input.dataBudgetNaira / input.dataPricePerGb) * 1024 / DATA_MB_PER_ONLINE_HOUR;
    var onlineCap = Math.floor(affordableOnlineHours * 60 / SESSION_MINUTES);

    var ranked = input.courses.slice().sort(function (a, b) {
      return courseWeight(b, today) - courseWeight(a, today);
    });

    var need = {};
    ranked.forEach(function (c) { need[c.name] = sessionsNeeded(c); });
    var totalNeed = ranked.reduce(function (s, c) { return s + need[c.name]; }, 0);

    // Allocate round robin by weight so no course starves, online first
    // for the hardest topics, offline reading for the rest.
    var allocated = {}; ranked.forEach(function (c) { allocated[c.name] = { online: 0, offline: 0 }; });
    var onlineUsed = 0;
    var capacityOnline = Math.min(onlineCap, onlineSlots.length * horizon);
    var capacityOffline = offlineSlots.length * horizon;

    var queue = [];
    ranked.forEach(function (c) {
      for (var i = 0; i < need[c.name]; i++) queue.push(c);
    });
    // Interleave: sort queue by weight with decay so passes spread out.
    var seen = {};
    queue.sort(function (a, b) {
      seen[a.name] = (seen[a.name] || 0);
      var wa = courseWeight(a, today) / (1 + (a._n = (a._n || 0) + 1) * 0.35);
      var wb = courseWeight(b, today) / (1 + (b._n = (b._n || 0) + 1) * 0.35);
      return wb - wa;
    });
    ranked.forEach(function (c) { delete c._n; });

    var schedule = [];
    queue.forEach(function (c, idx) {
      var day = Math.floor(idx / Math.max(1, slotsPerDay.length));
      if (day >= horizon) return;
      var wantOnline = c.difficulty >= 3;
      var kind = null;
      if (wantOnline && onlineUsed < capacityOnline) { kind = 'online'; onlineUsed++; }
      else if (allocated[c.name].offline + allocated[c.name].online < need[c.name] &&
               schedule.filter(function (s) { return s.kind === 'offline'; }).length < capacityOffline) kind = 'offline';
      else if (onlineUsed < capacityOnline) { kind = 'online'; onlineUsed++; }
      if (!kind) return;
      allocated[c.name][kind]++;
      var pool = kind === 'online' ? onlineSlots : offlineSlots;
      var slot = pool.length ? pool[schedule.filter(function (s) { return s.day === day && s.kind === kind; }).length % pool.length] : { hour: 19, power: 0 };
      schedule.push({
        day: day, course: c.name, kind: kind, hour: slot.hour,
        power: Math.round(slot.power * 100),
        task: kind === 'online' ? 'Watch, download and test yourself while light is on'
                                : 'Read saved notes and write recall answers, no data needed'
      });
    });

    var totalAllocated = schedule.length;
    var dataMb = onlineUsed * SESSION_MINUTES / 60 * DATA_MB_PER_ONLINE_HOUR;
    var dataCost = dataMb / 1024 * input.dataPricePerGb;

    var perCourse = ranked.map(function (c) {
      var got = allocated[c.name].online + allocated[c.name].offline;
      return {
        name: c.name, examDate: c.examDate, daysLeft: daysBetween(today, c.examDate),
        needed: need[c.name], planned: got,
        online: allocated[c.name].online, offline: allocated[c.name].offline,
        coverage: need[c.name] ? Math.round(got / need[c.name] * 100) : 100,
        risk: got >= need[c.name] ? 'Covered' : (got >= need[c.name] * 0.7 ? 'Tight' : 'At risk'),
        countdown: countdownRisk(c, today, got, need[c.name])
      };
    });

    var offlinePack = ranked.map(function (c) {
      return {
        course: c.name,
        items: [
          'Save ' + c.topics + ' topic notes as PDF before the light window ends',
          'Screenshot past questions for ' + c.name,
          'Charge phone and power bank during the powered window'
        ]
      };
    });

    var receipt = {
      sessions: totalAllocated, needed: totalNeed,
      coverage: totalNeed ? Math.round(totalAllocated / totalNeed * 100) : 100,
      onlineSessions: onlineUsed,
      offlineSessions: totalAllocated - onlineUsed,
      studyHours: Math.round(totalAllocated * SESSION_MINUTES / 60 * 10) / 10,
      dataMb: Math.round(dataMb), dataCostNaira: Math.round(dataCost),
      budgetNaira: input.dataBudgetNaira,
      budgetLeftNaira: Math.round(input.dataBudgetNaira - dataCost),
      horizonDays: horizon,
      poweredHoursPerDay: onlineSlots.length
    };
    receipt.hash = fingerprint(JSON.stringify([receipt, perCourse.map(function (p) { return [p.name, p.planned]; })]));

    var advice = [];
    perCourse.filter(function (p) { return p.risk === 'At risk'; }).forEach(function (p) {
      advice.push(p.name + ' is at risk. Add powered hours, raise the data budget, or cut topics to past question areas.');
    });
    if (receipt.budgetLeftNaira < 0) advice.push('Plan exceeds the data budget. Reduce online sessions.');
    if (!onlineSlots.length) advice.push('No reliable light window set. Plan is offline only, downloads must happen on campus.');
    if (!advice.length) advice.push('Plan fits your light and data budget. Download the offline pack in the first powered window.');

    return { ok: true, receipt: receipt, perCourse: perCourse, schedule: schedule, offlinePack: offlinePack, advice: advice };
  }


  /* Exam countdown risk: time pressure separate from coverage risk.
     A covered course can still be urgent if the exam is tomorrow. */
  function countdownRisk(c, today, planned, needed) {
    var days = daysBetween(today, c.examDate);
    var perDay = days > 0 ? Math.round(needed / days * 10) / 10 : needed;
    var level, label;
    if (days <= 2) { level = 'critical'; label = days <= 0 ? 'Exam today' : 'Exam in ' + days + (days === 1 ? ' day' : ' days'); }
    else if (days <= 5) { level = 'high'; label = 'Exam in ' + days + ' days'; }
    else if (days <= 10) { level = 'medium'; label = 'Exam in ' + days + ' days'; }
    else { level = 'low'; label = 'Exam in ' + days + ' days'; }
    var shortfall = Math.max(0, needed - planned);
    return { daysLeft: days, level: level, label: label,
      sessionsPerDayNeeded: perDay, shortfall: shortfall,
      action: shortfall > 0
        ? 'Find ' + shortfall + ' more sessions before the exam, or cut to past question topics.'
        : (level === 'critical' || level === 'high'
          ? 'Plan covers it, but start today. No slack for a dark evening.'
          : 'Plan covers it with time to spare.') };
  }

  /* Course CSV import. Header aliases, quoted fields, bad rows named
     by line so a student can fix a spreadsheet export fast. */
  function splitCsvLine(line) {
    var out = [], cur = '', quoted = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') quoted = false;
        else cur += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  }

  function parseCoursesCsv(text, today) {
    var lines = String(text || '').split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (!lines.length) return { courses: [], errors: ['CSV is empty.'] };
    var head = splitCsvLine(lines[0]).map(function (h) { return h.toLowerCase().replace(/[^a-z]/g, ''); });
    function col(names) {
      for (var i = 0; i < head.length; i++) if (names.indexOf(head[i]) !== -1) return i;
      return -1;
    }
    var ci = {
      name: col(['course', 'coursename', 'name', 'code', 'coursecode']),
      difficulty: col(['difficulty', 'hard', 'level']),
      topics: col(['topics', 'topiccount', 'units']),
      examDate: col(['examdate', 'exam', 'date'])
    };
    var hasHeader = ci.name !== -1 || ci.examDate !== -1;
    if (!hasHeader) ci = { name: 0, difficulty: 1, topics: 2, examDate: 3 };
    var courses = [], errors = [];
    for (var r = hasHeader ? 1 : 0; r < lines.length; r++) {
      var cells = splitCsvLine(lines[r]);
      var c = {
        name: ci.name >= 0 ? (cells[ci.name] || '') : '',
        difficulty: ci.difficulty >= 0 ? Number(cells[ci.difficulty]) : 3,
        topics: ci.topics >= 0 ? Number(cells[ci.topics]) : 8,
        examDate: ci.examDate >= 0 ? (cells[ci.examDate] || '') : ''
      };
      var errs = validateCourse(c, today || '2000-01-01');
      if (errs.length) errors.push('Line ' + (r + 1) + ': ' + errs.join(' '));
      else courses.push(c);
      if (courses.length >= 12) { errors.push('Import capped at 12 courses.'); break; }
    }
    if (!courses.length && !errors.length) errors.push('No course rows found.');
    return { courses: courses, errors: errors };
  }

  function coursesToCsv(courses) {
    function q(v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var rows = ['course,difficulty,topics,examDate'];
    (courses || []).forEach(function (c) {
      rows.push([q(c.name), c.difficulty, c.topics, q(c.examDate)].join(','));
    });
    return rows.join('\n');
  }

  /* Offline pack as a plain text file a student can keep on the phone
     and open with no light and no data. */
  function offlinePackText(result) {
    if (!result || !result.ok) return 'LightLedger offline pack: build a plan first.';
    var r = result.receipt, out = [];
    out.push('LightLedger offline pack');
    out.push('Receipt ' + r.hash + ' | ' + r.sessions + ' sessions | ' + r.coverage + '% coverage');
    out.push('Data cost about NGN ' + r.dataCostNaira + ' of NGN ' + r.budgetNaira + ' budget');
    out.push('');
    out.push('Download inside the first powered window:');
    result.offlinePack.forEach(function (p) {
      out.push('');
      out.push(p.course);
      p.items.forEach(function (i) { out.push('- ' + i); });
    });
    out.push('');
    out.push('First days schedule:');
    result.schedule.slice(0, 24).forEach(function (s) {
      out.push('Day ' + (s.day + 1) + ' ' + String(s.hour).padStart(2, '0') + ':00 ' + s.course +
        ' (' + s.kind + ') ' + s.task);
    });
    out.push('');
    out.push('Exam countdown:');
    result.perCourse.forEach(function (p) {
      out.push(p.name + ': ' + p.countdown.label + ', ' + p.risk + '. ' + p.countdown.action);
    });
    return out.join('\n');
  }

  function shareReceipt(result) {
    if (!result || !result.ok) return { title: 'LightLedger', text: 'Build a plan first.' };
    return { title: 'LightLedger plan receipt ' + result.receipt.hash,
      text: whatsappText(result, 'student') };
  }

  function fingerprint(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8).toUpperCase();
  }

  function whatsappText(result, name) {
    if (!result.ok) return 'LightLedger: fix the plan inputs first.';
    var r = result.receipt;
    var lines = ['LightLedger plan for ' + (name || 'student'),
      r.sessions + ' sessions, ' + r.studyHours + ' study hours, ' + r.coverage + '% coverage',
      'Data cost about NGN ' + r.dataCostNaira + ' of NGN ' + r.budgetNaira + ' budget',
      'Receipt ' + r.hash];
    result.perCourse.forEach(function (p) {
      lines.push(p.name + ': ' + p.planned + '/' + p.needed + ' sessions, exam in ' + p.daysLeft + ' days, ' + p.risk);
    });
    return lines.join('\n');
  }

  var api = { plan: plan, powerAt: powerAt, courseWeight: courseWeight,
    sessionsNeeded: sessionsNeeded, validateCourse: validateCourse,
    whatsappText: whatsappText, fingerprint: fingerprint,
    parseCoursesCsv: parseCoursesCsv, coursesToCsv: coursesToCsv,
    countdownRisk: countdownRisk, offlinePackText: offlinePackText,
    shareReceipt: shareReceipt,
    DATA_MB_PER_ONLINE_HOUR: DATA_MB_PER_ONLINE_HOUR, SESSION_MINUTES: SESSION_MINUTES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LightLedger = api;
})(typeof window !== 'undefined' ? window : globalThis);
