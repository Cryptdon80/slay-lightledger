/* LightLedger core engine. Deterministic, testable, no network.
   Plans study sessions around hostel power windows and a data budget.
   Online heavy work goes where light is likely. Offline reading fills
   the dark hours. Every plan ends with a costed receipt. */
(function (root) {
  'use strict';

  var DATA_MB_PER_ONLINE_HOUR = 180; // standard preset, labelled estimate
  var SESSION_MINUTES = 50;
  var BREAK_MINUTES = 10;
  var SESSION_PRESETS = [25, 50, 75];
  var DATA_PRESETS = [
    { id: 'light', label: 'Light: slides and chat', mbPerHour: 60 },
    { id: 'standard', label: 'Standard: video plus slides', mbPerHour: 180 },
    { id: 'video', label: 'Video heavy: HD lectures', mbPerHour: 350 }
  ];
  var DEFAULT_DAILY_CAP = 6;
  var DEFAULT_RESERVE_PERCENT = 15;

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

  function onlineRequired(c) {
    var share = {1:0,2:0.1,3:0.25,4:0.4,5:0.5}[c.difficulty] || 0;
    return Math.ceil(sessionsNeeded(c) * share);
  }
  function courseDailyCap(c, today) {
    var days = daysBetween(today, c.examDate);
    if (c.difficulty >= 4 || days <= 3) return 3;
    if (c.difficulty === 3 || days <= 7) return 2;
    return 1;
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

  function windowMinutes(w) {
    var d = w.end - w.start;
    if (d <= 0) d += 24;
    return d * 60;
  }
  /* Expected powered minutes: window length times reliability.
     A 4 hour window at 80 percent is 192 expected minutes, not 240. */
  function expectedPoweredMinutes(windows) {
    return Math.round((windows || []).reduce(function (sum, w) {
      return sum + windowMinutes(w) * clamp(w.reliability, 0, 1);
    }, 0));
  }
  function sessionMath(opts) {
    var mb = opts.sessionMinutes / 60 * opts.dataMbPerHour;
    return {
      sessionMinutes: opts.sessionMinutes,
      dataMbPerHour: opts.dataMbPerHour,
      mbPerSession: Math.round(mb * 10) / 10,
      costPerOnlineSession: Math.round(mb / 1024 * opts.dataPricePerGb),
      spendableBudgetNaira: Math.round(opts.dataBudgetNaira * (1 - opts.reservePercent / 100)),
      reserveBudgetNaira: Math.round(opts.dataBudgetNaira * opts.reservePercent / 100)
    };
  }

  function plan(input) {
    var today = input.today;
    var errors = [];
    (input.courses || []).forEach(function (c) {
      validateCourse(c, today).forEach(function (e) { errors.push(c.name + ': ' + e); });
    });
    if (!input.courses || !input.courses.length) errors.push('Add at least one course.');
    var seenNames = {};
    (input.courses || []).forEach(function (c) { var k=String(c.name||'').trim().toLowerCase(); if(k && seenNames[k]) errors.push('Duplicate course name: '+c.name); seenNames[k]=1; });
    if (!isNum(input.dataBudgetNaira) || input.dataBudgetNaira < 0) errors.push('Data budget must be zero or more.');
    if (!isNum(input.dataPricePerGb) || input.dataPricePerGb <= 0) errors.push('Data price per GB must be above zero.');
    var sessionMinutes = input.sessionMinutes == null ? SESSION_MINUTES : input.sessionMinutes;
    var dataMbPerHour = input.dataMbPerHour == null ? DATA_MB_PER_ONLINE_HOUR : input.dataMbPerHour;
    var dailyCap = input.dailyCap == null ? DEFAULT_DAILY_CAP : input.dailyCap;
    var reservePercent = input.reservePercent == null ? DEFAULT_RESERVE_PERCENT : input.reservePercent;
    if (!isNum(sessionMinutes) || sessionMinutes < 10 || sessionMinutes > 120) errors.push('Session length must be 10 to 120 minutes.');
    if (!isNum(dataMbPerHour) || dataMbPerHour <= 0) errors.push('Data use per hour must be above zero.');
    if (!isNum(dailyCap) || dailyCap < 1 || dailyCap > 12) errors.push('Daily cap must be 1 to 12 sessions.');
    if (!isNum(reservePercent) || reservePercent < 0 || reservePercent > 50) errors.push('Reserve must be 0 to 50 percent.');
    if (errors.length) return { ok: false, errors: errors };
    dailyCap = Math.floor(dailyCap);

    var horizon = Math.min(21, Math.max.apply(null, input.courses.map(function (c) {
      return daysBetween(today, c.examDate);
    })));
    horizon = Math.max(1, horizon);

    var slotsPerDay = daySlots(input);
    var onlineSlots = slotsPerDay.filter(function (s) { return s.kind === 'online'; });
    var offlineSlots = slotsPerDay.filter(function (s) { return s.kind === 'offline'; });

    // Data budget caps online hours, after holding a reserve back.
    // Reliability caps them too: only expected powered minutes count,
    // and the same reserve is held against a dark evening.
    var math = sessionMath({ sessionMinutes: sessionMinutes, dataMbPerHour: dataMbPerHour,
      dataPricePerGb: input.dataPricePerGb, dataBudgetNaira: input.dataBudgetNaira,
      reservePercent: reservePercent });
    var expectedMinPerDay = expectedPoweredMinutes(input.powerWindows);
    var plannedPowerMinPerDay = Math.floor(expectedMinPerDay * (1 - reservePercent / 100));
    function onlineCapFor(budget, expectedMin) {
      var byBudget = Math.floor((budget * (1 - reservePercent / 100) / input.dataPricePerGb) *
        1024 / dataMbPerHour * 60 / sessionMinutes);
      var byPower = onlineSlots.length
        ? Math.floor(expectedMin * (1 - reservePercent / 100) * horizon / sessionMinutes) : 0;
      return { byBudget: byBudget, byPower: byPower,
        effective: Math.max(0, Math.min(byBudget, byPower, onlineSlots.length * horizon)) };
    }
    var caps = onlineCapFor(input.dataBudgetNaira, expectedMinPerDay);
    var onlineCap = caps.effective;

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

    // Required online work first: hard topics need powered time.
    // Then flexible sessions, interleaved by weight with decay.
    var queue = [];
    function buildQueue(requiredOnly) {
      var rem = {}, pk = {};
      ranked.forEach(function (c) { rem[c.name] = requiredOnly ? onlineRequired(c) : need[c.name] - onlineRequired(c); pk[c.name]=0; });
      var total = ranked.reduce(function(a,c){return a+rem[c.name];},0);
      for (var qi=0; qi<total; qi++) {
        var best=null,bestScore=-1;
        ranked.forEach(function(c){ if(!rem[c.name])return; var score=courseWeight(c,today)/(1+pk[c.name]*0.35); if(score>bestScore){bestScore=score;best=c;} });
        if(!best)break; queue.push({course:best, requiredOnline:requiredOnly}); rem[best.name]--; pk[best.name]++;
      }
    }
    buildQueue(true); buildQueue(false);

    // Spread across days under a daily cap. No day one bunching:
    // each session goes to the least loaded eligible day before its
    // exam, with a penalty for stacking one course on one day.
    var schedule = [];
    var dayCount = [], dayKind = [], courseDay = {}, usedIntervals = [];
    for (var d0 = 0; d0 < horizon; d0++) { dayCount.push(0); dayKind.push({ online: 0, offline: 0 }); usedIntervals.push([]); }
    function freeSlot(day, kind) {
      var pool = (kind === 'online' ? onlineSlots : offlineSlots).slice().sort(function(a,b){return a.hour-b.hour;});
      for (var i=0;i<pool.length;i++) {
        var start = pool[i].hour*60, end = start+sessionMinutes;
        if (end > input.sleepHour*60) continue;
        var clash = usedIntervals[day].some(function(iv){ return start < iv.end && iv.start < end; });
        if (!clash) return {slot:pool[i], start:start, end:end};
      }
      return null;
    }
    function chooseDay(c, kind) {
      var span = Math.max(1, Math.min(horizon, daysBetween(today, c.examDate)));
      var chosen=-1, chosenScore=Infinity, chosenSlot=null;
      for (var day=0; day<span; day++) {
        if (dayCount[day] >= dailyCap) continue;
        var same=(courseDay[c.name]&&courseDay[c.name][day])||0;
        if (same >= courseDailyCap(c,today)) continue;
        var fs=freeSlot(day,kind); if(!fs) continue;
        var score=dayCount[day]+same*0.6+(day/span)*0.01;
        if(score<chosenScore){chosenScore=score;chosen=day;chosenSlot=fs;}
      }
      return chosen===-1?null:{day:chosen,slot:chosenSlot.slot,start:chosenSlot.start,end:chosenSlot.end};
    }
    queue.forEach(function (item) {
      var c=item.course;
      var kinds = item.requiredOnline ? ['online'] : (c.difficulty>=3?['online','offline']:['offline','online']);
      for (var k=0;k<kinds.length;k++) {
        var kind=kinds[k];
        if (kind==='online' && onlineUsed>=capacityOnline) continue;
        var pick=chooseDay(c,kind); if(!pick) continue;
        var day=pick.day;
        dayCount[day]++; dayKind[day][kind]++;
        usedIntervals[day].push({start:pick.start,end:pick.end});
        courseDay[c.name]=courseDay[c.name]||{}; courseDay[c.name][day]=(courseDay[c.name][day]||0)+1;
        if(kind==='online')onlineUsed++;
        allocated[c.name][kind]++;
        schedule.push({day:day,course:c.name,kind:kind,hour:pick.slot.hour,startMinute:pick.start,endMinute:pick.end,minutes:sessionMinutes,power:Math.round(pick.slot.power*100),requiredOnline:item.requiredOnline,task:kind==='online'?'Watch, download and test yourself while light is on':'Read saved notes and write recall answers, no data needed'});
        return;
      }
    });
    schedule.sort(function (a, b) { return a.day - b.day || a.startMinute - b.startMinute; });

    var totalAllocated = schedule.length;
    var dataMb = onlineUsed * sessionMinutes / 60 * dataMbPerHour;
    var dataCost = dataMb / 1024 * input.dataPricePerGb;

    var perCourse = ranked.map(function (c) {
      var got = allocated[c.name].online + allocated[c.name].offline;
      return {
        name: c.name, examDate: c.examDate, daysLeft: daysBetween(today, c.examDate),
        needed: need[c.name], planned: got,
        online: allocated[c.name].online, offline: allocated[c.name].offline, onlineRequired: onlineRequired(c), onlineShortfall: Math.max(0, onlineRequired(c)-allocated[c.name].online), dailyCap: courseDailyCap(c,today),
        coverage: need[c.name] ? Math.round(got / need[c.name] * 100) : 100,
        risk: got >= need[c.name] ? 'Covered' : (got >= need[c.name] * 0.7 ? 'Tight' : 'At risk'),
        countdown: countdownRisk(c, today, got, need[c.name])
      };
    });

    var offlinePack = ranked.map(function (c) {
      return {
        course: c.name,
        sessions: schedule.filter(function(x){return x.course===c.name;}),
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
      onlineSessions: onlineUsed, onlineRequired: ranked.reduce(function(a,c){return a+onlineRequired(c);},0), onlineShortfall: ranked.reduce(function(a,c){return a+Math.max(0,onlineRequired(c)-allocated[c.name].online);},0), partial: totalAllocated < totalNeed,
      offlineSessions: totalAllocated - onlineUsed,
      studyHours: Math.round(totalAllocated * sessionMinutes / 60 * 10) / 10,
      dataMb: Math.round(dataMb), dataCostNaira: Math.round(dataCost),
      budgetNaira: input.dataBudgetNaira,
      budgetLeftNaira: Math.round(input.dataBudgetNaira - dataCost),
      horizonDays: horizon,
      poweredHoursPerDay: onlineSlots.length,
      sessionMinutes: sessionMinutes,
      dataMbPerHour: dataMbPerHour,
      dailyCap: dailyCap,
      maxSessionsInOneDay: dayCount.length ? Math.max.apply(null, dayCount) : 0,
      daysUsed: dayCount.filter(function (n) { return n > 0; }).length,
      reservePercent: reservePercent,
      reserveBudgetNaira: math.reserveBudgetNaira,
      spendableBudgetNaira: math.spendableBudgetNaira,
      expectedPoweredMinutesPerDay: expectedMinPerDay,
      plannedPoweredMinutesPerDay: plannedPowerMinPerDay,
      reservePoweredMinutesPerDay: expectedMinPerDay - plannedPowerMinPerDay
    };
    receipt.hash = fingerprint(JSON.stringify([receipt, perCourse.map(function (p) { return [p.name, p.planned]; })]));

    math.onlineCapByBudget = caps.byBudget;
    math.onlineCapByPower = caps.byPower;
    math.onlineCapEffective = caps.effective;
    math.expectedPoweredMinutesPerDay = expectedMinPerDay;
    math.plannedPoweredMinutesPerDay = plannedPowerMinPerDay;
    var sensitivity = [
      { label: 'Light 20 points less reliable', expectedMin: expectedPoweredMinutes((input.powerWindows || []).map(function (w) { return { start: w.start, end: w.end, reliability: clamp(w.reliability - 0.2, 0, 1) }; })), onlineCap: onlineCapFor(input.dataBudgetNaira,
          expectedPoweredMinutes((input.powerWindows || []).map(function (w) {
            return { start: w.start, end: w.end, reliability: clamp(w.reliability - 0.2, 0, 1) }; }))).effective },
      { label: 'Your settings', onlineCap: caps.effective },
      { label: 'Light 20 points more reliable', expectedMin: expectedPoweredMinutes((input.powerWindows || []).map(function (w) { return { start: w.start, end: w.end, reliability: clamp(w.reliability + 0.2, 0, 1) }; })), onlineCap: onlineCapFor(input.dataBudgetNaira,
          expectedPoweredMinutes((input.powerWindows || []).map(function (w) {
            return { start: w.start, end: w.end, reliability: clamp(w.reliability + 0.2, 0, 1) }; }))).effective },
      { label: 'Budget 25 percent lower', onlineCap: onlineCapFor(input.dataBudgetNaira * 0.75, expectedMinPerDay).effective },
      { label: 'Budget 25 percent higher', onlineCap: onlineCapFor(input.dataBudgetNaira * 1.25, expectedMinPerDay).effective }
    ].map(function (row) {
      if (row.expectedMin == null) row.expectedMin = expectedMinPerDay;
      row.onlineCostNaira = Math.round(Math.min(row.onlineCap, totalNeed) *
        sessionMinutes / 60 * dataMbPerHour / 1024 * input.dataPricePerGb);
      return row;
    });
    var todayNext = schedule.filter(function (x) { return x.day === 0; }).slice(0, 3);

    var advice = [];
    perCourse.filter(function (p) { return p.risk === 'At risk'; }).forEach(function (p) {
      advice.push(p.name + ' is at risk. Add powered hours, raise the data budget, or cut topics to past question areas.');
    });
    if (receipt.onlineShortfall) advice.push('Partial plan: '+receipt.onlineShortfall+' required online sessions do not fit this budget and light window. They are not hidden as offline work.');
    if (receipt.budgetLeftNaira < 0) advice.push('Plan exceeds the data budget. Reduce online sessions.');
    if (!onlineSlots.length) advice.push('No reliable light window set. Plan is offline only, downloads must happen on campus.');
    if (!advice.length) advice.push('Plan fits your light and data budget. Download the offline pack in the first powered window.');

    return { ok: true, today: today, receipt: receipt, perCourse: perCourse, schedule: schedule, offlinePack: offlinePack, advice: advice, math: math, sensitivity: sensitivity, todayNext: todayNext };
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
    out.push('Today, next 3:');
    (result.todayNext || []).forEach(function (s) {
      out.push(String(s.hour).padStart(2, '0') + ':00 ' + s.course + ' (' + s.kind + ', ' +
        (s.minutes || SESSION_MINUTES) + ' min) ' + s.task);
    });
    out.push('');
    out.push('Full actual schedule ('+result.schedule.length+' sessions):');
    result.schedule.forEach(function (s) {
      out.push('Day ' + (s.day + 1) + ' ' + String(Math.floor((s.startMinute||s.hour*60)/60)).padStart(2,'0') + ':' + String((s.startMinute||0)%60).padStart(2,'0') + ' ' + s.course +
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

  /* Optional AI prompt generator. This writes a prompt
     locally, offline. It calls no model and needs no account.
     The student may paste it into any AI tutor they already use,
     with their own notes, or ignore it and read offline. */
  function generatePrompt(result, courseName, mode) {
    if (!result || !result.ok) return 'Build a plan first, then generate a prompt.';
    var p = result.perCourse.filter(function (x) { return x.name === courseName; })[0] ||
            result.perCourse[0];
    var m = mode || 'explain';
    var ask = m === 'quiz'
      ? 'Quiz me one question at a time on the notes I paste below. Wait for my answer, mark it, explain the gap in plain words, then ask the next question. Start easy and get harder.'
      : m === 'past'
      ? 'Using only the notes I paste below, write past question style questions with a marking guide. Do not invent topics that are not in my notes. Flag anything my notes do not cover.'
      : 'Explain the notes I paste below like a patient tutor. Use one worked example, then ask me one check question and wait for my answer before continuing.';
    return [
      'I am a Nigerian university student revising ' + p.name + '.',
      'My exam is in ' + p.daysLeft + ' days. My plan gives this course ' +
        p.planned + ' of ' + p.needed + ' sessions (' + p.online + ' online, ' +
        p.offline + ' offline) because hostel light and data money are limited.',
      ask,
      'Keep answers short enough to read on a phone with low battery. If my notes are missing something, say so instead of guessing.',
      '',
      'My notes:',
      '[paste your notes or past questions here]'
    ].join('\n');
  }


  /* Plain words version of the allocator, with the live numbers from
     this plan. Same rules the code runs, no new claims. */
  function explainAlgorithm(result, input) {
    if (!result || !result.ok) return [];
    var r = result.receipt;
    var courses = (input && input.courses) || [];
    var today = (input && input.today) || result.today;
    var ranked = courses.slice().sort(function (a, b) {
      return courseWeight(b, today) - courseWeight(a, today);
    });
    var top = ranked[0];
    var steps = [
      { title: '1. Count the sessions each course needs',
        body: 'One session per topic, plus extra revision passes as difficulty rises. ' +
          (top ? top.name + ' has ' + top.topics + ' topics at difficulty ' + top.difficulty +
            ', so it needs ' + sessionsNeeded(top) + ' sessions. ' : '') +
          'This plan needs ' + r.needed + ' sessions in total.' },
      { title: '2. Rank courses by pressure',
        body: 'Harder courses, more topics and a nearer exam all push a course up the queue. ' +
          (top ? top.name + ' ranks first in this plan, so it gets first pick of powered time. ' : '') +
          'No course is dropped: the queue keeps rotating, and a course that already has sessions waits a little longer for its next one.' },
      { title: '3. Work out the light you can count on',
        body: 'Your light window is discounted by reliability first. This plan counts on about ' +
          r.expectedPoweredMinutesPerDay + ' powered minutes a day, holds ' +
          r.reservePoweredMinutesPerDay + ' of them back as reserve, and only plans ' +
          r.plannedPoweredMinutesPerDay + ' minutes of powered work a day.' },
      { title: '4. Cap online time by money and by light',
        body: 'Online sessions must fit both caps, and the lower one wins. The data budget allows up to ' +
          (result.math ? result.math.onlineCapByBudget : r.onlineSessions) +
          ' online sessions after the ' + r.reservePercent + ' percent reserve, light allows up to ' +
          (result.math ? result.math.onlineCapByPower : r.onlineSessions) +
          ', so this plan uses ' + r.onlineSessions + ' online sessions costing about NGN ' +
          r.dataCostNaira + ' of NGN ' + r.budgetNaira + '.' },
      { title: '5. Powered slots first for work that needs data',
        body: 'The hardest courses need some sessions online for videos, downloads and past questions. Those ' +
          r.onlineRequired + ' required online sessions are placed first, inside the light window. ' +
          (r.onlineShortfall ? r.onlineShortfall + ' of them do not fit this budget and light window, and the receipt names that gap instead of hiding it as offline work. '
                             : 'All of them fit in this plan. ') +
          'Everything else becomes offline recall that needs no data.' },
      { title: '6. Spread the days, respect the caps',
        body: 'Each session goes to the least loaded day before that course exam, under your cap of ' +
          r.dailyCap + ' sessions a day and a per course daily cap. That is why day one is not a punishment: this plan spreads ' +
          r.sessions + ' sessions over ' + r.daysUsed + ' days, busiest day ' + r.maxSessionsInOneDay + '.' }
    ];
    return steps;
  }

  /* Deadline risk view: one flag per course, nearest exam first.
     The flag blends days left with the session gap, so a covered
     course with an exam tomorrow still reads as urgent. */
  function deadlineRisks(result) {
    if (!result || !result.ok) return [];
    return result.perCourse.slice().sort(function (a, b) { return a.daysLeft - b.daysLeft; })
      .map(function (p) {
        var shortfall = Math.max(0, p.needed - p.planned);
        var level, flag;
        if (p.daysLeft <= 2 || (p.daysLeft <= 5 && shortfall > 0)) { level = 'critical'; flag = 'Critical deadline'; }
        else if (p.daysLeft <= 5 || (p.daysLeft <= 10 && (shortfall > 0 || p.risk !== 'Covered'))) { level = 'high'; flag = 'High deadline risk'; }
        else if (p.daysLeft <= 14 || shortfall > 0 || p.risk !== 'Covered') { level = 'medium'; flag = 'Watch this date'; }
        else { level = 'low'; flag = 'On track'; }
        var perDay = p.daysLeft > 0 ? Math.round(p.needed / p.daysLeft * 10) / 10 : p.needed;
        var reason = 'Exam on ' + p.examDate + ', ' + p.daysLeft + (p.daysLeft === 1 ? ' day' : ' days') +
          ' away. Plan covers ' + p.planned + ' of ' + p.needed + ' sessions (' + p.coverage +
          ' percent), about ' + perDay + ' sessions a day to finish on time.' +
          (shortfall ? ' Gap: ' + shortfall + ' sessions.' : ' No session gap.') +
          (p.onlineShortfall ? ' Required online gap: ' + p.onlineShortfall + ' sessions.' : '');
        return { name: p.name, examDate: p.examDate, daysLeft: p.daysLeft, level: level, flag: flag,
          risk: p.risk, planned: p.planned, needed: p.needed, coverage: p.coverage,
          shortfall: shortfall, onlineShortfall: p.onlineShortfall || 0,
          sessionsPerDayNeeded: perDay, reason: reason, action: p.countdown.action };
      });
  }

  /* Calendar export: one reminder per planned session plus an all day
     exam marker per course. Times are the local clock times in the
     plan, written as floating local time so any calendar app shows
     them at the hour the student picked. */
  function icsEscape(v) {
    return String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/;/g, '\\;')
      .replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }
  function icsFold(line) {
    var out = [];
    while (line.length > 73) { out.push(line.slice(0, 73)); line = ' ' + line.slice(73); }
    out.push(line);
    return out;
  }
  function icsStamp(dateStr, dayOffset, minuteOfDay) {
    var d = new Date(Date.parse(dateStr) + (dayOffset || 0) * 86400000);
    var ymd = d.toISOString().slice(0, 10).replace(/-/g, '');
    if (minuteOfDay == null) return ymd;
    var hh = String(Math.floor(minuteOfDay / 60) % 24).padStart(2, '0');
    var mm = String(minuteOfDay % 60).padStart(2, '0');
    return ymd + 'T' + hh + mm + '00';
  }
  function planToIcs(result, input) {
    if (!result || !result.ok) return '';
    var today = (typeof input === 'string' ? input : (input && input.today)) || result.today;
    if (!today || isNaN(Date.parse(today))) return '';
    var hash = result.receipt.hash;
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LightLedger//Study plan//EN',
      'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:LightLedger plan ' + hash];
    result.schedule.forEach(function (s, i) {
      var start = s.startMinute == null ? s.hour * 60 : s.startMinute;
      var end = s.endMinute == null ? start + (s.minutes || SESSION_MINUTES) : s.endMinute;
      lines.push('BEGIN:VEVENT',
        'UID:lightledger-' + hash + '-session-' + (i + 1) + '@lightledger',
        'DTSTAMP:' + icsStamp(today, 0, 0) + 'Z',
        'DTSTART:' + icsStamp(today, s.day, start),
        'DTEND:' + icsStamp(today, s.day, end),
        'SUMMARY:' + icsEscape(s.course + ' study, ' + (s.kind === 'online' ? 'light on, online' : 'offline recall')),
        'DESCRIPTION:' + icsEscape(s.task + '. Receipt ' + hash + '.'),
        'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY',
        'DESCRIPTION:' + icsEscape(s.course + ' study starts in 15 minutes'),
        'END:VALARM', 'END:VEVENT');
    });
    deadlineRisks(result).forEach(function (d) {
      lines.push('BEGIN:VEVENT',
        'UID:lightledger-' + hash + '-exam-' + d.name.replace(/[^A-Za-z0-9]+/g, '-') + '@lightledger',
        'DTSTAMP:' + icsStamp(today, 0, 0) + 'Z',
        'DTSTART;VALUE=DATE:' + String(d.examDate).replace(/-/g, ''),
        'SUMMARY:' + icsEscape(d.name + ' exam, ' + d.flag),
        'DESCRIPTION:' + icsEscape(d.reason + ' ' + d.action),
        'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY',
        'DESCRIPTION:' + icsEscape(d.name + ' exam is tomorrow'),
        'END:VALARM', 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    var folded = [];
    lines.forEach(function (l) { folded = folded.concat(icsFold(l)); });
    return folded.join('\r\n') + '\r\n';
  }

  /* Offline proof rows from live browser signals. The page gathers the
     signals, this turns them into plain pass or info rows. */
  function offlineProofReport(signals) {
    var s = signals || {};
    return [
      { label: 'Planner runs on this device',
        status: s.planRebuilt ? 'pass' : 'info',
        detail: s.planRebuilt
          ? 'The plan just rebuilt here in the browser and matched receipt ' + (s.receiptHash || '') + '. No server call is part of building a plan.'
          : 'Build a plan, then run the check. The maths runs in this page.' },
      { label: 'Inputs saved in local storage',
        status: s.storageOk ? 'pass' : 'info',
        detail: s.storageOk
          ? 'A write and read back test passed on this device. Your planner inputs restore after a refresh, and Reset to sample clears them.'
          : 'Local storage is blocked in this browser, so inputs stay for this visit only. The plan itself still builds here.' },
      { label: 'Offline copy of the app',
        status: s.serviceWorker ? 'pass' : 'info',
        detail: s.serviceWorker
          ? 'The offline copy is registered on this device, so the page can reopen with no network after this first load.'
          : 'Keep this tab open and the planner keeps working with no network. On the live site the offline copy registers after first load.' },
      { label: 'Network right now',
        status: s.online === false ? 'pass' : 'info',
        detail: s.online === false
          ? 'You are offline now and this page is still planning. That is the proof.'
          : 'Test it: turn on airplane mode, change the data budget, and watch the receipt rebuild. Then refresh.' }
    ];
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
    shareReceipt: shareReceipt, generatePrompt: generatePrompt,
    explainAlgorithm: explainAlgorithm, deadlineRisks: deadlineRisks,
    planToIcs: planToIcs, offlineProofReport: offlineProofReport,
    expectedPoweredMinutes: expectedPoweredMinutes, sessionMath: sessionMath, onlineRequired: onlineRequired, courseDailyCap: courseDailyCap,
    SESSION_PRESETS: SESSION_PRESETS, DATA_PRESETS: DATA_PRESETS,
    DATA_MB_PER_ONLINE_HOUR: DATA_MB_PER_ONLINE_HOUR, SESSION_MINUTES: SESSION_MINUTES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LightLedger = api;
})(typeof window !== 'undefined' ? window : globalThis);
