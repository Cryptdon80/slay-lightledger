
/* super1224: menu guard plus tools. No network, no tracking. */
(function(){
"use strict";
var $=function(id){return document.getElementById(id);};
var num=function(id){var e=$(id);var v=e?parseFloat(e.value):0;return isFinite(v)?v:0;};
var txt=function(id){var e=$(id);return e?String(e.value||"").trim():"";};
var fmt=function(n,d){return Number(n).toLocaleString("en-US",{minimumFractionDigits:d||0,maximumFractionDigits:d||0});};
var dayMs=86400000;
function iso(d){return d.toISOString().slice(0,10);}
function pretty(d){return d.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});}
function parseDate(id){var v=txt(id);if(!v)return null;var d=new Date(v+"T12:00:00");return isNaN(d)?null:d;}
function setDate(id,daysFromNow){var e=$(id);if(e&&!e.value){var d=new Date();d.setDate(d.getDate()+daysFromNow);e.value=iso(d);}}

/* Menu guard: every menu link closes the panel before the jump,
   Escape closes, aria resets, and scrolling back up never reopens it. */
(function menuGuard(){
  var panels=["menu","mobile-menu","siteMenu"].map($).filter(Boolean);
  var burgers=["burger","menu-btn","menuBtn"].map($).filter(Boolean);
  if(!panels.length||!burgers.length)return;
  var hadHidden=panels.map(function(p){return p.hasAttribute("hidden");});
  function close(){
    panels.forEach(function(p,i){
      p.classList.remove("open");
      if(hadHidden[i])p.hidden=true;
      if(p.id==="siteMenu")p.setAttribute("aria-hidden","true");
    });
    burgers.forEach(function(b){
      b.classList.remove("open");
      b.setAttribute("aria-expanded","false");
      b.setAttribute("aria-label","Open menu");
    });
    document.body.classList.remove("menu-open","menuOpen","cl-open","nav-open");
    document.body.style.overflow="";
    var bd=$("menuBackdrop");if(bd)bd.hidden=true;
  }
  document.addEventListener("click",function(ev){
    var a=ev.target.closest?ev.target.closest("a[href^='#']"):null;
    if(!a)return;
    var inside=panels.some(function(p){return p.contains(a);});
    if(inside)close();
  },true);
  document.addEventListener("keydown",function(ev){
    if(ev.key!=="Escape")return;
    var wasOpen=burgers.some(function(b){return b.getAttribute("aria-expanded")==="true";});
    close();
    if(wasOpen&&burgers[0])burgers[0].focus({preventScroll:true});
  },true);
  window.addEventListener("hashchange",close);
})();

/* Copy buttons with an honest fallback. */
document.querySelectorAll("[data-copy]").forEach(function(btn){
  btn.addEventListener("click",function(){
    var el=$(btn.getAttribute("data-copy"));if(!el)return;
    var text=el.textContent.trim();var old=btn.textContent;
    function done(ok){btn.textContent=ok?"Copied":"Select the text above to copy";setTimeout(function(){btn.textContent=old;},1800);}
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(function(){done(true);},function(){done(false);});
    }else{done(false);}
  });
});
function bind(ids,fn){ids.forEach(function(id){var e=$(id);if(e){e.addEventListener("input",fn);e.addEventListener("change",fn);}});fn();}

/* LightLedger */
if($("ll-split-out")){
  bind(["ll-light","ll-study","ll-mb","ll-price","ll-days"],function(){
    var light=Math.max(0,num("ll-light")),study=Math.max(0,num("ll-study"));
    var online=Math.min(light,study),offline=Math.max(0,study-online);
    var weeklyMb=online*num("ll-mb")*Math.max(1,num("ll-days"));
    var cost=weeklyMb/1000*Math.max(0,num("ll-price"));
    $("ll-split-out").textContent=
      "Online inside light: "+fmt(online,1)+" hours a day.\n"+
      "Offline recall: "+fmt(offline,1)+" hours a day.\n"+
      "Weekly data: "+fmt(Math.round(weeklyMb))+" MB, about "+fmt(Math.round(cost))+" naira at your price per GB.\n"+
      (offline>0?"Download the heavy material during light hours so the dark hours still count.":"Your whole study day fits inside your light window.");
  });
}
if($("ll-exam-out")){
  setDate("ll-exam",21);
  bind(["ll-exam","ll-topics","ll-mins","ll-avail"],function(){
    var exam=parseDate("ll-exam");if(!exam){$("ll-exam-out").textContent="Pick an exam date to see the countdown.";return;}
    var today=new Date();today.setHours(12,0,0,0);
    var days=Math.round((exam-today)/dayMs);
    var total=Math.max(0,num("ll-topics"))*Math.max(0,num("ll-mins"));
    if(days<=0){$("ll-exam-out").textContent="That exam date is today or past. Pick a future date to plan backwards.";return;}
    var perDay=total/days,sessions=Math.ceil(perDay/50),avail=Math.max(0,num("ll-avail"));
    $("ll-exam-out").textContent=
      days+" days to "+pretty(exam)+".\n"+
      fmt(Math.round(total))+" minutes of topics left, so "+fmt(Math.round(perDay))+" minutes a day.\n"+
      "That is "+sessions+" session"+(sessions===1?"":"s")+" of 50 minutes a day.\n"+
      (perDay<=avail?"It fits inside the "+fmt(avail)+" minutes a day you set. Keep one lighter day for revision.":"It needs "+fmt(Math.round(perDay-avail))+" minutes a day more than you set. Cut topics, start earlier, or raise the daily minutes.");
  });
}

/* ClearWell */
if($("cw-retest-out")){
  setDate("cw-date",0);
  bind(["cw-status","cw-date","cw-area"],function(){
    var d=parseDate("cw-date");if(!d){$("cw-retest-out").textContent="Pick the check date.";return;}
    var status=txt("cw-status"),area=txt("cw-area")||"your water point";
    var wait=status==="warning"?1:(status==="caution"?2:7);
    var retest=new Date(d.getTime()+wait*dayMs);
    var label=status==="warning"?"Warning":(status==="caution"?"Caution":"Within strip range");
    $("cw-retest-out").textContent=
      "Area: "+area+". Screening status: "+label+".\n"+
      "Suggested retest: "+pretty(retest)+" ("+wait+" day"+(wait===1?"":"s")+" after the check).\n"+
      (status==="warning"?"Retest with a fresh strip, tell neighbours calmly, and seek a certified lab where possible. Screening is not proof that water is safe or unsafe.":
       status==="caution"?"Retest with a fresh strip and compare. If caution repeats, seek a certified lab where possible.":
       "Keep the routine. Retest on the date above, or sooner if taste, colour, or smell changes.");
  });
}
if($("cw-log-out")){
  var key="clearwell-super1224-log",entries=[];
  try{entries=JSON.parse(localStorage.getItem(key)||"[]");if(!Array.isArray(entries))entries=[];}catch(e){entries=[];}
  function renderLog(){
    var counts={"Within strip range":0,"Caution":0,"Warning":0};
    entries.forEach(function(e){if(counts.hasOwnProperty(e.status))counts[e.status]++;});
    $("cw-log-out").textContent=entries.length?
      entries.length+" check"+(entries.length===1?"":"s")+" logged on this device. Within strip range: "+counts["Within strip range"]+". Caution: "+counts.Caution+". Warning: "+counts.Warning+".":
      "No checks logged yet on this device.";
    $("cw-log-list").innerHTML=entries.slice(-6).reverse().map(function(e){
      var li=document.createElement("li");
      var a=document.createElement("span");a.textContent=e.area+" , "+e.date;
      var b=document.createElement("strong");b.textContent=e.status;
      li.appendChild(a);li.appendChild(b);return li.outerHTML;
    }).join("");
  }
  $("cw-log-add").addEventListener("click",function(){
    entries.push({area:txt("cw-log-area")||"Water point",status:txt("cw-log-status"),date:iso(new Date()),note:"Screening log saved on this device. Not proof that water is safe."});
    try{localStorage.setItem(key,JSON.stringify(entries));}catch(e){}
    renderLog();
  });
  $("cw-log-download").addEventListener("click",function(){
    var blob=new Blob([JSON.stringify({kind:"clearwell-screening-log",exported:iso(new Date()),entries:entries},null,2)],{type:"application/json"});
    var a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="clearwell-screening-log.json";
    document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href);},500);
  });
  renderLog();
}

/* Loopbreak */
if($("lb-effort-out")){
  bind(["lb-views","lb-saves","lb-shares","lb-replies","lb-likes"],function(){
    var views=Math.max(0,num("lb-views"));
    var weighted=num("lb-saves")*3+num("lb-shares")*2.5+num("lb-replies")*2+num("lb-likes")*0.4;
    if(views<1){$("lb-effort-out").textContent="Add views above zero. The effort rate needs a view count to divide by.";return;}
    var rate=weighted/views,points=Math.min(42,rate*175);
    var read=rate>=0.18?"That rate sits near the buried gold effort pattern.":(rate>=0.13?"That rate sits near the Strong effort pattern.":(rate>=0.08?"That rate sits near the Watch effort pattern.":"That rate reads thin. Reach is doing more work than effort."));
    $("lb-effort-out").textContent=
      "Weighted effort: "+fmt(Math.round(weighted))+" from saves, shares, replies, and likes. Views add zero.\n"+
      "Weighted effort rate: "+fmt(rate*100,1)+"% of views.\n"+
      "Effort points before safeguards: about "+fmt(points,1)+" of 42.\n"+read+
      "\nEstimate only. The full board score also reads outlier, freshness, and safeguards.";
  });
}
if($("lb-brief-out")){
  bind(["lb-niche","lb-pattern","lb-cta"],function(){
    var niche=txt("lb-niche")||"your niche";
    $("lb-brief-out").textContent=
      "Brief for "+niche+".\n"+
      "Open with "+txt("lb-pattern")+".\n"+
      "Show the proof on screen, name the price or the result plainly, and keep one idea per post.\n"+
      "Close with: "+txt("lb-cta")+"\n"+
      "Post it, then judge it by saves, shares, and replies per view, not by views alone.";
  });
}

/* OrbitSend */
if($("os-split-out")){
  setDate("os-start",7);
  bind(["os-total","os-count","os-start","os-gap","os-window"],function(){
    var total=Math.max(0,num("os-total")),count=Math.min(24,Math.max(1,Math.round(num("os-count")||1)));
    var start=parseDate("os-start");if(!start){$("os-split-out").textContent="Pick the first release date.";return;}
    var gap=Math.max(1,num("os-gap")),win=Math.max(1,num("os-window")),each=total/count,lines=[];
    lines.push(count+" tranche"+(count===1?"":"s")+" of "+fmt(each,2)+" XLM each. Total "+fmt(total,2)+" XLM.");
    for(var i=0;i<count;i++){
      var rel=new Date(start.getTime()+i*gap*dayMs),exp=new Date(rel.getTime()+win*dayMs);
      lines.push("Tranche "+(i+1)+": release "+pretty(rel)+", claim by "+pretty(exp)+".");
    }
    lines.push("Plan only. Each tranche would be its own orbit, created separately.");
    $("os-split-out").textContent=lines.join("\n");
  });
}
if($("os-window-out")){
  setDate("os-release",-2);setDate("os-expiry",12);
  bind(["os-release","os-expiry"],function(){
    var rel=parseDate("os-release"),exp=parseDate("os-expiry");
    if(!rel||!exp){$("os-window-out").textContent="Pick both dates.";return;}
    if(exp<=rel){$("os-window-out").textContent="Expiry must sit after release. Fix the dates and check again.";return;}
    var today=new Date();today.setHours(12,0,0,0);
    var toRel=Math.round((rel-today)/dayMs),toExp=Math.round((exp-today)/dayMs);
    $("os-window-out").textContent=
      "Release "+pretty(rel)+". Expiry "+pretty(exp)+".\n"+
      (toRel>0?"Not open yet. It opens in "+toRel+" day"+(toRel===1?"":"s")+", and the receiver cannot claim before then.":
       toExp>0?"Open now. "+toExp+" day"+(toExp===1?"":"s")+" left to claim before expiry.":
       "Expired. If nobody claimed, the sender reclaim path is the one to check.");
  });
}

/* PiMarket */
if($("pm-budget-out")){
  bind(["pm-hours","pm-rate","pm-travel","pm-materials"],function(){
    var labour=Math.max(0,num("pm-hours"))*Math.max(0,num("pm-rate"));
    var travel=Math.max(0,num("pm-travel")),materials=Math.max(0,num("pm-materials"));
    var subtotal=labour+travel+materials,fee=subtotal*0.05,total=subtotal+fee;
    $("pm-budget-out").textContent=
      "Labour: "+fmt(labour,2)+" sample Pi. Travel: "+fmt(travel,2)+". Materials: "+fmt(materials,2)+".\n"+
      "Sample platform fee at 5 percent: "+fmt(fee,2)+" sample Pi.\n"+
      "Customer budget: "+fmt(total,2)+" sample Pi. Provider side before any other costs: "+fmt(subtotal,2)+" sample Pi.\n"+
      "Agree the final price in the booking before work starts. Sample figures only.";
  });
}
if($("pm-dispute-out")){
  bind(["pm-stage","pm-issue"],function(){
    var stage=txt("pm-stage"),issue=txt("pm-issue");
    var base={
      "no-show":["The agreed arrival time from the booking","Chat or call attempts with times","A photo of the location at the agreed time, if safe to take"],
      "quality":["Before and after photos of the work","The exact part of the job that falls short","What a fair fix would look like, in one sentence"],
      "price":["The price agreed in the booking","The new price asked on arrival, and when it was asked","Any written quote or screenshot"],
      "damage":["Photos of the damage, wide and close","When you noticed it","A repair estimate if you have one"]
    }[issue]||[];
    var stageNote={
      "requested":"No work has started. Cancelling cleanly may settle it without a dispute.",
      "in-progress":"Pause further work until both sides agree the next step in writing.",
      "done":"Do not confirm yet. Confirmation issues the trust receipt and unlocks the review.",
      "confirmed":"A trust receipt already exists. Keep it with the evidence, since it anchors the timeline."
    }[stage]||"";
    $("pm-dispute-out").textContent=
      "Gather this evidence:\n"+base.map(function(x,i){return (i+1)+". "+x+".";}).join("\n")+
      "\n"+stageNote;
  });
}
})();
