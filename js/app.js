/* Luport shared shell (identical in luport.de, ai., games., studio.).
   Per-site differences live only in <html data-site> (accent, CSS) and data/projects.js. */

/* hex (#rrggbb) + alpha -> rgba() */
function hexA(hex,a){
  var h=hex.replace('#','');
  var r=parseInt(h.substring(0,2),16),g=parseInt(h.substring(2,4),16),b=parseInt(h.substring(4,6),16);
  return 'rgba('+r+','+g+','+b+','+a+')';
}
function $(id){return document.getElementById(id);}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');}

/* ============================ STATE ============================ */
var HAS_PROJECTS=typeof PROJECTS!=='undefined'&&!!$('viewer');
var state={lang:"de",openId:null};
/* accent of this site, read from CSS (html[data-site]) so the canvas matches */
var ACCENT={rgb:(function(){
  var v=(getComputedStyle(document.documentElement).getPropertyValue('--neon-rgb')||'125,184,255').split(',');
  return [parseInt(v[0],10)||125,parseInt(v[1],10)||184,parseInt(v[2],10)||255];
})()};

/* ============================ RENDER CARDS ============================ */
function thumbMarkup(p){
  if(p.thumb){
    var alt=p.alt?p.alt.de:p.name;
    var attrs=p.alt?' data-alt-de="'+esc(p.alt.de)+'" data-alt-en="'+esc(p.alt.en)+'"':'';
    return '<img src="'+esc(p.thumb)+'" alt="'+esc(alt)+'"'+attrs+' loading="lazy">';
  }
  var ac=p.accent||'#29adff';
  var letter=p.name.charAt(0);
  return '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;'+
    'font-family:ui-monospace,monospace;font-weight:800;font-size:84px;color:'+hexA(ac,.18)+';'+
    'background:radial-gradient(circle at 50% 40%,'+hexA(ac,.10)+',transparent 70%)">'+esc(letter)+'</div>';
}

function renderCards(){
  var host=$('cards');
  var list=PROJECTS;
  host.innerHTML='';
  if(!list.length){
    host.innerHTML='<p class="empty" data-lang="de">Noch keine Projekte.</p>'+
                   '<p class="empty" data-lang="en">No projects yet.</p>';
    return;
  }
  list.forEach(function(p){
    var soon=!!p.soon;
    var a=document.createElement(soon?'div':'a');
    a.className='card reveal'+(soon?' soon':'');
    var ext=isExternal(p);
    if(!soon){a.href='#'+encodeURIComponent(p.id);a.setAttribute('data-id',p.id);} // external entries open their detail card first
    var ac=p.accent||'#29adff', ac2=p.accent2||'#83e8ff';
    a.style.setProperty('--ac',ac);
    a.style.setProperty('--ac2',ac2);
    a.style.setProperty('--ac-soft',hexA(ac,.12));
    a.style.setProperty('--ac-line',hexA(ac,.4));
    a.style.setProperty('--ac-glow',hexA(ac,.55));
    var tags=(p.tags||[]).map(function(t){
      if(typeof t==='string')return '<span>'+esc(t)+'</span>';
      return '<span data-lang="de">'+esc(t.de)+'</span><span data-lang="en">'+esc(t.en)+'</span>';
    }).join('');
    var cta=soon?'<span data-lang="de">Bald</span><span data-lang="en">Soon</span>'
                :ext?'<span data-lang="de">Details</span><span data-lang="en">Details</span>'+
                 '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5V3Z"/></svg>'
                :'<span data-lang="de">Öffnen</span><span data-lang="en">Open</span>'+
                 '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5V3Z"/></svg>';
    a.innerHTML=
      '<div class="cardtags">'+tags+'</div>'+
      '<div class="thumb">'+thumbMarkup(p)+'</div>'+
      '<div class="body">'+
        '<h3>'+esc(p.name)+'</h3>'+
        '<p data-lang="de">'+esc(p.desc.de)+'</p>'+
        '<p data-lang="en">'+esc(p.desc.en)+'</p>'+
        '<span class="cta">'+cta+'</span>'+
      '</div>';
    host.appendChild(a);
  });
  if(list.length===1)host.className+=' single';
  observeReveals();
}

/* ============================ FRAME ORIGINS ============================ */
/* A project page may live on another origin (e.g. https://luport.de/<tool>/ shown on
   consulting.luport.de). Messages are only accepted from the own origin, from luport.de,
   and - when this page itself runs on localhost (local preview) - from other localhost ports. */
/* >>> frame-origin helpers */
var TRUSTED_ORIGINS=['https://luport.de'];
function isLocalHost(h){return h==='localhost'||h==='127.0.0.1'||h==='[::1]';}
function trustedOrigin(origin){
  if(location.protocol==='file:')return origin==='null'; // file:// preview: opaque origins
  if(origin===location.origin)return true;
  if(TRUSTED_ORIGINS.indexOf(origin)>-1)return true;
  if(isLocalHost(location.hostname)){
    try{return isLocalHost(new URL(origin).hostname);}catch(e){}
  }
  return false;
}
/* origin to address with postMessage: the frame's own origin ('*' only if it is opaque) */
function frameTarget(url){
  try{var o=new URL(url,location.href).origin;return o==='null'?'*':o;}catch(e){return '*';}
}
/* height (px) from a luport:height message of the open frame, else 0. Accepts {h} and {height}. */
function heightFromMessage(e,win){
  var d=e&&e.data;
  if(!d||d.type!=='luport:height'||!win||e.source!==win)return 0;
  if(!trustedOrigin(e.origin))return 0;
  var h=parseInt(d.h!=null?d.h:d.height,10);
  return h>0?h:0;
}
/* project entry that links to a foreign site (customer reference): opens a detail card in the viewer
   (never the foreign site in the frame); the detail card links out in a new tab */
function isExternal(p){return !!(p&&p.external===true&&typeof p.href==='string'&&/^https:\/\//.test(p.href));}
/* <<< frame-origin helpers */

/* ============================ OPEN / CLOSE PAGE ============================ */
/* size the iframe to its content so only the outer page scrolls (no nested scrollbar) */
var fitObserver=null;
function fitFrame(){
  var frame=$('frame');
  var doc;
  try{doc=frame.contentDocument||frame.contentWindow.document;}catch(e){return;} // cross-origin: keep fixed height
  if(!doc||!doc.documentElement)return;
  var h=Math.max(
    doc.documentElement.scrollHeight, doc.body?doc.body.scrollHeight:0,
    doc.documentElement.offsetHeight, doc.body?doc.body.offsetHeight:0
  );
  if(h>0)frame.style.height=h+'px';
}
function attachFit(frame){
  if(fitObserver){fitObserver.disconnect();fitObserver=null;}
  var win;
  try{win=frame.contentWindow;win.document;}catch(e){win=null;} // cross-origin frame: no direct access
  // Same-origin path (works over http / same-origin file): read + observe directly.
  if(win){
    fitFrame();
    try{win.addEventListener('resize',fitFrame);win.addEventListener('load',fitFrame);}catch(e){}
    if('ResizeObserver' in win){
      try{fitObserver=new win.ResizeObserver(fitFrame);fitObserver.observe(win.document.documentElement);}catch(e){}
    }
  }
  // Cross-origin path (e.g. file:// in Chrome): ask the embedded page to report its
  // own height via postMessage. Trigger a re-report now that the frame is loaded.
  try{frame.contentWindow.postMessage({type:'luport:measure'},frameTarget(state.frameUrl));}catch(e){}
}

/* an embedded page shows no legal links of its own: the host footer carries Impressum and
   Datenschutz once for the whole view. Same-origin pages get a class and style directly,
   cross-origin pages get a message and hide their own links. */
function markEmbedded(frame){
  try{
    var doc=frame.contentDocument||frame.contentWindow.document;
    if(doc&&doc.documentElement){
      doc.documentElement.classList.add('luport-embedded');
      if(!doc.getElementById('luport-embedded-style')){
        var st=doc.createElement('style');st.id='luport-embedded-style';
        st.textContent='.luport-embedded .legal-links,.luport-embedded .footer-legal{display:none!important}'+
          /* a site-kit footer left with nothing but its top border goes too */
          '.luport-embedded .site-footer:not(:has(.footer-social)){display:none!important}';
        (doc.head||doc.documentElement).appendChild(st);
      }
    }
  }catch(e){}
  try{frame.contentWindow.postMessage({type:'luport:embedded'},frameTarget(state.frameUrl));}catch(e){}
}

/* embedded pages report their height here - works cross-origin too (file://, luport.de) */
window.addEventListener('message',function(e){
  var frame=$('frame');
  if(!frame)return;
  var h=heightFromMessage(e,frame.contentWindow); // only the open project frame, trusted origins only
  if(h>0)frame.style.height=h+'px';
});

function findProject(id){
  for(var i=0;i<PROJECTS.length;i++){if(PROJECTS[i].id===id&&!PROJECTS[i].soon)return PROJECTS[i];}
  return null;
}
/* "file" is a path, or {de:path,en:path} when the project has one page per language */
function fileFor(p){
  return typeof p.file==='string'?p.file:(p.file[state.lang]||p.file.en||p.file.de);
}

/* load a page into the frame WITHOUT adding a session-history entry (otherwise the
   browser Back button would step through frame loads instead of closing the viewer) */
function loadFrame(url){
  var frame=$('frame');
  state.frameUrl=url;
  try{frame.contentWindow.location.replace(url);}catch(e){frame.src=url;}
}

/* detail card of an external project: picture, tags, text and the link to its website */
function renderDetail(p){
  var tags=(p.tags||[]).map(function(t){
    if(typeof t==='string')return '<span>'+esc(t)+'</span>';
    return '<span data-lang="de">'+esc(t.de)+'</span><span data-lang="en">'+esc(t.en)+'</span>';
  }).join('');
  var ac=p.accent||'#29adff', ac2=p.accent2||'#83e8ff', d=$('detail');
  d.style.setProperty('--ac',ac);d.style.setProperty('--ac2',ac2);
  d.style.setProperty('--ac-soft',hexA(ac,.12));d.style.setProperty('--ac-line',hexA(ac,.4));d.style.setProperty('--ac-glow',hexA(ac,.55));
  d.innerHTML=
    '<div class="dthumb">'+thumbMarkup(p)+'</div>'+
    '<div class="dbody">'+
      '<div class="cardtags">'+tags+'</div>'+
      '<h2>'+esc(p.name)+'</h2>'+
      '<p data-lang="de">'+esc(p.desc.de)+'</p>'+
      '<p data-lang="en">'+esc(p.desc.en)+'</p>'+
      '<a class="dcta" href="'+esc(p.href)+'" target="_blank" rel="noopener">'+
        '<span data-lang="de">Zur Website</span><span data-lang="en">Visit site</span> <span aria-hidden="true">↗</span></a>'+
    '</div>';
  var img=d.querySelector('img');
  if(img){img.alt=img.getAttribute('data-alt-'+state.lang)||img.alt;img.loading='eager';}
}

/* show a project in the big card (no history change) */
function showProject(p){
  state.openId=p.id;
  var frame=$('frame');
  var ext=isExternal(p), det=$('detail');
  if(det){det.hidden=!ext;if(ext)renderDetail(p);else det.innerHTML='';}
  frame.hidden=ext;
  if(ext){
    frame.onload=null;
    if(fitObserver){fitObserver.disconnect();fitObserver=null;}
    loadFrame('about:blank');
  }else{
  frame.style.height='72vh'; // reset while the new page loads
  frame.onload=function(){markEmbedded(frame);sendLangToFrame();attachFit(frame);};
  loadFrame(fileFor(p));
  }
  frame.title=p.name;
  var fb=document.querySelector('.framebox');
  if(fb)fb.style.setProperty('--frame-accent',p.accent||'var(--neon)');
  $('indexview').style.display='none';
  $('viewer').classList.add('show');
  $('crumb').classList.add('open');
  $('crumb-here').textContent=p.name;
  document.title=p.name+' · '+BASE_TITLE;
}
function showHome(){
  state.openId=null;
  if(fitObserver){fitObserver.disconnect();fitObserver=null;}
  $('viewer').classList.remove('show');
  var frame=$('frame');
  frame.onload=null;
  frame.style.height='72vh';
  frame.hidden=false;
  loadFrame('about:blank');
  var det=$('detail');if(det){det.hidden=true;det.innerHTML='';}
  $('crumb').classList.remove('open');
  $('indexview').style.display='';
  var fb=document.querySelector('.framebox');
  if(fb)fb.style.setProperty('--frame-accent','var(--neon)');
  document.title=BASE_TITLE;
}
function openProject(id){
  var p=findProject(id);
  if(!p)return;
  showProject(p);
  window.scrollTo({top:0,behavior:'smooth'});
  if(history.pushState&&location.hash!=='#'+id)history.pushState({id:id},'','#'+id);
}
function goHome(){
  showHome();
  if(history.pushState&&location.hash)history.pushState({},'',location.pathname+location.search);
}
/* hash is the single source of truth: #id opens that project, no hash shows the start page */
function route(){
  var h='';
  try{h=decodeURIComponent(location.hash.replace('#',''));}catch(e){h='';} // broken hash: show the start page
  var p=h?findProject(h):null;
  if(p){if(state.openId!==p.id)showProject(p);}
  else if(state.openId||$('viewer').classList.contains('show'))showHome();
}
var BASE_TITLE=document.title;

/* ============================ LANGUAGE ============================ */
/* same localStorage key on every Luport site (same origin per subdomain, so the
   start page and the framed project pages always agree) */
function setLang(l){
  var changed=state.lang!==l;
  state.lang=l;
  document.documentElement.lang=l;
  var bd=$('btn-de'),be=$('btn-en');
  if(bd)bd.setAttribute('aria-pressed',l==='de');
  if(be)be.setAttribute('aria-pressed',l==='en');
  try{localStorage.setItem('luport-lang',l);}catch(e){}
  [].forEach.call(document.querySelectorAll('img[data-alt-de]'),function(i){i.alt=i.getAttribute('data-alt-'+l);});
  if(HAS_PROJECTS&&state.openId){
    var p=findProject(state.openId);
    if(p&&isExternal(p))return; // detail card: texts switch via data-lang, alt set below
    var f=p&&fileFor(p);
    // one page per language: load the matching one; otherwise tell the page
    if(changed&&p&&typeof p.file!=='string'&&state.frameUrl!==f){loadFrame(f);}
    else sendLangToFrame();
  }
}
function sendLangToFrame(){
  var frame=$('frame');
  if(!frame)return;
  try{frame.contentWindow.postMessage({type:'luport:lang',lang:state.lang},frameTarget(state.frameUrl));}catch(e){}
}
(function(){
  var l=null;
  try{l=localStorage.getItem('luport-lang');}catch(e){}
  if(l==='de'||l==='en')setLang(l);
})();

/* ============================ REVEAL ============================ */
var io;
function observeReveals(){
  var els=document.querySelectorAll('.reveal:not(.in)');
  if(!('IntersectionObserver' in window)){els.forEach(function(e){e.classList.add('in')});return;}
  if(!io){
    io=new IntersectionObserver(function(entries){
      entries.forEach(function(en){if(en.isIntersecting){en.target.classList.add('in');io.unobserve(en.target);}});
    },{threshold:.12});
  }
  els.forEach(function(e){io.observe(e);});
}

/* ============================ INIT ============================ */
if(HAS_PROJECTS){
  renderCards();
  $('cards').addEventListener('click',function(e){
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button>0)return;
    var a=e.target.closest&&e.target.closest('a.card[data-id]');
    if(!a)return;
    e.preventDefault();
    openProject(a.getAttribute('data-id'));
  });
  var back=$('back');
  if(back)back.addEventListener('click',function(){
    if($('crumb').classList.contains('open'))goHome();
    else location.href='https://luport.de/';
  });
  var area=$('crumb-area');
  if(area)area.addEventListener('click',function(e){
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();goHome();
  });
  window.addEventListener('popstate',route);
  window.addEventListener('hashchange',route);
  route(); // deep link (#cerebro etc.)
}
observeReveals();

/* ============================ BACKGROUND CANVAS ============================ */
(function(){
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  var c=document.getElementById('synapse'),x=c.getContext('2d');
  var DPR=Math.min(window.devicePixelRatio||1,2),W,H,nodes=[],mx=-9999,my=-9999;
  var stars=[],shots=[],tNext=0,tNow=0;
  var sats=[],satNext=0;                  // satellites: rare, silent, no trail
  var consts=[],constNext=0,idleSince=0;  // constellations drawn while idle
  function resize(){
    W=c.width=innerWidth*DPR;H=c.height=innerHeight*DPR;
    c.style.width=innerWidth+'px';c.style.height=innerHeight+'px';
    var n=Math.min(46,Math.floor(innerWidth/34));nodes=[];
    for(var i=0;i<n;i++){
      nodes.push({px:Math.random()*W,py:Math.random()*H,
        vx:(Math.random()-.5)*.22*DPR,vy:(Math.random()-.5)*.22*DPR,r:(Math.random()*1.6+.6)*DPR});
    }
    /* three depth layers of stars — far/mid/near, each drifting at its own
       speed so the field gains real parallax depth */
    var sn=Math.min(620,Math.floor((innerWidth*innerHeight)/2600));stars=[];
    var TINTS=[[255,255,255],[198,220,255],[255,236,205],[214,196,255],[190,240,255]];
    for(var s=0;s<sn;s++){
      var layer=s%3;                        // 0 far · 1 mid · 2 near
      var px=Math.random()*W;
      var tint=TINTS[(Math.random()*TINTS.length)|0];
      stars.push({
        px:px,py:Math.random()*H,
        r:(layer===2?Math.random()*1.5+.7:layer===1?Math.random()*.9+.45:Math.random()*.6+.25)*DPR,
        drift:(layer===2?.055:layer===1?.03:.014)*DPR,
        phase:Math.random()*6.2832,speed:.5+Math.random()*1.5,
        base:(layer===2?.5:layer===1?.34:.2)+Math.random()*.22,
        tint:tint,
        bright:Math.random()<.045,           // a few get a lens-flare cross
        edge:edgeFalloff(px),
        lit:0,                               // current flare charge (0..1)
        hold:0,                              // ms left at full brightness
        holdMs:68+Math.random()*120,         // how long it lingers when lit
        halfLife:315+Math.random()*390       // ms for the afterglow to halve
      });
    }
  }
  /* fades stars out toward the left/right screen edges, brightest over the
     centred content column (cards / wrap) */
  function edgeFalloff(px){
    var cx=W/2,half=Math.min(W,1100*DPR)/2;
    var d=Math.abs(px-cx),f=1-Math.max(0,(d-half*.5))/(cx-half*.5||1);
    return Math.max(.42,Math.min(1,f));
  }
  resize();addEventListener('resize',resize);
  /* the cursor glow eases toward the pointer instead of snapping, so stars
     light up and fade out smoothly */
  var tmx=-9999,tmy=-9999,mouseAmt=0;
  addEventListener('mousemove',function(e){
    tmx=e.clientX*DPR;tmy=e.clientY*DPR;
    if(mx<-9000){mx=tmx;my=tmy;}          // first move: no sweep across the screen
    idleSince=tNow;                        // any movement resets the idle timer
    /* let a figure stand until the pointer has clearly moved away from it */
    for(var i=0;i<consts.length;i++){
      var cc=consts[i];
      if(Math.hypot(cc.pts[0].px-tmx,cc.pts[0].py-tmy)>260*DPR)cc.out=true;
    }
  });
  addEventListener('mouseout',function(){tmx=-9999;tmy=-9999;});
  function spawnShot(){
    var fromLeft=Math.random()<.5;
    var py=Math.random()*H*.55;
    shots.push({
      px:fromLeft?-60*DPR:W+60*DPR, py:py,
      vx:(fromLeft?1:-1)*(4.8+Math.random()*3.6)*DPR, vy:(2.3+Math.random()*1.7)*DPR,
      len:(170+Math.random()*160)*DPR, life:1
    });
  }
  /* a satellite: one steady dot crossing the sky, no trail, faintly
     flickering the way a tumbling solar panel catches the sun */
  function spawnSat(){
    var fromLeft=Math.random()<.5;
    var ang=(-18+Math.random()*36)*Math.PI/180;   // shallow, near-horizontal
    var sp=(.55+Math.random()*.35)*DPR;
    sats.push({
      px:fromLeft?-30*DPR:W+30*DPR,
      py:H*(.08+Math.random()*.5),
      vx:(fromLeft?1:-1)*sp*Math.cos(ang),
      vy:sp*Math.sin(ang),
      r:(.9+Math.random()*.5)*DPR,
      phase:Math.random()*6.2832,
      flick:.7+Math.random()*.9                   // tumble speed
    });
  }
  /* link up the stars glowing under the cursor into a branching figure —
     real constellations fork, they aren't a single chain */
  function spawnConstellation(){
    if(mx<-9000)return;                       // pointer isn't on the page
    var R=230*DPR;
    /* only stars the cursor has actually lit up, nearest first */
    var pool=stars.filter(function(s){
      return s.lit>.015 && Math.hypot(s.px-mx,s.py-my)<R;
    }).sort(function(a,b){
      return Math.hypot(a.px-mx,a.py-my)-Math.hypot(b.px-mx,b.py-my);
    });
    if(pool.length<4)return;

    var want=Math.min(pool.length,7+((Math.random()*4)|0));
    var nodes=[pool[0]];                      // grown set of member stars
    var deg=[0];                              // how many links each one has
    var edges=[];                             // [fromIndex,toIndex]
    var maxDeg=[];                            // per-star link budget

    /* every star ends up with 1–3 links, evenly spread */
    function budget(){var r=Math.random();return r<.34?1:r<.70?2:3;}
    maxDeg[0]=2+((Math.random()*2)|0);

    while(nodes.length<want){
      /* pick an existing star that still has room, preferring the sparse ones */
      var from=-1,bestScore=1e9;
      for(var n=0;n<nodes.length;n++){
        if(deg[n]>=maxDeg[n])continue;
        var score=deg[n]+Math.random()*.9;    // jitter so it isn't too regular
        if(score<bestScore){bestScore=score;from=n;}
      }
      if(from<0)break;

      /* attach its nearest unused neighbour */
      var best=null,bd=1e9;
      for(var i=0;i<pool.length;i++){
        var cand=pool[i];
        if(nodes.indexOf(cand)>-1)continue;
        var d=Math.hypot(cand.px-nodes[from].px,cand.py-nodes[from].py);
        if(d<bd&&d>18*DPR&&d<170*DPR){bd=d;best=cand;}
      }
      if(!best)break;

      nodes.push(best);
      maxDeg.push(budget());
      deg.push(1);
      deg[from]++;
      edges.push([from,nodes.length-1]);
    }
    if(edges.length<3)return;

    /* close one triangle if two ends happen to sit close together — gives the
       figure a body instead of only spokes */
    for(var a=0;a<nodes.length&&edges.length<nodes.length+1;a++){
      if(deg[a]>=maxDeg[a])continue;
      for(var b=a+2;b<nodes.length;b++){
        if(deg[b]>=maxDeg[b])continue;
        var dd=Math.hypot(nodes[a].px-nodes[b].px,nodes[a].py-nodes[b].py);
        if(dd>25*DPR&&dd<120*DPR){
          edges.push([a,b]);deg[a]++;deg[b]++;break;
        }
      }
    }
    consts.push({pts:nodes,edges:edges,t:0,life:0,ttl:7200+Math.random()*2600});
  }
  function frame(ts){
    var prev=tNow;
    tNow=ts||0;
    /* clamped delta so a backgrounded tab doesn't snap everything on resume */
    var dt=prev?Math.min(64,tNow-prev):16;
    x.clearRect(0,0,W,H);

    /* ease the glow toward the pointer; on mouseout fade its strength out
       in place rather than sliding the highlight off-screen */
    if(tmx<-9000){
      mouseAmt+=(0-mouseAmt)*.07;
      if(mouseAmt<.01){mouseAmt=0;mx=-9999;my=-9999;}
    }else{
      mx+=(tmx-mx)*.16;my+=(tmy-my)*.16;
      mouseAmt+=(1-mouseAmt)*.12;
    }

    /* starfield: parallax layers, coloured tints, gentle twinkle.
       Stars near the cursor flare up — same idea as the synapse nodes. */
    x.globalCompositeOperation='lighter';
    var SR=143*DPR;                       // cursor influence radius
    for(var s=0;s<stars.length;s++){
      var st=stars[s];
      if(!reduce){
        st.px+=st.drift;
        if(st.px>W+2*DPR){st.px=-2*DPR;st.edge=edgeFalloff(st.px);}
      }
      var tw=reduce?st.base:st.base+Math.sin(tNow*.001*st.speed+st.phase)*.22;
      tw=Math.max(0,Math.min(1,tw))*st.edge;

      /* cursor proximity charges the star up quickly; it then eases back down
         on its own, so a resting pointer leaves a slow afterglow instead of a
         permanently lit patch. Time-based so it feels identical at any fps. */
      var sd=Math.hypot(st.px-mx,st.py-my);
      var prox=sd<SR?(1-sd/SR):0;
      prox=prox*prox*mouseAmt;
      if(prox>st.lit){
        /* rise: fast, but eased — reaches ~95% of the target in ~120ms */
        st.lit+=(prox-st.lit)*(1-Math.pow(.001,dt/120));
        st.hold=st.holdMs;                      // stay bright for a moment
      }else if(st.hold>0){
        st.hold-=dt;
      }else{
        /* fall: exponential, so it thins out gently instead of cutting off */
        st.lit*=Math.pow(.5,dt/st.halfLife);
        if(st.lit<.004)st.lit=0;
      }
      var lit=st.lit;
      lit=lit*lit*(3-2*lit);                    // smoothstep the visual response

      var t=st.tint;
      var a=Math.min(1,tw+lit*.6);
      var rad=st.r*(1+lit*.95);
      x.fillStyle='rgba('+t[0]+','+t[1]+','+t[2]+','+a+')';
      x.beginPath();x.arc(st.px,st.py,rad,0,6.2832);x.fill();

      /* halo: always on the naturally bright stars, and on any star the
         cursor comes close to */
      var haloA=Math.max(st.bright?tw*.45:0, lit*.46);
      if(haloA>.01){
        var hr=rad*(st.bright?6:4.8);
        var halo=x.createRadialGradient(st.px,st.py,0,st.px,st.py,hr);
        halo.addColorStop(0,'rgba('+t[0]+','+t[1]+','+t[2]+','+haloA+')');
        halo.addColorStop(1,'rgba('+t[0]+','+t[1]+','+t[2]+',0)');
        x.fillStyle=halo;
        x.beginPath();x.arc(st.px,st.py,hr,0,6.2832);x.fill();
      }

      /* four-point flare */
      var flareA=Math.max(st.bright?tw*.29:0, lit*.36);
      if(flareA>.02){
        x.strokeStyle='rgba('+t[0]+','+t[1]+','+t[2]+','+flareA+')';
        x.lineWidth=DPR*(.75+lit*.55);
        var fl=rad*(4.7+lit*2.7);
        x.beginPath();
        x.moveTo(st.px-fl,st.py);x.lineTo(st.px+fl,st.py);
        x.moveTo(st.px,st.py-fl);x.lineTo(st.px,st.py+fl);
        x.stroke();
      }
    }

    /* satellites: a lone steady dot crossing the sky, no trail */
    if(!reduce){
      if(satNext===0){satNext=tNow+20000+Math.random()*30000;}
      if(tNow>=satNext){satNext=tNow+45000+Math.random()*70000;spawnSat();}
      for(var v=sats.length-1;v>=0;v--){
        var sa=sats[v];
        sa.px+=sa.vx;sa.py+=sa.vy;
        if(sa.px<-60*DPR||sa.px>W+60*DPR||sa.py<-60*DPR||sa.py>H+60*DPR){sats.splice(v,1);continue;}
        var fl2=.55+Math.sin(tNow*.001*sa.flick+sa.phase)*.35;
        x.fillStyle='rgba(226,238,255,'+fl2+')';
        x.beginPath();x.arc(sa.px,sa.py,sa.r,0,6.2832);x.fill();
        var sg=x.createRadialGradient(sa.px,sa.py,0,sa.px,sa.py,sa.r*5);
        sg.addColorStop(0,'rgba(226,238,255,'+(fl2*.28)+')');
        sg.addColorStop(1,'rgba(226,238,255,0)');
        x.fillStyle=sg;
        x.beginPath();x.arc(sa.px,sa.py,sa.r*5,0,6.2832);x.fill();
      }
    }

    /* constellations: the stars glowing under the cursor briefly link up
       into a figure that then dissolves again */
    if(!reduce){
      if(idleSince===0)idleSince=tNow;
      var idle=tNow-idleSince;
      /* fire shortly after the pointer settles, while the stars it just lit
         are still charged */
      if(idle>800&&idle<4600&&tNow>=constNext&&consts.length<2){
        constNext=tNow+2100+Math.random()*2200;
        spawnConstellation();
      }
      for(var ci=consts.length-1;ci>=0;ci--){
        var co=consts[ci];
        co.t+=dt;
        /* fade in, hold, fade out — or bail out early once the mouse moves */
        if(co.out){co.life-=dt/650;}
        else if(co.t<2800){co.life=co.t/2800;}
        else if(co.t>co.ttl){co.life-=dt/1100;}
        else co.life=1;
        if(co.life<=0){consts.splice(ci,1);continue;}
        /* a star that wrapped around the edge would drag its line across the
           whole screen — drop the figure instead of drawing the glitch */
        var wrapped=false;
        for(var w=0;w<co.edges.length;w++){
          var ea=co.pts[co.edges[w][0]],eb=co.pts[co.edges[w][1]];
          if(Math.abs(ea.px-eb.px)>W*.45){wrapped=true;break;}
        }
        if(wrapped){consts.splice(ci,1);continue;}
        var cl=Math.min(1,co.life);
        cl=cl*cl*(3-2*cl);
        /* the links draw themselves on one after another, and the whole
           figure fades in and out on top of that */
        var segs=co.edges.length;
        var prog=Math.min(1,co.t/3400)*segs;
        x.strokeStyle='rgba(190,215,255,'+(cl*.34)+')';
        x.lineWidth=DPR*.9;x.lineCap='round';
        x.beginPath();
        for(var q=0;q<segs;q++){
          var f=Math.max(0,Math.min(1,prog-q));
          if(f<=0)break;
          var a1=co.pts[co.edges[q][0]],b1=co.pts[co.edges[q][1]];
          x.moveTo(a1.px,a1.py);
          x.lineTo(a1.px+(b1.px-a1.px)*f, a1.py+(b1.py-a1.py)*f);
        }
        x.stroke();
        /* mark a vertex once a link has reached it */
        var shown=[];
        for(var q2=0;q2<segs&&q2<=prog;q2++){
          shown[co.edges[q2][0]]=1;
          if(prog-q2>=.9)shown[co.edges[q2][1]]=1;
        }
        x.fillStyle='rgba(215,232,255,'+(cl*.5)+')';
        for(var v2=0;v2<co.pts.length;v2++){
          if(!shown[v2])continue;
          var pt=co.pts[v2];
          x.beginPath();x.arc(pt.px,pt.py,pt.r*1.5,0,6.2832);x.fill();
        }
      }
    }

    /* shooting stars: fast streaks with a glowing head and fading tail */
    if(!reduce){
      if(tNext===0){tNext=tNow+6000+Math.random()*8000;}
      if(tNow>=tNext){tNext=tNow+9000+Math.random()*14000;spawnShot();}
      for(var k=shots.length-1;k>=0;k--){
        var sh=shots[k];
        sh.px+=sh.vx;sh.py+=sh.vy;sh.life-=.0035;
        if(sh.life<=0||sh.py>H+60*DPR){shots.splice(k,1);continue;}
        var ang=Math.atan2(sh.vy,sh.vx);
        var tx=sh.px-Math.cos(ang)*sh.len,ty=sh.py-Math.sin(ang)*sh.len;
        var grad=x.createLinearGradient(sh.px,sh.py,tx,ty);
        grad.addColorStop(0,'rgba(255,255,255,'+(.95*sh.life)+')');
        grad.addColorStop(.35,'rgba('+ACCENT.rgb[0]+','+ACCENT.rgb[1]+','+ACCENT.rgb[2]+','+(.45*sh.life)+')');
        grad.addColorStop(1,'rgba(255,255,255,0)');
        x.strokeStyle=grad;x.lineWidth=2.2*DPR;x.lineCap='round';
        x.beginPath();x.moveTo(sh.px,sh.py);x.lineTo(tx,ty);x.stroke();
        var head=x.createRadialGradient(sh.px,sh.py,0,sh.px,sh.py,7*DPR);
        head.addColorStop(0,'rgba(255,255,255,'+(.9*sh.life)+')');
        head.addColorStop(1,'rgba(255,255,255,0)');
        x.fillStyle=head;
        x.beginPath();x.arc(sh.px,sh.py,7*DPR,0,6.2832);x.fill();
      }
    }
    x.globalCompositeOperation='source-over';

    /* synapse network */
    for(var i=0;i<nodes.length;i++){
      var n=nodes[i];n.px+=n.vx;n.py+=n.vy;
      if(n.px<0||n.px>W)n.vx*=-1;
      if(n.py<0||n.py>H)n.vy*=-1;
      for(var j=i+1;j<nodes.length;j++){
        var m=nodes[j],dx=n.px-m.px,dy=n.py-m.py,d=Math.hypot(dx,dy);
        if(d<150*DPR){
          x.strokeStyle='rgba('+ACCENT.rgb[0]+','+ACCENT.rgb[1]+','+ACCENT.rgb[2]+','+(0.22*(1-d/(150*DPR)))+')';
          x.lineWidth=1.3;x.beginPath();x.moveTo(n.px,n.py);x.lineTo(m.px,m.py);x.stroke();
        }
      }
      var ddc=Math.hypot(n.px-mx,n.py-my);
      var near=(ddc<200*DPR?(1-ddc/(200*DPR)):0)*mouseAmt;
      x.fillStyle='rgba('+ACCENT.rgb[0]+','+ACCENT.rgb[1]+','+ACCENT.rgb[2]+','+(0.45+near*0.55)+')';
      x.beginPath();x.arc(n.px,n.py,(n.r+near*1.4*DPR)*1.25,0,6.2832);x.fill();
    }
    if(!reduce)requestAnimationFrame(frame);
  }
  if(reduce){frame(0);}else{requestAnimationFrame(frame);}
})();
