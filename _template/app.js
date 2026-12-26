(function(){
'use strict';
var DATA = window.MIND_MAP_DATA;
var BRANCH_VARS = ['--b0','--b1','--b2','--b3','--b4','--b5'];
var $ = function(s,r){return (r||document).querySelector(s)};
var $$ = function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};

/* ── geometry ── */
var COL = 214, ROW = 72, SIB_GAP = 6, BR_GAP = 40, TRUNK = 14;
/* the first column has to clear the root card and leave room for the order numeral on the connector */
function colX(d){
  if (d <= 0) return 0;
  var c1 = Math.max(COL, sizeFor(0).w/2 + sizeFor(1).w/2 + 88);
  return c1 + (d-1)*COL;
}
var SIZE = { 0:{w:252,h:94}, 1:{w:224,h:64}, 2:{w:196,h:60}, 3:{w:190,h:58}, 4:{w:186,h:58} };
var MINZOOM = 0.22, MAXZOOM = 2.6;
function sizeFor(d){ return SIZE[Math.min(d,4)]; }

/* ── prepare tree ── */
var ALL = [], byId = {}, branchOf = {};
function prepare(node, depth, branch, parent){
  node.__depth = depth; node.__parent = parent || null;
  node.__branch = branch;
  node.__collapsed = false;
  node.children = node.children || [];
  ALL.push(node); byId[node.id] = node;
  for (var i=0;i<node.children.length;i++) prepare(node.children[i], depth+1, branch, node);
}
var root = DATA.root;
prepare(root, 0, 0, null);
root.__branch = 0;
root.children.forEach(function(b,i){
  branchOf[b.id] = i;
  (function mark(n){ n.__branch = i; n.children.forEach(mark); })(b);
});

var NODE_TOTAL = ALL.length - 1;
var BRANCHES = root.children.map(function(b,i){
  return { node:b, idx:i, name:b.title, icon:b.icon, count:countAll(b) };
});
function countAll(n){ var c = n.children.length; n.children.forEach(function(k){ c += countAll(k); }); return c; }

/* ── theme ── */
var html = document.documentElement;
function setTheme(t, save){
  html.setAttribute('data-theme', t);
  $('#icoSun').style.display = t === 'dark' ? 'none' : '';
  $('#icoMoon').style.display = t === 'dark' ? '' : 'none';
  if (save) { try { localStorage.setItem('theme', t); } catch(e){} }
}
(function initTheme(){
  var q = new URLSearchParams(location.search).get('theme');
  var t = q;
  if (!t) { try { t = localStorage.getItem('theme'); } catch(e){} }
  if (!t) { t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }
  setTheme(t === 'dark' ? 'dark' : 'light', false);
})();
$('#themeBtn').addEventListener('click', function(){
  setTheme(html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
});

/* ── branch colour helpers ── */
function branchColor(i){
  var v = getComputedStyle(html).getPropertyValue(BRANCH_VARS[i % 6]).trim();
  return v || '#059669';
}
function hexToRgb(h){
  h = h.replace('#',''); if (h.length===3) h = h.split('').map(function(c){return c+c}).join('');
  var n = parseInt(h,16); return [(n>>16)&255,(n>>8)&255,n&255].join(',');
}

/* ── build DOM ── */
var nodesEl = $('#nodes'), edgesEl = $('#edges'), worldEl = $('#world');
var els = {};
function buildCard(n){
  var d = n.__depth, sz = sizeFor(d), el = document.createElement('div');
  el.className = 'node d'+d + (d===0?' root':'') + (n.isHighYield?' hy':'');
  el.dataset.id = n.id;
  el.style.width = sz.w+'px'; el.style.height = sz.h+'px';
  el.setAttribute('role','button'); el.setAttribute('tabindex','0'); el.title = n.title;
  var color = branchColor(n.__branch);
  el.style.setProperty('--bc', color);
  el.style.setProperty('--bcr', hexToRgb(color));
  if (d === 0) {
    el.innerHTML = '<div class="root-ico">'+esc(n.icon||'🧬')+'</div>'+
      '<div class="root-txt"><div class="root-kicker">'+esc(DATA.lectureLine||'Mind Map')+'</div>'+
      '<div class="root-title">'+esc(hyph(n.title))+'</div>'+
      '<div class="root-sub">'+esc(n.__sub||'')+'</div></div>'+
      '<span class="cnt" data-open="true">'+n.children.length+'</span>';
  } else {
    var kids = n.children.length;
    el.innerHTML = '<span class="acc"></span>'+
      (d === 1 ? '<span class="ord" title="Study order '+(n.__branch+1)+'">'+(n.__branch+1)+'</span>' : '')+
      '<span class="ico">'+esc(n.icon||'•')+'</span>'+
      '<span class="ttl">'+esc(hyph(n.title))+'</span>'+
      (kids ? '<span class="cnt" data-open="true">'+kids+'</span>' : '');
  }
  nodesEl.appendChild(el);
  els[n.id] = el;
  if (d > 0 && n.children.length) {
    var cntEl = el.querySelector('.cnt');
    cntEl.setAttribute('role','button');
    cntEl.setAttribute('tabindex','0');
    cntEl.title = 'Open sub-branches';
    cntEl.addEventListener('click', function(ev){
      ev.stopPropagation();
      if (n.__depth === 0) fitView(true); else badgeTap(n);
    });
    cntEl.addEventListener('keydown', function(ev){
      if (ev.key === 'Enter' || ev.key === ' '){ ev.preventDefault(); ev.stopPropagation(); if (n.__depth === 0) fitView(true); else badgeTap(n); }
    });
  }
  el.addEventListener('click', function(ev){ ev.stopPropagation(); openDrawer(n); centerCard(n); });
  el.addEventListener('keydown', function(ev){
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openDrawer(n); centerCard(n); }
    if (ev.key === 'ArrowRight' && n.children.length && n.__collapsed) toggleNode(n);
    if (ev.key === 'ArrowLeft' && n.children.length && !n.__collapsed) toggleNode(n);
  });
  return el;
}
/* a long single word has to break with a mark, not split bare. Browsers only hyphenate when their
   dictionary covers the language, so a soft hyphen is placed inside every long word at a sensible
   boundary; it shows only when the line actually breaks there. */
function hyph(s){
  return String(s==null?'':s).replace(/[A-Za-z]{14,}/g, function(w){
    var mid = w.length * 0.45, best = -1, bestScore = -1;
    var V = function(c){ return /[aeiouy]/i.test(c || ''); };
    for (var i = 4; i <= w.length - 4; i++){
      var beforeCluster = V(w[i-1]) && !V(w[i]) && !V(w[i+1]);             // Cranio|pharyngioma
      var betweenPair   = V(w[i-2]) && !V(w[i-1]) && !V(w[i]) && V(w[i+1]); // Hyper|prolactinaemia
      if (!beforeCluster && !betweenPair) continue;
      var score = (beforeCluster ? 3 : 2.4) - Math.abs(i - mid) / w.length * 2;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) best = Math.round(mid);
    return w.slice(0, best) + '\u00ad' + w.slice(best);
  });
}
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

root.__sub = (BRANCHES.length + ' branches · ' + NODE_TOTAL + ' concepts');
ALL.forEach(function(n){ if (n.__depth <= 1) buildCard(n); });

/* ── layout ── */
var view = { x:0, y:0, s:1 };
var bbox = { minX:0, maxX:0, minY:0, maxY:0 };

function visibleChildren(n){ return n.__collapsed ? [] : n.children; }

function measure(n){
  var kids = visibleChildren(n), h = sizeFor(n.__depth).h;
  if (!kids.length) { n.__sh = ROW; return n.__sh; }
  var total = 0;
  for (var i=0;i<kids.length;i++){ total += measure(kids[i]); if (i < kids.length-1) total += SIB_GAP; }
  n.__sh = Math.max(ROW, total);
  return n.__sh;
}
function place(n, depth, top, dir){
  var kids = visibleChildren(n), sz = sizeFor(depth);
  n.__x = dir * colX(depth);
  n.__y = top + n.__sh/2;
  n.__w = sz.w; n.__h = sz.h;
  var cursor = top;
  for (var i=0;i<kids.length;i++){ place(kids[i], depth+1, cursor, dir); cursor += kids[i].__sh + SIB_GAP; }
}

function isMobileOverview(){
  if (window.innerWidth > 640) return false;
  if (!root.children.length) return false;
  return root.children.every(function(b){ return !b.children.length || b.__collapsed; });
}
function computeLayout(){
  if (isMobileOverview()){
    var sz0 = sizeFor(0), sz1 = sizeFor(1);
    root.__x = 0; root.__y = 0; root.__w = sz0.w; root.__h = sz0.h; root.__sh = sz0.h;
    var y = sz0.h/2 + 54;
    root.children.forEach(function(b){
      b.__x = 16; b.__y = y + sz1.h/2; b.__w = sz1.w; b.__h = sz1.h; b.__sh = sz1.h;
      y += sz1.h + 20;
    });
    computeBBox();
    return;
  }
  var right = [], left = [];
  root.children.forEach(function(b,i){ (i % 2 === 0 ? right : left).push(b); });
  var R = right.reduce(function(a,b){ return a + measure(b); }, 0) + BR_GAP*Math.max(0,right.length-1);
  var L = left.reduce(function(a,b){ return a + measure(b); }, 0) + BR_GAP*Math.max(0,left.length-1);
  var c = -R/2;
  right.forEach(function(b){ place(b,1,c,1); c += b.__sh + BR_GAP; });
  c = -L/2;
  left.forEach(function(b){ place(b,1,c,-1); c += b.__sh + BR_GAP; });
  root.__x = 0; root.__y = 0; root.__w = sizeFor(0).w; root.__h = sizeFor(0).h;
  computeBBox();
}
function computeBBox(){
  var minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
  ALL.forEach(function(n){
    if (!isVisible(n)) return;
    var l = n.__x - n.__w/2, r = n.__x + n.__w/2, t = n.__y - n.__h/2, b = n.__y + n.__h/2;
    if (l<minX) minX=l; if (r>maxX) maxX=r; if (t<minY) minY=t; if (b>maxY) maxY=b;
  });
  bbox = {minX:minX,maxX:maxX,minY:minY,maxY:maxY,cx:(minX+maxX)/2,cy:(minY+maxY)/2};
}
function isVisible(n){
  var p = n.__parent;
  while (p) { if (p.__collapsed) return false; p = p.__parent; }
  return true;
}

/* ── render ── */
var current = {};
function render(animate){
  var vis = ALL.filter(isVisible);
  var targets = {};
  vis.forEach(function(n){
    targets[n.id] = {x:n.__x - n.__w/2, y:n.__y - n.__h/2};
    if (!els[n.id]) buildCard(n);
    els[n.id].style.display = '';
  });
  Object.keys(els).forEach(function(id){ if (!targets[id]) els[id].style.display = 'none'; });

  var from = {};
  vis.forEach(function(n){
    var e = els[n.id];
    from[n.id] = current[n.id] || {x:targets[n.id].x, y:targets[n.id].y};
    e.style.transition = 'none';
  });

  if (!animate) {
    vis.forEach(function(n){ var t = targets[n.id]; els[n.id].style.transform = 'translate3d('+t.x+'px,'+t.y+'px,0)'; });
    current = targets;
    drawEdges(vis);
    return;
  }
  var t0 = performance.now(), DUR = 340;
  function step(now){
    var p = Math.min(1,(now-t0)/DUR), e = 1-Math.pow(1-p,3);
    vis.forEach(function(n){
      var a = from[n.id], b = targets[n.id];
      var x = a.x+(b.x-a.x)*e, y = a.y+(b.y-a.y)*e;
      els[n.id].style.transform = 'translate3d('+x+'px,'+y+'px,0)';
      current[n.id] = {x:x,y:y};
    });
    drawEdges(vis);
    if (p < 1) requestAnimationFrame(step); else { current = targets; drawEdges(vis); }
  }
  requestAnimationFrame(step);
}

var ORD_R = 15, ORD_IDEAL = 104;
function drawEdges(vis){
  var parts = [];
  if (isMobileOverview()){
    var spineX = -root.__w/2 - 8;
    var y0 = root.__y + root.__h/2 - 6;
    var prev = y0;
    root.children.forEach(function(b){
      var col = branchColor(b.__branch);
      var cy = b.__y;
      parts.push('<path d="M '+spineX+' '+prev+' L '+spineX+' '+cy+'" stroke="'+col+'" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.55"/>');
      parts.push('<path d="M '+spineX+' '+cy+' L '+(b.__x - b.__w/2)+' '+cy+'" stroke="'+col+'" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="0.55"/>');
      prev = cy;
    });
    edgesEl.innerHTML = parts.join('');
    edgesEl.setAttribute('width', (bbox.maxX-bbox.minX+200));
    edgesEl.setAttribute('height', (bbox.maxY-bbox.minY+200));
    return;
  }
  var rects = [], placed = [];
  vis.forEach(function(n){ rects.push({x:n.__x-n.__w/2, y:n.__y-n.__h/2, w:n.__w, h:n.__h}); });
  function rectClear(px, py){
    var g = 1e9;
    for (var i=0;i<rects.length;i++){
      var r = rects[i];
      var dx = Math.max(r.x - px, 0, px - (r.x + r.w));
      var dy = Math.max(r.y - py, 0, py - (r.y + r.h));
      var d = Math.sqrt(dx*dx + dy*dy);
      if (d < g) g = d;
    }
    return g;
  }
  function markClear(px, py){
    var g = 1e9;
    for (var i=0;i<placed.length;i++){
      var d = Math.sqrt((px-placed[i].x)*(px-placed[i].x) + (py-placed[i].y)*(py-placed[i].y));
      if (d < g) g = d;
    }
    return g;
  }
  vis.forEach(function(n){
    var kids = visibleChildren(n);
    if (!kids.length) return;
    var dir = n.__branch % 2 === 0 ? 1 : -1;
    var px = n.__x + dir*(n.__w/2), py = n.__y;
    var tx = px + dir*TRUNK;
    var col = branchColor(n.__branch);
    parts.push('<path d="M '+px.toFixed(1)+' '+py.toFixed(1)+' L '+tx.toFixed(1)+' '+py.toFixed(1)+'" stroke="'+col+'" stroke-width="2.4" stroke-linecap="round" fill="none" opacity="'+(n.__depth===0?0.55:0.4)+'"/>');
    kids.forEach(function(k, ki){
      var kx = k.__x - dir*(k.__w/2), ky = k.__y;
      var dx = kx - tx;
      var c1 = tx + dx*0.45, c2 = kx - dx*0.45;
      var d = 'M '+tx.toFixed(1)+' '+py.toFixed(1)+' C '+c1.toFixed(1)+' '+py.toFixed(1)+', '+c2.toFixed(1)+' '+ky.toFixed(1)+', '+kx.toFixed(1)+' '+ky.toFixed(1);
      parts.push('<path d="'+d+'" stroke="'+col+'" stroke-width="'+(k.__depth<=1?2.4:1.9)+'" stroke-linecap="round" fill="none" opacity="'+(k.__depth<=1?0.72:0.5)+'"/>');
      if (n.__depth === 0 && k.__depth === 1){
        /* near the root, on its own line, never on a card and never on another numeral */
        /* put each numeral a quarter of the way to its own card, so a stacked column spreads out */
        var span = Math.sqrt((kx-root.__x)*(kx-root.__x)+(ky-root.__y)*(ky-root.__y));
        var target = Math.max(92, Math.min(230, span * 0.26));
        var cands = [];
        for (var t = 0.03; t <= 0.97; t += 0.005){
          var mt = 1 - t;
          var bx = mt*mt*mt*tx + 3*mt*mt*t*c1 + 3*mt*t*t*c2 + t*t*t*kx;
          var by = mt*mt*mt*py + 3*mt*mt*t*py + 3*mt*t*t*ky + t*t*t*ky;
          var drx = bx - root.__x, dry = by - root.__y;
          cands.push({x:bx, y:by, t:t, d:Math.sqrt(drx*drx+dry*dry), rc:rectClear(bx,by), mc:markClear(bx,by)});
        }
        var pick = function(minRc, minMc){
          var b = null, bs = Infinity;
          for (var i=0;i<cands.length;i++){
            var c = cands[i];
            if (c.rc < minRc || c.mc < minMc) continue;
            var sc = Math.abs(c.d - target);
            if (sc < bs){ bs = sc; b = c; }
          }
          return b;
        };
        var best = pick(ORD_R + 11, 2*ORD_R + 8) || pick(ORD_R + 6, 2*ORD_R + 6) || pick(ORD_R + 6, 0);
        if (!best){
          best = cands[0];
          for (var i=0;i<cands.length;i++){ if (Math.min(cands[i].rc, cands[i].mc) > Math.min(best.rc, best.mc)) best = cands[i]; }
        }
        if (best.rc < ORD_R + 11 || best.mc < 2*ORD_R + 8){
          /* the fan is too tight here: step off the line rather than sit on another numeral */
          var t2 = Math.min(0.97, best.t + 0.02), m2 = 1 - t2;
          var ex = m2*m2*m2*tx + 3*m2*m2*t2*c1 + 3*m2*t2*t2*c2 + t2*t2*t2*kx;
          var ey = m2*m2*m2*py + 3*m2*m2*t2*py + 3*m2*t2*t2*ky + t2*t2*t2*ky;
          var ttx = ex - best.x, tty = ey - best.y, tl = Math.sqrt(ttx*ttx + tty*tty) || 1;
          var nxv = -tty/tl, nyv = ttx/tl;
          for (var oi = 0; oi < 6 && (best.rc < ORD_R + 11 || best.mc < 2*ORD_R + 8); oi++){
            var off = 16 + oi*8;
            for (var sg = 1; sg >= -1; sg -= 2){
              var px2 = best.x + nxv*off*sg, py2 = best.y + nyv*off*sg;
              var rc2 = rectClear(px2, py2), mc2 = markClear(px2, py2);
              if (rc2 >= ORD_R + 11 && mc2 >= 2*ORD_R + 8){ best = {x:px2, y:py2, rc:rc2, mc:mc2}; break; }
            }
          }
        }
        placed.push(best);
        var num = k.__branch + 1;
        var col2 = branchColor(k.__branch);
        parts.push('<g class="ord-mark"><circle cx="'+best.x.toFixed(1)+'" cy="'+best.y.toFixed(1)+'" r="'+ORD_R+'" fill="'+col2+'" stroke="var(--card)" stroke-width="2.5"/>'+
          '<text x="'+best.x.toFixed(1)+'" y="'+(best.y+0.5).toFixed(1)+'" text-anchor="middle" dominant-baseline="central" font-size="16" font-weight="700" fill="#fff" font-family="Inter,system-ui,sans-serif">'+num+'</text></g>');
      }
    });
  });
  edgesEl.innerHTML = parts.join('');
  edgesEl.setAttribute('width', (bbox.maxX-bbox.minX+200));
  edgesEl.setAttribute('height', (bbox.maxY-bbox.minY+200));
}

/* ── view transform ── */
/* The number button is DOM inside the scaled canvas, so at 69% its circle is only 23-27px on screen.
   The circle itself stays exactly as designed; the tap box around it is an invisible overlay whose
   insets are computed here in canvas units, so on screen it is at least 44px while the zoom is at or
   above 45%. It grows right and down only, so its top edge never rises above the badge and it never
   reaches up over the end of the card's title; never left into the card body either. Below 45% it
   shrinks with the map. */
var HIT_FLOOR = 48, HIT_FULL_ZOOM = 0.45;
var BADGE_BOX = { 1: {w:40,h:40}, 2: {w:34,h:34} };
function hitInsets(box){
  var s = view.s > 0 ? view.s : 1;
  var target = Math.max(HIT_FLOOR * Math.min(1, s / HIT_FULL_ZOOM), box.w * s);
  var ex = Math.max(0, target/s - box.w), ey = Math.max(0, target/s - box.h);
  return { r:ex, t:0, b:ey };
}
var lastHitS = null;
function applyBadgeHit(){
  if (lastHitS === view.s) return;
  lastHitS = view.s;
  var a = hitInsets(BADGE_BOX[1]), b = hitInsets(BADGE_BOX[2]);
  worldEl.style.setProperty('--h1r', a.r.toFixed(2)+'px');
  worldEl.style.setProperty('--h1t', a.t.toFixed(2)+'px');
  worldEl.style.setProperty('--h1b', a.b.toFixed(2)+'px');
  worldEl.style.setProperty('--h2r', b.r.toFixed(2)+'px');
  worldEl.style.setProperty('--h2t', b.t.toFixed(2)+'px');
  worldEl.style.setProperty('--h2b', b.b.toFixed(2)+'px');
}
function applyView(){
  worldEl.style.transform = 'translate3d('+view.x+'px,'+view.y+'px,0) scale('+view.s+')';
  applyBadgeHit();
  $('#zoomPct').textContent = Math.round(view.s*100)+'%';
}
function vpRect(){ return $('#viewport').getBoundingClientRect(); }
function fitScale(pad){
  var r = vpRect(), bw = bbox.maxX-bbox.minX, bh = bbox.maxY-bbox.minY;
  return Math.min((r.width-(pad||70))/bw, (r.height-(pad||70))/bh);
}
function frameInsets(){
  var hdr = document.getElementById('hdr');
  var leg = document.getElementById('legend');
  var hint = document.getElementById('hint');
  var ban = document.getElementById('banner');
  var hdrH = hdr ? hdr.getBoundingClientRect().height : 56;
  var legH = (leg && getComputedStyle(leg).display !== 'none') ? leg.getBoundingClientRect().height : 0;
  var hintH = hint ? hint.getBoundingClientRect().height : 0;
  var banH = ban ? ban.getBoundingClientRect().height : 0;
  var wide = window.innerWidth > 640;
  return {
    top: hdrH + (wide ? 18 : legH + 14),
    bottom: Math.max(hintH + 18, 58) + banH + (wide ? 18 : 12),
    side: wide ? 34 : 14
  };
}
function fitView(animate){
  clearKeep();
  root.children.forEach(function(b){ if (b.children.length) { b.__collapsed = true; syncBadge(b); } });
  computeLayout();
  render(true);
  var r = vpRect();
  var b = bboxOf(function(n){ return n.__depth <= 1; });
  var bw = Math.max(1, b.maxX-b.minX), bh = Math.max(1, b.maxY-b.minY);
  var ins = frameInsets();
  var availW = Math.max(120, r.width - ins.side*2);
  var availH = Math.max(160, r.height - ins.top - ins.bottom);
  var s = Math.min(availW/bw, availH/bh);
  s = Math.max(0.42, Math.min(s, 1.15));
  view.s = s;
  view.x = r.width/2 - b.cx*s;
  view.y = ins.top + availH/2 - b.cy*s;
  applyView();
  chip('Branch overview · tap a number to open that branch');
}
function goToBox(b, pad, lo, hi){
  clearKeep();
  var r = vpRect();
  var bw = Math.max(1, b.maxX-b.minX), bh = Math.max(1, b.maxY-b.minY);
  var s = Math.min((r.width-(pad||80))/bw, (r.height-(pad||120))/bh);
  s = Math.max(lo||0.55, Math.min(s, hi||1.0));
  animateTo({s:s, x:r.width/2 - b.cx*s, y:r.height/2 - b.cy*s}, 460);
}
function chip(msg){
  var h = $('#hint');
  if (!h) return;
  (window.__hintTimers || []).forEach(clearTimeout);
  window.__hintTimers = [];
  h.innerHTML = '<span>'+msg+'</span>';
  h.classList.add('on');
  if (chip.t) clearTimeout(chip.t);
  chip.t = setTimeout(function(){ h.classList.remove('on'); }, 3200);
}
function bboxOf(pred){
  var minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
  ALL.forEach(function(n){
    if (!isVisible(n) || !pred(n)) return;
    minX=Math.min(minX,n.__x-n.__w/2); maxX=Math.max(maxX,n.__x+n.__w/2);
    minY=Math.min(minY,n.__y-n.__h/2); maxY=Math.max(maxY,n.__y+n.__h/2);
  });
  return {minX:minX,maxX:maxX,minY:minY,maxY:maxY,cx:(minX+maxX)/2,cy:(minY+maxY)/2};
}
function fitToBox(b, pad, lo, hi){
  clearKeep();
  var r = vpRect(), bw = Math.max(1,b.maxX-b.minX), bh = Math.max(1,b.maxY-b.minY);
  var s = Math.min((r.width-pad)/bw, (r.height-pad)/bh);
  s = Math.max(lo||0.3, Math.min(s, hi||1.0));
  view.s = s;
  view.x = r.width/2 - b.cx*s;
  view.y = r.height/2 - b.cy*s;
  applyView();
}
function centerRoot(s){
  clearKeep();
  var r = vpRect();
  view.s = s;
  view.x = r.width/2 - root.__x*s;
  view.y = r.height/2 - root.__y*s;
  applyView();
}
var animId = null, animTarget = null;
function animateTo(target, dur){
  if (animId) cancelAnimationFrame(animId);
  animTarget = {s:target.s, x:target.x, y:target.y};
  var from = {x:view.x, y:view.y, s:view.s}, t0 = performance.now();
  function step(now){
    var p = Math.min(1, (now-t0)/(dur||800));
    var e = p < .5 ? 4*p*p*p : 1 - Math.pow(-2*p+2,3)/2;
    view.x = from.x + (target.x-from.x)*e;
    view.y = from.y + (target.y-from.y)*e;
    view.s = from.s + (target.s-from.s)*e;
    applyView();
    if (p < 1) animId = requestAnimationFrame(step);
    else { animId = null; animTarget = null; enforceKeep(); }
  }
  animId = requestAnimationFrame(step);
}
function rootView(s){
  var r = vpRect();
  return {s:s, x:r.width/2 - root.__x*s, y:r.height/2 - root.__y*s};
}
function zoomAt(cx, cy, factor){
  var s2 = Math.max(MINZOOM, Math.min(MAXZOOM, view.s*factor));
  var k = s2/view.s;
  view.x = cx - (cx - view.x)*k;
  view.y = cy - (cy - view.y)*k;
  view.s = s2; applyView();
}

/* ── pan / pinch / wheel ── */
var pointers = {}, dragging = false, moved = 0, downPt = null, pinch = null, lastMid = null;
var interactTimer = null;
function startInteracting(){ document.body.classList.add('clean'); if (interactTimer) { clearTimeout(interactTimer); interactTimer = null; } }
function endInteracting(){ if (interactTimer) clearTimeout(interactTimer); interactTimer = setTimeout(function(){ document.body.classList.remove('clean'); }, 850); }
var vp = $('#viewport');
vp.addEventListener('pointerdown', function(e){
  if (e.target && e.target.closest && e.target.closest('#legend, #hud')) return;
  /* a touch ends the camera's flight where it was going, not wherever it had got to, so what the last
     tap opened is on screen before this one lands */
  if (animId) {
    cancelAnimationFrame(animId); animId = null;
    if (animTarget){ view.s = animTarget.s; view.x = animTarget.x; view.y = animTarget.y; animTarget = null; applyView(); }
    enforceKeep();
  }
  startInteracting();
  pointers[e.pointerId] = {x:e.clientX, y:e.clientY};
  var ids = Object.keys(pointers);
  if (ids.length === 1){ dragging = true; moved = 0; downPt = {x:e.clientX,y:e.clientY}; vp.classList.add('grabbing'); }
  else if (ids.length === 2){
    var a = pointers[ids[0]], b = pointers[ids[1]];
    pinch = { d: Math.hypot(a.x-b.x, a.y-b.y), s: view.s };
    lastMid = {x:(a.x+b.x)/2, y:(a.y+b.y)/2};
  }
  try { vp.setPointerCapture(e.pointerId); } catch(err){}
});
vp.addEventListener('pointermove', function(e){
  var p = pointers[e.pointerId];
  if (!p) return;
  var dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  var ids = Object.keys(pointers);
  if (ids.length >= 2 && pinch){
    var a = pointers[ids[0]], b = pointers[ids[1]];
    var d = Math.hypot(a.x-b.x, a.y-b.y);
    var mid = {x:(a.x+b.x)/2, y:(a.y+b.y)/2};
    clearKeep();
    var r = vpRect();
    var ratio = Math.max(0.88, Math.min(1.14, d/pinch.d));
    pinch.d = d;
    var s2 = Math.max(MINZOOM, Math.min(MAXZOOM, view.s * ratio));
    var k = s2/view.s;
    view.x = (mid.x-r.left) - ((mid.x-r.left) - view.x)*k;
    view.y = (mid.y-r.top) - ((mid.y-r.top) - view.y)*k;
    view.s = s2; applyView();
    return;
  }
  if (!dragging) return;
  clearKeep();
  moved += Math.abs(dx)+Math.abs(dy);
  view.x += dx; view.y += dy; applyView();
});
function openFromPoint(x, y){
  var stack = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [document.elementFromPoint(x, y)];
  for (var i=0;i<stack.length;i++){
    var el = stack[i]; if (!el || !el.closest) continue;
    var card = el.closest('.node');
    if (!card) continue;
    var n = byId[card.dataset.id];
    if (!n) continue;
    if (el.classList && el.classList.contains('cnt')) {
      if (n.__depth === 0) fitView(true);
      else badgeTap(n);
      return true;
    }
    openDrawer(n);
    centerCard(n);
    return true;
  }
  return false;
}
function endPointer(e){
  var wasSingle = Object.keys(pointers).length === 1;
  delete pointers[e.pointerId];
  if (Object.keys(pointers).length < 2) pinch = null;
  if (Object.keys(pointers).length === 0){
    dragging = false; vp.classList.remove('grabbing');
    endInteracting();
    if (wasSingle && moved < 10 && downPt) openFromPoint(downPt.x, downPt.y);
    downPt = null;
  }
}
vp.addEventListener('pointerup', endPointer);
vp.addEventListener('pointercancel', endPointer);
vp.addEventListener('wheel', function(e){
  e.preventDefault();
  startInteracting(); endInteracting();
  var r = vpRect(), dy = e.deltaY;
  if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= 380;
  var f = Math.exp(-dy * 0.0015);
  f = Math.max(0.85, Math.min(1.18, f));
  zoomAt(e.clientX-r.left, e.clientY-r.top, f);
}, {passive:false});
vp.addEventListener('dblclick', function(e){ if (!e.target.closest('.node')) fitView(true); });

$('#zIn').addEventListener('click', function(){ var r = vpRect(); zoomAt(r.width/2, r.height/2, 1.22); });
$('#zOut').addEventListener('click', function(){ var r = vpRect(); zoomAt(r.width/2, r.height/2, 1/1.22); });
$('#zFit').addEventListener('click', function(){ fitView(true); });

/* ── collapse / expand ── */
function syncBadge(n){
  var el = els[n.id]; if (!el) return;
  var c = el.querySelector('.cnt'); if (!c) return;
  c.textContent = n.children.length;
  c.dataset.open = String(!n.__collapsed);
  c.title = (n.__collapsed ? 'Open ' : 'Close ') + n.children.length + ' sub-branches';
}
function toggleNode(n){
  if (!n.children.length) return;
  clearKeep();
  n.__collapsed = !n.__collapsed;
  syncBadge(n);
  computeLayout();
  render(true);
}
function expandAll(){
  ALL.forEach(function(n){ n.__collapsed = false; syncBadge(n); });
}
function expandAncestors(n){
  var p = n.__parent;
  while (p){ if (p.__collapsed) { p.__collapsed = false; syncBadge(p); } p = p.__parent; }
}
/* the tap path that matters: one tap on a branch's count opens it and puts its children on screen */
function freeRect(){
  var r = vpRect(), ins = frameInsets();
  var left = ins.side, top = ins.top, right = r.width - ins.side, bottom = r.height - ins.bottom;
  if (drawer.classList.contains('on')){
    if (window.innerWidth <= 640){
      var dh = drawer.offsetHeight || r.height * 0.62;
      bottom = Math.min(bottom, r.height - Math.min(dh, r.height * 0.62) - 6);
    } else {
      var dw = drawer.offsetWidth || Math.min(440, r.width);
      right = Math.min(right, r.width - dw - 10);
    }
  }
  return {x:left, y:top, w:Math.max(140, right-left), h:Math.max(150, bottom-top)};
}
/* ── the card a tap opened has to land on screen ──
   Framing is worked out from canvas geometry, but the camera flies there and any touch cuts the flight
   short, so a computed frame is not a promise. Every open therefore leaves a keep list - the cards that
   tap revealed - and the camera is measured against it: when the flight ends, and again when a touch
   stops it, each card on the list is checked against the free area and the camera is moved, and if need
   be eased out, until all of them sit inside it. A card you opened is never left clipped, off-screen or
   behind the drawer. */
var KEEP_PAD = 12;
var keepList = null;
function boxOf(nodes){
  var b = null;
  for (var i=0;i<nodes.length;i++){
    var n = nodes[i];
    if (!n || !n.__w) continue;
    var l = n.__x - n.__w/2, t = n.__y - n.__h/2, r = l + n.__w, bo = t + n.__h;
    if (!b) b = {l:l, t:t, r:r, b:bo};
    else { if (l<b.l) b.l=l; if (t<b.t) b.t=t; if (r>b.r) b.r=r; if (bo>b.b) b.b=bo; }
  }
  return b;
}
function keepCards(nodes){
  keepList = (nodes || []).filter(function(n){ return n && n.__w; });
  if (!keepList.length) keepList = null;
}
function clearKeep(){ keepList = null; }
function keepTarget(pad){
  if (!keepList) return null;
  var b = boxOf(keepList);
  if (!b) return null;
  var fr = freeRect();
  pad = Math.max(4, Math.min(pad, Math.min(fr.w, fr.h)/2 - 8));
  var w = Math.max(1, b.r-b.l), h = Math.max(1, b.b-b.t);
  var s = Math.min(view.s, (fr.w - pad*2)/w, (fr.h - pad*2)/h);
  s = Math.max(MINZOOM, Math.min(s, MAXZOOM));
  var x = fr.x + fr.w/2 - (b.l+b.r)/2*s, y = fr.y + fr.h/2 - (b.t+b.b)/2*s;
  var L = x + b.l*s, R = x + b.r*s, T = y + b.t*s, B = y + b.b*s;
  if (L < fr.x + pad) x += (fr.x + pad) - L;
  else if (R > fr.x + fr.w - pad) x -= R - (fr.x + fr.w - pad);
  if (T < fr.y + pad) y += (fr.y + pad) - T;
  else if (B > fr.y + fr.h - pad) y -= B - (fr.y + fr.h - pad);
  return {s:s, x:x, y:y};
}
function enforceKeep(){
  var t = keepTarget(KEEP_PAD);
  keepList = null;
  if (!t) return;
  if (Math.abs(t.x-view.x) < 0.75 && Math.abs(t.y-view.y) < 0.75 && Math.abs(t.s-view.s) < 0.002) return;
  view.s = t.s; view.x = t.x; view.y = t.y;
  applyView();
}
function frameGroup(n){
  var group = [n].concat(n.children || []);
  var b = boxOf(group), fr = freeRect(), pad = 26;
  if (!b) return;
  var s = Math.min((fr.w - pad*2)/Math.max(1, b.r-b.l), (fr.h - pad*2)/Math.max(1, b.b-b.t));
  s = Math.max(0.34, Math.min(s, 1.05));
  animateTo({s:s, x: fr.x + fr.w/2 - (b.l+b.r)/2*s, y: fr.y + fr.h/2 - (b.t+b.b)/2*s}, 460);
  keepCards(group);
}
function centerCard(n){
  if (!n || !n.__w) return;
  var fr = freeRect(), b = boxOf([n]);
  var s = Math.max(0.5, Math.min(view.s, 1.05));
  var fit = Math.min((fr.w - 44)/Math.max(1, b.r-b.l), (fr.h - 44)/Math.max(1, b.b-b.t));
  s = Math.min(s, Math.max(0.34, fit));
  animateTo({s:s, x: fr.x + fr.w/2 - n.__x*s, y: fr.y + fr.h/2 - n.__y*s}, 380);
  keepCards([n]);
}
/* the count badge always takes you into the node: it opens if folded, flies if the children are out of view,
   and only folds once you are already looking at them */
function badgeTap(n){
  if (!n.children.length) return;
  /* a tap that also dismissed the drawer is a "take me in" tap, never a fold */
  if (n.__collapsed || (window.__drawerAway && Date.now() - window.__drawerAway < 800)){ openBranch(n); return; }
  var fr = freeRect(), allOn = n.children.length > 0;
  for (var i=0;i<n.children.length;i++){
    var el = els[n.children[i].id];
    if (!el || el.style.display === 'none'){ allOn = false; break; }
    var r = el.getBoundingClientRect();
    if (r.left < fr.x-2 || r.right > fr.x+fr.w+2 || r.top < fr.y-2 || r.bottom > fr.y+fr.h+2){ allOn = false; break; }
  }
  if (allOn) toggleNode(n); else openBranch(n);
}
/* one tap = one level: open the node, fold its grandchildren so the children sit close together,
   then put the node and its children on screen at a readable size */
function openBranch(n){
  if (!n.children.length) return;
  n.__collapsed = false;
  n.children.forEach(function(c){ if (c.children.length && !c.__collapsed) c.__collapsed = true; syncBadge(c); });
  syncBadge(n);
  computeLayout();
  render(true);
  frameGroup(n);
  chip('Tap a card to read it · tap its number to open the next level');
}

/* ── legend ── */
var legendEl = $('#legend');
BRANCHES.forEach(function(b){
  var d = document.createElement('div');
  d.className = 'legend-item'; d.dataset.idx = b.idx;
  d.style.setProperty('--bc', branchColor(b.idx));
  d.innerHTML = '<span class="legend-num">'+(b.idx+1)+'</span><span>'+esc(b.name)+'</span>';
  d.addEventListener('click', function(){ focusBranch(b.idx, d); });
  legendEl.appendChild(d);
});
var focusedBranch = null;
function focusBranch(i, el){
  if (focusedBranch === i){ focusedBranch = null; clearDim(); $$('.legend-item').forEach(function(x){x.classList.remove('off')}); fitView(true); return; }
  focusedBranch = i;
  $$('.legend-item').forEach(function(x){ x.classList.toggle('off', Number(x.dataset.idx) !== i); });
  dimExcept(function(n){ return n.__branch === i; });
  var b = BRANCHES[i];
  if (b){
    if (b.node.__collapsed){ b.node.__collapsed = false; syncBadge(b.node); computeLayout(); render(true); }
    goToBox(bboxOf(function(n){ return n.__branch === i; }), 70, 0.5, 1.0);
  }
}

/* ── search ── */
var q = '';
function norm(s){ return (s||'').toLowerCase(); }
function nodeText(n){
  var t = n.title+' '+(n.summary||'')+' '+(n.mechanisms||[]).join(' ')+' '+(n.clinicalPearls||[]).join(' ');
  (n.values||[]).forEach(function(v){ t += ' '+v.label+' '+v.value; });
  (n.flashcards||[]).forEach(function(f){ t += ' '+f.q+' '+f.a; });
  return t;
}
ALL.forEach(function(n){ n.__text = norm(nodeText(n)); });

var searchInput = $('#search');
var hitList = [], hitPos = -1;
var searchTimer = null;
searchInput.addEventListener('input', function(){
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(runSearch, 110);
});
searchInput.addEventListener('keydown', function(e){
  if (e.key === 'Enter'){ e.preventDefault(); if (!hitList.length) runSearch(); else stepHit(e.shiftKey ? -1 : 1); }
  if (e.key === 'Escape'){ closeResults(); searchInput.blur(); }
});
function runSearch(){
  var term = searchInput.value.trim().toLowerCase();
  q = term;
  hitList = []; hitPos = -1;
  if (!term){ clearDim(); $('#searchCount').classList.remove('on'); closeResults(); return; }
  ALL.forEach(function(n){ if (n.__depth > 0 && n.__text.indexOf(term) !== -1) hitList.push(n); });
  $('#searchCount').textContent = hitList.length;
  $('#searchCount').classList.toggle('on', true);
  dimExcept(function(n){ return n.__text.indexOf(term) !== -1; });
  renderResults();
  if (hitList.length) focusHit(0, false);
  else closeResults();
}
function renderResults(){
  var box = $('#results');
  if (!hitList.length){ closeResults(); return; }
  var html = '<div class="res-head"><span>'+hitList.length+' match'+(hitList.length===1?'':'es')+'</span>'+
    '<span class="res-nav"><button data-nav="-1" aria-label="Previous match" title="Previous">↑</button>'+
    '<button data-nav="1" aria-label="Next match" title="Next">↓</button></span></div>';
  hitList.slice(0, 40).forEach(function(n, i){
    var b = BRANCHES[n.__branch];
    html += '<button class="res-item" data-i="'+i+'" style="--bc:'+branchColor(n.__branch)+'">'+
      '<span class="rdot"></span><span class="rt">'+esc(hyph(n.title))+'</span>'+
      '<span class="rb">'+esc(b ? b.name : '')+'</span></button>';
  });
  box.innerHTML = html;
  box.hidden = false;
  $$('.res-item', box).forEach(function(el){
    el.addEventListener('click', function(ev){ ev.preventDefault(); ev.stopPropagation(); focusHit(+el.dataset.i, true); });
  });
  $$('[data-nav]', box).forEach(function(el){
    el.addEventListener('click', function(ev){ ev.preventDefault(); ev.stopPropagation(); stepHit(+el.dataset.nav); });
  });
}
function closeResults(){ var box = $('#results'); if (box){ box.hidden = true; box.innerHTML = ''; } }
function stepHit(d){
  if (!hitList.length) return;
  hitPos = (hitPos + d + hitList.length) % hitList.length;
  focusHit(hitPos, true);
}
function focusHit(i, openIt){
  var n = hitList[i];
  if (!n) return;
  clearKeep();
  hitPos = i;
  expandAncestors(n);
  computeLayout();
  render(true);
  var wasOpen = drawer.classList.contains('on');
  $$('.node.pulse').forEach(function(el){ el.classList.remove('pulse'); });
  var el = els[n.id];
  if (el){ el.classList.add('pulse'); setTimeout(function(){ el.classList.remove('pulse'); }, 1500); }
  $$('.res-item').forEach(function(x){ x.classList.toggle('cur', +x.dataset.i === i); });
  var cur = $('.res-item.cur');
  if (cur && cur.scrollIntoView) cur.scrollIntoView({block:'nearest'});
  if (openIt) openDrawer(n);
  var fr = freeRect(), s = Math.max(0.62, Math.min(view.s, 1.15));
  animateTo({s:s, x: fr.x + fr.w/2 - n.__x*s, y: fr.y + fr.h/2 - n.__y*s}, 420);
}
function applySearch(){ runSearch(); }
function clearDim(){
  $$('.node').forEach(function(el){ el.classList.remove('dim','hit'); });
  focusedBranch = null;
  if (hyOnly){ applyHY(); }
}
function dimExcept(pred){
  $$('.node').forEach(function(el){
    var n = byId[el.dataset.id];
    if (!n) return;
    el.classList.toggle('dim', !pred(n));
  });
}

/* ── high-yield ── */
var hyOnly = false;
function applyHY(){
  if (!hyOnly) { $$('.node').forEach(function(el){ el.classList.remove('dim'); }); return; }
  dimExcept(function(n){ return n.isHighYield || n.__depth === 0; });
}
$('#hyBtn').addEventListener('click', function(){
  hyOnly = !hyOnly;
  $('#hyBtn').setAttribute('aria-pressed', String(hyOnly));
  if (hyOnly) applyHY(); else { $$('.node').forEach(function(el){ el.classList.remove('dim'); }); if (q) applySearch(); }
});

/* ── drawer ── */
var drawer = $('#drawer'), scrim = $('#scrim'), currentN = null;
var flat = [];
function flatten(){
  flat = [];
  (function walk(n, path){
    if (n.__depth > 0){ n.__path = path; flat.push(n); }
    var kids = n.children || [];
    for (var i=0;i<kids.length;i++) walk(kids[i], n.__depth===0 ? [kids[i].title] : path.concat([kids[i].title]));
  })(root, []);
}
flatten();

function openDrawer(n){
  window.__drawerAt = Date.now();
  currentN = n;
  $$('.node').forEach(function(el){ el.classList.toggle('sel', el.dataset.id === n.id); });
  var color = branchColor(n.__branch);
  drawer.style.setProperty('--bc', color);
  $('#dwIco').textContent = n.icon || '•';
  $('#dwTitle').textContent = n.title;
  $('#dwPath').textContent = n.__depth === 0 ? (DATA.title||'') : (n.__path || []).slice(0,-1).join('  ›  ');
  var chips = [];
  if (n.__depth > 0) chips.push('<span class="chip branch">'+esc(BRANCHES[n.__branch].name)+'</span>');
  if (n.category) chips.push('<span class="chip">'+esc(n.category)+'</span>');
  if (n.isHighYield) chips.push('<span class="chip hy">High yield</span>');
  if (n.children && n.children.length) chips.push('<span class="chip">'+countAll(n)+' sub-concepts</span>');
  $('#dwChips').innerHTML = chips.join('');

  var notes = '';
  if (n.summary) notes += '<div class="sec"><div class="sec-label">Overview</div><p class="summary">'+esc(n.summary)+'</p></div>';
  if (n.mechanisms && n.mechanisms.length){
    notes += '<div class="sec"><div class="sec-label">Mechanisms</div><ul class="mlist">'+
      n.mechanisms.map(function(m,i){ return '<li><span class="num">'+(i+1)+'</span>'+esc(m)+'</li>'; }).join('')+'</ul></div>';
  }
  if (n.values && n.values.length){
    notes += '<div class="sec"><div class="sec-label">Values &amp; formulas</div><div class="vals">'+
      n.values.map(function(v){ return '<div class="val"><div class="v-l">'+esc(v.label)+'</div><div class="v-v">'+esc(v.value)+'</div></div>'; }).join('')+'</div></div>';
  }
  $('#pNotes').innerHTML = notes || '<p class="summary">No notes for this node.</p>';

  var clin = (n.clinicalPearls && n.clinicalPearls.length)
    ? n.clinicalPearls.map(function(p){ return '<div class="pearl">'+esc(p)+'</div>'; }).join('')
    : '<p class="summary">No clinical pearls recorded for this node.</p>';
  $('#pClinical').innerHTML = clin;

  var rec = (n.flashcards && n.flashcards.length)
    ? n.flashcards.map(function(f){
        return '<div class="flash"><div class="q"><span class="mark2">Q</span><span>'+esc(f.q)+'</span></div>'+
          '<div class="a">'+esc(f.a)+'</div><div class="hint">Tap to reveal answer</div></div>';
      }).join('')
    : '<p class="summary">No recall cards for this node.</p>';
  $('#pRecall').innerHTML = rec;
  $$('.flash', $('#pRecall')).forEach(function(el){
    el.addEventListener('click', function(){ el.classList.toggle('open'); });
  });

  var i = flat.indexOf(n);
  $('#dwPrev').disabled = i <= 0;
  $('#dwNext').disabled = i < 0 || i >= flat.length-1;

  drawer.classList.add('on'); drawer.setAttribute('aria-hidden','false');
  $('.dw-body').scrollTop = 0;
  setTab('notes');
}
function closeDrawer(){
  drawer.classList.remove('on'); drawer.setAttribute('aria-hidden','true');
  scrim.classList.remove('on');
  $$('.node').forEach(function(el){ el.classList.remove('sel'); });
  currentN = null;
}
$('#dwClose').addEventListener('click', closeDrawer);
/* the map stays live while the drawer is open: touching the map puts the drawer away */
vp.addEventListener('pointerdown', function(){
  if (drawer.classList.contains('on')){ closeDrawer(); window.__drawerAway = Date.now(); }
}, true);
$('#dwPrev').addEventListener('click', function(){ var i = flat.indexOf(currentN); if (i>0) { openDrawer(flat[i-1]); centerCard(flat[i-1]); } });
$('#dwNext').addEventListener('click', function(){ var i = flat.indexOf(currentN); if (i>=0 && i<flat.length-1) { openDrawer(flat[i+1]); centerCard(flat[i+1]); } });
function setTab(name){
  $$('.tabs button').forEach(function(b){ b.setAttribute('aria-selected', String(b.dataset.tab === name)); });
  $('#pNotes').classList.toggle('on', name === 'notes');
  $('#pClinical').classList.toggle('on', name === 'clinical');
  $('#pRecall').classList.toggle('on', name === 'recall');
}
$$('.tabs button').forEach(function(b){ b.addEventListener('click', function(){ setTab(b.dataset.tab); }); });

/* ── outline ── */
function buildOutline(){
  var body = $('#olBody'); body.innerHTML = '';
  $('#olTitle').textContent = DATA.title || 'Outline';
  $('#olSub').textContent = (DATA.subject ? DATA.subject+' · ' : '') + NODE_TOTAL + ' concepts across ' + BRANCHES.length + ' branches';
  $('#olCount').textContent = NODE_TOTAL + ' nodes';
  BRANCHES.forEach(function(b){
    var wrap = document.createElement('div');
    wrap.className = 'ol-branch'; wrap.dataset.idx = b.idx;
    wrap.style.setProperty('--bc', branchColor(b.idx));
    var head = document.createElement('div');
    head.className = 'ol-b-top';
    head.innerHTML = '<span class="ol-num">'+(b.idx+1)+'</span><span class="t">'+esc(b.name)+'</span><span class="n">'+b.count+'</span>'+
      '<svg class="car" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"></path></svg>';
    var bodyEl = document.createElement('div'); bodyEl.className = 'ol-b-body';
    head.addEventListener('click', function(){ wrap.classList.toggle('closed'); });
    b.node.children.forEach(function(k, ci){ bodyEl.appendChild(renderOlNode(k, 1, (b.idx+1)+'.'+(ci+1))); });
    wrap.appendChild(head); wrap.appendChild(bodyEl);
    body.appendChild(wrap);
  });
}
function renderOlNode(n, lv, label){
  var frag = document.createDocumentFragment();
  var row = document.createElement('div');
  row.className = 'ol-item lv'+lv + (n.children.length ? '' : ' leaf');
  row.dataset.id = n.id;
  var hasKids = n.children.length > 0;
  row.innerHTML = (hasKids ? '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 9l6 6 6-6"></path></svg>' : '<span style="width:12px;flex:none"></span>')+
    (label ? '<span class="ol-num">'+esc(label)+'</span>' : '')+
    (lv===1?'<span class="ico">'+esc(n.icon||'')+'</span>':'')+'<span class="t">'+esc(hyph(n.title))+'</span>'+
    (hasKids ? '<span class="n">'+countAll(n)+'</span>' : '');
  row.insertAdjacentHTML('beforeend', '<button class="note" aria-label="Open notes" title="Open notes">i</button>');
  row.addEventListener('click', function(ev){
    if (ev.target.closest('.note')){ ev.preventDefault(); ev.stopPropagation(); openDrawer(n); return; }
    if (hasKids){ row.classList.toggle('closed'); return; }
    openDrawer(n);
  });
  frag.appendChild(row);
  if (hasKids){
    var kids = document.createElement('div'); kids.className = 'ol-kids';
    n.children.forEach(function(k, ci){ kids.appendChild(renderOlNode(k, lv+1, null)); });
    frag.appendChild(kids);
  }
  return frag;
}
buildOutline();

/* ── view switching ── */
var viewMode = 'map';
function setView(mode){
  viewMode = mode;
  $('#vMap').setAttribute('aria-pressed', String(mode === 'map'));
  $('#vOutline').setAttribute('aria-pressed', String(mode === 'outline'));
  $('#outline').classList.toggle('on', mode === 'outline');
  document.body.classList.toggle('ol-mode', mode === 'outline');
  if (mode === 'map') { /* keep view */ }
  if (mode === 'outline') closeDrawer();
}
$('#vMap').addEventListener('click', function(){ setView('map'); });
$('#vOutline').addEventListener('click', function(){ setView('outline'); });

/* ── keyboard ── */
document.addEventListener('keydown', function(e){
  var typing = /input|textarea/i.test(document.activeElement.tagName);
  if (e.key === 'Escape'){ if (drawer.classList.contains('on')) closeDrawer(); else if (document.body.classList.contains('searching')) document.body.classList.remove('searching'); return; }
  if (e.key === '/' && !typing){ e.preventDefault(); if (window.innerWidth <= 640) document.body.classList.add('searching'); searchInput.focus(); return; }
  if (typing) return;
  var r = vpRect();
  if (e.key === '+' || e.key === '='){ zoomAt(r.width/2, r.height/2, 1.18); }
  if (e.key === '-'){ zoomAt(r.width/2, r.height/2, 1/1.18); }
  if (e.key === '0'){ fitView(true); }
  if (e.key === 'ArrowLeft'){ view.x += 90; applyView(); }
  if (e.key === 'ArrowRight'){ view.x -= 90; applyView(); }
  if (e.key === 'ArrowUp'){ view.y += 90; applyView(); }
  if (e.key === 'ArrowDown'){ view.y -= 90; applyView(); }
});
$('#mSearch').addEventListener('click', function(){
  document.body.classList.toggle('searching');
  if (document.body.classList.contains('searching')) searchInput.focus();
});

/* ── boot ── */
computeLayout();
ALL.forEach(function(n){
  if (!els[n.id]) buildCard(n);
  var t = {x:n.__x - n.__w/2, y:n.__y - n.__y*0 - n.__h/2};
  els[n.id].style.transform = 'translate3d('+(n.__x-n.__w/2)+'px,'+(n.__y-n.__h/2)+'px,0)';
  current[n.id] = {x:n.__x-n.__w/2, y:n.__y-n.__h/2};
});
drawEdges(ALL.filter(isVisible));
/* open at a scale a finger can hit: a depth-1 card is at least 120x44 px on screen */
function workingScale(){
  var s1 = sizeFor(1);
  var need = Math.max(120 / s1.w, 44 / s1.h);
  var mobile = window.innerWidth <= 640;
  return Math.max(0.42, Math.min(mobile ? 1.02 : 0.95, need * (mobile ? 1.0 : 1.18)));
}
function collapseToOverview(){
  if (window.innerWidth > 640) return;
  root.children.forEach(function(b){ if (b.children.length) b.__collapsed = true; syncBadge(b); });
  computeLayout();
  render(false);
}
function applyInitialView(){
  var r = vpRect();
  if (isMobileOverview()){
    var b = bboxOf(function(){ return true; });
    var bw = Math.max(1, b.maxX-b.minX), bh = Math.max(1, b.maxY-b.minY);
    var legEl = document.getElementById('legend');
    var legH = legEl ? legEl.getBoundingClientRect().height : 0;
    var top = Math.max(70, 58 + legH + 16);
    var bottom = 142;
    var avail = Math.max(200, r.height - top - bottom);
    var s = Math.min((r.width-26)/bw, avail/bh, 1.05);
    s = Math.max(0.6, s);
    view.s = s;
    view.x = r.width/2 - b.cx*s;
    view.y = top + avail/2 - b.cy*s;
    applyView();
    return;
  }
  var s2 = workingScale();
  view.s = s2;
  view.x = r.width / 2 - root.__x * s2;
  var ins = frameInsets();
  var midY = ins.top + (r.height - ins.top - ins.bottom) * 0.36;
  view.y = midY - root.__y * s2;
  /* keep the root centred, but nudge sideways so a neighbouring child card is not half cut */
  var nudge = 0;
  root.children.forEach(function(b){
    var cx = view.x + b.__x * s2, half = (b.__w * s2) / 2;
    var left = cx - half, right = cx + half;
    if (left < 6) nudge = Math.max(nudge, Math.min(56, 6 - left));
    if (right > r.width - 6) nudge = Math.min(nudge, -(Math.min(56, right - (r.width - 6))));
  });
  view.x += nudge;
  applyView();
}
applyInitialView();
window.addEventListener('resize', function(){ if (!window.__userMovedView) applyInitialView(); });
vp.addEventListener('pointerdown', function(){ window.__userMovedView = true; });
vp.addEventListener('wheel', function(){ window.__userMovedView = true; }, {passive:true});

/* hint toast */
window.__hintTimers = [];
window.__hintTimers.push(setTimeout(function(){ $('#hint').classList.add('on'); }, 700));
window.__hintTimers.push(setTimeout(function(){ $('#hint').classList.remove('on'); }, 5200));

/* deep link: ?node=id */
(function(){
  var id = new URLSearchParams(location.search).get('node');
  if (id && byId[id]) { var n = byId[id]; expandAncestors(n); computeLayout(); render(false); openDrawer(n); }
})();

window.MM = { open: openDrawer, close: closeDrawer, fit: fitView, toggle: toggleNode, all: ALL, data: DATA };
})();
