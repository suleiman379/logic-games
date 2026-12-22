'use strict';
const $=s=>document.querySelector(s),R=n=>Math.floor(Math.random()*n);
const rd=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch(e){return d}};
const sv=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const DEFAULT_S_RULES={e:{limit:true,max:7},m:{limit:true,max:5},h:{limit:true,max:3}};

let cfg={
  theme:'black',cell:46,note:11,ui:14,btnScale:84,vib:true,snd:true,vol:5,hl:true,dup:true,fm:false,
  inputMode:'all', // all | touch | stylus
  music:true,zoom:{mines:1,sudoku:1,checkers:1},...rd('lg.cfg',{})
};
cfg.zoom={mines:1,sudoku:1,checkers:1,...(cfg.zoom||{})};

function makeGameStat(){
  return{played:0,won:0,lost:0,timeSec:0,bestSec:null,streak:0,bestStreak:0,moves:0,captures:0,errors:0};
}
function normalizeStats(raw){
  const base={
    totalTimeSec:+(raw?.totalTimeSec||0),
    mines:{...makeGameStat(),...(raw?.mines||{})},
    sudoku:{...makeGameStat(),...(raw?.sudoku||{})},
    checkers:{...makeGameStat(),...(raw?.checkers||{})}
  };
  for(const k of['mines','sudoku','checkers']){
    const g=base[k];
    g.played=+g.played||0;g.won=+g.won||0;g.lost=+g.lost||0;
    g.timeSec=+g.timeSec||0;g.streak=+g.streak||0;g.bestStreak=+g.bestStreak||0;
    g.moves=+g.moves||0;g.captures=+g.captures||0;g.errors=+g.errors||0;
    if(g.lost===0&&g.played>g.won)g.lost=g.played-g.won;
  }
  return base;
}

let MG=rd('lg.m2',{}),SG=rd('lg.s2',{}),M=MG[rd('lg.ml','b')]||null,SD=SG[rd('lg.sl','e')]||null,sol,curScreen='menu';
let mCustom=rd('lg.mCustom',{c:12,r:10,n:20});
let STATS=normalizeStats(rd('lg.stats',null));
let sUndoStack=[],mCanvasMode=false,mInspect=false,sInspect=false;
const pan={mines:{x:0,y:0},sudoku:{x:0,y:0},checkers:{x:0,y:0}};

/* 32-bit багатоголосовий саундтрек: довгі фрази (64 кроки), акорди, арпеджіо, фільтр, модуляції та індивідуальні повороти */
const TRACKS_32BIT={
  menu:{
    tempo:240,
    mode:'soft',
    filterHz:1650,
    // М'яка, плавна 32-bit тема меню з теплими розв'язками (Fmaj7 -> Em7 -> Dm7 -> Cmaj7 -> G6 -> Am7 -> Bbmaj7 -> Cmaj7)
    chords:[
      [174.61,220.0,261.63,329.63], [164.81,196.0,246.94,293.66],
      [146.83,174.61,220.0,261.63], [130.81,164.81,196.0,246.94],
      [196.0,246.94,293.66,329.63],  [220.0,261.63,329.63,392.0],
      [233.08,293.66,349.23,440.0], [130.81,196.0,246.94,329.63]
    ],
    motifs:[
      [0,2,3,2,1,3,2,0],
      [2,1,2,3,2,1,0,1],
      [1,3,2,4,3,2,1,0],
      [3,2,1,2,3,4,2,1]
    ],
    padGain:.055,arpGain:.034,leadGain:.048,bassGain:.068
  },
  mines:{
    tempo:195,
    mode:'soft',
    filterHz:1950,
    // Повільніший і м'якший Сапер із загадковим, зібраним настроєм (Dm -> Bb -> Gm -> A -> F -> C -> Gm -> Dm)
    chords:[
      [146.83,174.61,220.0,261.63], [116.54,174.61,233.08,293.66],
      [196.0,233.08,293.66,349.23], [110.0,164.81,220.0,277.18],
      [174.61,220.0,261.63,329.63], [130.81,196.0,261.63,329.63],
      [196.0,233.08,293.66,349.23], [146.83,220.0,293.66,349.23]
    ],
    motifs:[
      [0,1,3,2,1,2,0,2],
      [2,3,2,1,0,1,2,1],
      [1,2,4,3,2,1,0,2],
      [3,2,1,0,2,1,0,0]
    ],
    padGain:.05,arpGain:.038,leadGain:.052,bassGain:.072
  },
  sudoku:{
    tempo:265,
    mode:'calm',
    filterHz:1550,
    // Спокійний 32-bit ембієнт/неокласика з м'якими розв'язками
    chords:[
      [196.0,293.66,392.0,493.88], [164.81,246.94,329.63,392.0],
      [130.81,196.0,293.66,392.0], [146.83,220.0,329.63,440.0],
      [174.61,261.63,349.23,440.0], [130.81,196.0,246.94,329.63],
      [146.83,220.0,293.66,369.99], [196.0,293.66,392.0,493.88]
    ],
    motifs:[
      [0,1,2,3,2,1,2,0],
      [1,2,3,4,3,2,1,0],
      [2,3,4,3,2,1,0,1],
      [3,2,1,0,1,2,3,3]
    ],
    padGain:.062,arpGain:.042,leadGain:.058,bassGain:.075
  },
  checkers:{
    tempo:198,
    mode:'groove',
    filterHz:2400,
    // Середній стратегічний 32-bit грув із зміною акценту у другій половині
    chords:[
      [146.83,220.0,293.66,369.99], [130.81,196.0,261.63,329.63],
      [164.81,246.94,329.63,392.0], [110.0,164.81,220.0,277.18],
      [146.83,220.0,329.63,440.0], [196.0,293.66,392.0,493.88],
      [164.81,246.94,311.13,392.0], [146.83,220.0,293.66,369.99]
    ],
    motifs:[
      [0,2,1,3,2,3,4,2],
      [1,3,2,4,3,2,1,0],
      [2,4,3,5,4,3,2,1],
      [3,2,4,3,1,2,0,2]
    ],
    padGain:.048,arpGain:.056,leadGain:.068,bassGain:.095
  }
};

let AC,masterGain,musicBus;
function initAudio(){
  if(!AC){
    const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return null;
    AC=new Ctx();
    masterGain=AC.createGain();
    musicBus=AC.createBiquadFilter();
    musicBus.type='lowpass';
    musicBus.frequency.setValueAtTime(2600,AC.currentTime);
    musicBus.Q.setValueAtTime(1.1,AC.currentTime);
    musicBus.connect(masterGain);
    masterGain.connect(AC.destination);
  }
  if(AC.state==='suspended')AC.resume().catch(()=>{});
  if(masterGain)masterGain.gain.setValueAtTime(cfg.snd?(clamp(+cfg.vol||5,1,10)/10)*0.32:0,AC.currentTime);
  return AC;
}
function playVoice(freq,dur,type='triangle',gain=.07,slideTo=null,attack=.018,bus=musicBus){
  if(!cfg.snd||!freq)return;
  try{
    const ctx=initAudio();if(!ctx)return;
    const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime;
    o.type=type;
    o.frequency.setValueAtTime(freq,t);
    if(slideTo)o.frequency.exponentialRampToValueAtTime(Math.max(36,slideTo),t+dur);
    g.gain.setValueAtTime(.0001,t);
    g.gain.linearRampToValueAtTime(gain,t+Math.min(attack,dur*.45));
    g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    o.connect(g);g.connect(bus||masterGain);
    o.start(t);o.stop(t+dur+.04);
  }catch(e){}
}
function playPerc(step,mode){
  if(!cfg.snd||mode==='calm'||mode==='soft')return;
  try{
    const ctx=initAudio();if(!ctx)return;
    const t=ctx.currentTime;
    // Легкий 32-bit кік на сильних долях та хет на слабких
    if(step%4===0){
      const o=ctx.createOscillator(),g=ctx.createGain();
      o.type='sine';o.frequency.setValueAtTime(mode==='action'?145:115,t);
      o.frequency.exponentialRampToValueAtTime(38,t+.11);
      g.gain.setValueAtTime(mode==='action'?.16:.08,t);
      g.gain.exponentialRampToValueAtTime(.0001,t+.13);
      o.connect(g);g.connect(masterGain);o.start(t);o.stop(t+.14);
    }else if(step%2===1&&(mode==='action'||mode==='bright')){
      const n=ctx.createBufferSource(),buf=ctx.createBuffer(1,ctx.sampleRate*.035,ctx.sampleRate);
      const ch=buf.getChannelData(0);for(let i=0;i<ch.length;i++)ch[i]=(Math.random()*2-1)*.35;
      n.buffer=buf;
      const hp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.setValueAtTime(6500,t);
      const g=ctx.createGain();g.gain.setValueAtTime(mode==='action'?.04:.022,t);
      g.gain.exponentialRampToValueAtTime(.0001,t+.035);
      n.connect(hp);hp.connect(g);g.connect(masterGain);n.start(t);
    }
  }catch(e){}
}
const sfx={
  click:()=>playVoice(880,.06,'triangle',.13,1174,.008,masterGain),
  err:()=>playVoice(210,.16,'sawtooth',.16,95,.01,masterGain),
  win:()=>{playVoice(523.25,.12,'triangle',.15,null,.01,masterGain);setTimeout(()=>playVoice(659.25,.12,'triangle',.15,null,.01,masterGain),80);setTimeout(()=>playVoice(783.99,.15,'sine',.16,null,.01,masterGain),160);setTimeout(()=>playVoice(1046.5,.34,'sine',.18,null,.015,masterGain),250)},
  mOpen:()=>playVoice(740,.045,'triangle',.1,960,.006,masterGain),
  mMine:()=>{playVoice(150,.32,'sawtooth',.24,38,.008,masterGain);setTimeout(()=>playVoice(88,.26,'triangle',.18,34,.01,masterGain),65)},
  sCell:()=>playVoice(920,.04,'sine',.09,null,.005,masterGain),
  cMove:()=>playVoice(460,.065,'triangle',.11,620,.008,masterGain)
};

let bgmTimer=null,bgmStep=0,bgmTrack='';
function syncMusicUI(){document.querySelectorAll('[data-music-btn]').forEach(b=>{b.classList.toggle('muted',!cfg.music);b.setAttribute('aria-pressed',cfg.music?'true':'false')})}
function startMusic(){
  const track=TRACKS_32BIT[curScreen]?curScreen:'menu';
  if(bgmTrack!==track){bgmTrack=track;bgmStep=0}
  clearInterval(bgmTimer);syncMusicUI();
  if(!cfg.music||!cfg.snd||document.hidden)return;
  const spec=TRACKS_32BIT[track];
  const tick=()=>{
    if(!cfg.music||!cfg.snd||document.hidden)return;
    if(musicBus&&AC){
      const mod=spec.filterHz*(0.82+0.24*Math.sin(bgmStep*0.19));
      musicBus.frequency.setTargetAtTime(mod,AC.currentTime,.08);
    }
    const totalSteps=spec.chords.length*8; // 64 кроки = довга фраза з поворотами
    const step=bgmStep++%totalSteps;
    const barIdx=(step/8)|0;
    const beat=step%8;
    const phrase=(barIdx/4)|0; // 0: основна тема, 1: модуляція/поворот
    const chord=spec.chords[barIdx];
    const motif=spec.motifs[(barIdx+phrase)%spec.motifs.length];
    const dur=(spec.tempo/1000);

    // М'який 32-bit пад на початку кожного такту
    if(beat===0){
      chord.slice(0,3).forEach((f,i)=>playVoice(f,dur*7.5,'sine',spec.padGain*(i===0?1:.65),null,.16));
      playVoice(chord[0]*.5,dur*3.8,'triangle',spec.bassGain,null,.02);
    }
    // Пульсуючий бас на 4-й долі
    if(beat===4&&spec.mode!=='calm'){
      playVoice(chord[0]*.5,dur*2.4,'triangle',spec.bassGain*.72,null,.015);
    }
    // Арпеджіо з легким поворотом у другій фразі
    const arpIdx=(beat+(phrase?2:0))%chord.length;
    const arpFreq=chord[arpIdx]*(beat===7&&phrase?1.25:1);
    playVoice(arpFreq,dur*.72,(spec.mode==='calm'||spec.mode==='soft')?'sine':'triangle',spec.arpGain,null,.01);

    // Мелодійний лід з варіацією/переходом на кожному 8-му такті
    const mIdx=motif[beat];
    let leadFreq=chord[mIdx%chord.length]*(mIdx>=chord.length?2:1);
    if(step===31||step===63)leadFreq*=1.122; // легкий поворот перед петлею
    const slide=spec.mode==='action'&&beat===6?leadFreq*1.18:null;
    playVoice(leadFreq,dur*1.15,(spec.mode==='calm'||spec.mode==='soft')?'sine':'triangle',spec.leadGain,slide,.02);

    playPerc(step,spec.mode);
  };
  tick();
  bgmTimer=setInterval(tick,spec.tempo);
}
document.querySelectorAll('[data-music-btn]').forEach(b=>b.addEventListener('click',()=>{
  cfg.music=!cfg.music;sv('lg.cfg',cfg);syncMusicUI();
  if(cfg.music){initAudio();sfx.click();startMusic()}else clearInterval(bgmTimer);
}));

/* Статистика: оновлення, форматування, рендер у меню та у фінальних оверлеях ігор */
function fmtDuration(sec){
  sec=Math.max(0,sec|0);
  const h=(sec/3600)|0,m=((sec%3600)/60)|0,s=sec%60;
  if(h>0)return`${h} год ${m} хв`;
  return`${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}
function winRate(g){return g.played?Math.round((g.won/g.played)*100):0}
function recordWin(game,elapsedSec){
  const g=STATS[game];
  g.won++;g.streak++;if(g.streak>g.bestStreak)g.bestStreak=g.streak;
  if(elapsedSec>0&&(g.bestSec==null||elapsedSec<g.bestSec))g.bestSec=elapsedSec;
  sv('lg.stats',STATS);
}
function recordLoss(game){
  const g=STATS[game];
  g.lost++;g.streak=0;
  sv('lg.stats',STATS);
}
function buildOverStatsHtml(game,extraRows=[]){
  const g=STATS[game];
  const items=[
    ['Перемоги',g.won],
    ['Невдачі',g.lost],
    ['Всього партій',g.played],
    ['Вінрейт',winRate(g)+'%'],
    ['Серія перемог',`${g.streak} (рек. ${g.bestStreak})`],
    ['Час у грі',fmtDuration(g.timeSec)],
    ['Рекорд часу',g.bestSec!=null?fmtDuration(g.bestSec):'—'],
    ...extraRows
  ];
  return items.map(([k,v])=>`<div class="over-stat-item"><b>${k}</b><span>${v}</span></div>`).join('');
}
function renderStats(){
  const m=STATS.mines,s=STATS.sudoku,c=STATS.checkers;
  const totalPlayed=m.played+s.played+c.played;
  const totalWon=m.won+s.won+c.won;
  const totalLost=m.lost+s.lost+c.lost;
  const totalRate=totalPlayed?Math.round((totalWon/totalPlayed)*100):0;
  const gamesTime=m.timeSec+s.timeSec+c.timeSec;
  const allTime=Math.max(STATS.totalTimeSec||0,gamesTime);
  const kpis=`<div class="stats-summary-grid">
    <div class="stat-kpi"><b>Загальний час у грі</b><span>${fmtDuration(allTime)}</span></div>
    <div class="stat-kpi"><b>Усього партій</b><span>${totalPlayed}</span></div>
    <div class="stat-kpi"><b>Перемог / Невдач</b><span>${totalWon} / ${totalLost}</span></div>
    <div class="stat-kpi"><b>Загальний вінрейт</b><span>${totalRate}%</span></div>
  </div>`;
  const card=(title,g,extra)=>`<div class="stat-game-card"><h3>${title}</h3>
    <div class="stat-row"><span>Зіграно</span><b>${g.played}</b></div>
    <div class="stat-row"><span>Перемог</span><b>${g.won}</b></div>
    <div class="stat-row"><span>Невдач</span><b>${g.lost}</b></div>
    <div class="stat-row"><span>Вінрейт</span><b>${winRate(g)}%</b></div>
    <div class="stat-row"><span>Час у грі</span><b>${fmtDuration(g.timeSec)}</b></div>
    <div class="stat-row"><span>Найкращий час</span><b>${g.bestSec!=null?fmtDuration(g.bestSec):'—'}</b></div>
    <div class="stat-row"><span>Серія / Рекорд</span><b>${g.streak} / ${g.bestStreak}</b></div>
    ${extra}
  </div>`;
  $('#statsBody').innerHTML=kpis+`<div class="stats-game-grid">`+
    card('💣 Сапер',m,`<div class="stat-row"><span>Кліків/дій</span><b>${m.moves}</b></div>`)+
    card('🔢 Судоку',s,`<div class="stat-row"><span>Помилок</span><b>${s.errors}</b></div>`)+
    card('♟ Шашки',c,`<div class="stat-row"><span>Взято шашок</span><b>${c.captures}</b></div>`)+
  `</div>`;
}

/* Режим вводу (Усе / Палець / Стилус) */
const INPUT_MODES=[['all','Ввід: Усе'],['touch','Ввід: Палець'],['stylus','Ввід: Стилус']];
function syncInputUI(){
  const cur=INPUT_MODES.find(x=>x[0]===cfg.inputMode)||INPUT_MODES[0];
  ['#mInputBtn','#sInputBtn'].forEach(sel=>{const b=$(sel);if(b)b.querySelector('span').textContent=cur[1]});
}
function cycleInputMode(){
  const idx=INPUT_MODES.findIndex(x=>x[0]===cfg.inputMode);
  cfg.inputMode=INPUT_MODES[(idx+1)%INPUT_MODES.length][0];
  sv('lg.cfg',cfg);syncInputUI();sfx.click();
}
$('#mInputBtn')?.addEventListener('click',cycleInputMode);
$('#sInputBtn')?.addEventListener('click',cycleInputMode);
function allowedPointer(e){
  if(!e||!e.pointerType||cfg.inputMode==='all')return true;
  if(cfg.inputMode==='stylus')return e.pointerType==='pen'||e.pointerType==='mouse';
  if(cfg.inputMode==='touch')return e.pointerType==='touch'||e.pointerType==='mouse';
  return true;
}

let modalCb=null;
function askConfirm(t,ok,fn){$('#modalTitle').textContent=t;$('#modalOk').textContent=ok;modalCb=fn;$('#modal').hidden=false}
$('#modalCancel').onclick=()=>$('#modal').hidden=true;
$('#modalOk').onclick=()=>{const f=modalCb;$('#modal').hidden=true;if(f)f()};
function fmtTime(s){s=Math.max(0,s|0);return `${String((s/60)|0).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`}

function getGameEls(game){
  const wrap=document.querySelector(`.wrap[data-game="${game}"]`);
  if(!wrap)return null;
  const board=(game==='mines'&&mCanvasMode)?$('#mCanvas'):wrap.querySelector('.board');
  return{wrap,board};
}
function syncZoomHud(){
  const mz=$('#mZoomHud'),sz=$('#sZoomHud'),cz=$('#cZoomHud');
  if(mz)mz.textContent=Math.round((cfg.zoom.mines||1)*100)+'%';
  if(sz)sz.textContent=Math.round((cfg.zoom.sudoku||1)*100)+'%';
  if(cz)cz.textContent=Math.round((cfg.zoom.checkers||1)*100)+'%';
}
function fitZoomForDevice(game){
  const els=getGameEls(game);if(!els)return 1;
  const{wrap,board}=els;
  const bw=board.offsetWidth||board.scrollWidth,bh=board.offsetHeight||board.scrollHeight;
  if(!bw||!bh)return 1;
  const isPhone=window.innerWidth<=600;
  const pad=game==='sudoku'?8:16;
  const maxZ=game==='sudoku'?1.35:(game==='mines'&&isPhone?1.0:1.25);
  const minZ=game==='mines'&&isPhone?0.22:0.35;
  const fit=Math.min((wrap.clientWidth-pad)/bw,(wrap.clientHeight-pad)/bh,maxZ);
  return clamp(+fit.toFixed(2),minZ,2.5);
}
function applyTransform(game){
  const els=getGameEls(game);if(!els)return;
  const{wrap,board}=els;
  const z=cfg.zoom[game]||1;
  const bw=board.offsetWidth||board.scrollWidth,bh=board.offsetHeight||board.scrollHeight;
  if(!bw||!bh)return;
  const cw=wrap.clientWidth,ch=wrap.clientHeight;
  const sw=bw*z,sh=bh*z;
  const p=pan[game]||(pan[game]={x:0,y:0});
  p.x=sw<=cw?(cw-sw)/2:clamp(p.x,cw-sw-40,40);
  p.y=sh<=ch?(ch-sh)/2:clamp(p.y,ch-sh-40,40);
  board.style.transform=`translate(${p.x}px,${p.y}px) scale(${z})`;
}
function centerBoard(game,autoFit=false){
  const els=getGameEls(game);if(!els)return;
  if(autoFit){cfg.zoom[game]=fitZoomForDevice(game);sv('lg.cfg',cfg);syncZoomHud()}
  const{wrap,board}=els;
  const z=cfg.zoom[game]||1;
  const bw=board.offsetWidth||board.scrollWidth,bh=board.offsetHeight||board.scrollHeight;
  if(!bw||!bh)return;
  pan[game]={x:(wrap.clientWidth-bw*z)/2,y:(wrap.clientHeight-bh*z)/2};
  applyTransform(game);
}
function setZoom(game,val,ax,ay){
  const els=getGameEls(game);if(!els)return;
  const minZoom=(game==='mines'&&window.innerWidth<=600)?0.22:0.35;const prev=cfg.zoom[game]||1,next=clamp(+val,minZoom,3.0);
  const{wrap}=els;
  const x=ax!=null?ax:wrap.clientWidth/2,y=ay!=null?ay:wrap.clientHeight/2;
  const p=pan[game]||(pan[game]={x:0,y:0}),r=next/prev;
  p.x=x-(x-p.x)*r;p.y=y-(y-p.y)*r;
  cfg.zoom[game]=+next.toFixed(2);
  sv('lg.cfg',cfg);syncZoomHud();applyTransform(game);
}
document.querySelectorAll('[data-zoom]').forEach(b=>b.addEventListener('click',()=>{
  const g=b.dataset.zoom,d=b.dataset.dir,cur=cfg.zoom[g]||1;
  if(d==='in')setZoom(g,cur+.25);
  else if(d==='out')setZoom(g,cur-.25);
  else centerBoard(g,true);
}));

/* Сенсорне масштабування двома пальцями (pinch) + перетягування правою кнопкою миші (ПКМ рука ✋) */
function setupWrapGestures(wrap){
  const game=wrap.dataset.game;
  let rmbPanning=false,lastX=0,lastY=0,suppressClickOnce=false;
  let pinchDist=0,pinchMidX=0,pinchMidY=0;

  wrap.addEventListener('mousedown',e=>{
    if(e.button!==2)return;
    e.preventDefault();
    rmbPanning=true;lastX=e.clientX;lastY=e.clientY;suppressClickOnce=true;
    wrap.classList.add('pan-active');
  });
  window.addEventListener('mousemove',e=>{
    if(!rmbPanning)return;
    const dx=e.clientX-lastX,dy=e.clientY-lastY;
    lastX=e.clientX;lastY=e.clientY;
    const p=pan[game]||(pan[game]={x:0,y:0});
    p.x+=dx;p.y+=dy;
    applyTransform(game);
  });
  const stopRmb=()=>{
    if(!rmbPanning)return;
    rmbPanning=false;
    wrap.classList.remove('pan-active');
    setTimeout(()=>{suppressClickOnce=false},80);
  };
  window.addEventListener('mouseup',e=>{if(e.button===2)stopRmb()});
  window.addEventListener('blur',stopRmb);
  wrap.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation()});
  wrap.addEventListener('click',e=>{if(suppressClickOnce){e.preventDefault();e.stopPropagation()}},true);

  const touchDist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
  let multiTouchActive=false,multiTouchBlockUntil=0;
  wrap.addEventListener('touchstart',e=>{
    if(e.touches.length>=2){
      e.preventDefault();e.stopPropagation();
      multiTouchActive=true;multiTouchBlockUntil=Date.now()+420;
      if(typeof mClearHold==='function')mClearHold();
      const r=wrap.getBoundingClientRect();
      pinchDist=Math.max(10,touchDist(e.touches));
      pinchMidX=(e.touches[0].clientX+e.touches[1].clientX)/2-r.left;
      pinchMidY=(e.touches[0].clientY+e.touches[1].clientY)/2-r.top;
      wrap.classList.add('pan-active');
    }
  },{passive:false,capture:true});
  wrap.addEventListener('touchmove',e=>{
    if(e.touches.length>=2){
      e.preventDefault();e.stopPropagation();
      multiTouchActive=true;multiTouchBlockUntil=Date.now()+420;
      if(typeof mClearHold==='function')mClearHold();
      const r=wrap.getBoundingClientRect();
      const nx=(e.touches[0].clientX+e.touches[1].clientX)/2-r.left;
      const ny=(e.touches[0].clientY+e.touches[1].clientY)/2-r.top;
      const dx=nx-pinchMidX,dy=ny-pinchMidY;
      const p=pan[game]||(pan[game]={x:0,y:0});
      p.x+=dx;p.y+=dy;
      const d=Math.max(10,touchDist(e.touches));
      const ratio=d/Math.max(10,pinchDist);
      pinchDist=d;pinchMidX=nx;pinchMidY=ny;
      setZoom(game,(cfg.zoom[game]||1)*ratio,nx,ny);
    }
  },{passive:false,capture:true});
  wrap.addEventListener('touchend',e=>{
    if(e.touches.length<2){
      pinchDist=0;
      if(multiTouchActive){multiTouchActive=false;multiTouchBlockUntil=Date.now()+320;wrap.classList.remove('pan-active')}
    }
  },{capture:true});
  wrap.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'&&(multiTouchActive||Date.now()<multiTouchBlockUntil)){
      e.stopPropagation();
      if(typeof mClearHold==='function')mClearHold();
    }
  },true);
  wrap.addEventListener('pointerup',e=>{
    if(e.pointerType==='touch'&&(multiTouchActive||Date.now()<multiTouchBlockUntil)){
      e.preventDefault();e.stopPropagation();
    }
  },true);

  wrap.addEventListener('wheel',e=>{
    e.preventDefault();
    const r=wrap.getBoundingClientRect();
    setZoom(game,(cfg.zoom[game]||1)+(e.deltaY<0?.15:-.15),e.clientX-r.left,e.clientY-r.top);
  },{passive:false});
}
document.querySelectorAll('.wrap[data-game]').forEach(setupWrapGestures);

const show=id=>{
  curScreen=id;
  document.querySelectorAll('.scr').forEach(s=>s.hidden=s.id!==id);
  scrollTo(0,0);apply();
  if(id==='mines'||id==='sudoku'||id==='checkers')requestAnimationFrame(()=>centerBoard(id,true));
  startMusic();
};
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{sfx.click();const g=b.dataset.go;if(g==='mines'&&!M)mNew('b');if(g==='sudoku'&&!SD)sNew('e');if(g==='checkers'&&!CK)cNew(cLv,cSize);show(g)});
const mark=(el,k)=>[...el.children].forEach(b=>b.classList.toggle('on',b.dataset.k==k));
const lv=(el,list,fn)=>{el.innerHTML=list.map(([k,t])=>`<button type="button" data-k="${k}">${t}</button>`).join('');el.onclick=e=>{const b=e.target.closest('[data-k]');if(!b)return;sfx.click();fn(b.dataset.k)}};
lv($('#mLv'),[['b','Новачок'],['i','Любитель'],['x','Експерт'],['p','Про']],k=>{if(k==='p'){openMProPanel();if(!MG.p)mNew('p');else{M=MG.p;mEnd();requestAnimationFrame(()=>centerBoard('mines',true))}return}$('#mProPanel').hidden=true;MG[k]?(M=MG[k],mEnd(),requestAnimationFrame(()=>centerBoard('mines',true))):mNew(k)});
lv($('#sLv'),[['e','Легко'],['m','Середньо'],['h','Важко']],k=>SG[k]?(SD=SG[k],sEnd()):sNew(k));
lv($('#cLv'),[['1','Рівень 1'],['2','Рівень 2'],['3','Рівень 3'],['4','Рівень 4']],k=>{cLv=+k;cNew(cLv,cSize)});

// Сапер
const MV={b:[9,9,10],i:[16,16,40],x:[16,30,99]},H=[210,130,0,270,25,175,320,55];
const getMV=lv=>lv==='p'?[clamp(+mCustom.c||12,5,50),clamp(+mCustom.r||10,5,50),clamp(+mCustom.n||20,1,2491)]:(MV[lv]||MV.b);
const nb=i=>{const c=M.c,x=i%c,y=(i/c)|0,o=[];for(let dy=-1;dy<2;dy++)for(let dx=-1;dx<2;dx++){const a=x+dx,b=y+dy;if((dx||dy)&&a>=0&&b>=0&&a<c&&b<M.r)o.push(b*c+a)}return o};
const cnt=i=>nb(i).filter(j=>M.mi[j]).length;
const mEnd=()=>{sv('lg.m2',MG);sv('lg.ml',M.lv);mDraw();applyTransform('mines')};
function mNew(lv){const[c,r,n]=getMV(lv);M=MG[lv]={lv,c,r,n,mi:Array(c*r).fill(0),st:Array(c*r).fill(0),pl:0,go:0,w:0,elapsed:0,counted:0};mInspect=false;$('#mOver').hidden=true;mEnd();centerBoard('mines',true)}
function plant(i){const ex=new Set([i,...nb(i)]),av=[];for(let j=0;j<M.c*M.r;j++)if(!ex.has(j))av.push(j);for(let k=av.length-1;k>0;k--){const r=R(k+1);[av[k],av[r]]=[av[r],av[k]]}for(let k=0;k<Math.min(M.n,av.length);k++)M.mi[av[k]]=1;M.pl=1;if(!M.counted){STATS.mines.played++;M.counted=1;sv('lg.stats',STATS)}}
function reveal(i){const q=[i];while(q.length){const j=q.pop();if(M.st[j])continue;M.st[j]=1;if(M.mi[j]){M.go=1;continue}if(!cnt(j))q.push(...nb(j))}}
function after(){
  if(M.go){
    sfx.mMine();M.mi.forEach((m,i)=>{if(m&&M.st[i]!=2)M.st[i]=1});
    recordLoss('mines');
    const mw=document.querySelector('#mines .wrap');mw?.classList.add('blast-shake');setTimeout(()=>mw?.classList.remove('blast-shake'),420);
    $('#mOverTitle').textContent='Поразка';$('#mOverSub').textContent=`Ви підірвалися на міні · ${fmtTime(M.elapsed||0)}`;
    $('#mOverStats').innerHTML=buildOverStatsHtml('mines');
    $('#mOver').hidden=false;
  }else if(M.st.every((s,i)=>M.mi[i]||s==1)){
    M.w=1;sfx.win();recordWin('mines',M.elapsed||0);
    $('#mOverTitle').textContent='Перемога!';$('#mOverSub').textContent=`Поле очищено · ${fmtTime(M.elapsed||0)}`;
    $('#mOverStats').innerHTML=buildOverStatsHtml('mines');
    $('#mOver').hidden=false;
  }else sfx.mOpen();
}
function mAct(i,alt){if(M.go||M.w)return;STATS.mines.moves++;sv('lg.stats',STATS);const s=M.st[i];if(s==1){const n=nb(i);if(cnt(i)!=n.filter(j=>M.st[j]==2).length)return;n.forEach(reveal);after()}else if(!!cfg.fm!==!!alt){M.st[i]=s?0:2;sfx.click()}else if(!s){if(!M.pl)plant(i);reveal(i);after()}mEnd()}
function cssVar(name){return getComputedStyle(document.documentElement).getPropertyValue(name).trim()}
function drawMinesCanvas(){
  const cv=$('#mCanvas');if(!cv||!M)return;
  const dpr=Math.min(window.devicePixelRatio||1,2),cell=cfg.cell||46,w=M.c*cell,h=M.r*cell;
  cv.width=w*dpr;cv.height=h*dpr;cv.style.width=w+'px';cv.style.height=h+'px';
  const ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
  const cClosed=cssVar('--m-canvas-cl')||'#18181b',cOpen=cssVar('--m-canvas-op')||'#09090b',cFg=cssVar('--fg')||'#fafafa';
  ctx.font=`800 ${Math.round(cell*.52)}px system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
  for(let i=0;i<M.st.length;i++){
    const x=(i%M.c)*cell,y=((i/M.c)|0)*cell,s=M.st[i];
    ctx.fillStyle=s===1?(M.mi[i]?'#dc2626':cOpen):cClosed;
    ctx.fillRect(x+1,y+1,cell-2,cell-2);
    if(s===1){if(M.mi[i]){ctx.fillStyle='#fff';ctx.fillText('💣',x+cell/2,y+cell/2+1)}else{const n=cnt(i);if(n){ctx.fillStyle=cfg.theme==='white'?'#1d4ed8':`hsl(${H[n-1]} 85% 65%)`;ctx.fillText(String(n),x+cell/2,y+cell/2+1)}}}
    else if(s===2){
      const px=x+cell*.24,py=y+cell*.18,ph=cell*.64;
      ctx.fillStyle=cFg;ctx.fillRect(px,py,Math.max(2,cell*.07),ph);
      ctx.fillStyle='#ef4444';ctx.beginPath();
      ctx.moveTo(px+cell*.07,py+ph*.04);
      ctx.lineTo(px+cell*.68,py+ph*.22);
      ctx.lineTo(px+cell*.68,py+ph*.56);
      ctx.lineTo(px+cell*.07,py+ph*.72);
      ctx.closePath();ctx.fill();
    }
    else{ctx.strokeStyle=cFg;ctx.globalAlpha=.14;ctx.strokeRect(x+1.5,y+1.5,cell-3,cell-3);ctx.globalAlpha=1}
  }
}
function mDraw(){
  if(!M)return;const B=$('#mBoard'),cv=$('#mCanvas');
  mCanvasMode=(M.c*M.r)>=900;
  if(mCanvasMode){B.hidden=true;cv.hidden=false;drawMinesCanvas()}
  else{cv.hidden=true;B.hidden=false;B.style.gridTemplateColumns=`repeat(${M.c},var(--cell))`;
    B.innerHTML=M.st.map((s,i)=>{let t='',k='c',st='';if(s==1){k='o';if(M.mi[i]){t='💣';k='o mine'}else{const n=cnt(i);if(n){t=n;st=`color:${cfg.theme==='white'?'#1d4ed8':`hsl(${H[n-1]} 85% 65%)`}`}}}else if(s==2)t=(M.go&&!M.mi[i])?'✕':'<span class="m-flag" aria-hidden="true"></span>';return`<div data-i="${i}" class="${k}" style="${st}">${t}</div>`}).join('')}
  $('#mInfo').textContent=M.w?`Перемога! ${fmtTime(M.elapsed||0)}`:M.go?`Поразка ${fmtTime(M.elapsed||0)}`:`Міни: ${M.n-M.st.filter(s=>s==2).length} · ${fmtTime(M.elapsed||0)}`;
  const modeLabel=$('#mMode span');if(modeLabel)modeLabel.textContent=cfg.fm?'Прапор':'Клік';
  mark($('#mLv'),M.lv);
  if((M.go||M.w)&&!mInspect){$('#mOverStats').innerHTML=buildOverStatsHtml('mines');$('#mOver').hidden=false}
}
let mHoldTimer=null,mHoldIdx=-1,mHoldTriggered=false,mHoldStartX=0,mHoldStartY=0;
function mClearHold(){clearTimeout(mHoldTimer);mHoldTimer=null;mHoldIdx=-1}
$('#mBoard').addEventListener('pointerdown',e=>{
  if(!allowedPointer(e)||(e.pointerType==='touch'&&!e.isPrimary))return;
  const t=e.target.closest('[data-i]');if(!t||!M||M.go||M.w)return;
  const idx=+t.dataset.i;
  if(e.button===2){
    e.preventDefault();mHoldTriggered=true;mAct(idx,true);return;
  }
  if(e.button!==0)return;
  mHoldTriggered=false;mHoldIdx=idx;mHoldStartX=e.clientX;mHoldStartY=e.clientY;
  clearTimeout(mHoldTimer);
  mHoldTimer=setTimeout(()=>{
    if(mHoldIdx===idx&&!M.go&&!M.w&&M.st[idx]!==1){
      mHoldTriggered=true;
      if(cfg.vib&&navigator.vibrate)try{navigator.vibrate(25)}catch(err){}
      mAct(idx,true);
    }
  },420);
});
$('#mBoard').addEventListener('pointermove',e=>{
  if(mHoldTimer&&Math.hypot(e.clientX-mHoldStartX,e.clientY-mHoldStartY)>10)mClearHold();
});
$('#mBoard').addEventListener('pointerup',e=>{
  if(e.button===2||!allowedPointer(e)){mClearHold();return}
  const t=e.target.closest('[data-i]');
  const wasLong=mHoldTriggered;
  mClearHold();
  if(!t||wasLong)return;
  const flagMod=!!(e.ctrlKey||e.metaKey||e.altKey);
  mAct(+t.dataset.i,flagMod);
});
$('#mBoard').addEventListener('pointercancel',mClearHold);
$('#mBoard').addEventListener('pointerleave',mClearHold);
$('#mMode').onclick=()=>{cfg.fm=!cfg.fm;sfx.click();mDraw()};
$('#mNew').onclick=()=>askConfirm('Оновити поле?','Оновити',()=>mNew(M.lv));
$('#mInspectBtn').onclick=()=>{sfx.click();mInspect=true;$('#mOver').hidden=true;centerBoard('mines',false)};
$('#mRetryBtn').onclick=()=>{sfx.click();mNew(M.lv)};
$('#mRulesBtn').onclick=()=>{const p=$('#mRulesPanel');p.hidden=!p.hidden;p.textContent='Перший клік безпечний. На ПК права кнопка мишки затискає руку ✋ для переміщення поля.'};
function openMProPanel(){const p=$('#mProPanel');p.hidden=!p.hidden;if(p.hidden)return;p.innerHTML=`Ширина <input id="mpC" type="number" min="5" max="50" value="${mCustom.c}"> Висота <input id="mpR" type="number" min="5" max="50" value="${mCustom.r}"> Міни <input id="mpN" type="number" min="1" max="2491" value="${mCustom.n}"> <button id="mpOk" class="tone-green">OK</button>`;$('#mpOk').onclick=()=>{mCustom={c:clamp(+$('#mpC').value||12,5,50),r:clamp(+$('#mpR').value||10,5,50),n:clamp(+$('#mpN').value||20,1,2491)};sv('lg.mCustom',mCustom);mNew('p')}}

// Судоку
const PE=[...Array(81).keys()].map(i=>{const r=(i/9)|0,c=i%9,o=[];for(let j=0;j<81;j++){const a=(j/9)|0,b=j%9;if(j!=i&&(a==r||b==c||((a/3)|0)==((r/3)|0)&&((b/3)|0)==((c/3)|0)))o.push(j)}return o});
const cand=(g,i)=>{const u=new Set(PE[i].map(j=>g[j]));return[1,2,3,4,5,6,7,8,9].filter(d=>!u.has(d))};
function solve(g,lim,rnd){let b=-1,bc=0;for(let i=0;i<81;i++)if(!g[i]){const c=cand(g,i);if(!c.length)return 0;if(!bc||c.length<bc.length){b=i;bc=c;if(c.length<2)break}}if(b<0){sol=g.slice();return 1}if(rnd)bc.sort(()=>Math.random()-.5);let n=0;for(const d of bc){g[b]=d;n+=solve(g,lim-n,rnd);if(n>=lim)break}g[b]=0;return n}
function sNew(lv){const g=Array(81).fill(0);solve(g,1,1);const s=sol.slice(),p=s.slice(),k={e:40,m:32,h:26}[lv];let n=81;for(const i of[...Array(81).keys()].sort(()=>Math.random()-.5)){if(n<=k)break;const b=p[i];p[i]=0;if(solve(p.slice(),2,0)==1)n--;else p[i]=b}SD=SG[lv]={lv,p,s,v:p.slice(),n:Array(81).fill(0),sel:-1,nt:0,w:0,err:0,lost:0,elapsed:0};STATS.sudoku.played++;sv('lg.stats',STATS);sInspect=false;sUndoStack=[];$('#sOver').hidden=true;sEnd();centerBoard('sudoku',true)}
const sEnd=()=>{sv('lg.s2',SG);sv('lg.sl',SD.lv);sDraw();applyTransform('sudoku')};
function sIn(d){const S=SD,i=S.sel;if(!S||S.w||S.lost||i<0||S.p[i])return;sUndoStack.push({v:S.v.slice(),n:S.n.slice(),err:S.err,sel:S.sel});if(d===0){S.v[i]=0;S.n[i]=0}else if(S.nt){if(!S.v[i])S.n[i]^=1<<d}else{S.v[i]=d;S.n[i]=0;if(d!==S.s[i]){S.err++;STATS.sudoku.errors++;sv('lg.stats',STATS);sfx.err();const max=DEFAULT_S_RULES[S.lv].max;if(S.err>=max){S.lost=1;recordLoss('sudoku');$('#sOverTitle').textContent='Ліміт помилок';$('#sOverSub').textContent=`Час: ${fmtTime(S.elapsed)}`;$('#sOverStats').innerHTML=buildOverStatsHtml('sudoku',[['Помилок у партії',S.err]]);$('#sOver').hidden=false}}else sfx.mOpen()}if(!S.lost&&S.v.every((v,j)=>v===S.s[j])){S.w=1;sfx.win();recordWin('sudoku',S.elapsed||0);$('#sOverTitle').textContent='Перемога!';$('#sOverSub').textContent=`Судоку вирішено · ${fmtTime(S.elapsed)}`;$('#sOverStats').innerHTML=buildOverStatsHtml('sudoku',[['Помилок у партії',S.err]]);$('#sOver').hidden=false}sEnd()}
function sDraw(){if(!SD)return;const S=SD,sl=S.sel,sd=sl>=0?S.v[sl]:0;$('#sBoard').innerHTML=S.v.map((v,i)=>{let k='';if(S.p[i])k+=' g';if(i==sl)k+=' sel';else if(cfg.hl&&sl>=0&&PE[sl].includes(i))k+=' hl';if(v&&v==sd&&i!=sl)k+=' sm';if(cfg.dup&&v&&PE[i].some(j=>S.v[j]==v))k+=' bad';if(i%9%3==2&&i%9<8)k+=' x';if(((i/9)|0)%3==2&&i<72)k+=' y';let t=v||'';if(!v&&S.n[i])t='<div class="nt">'+[1,2,3,4,5,6,7,8,9].map(d=>`<i>${S.n[i]>>d&1?d:''}</i>`).join('')+'</div>';return`<div data-i="${i}" class="${k}">${t}</div>`}).join('');$('#sInfo').textContent=S.w?`Перемога! ${fmtTime(S.elapsed)}`:S.lost?`Ліміт помилок! ${fmtTime(S.elapsed)}`:`Помилки: ${S.err}/${DEFAULT_S_RULES[S.lv].max} · ${fmtTime(S.elapsed)}`;$('#sNt').classList.toggle('on',!!S.nt);mark($('#sLv'),S.lv);if((S.w||S.lost)&&!sInspect){$('#sOverStats').innerHTML=buildOverStatsHtml('sudoku',[['Помилок у партії',S.err]]);$('#sOver').hidden=false}}
$('#sBoard').addEventListener('pointerup',e=>{if(e.button===2||!allowedPointer(e))return;const t=e.target.closest('[data-i]');if(t&&SD){SD.sel=+t.dataset.i;sfx.sCell();sEnd()}});
$('#pad').innerHTML=[1,2,3,4,5,6,7,8,9,0].map(d=>`<button type="button" data-d="${d}">${d||'⌫'}</button>`).join('');
$('#pad').onclick=e=>{const b=e.target.closest('[data-d]');if(b)sIn(+b.dataset.d)};
$('#sNt').onclick=()=>{if(SD){SD.nt^=1;sDraw()}};
$('#sUndo').onclick=()=>{if(!sUndoStack.length||!SD)return;const p=sUndoStack.pop();Object.assign(SD,p);sEnd()};
$('#sNew').onclick=()=>askConfirm('Оновити судоку?','Оновити',()=>sNew(SD.lv));
$('#sInspectBtn').onclick=()=>{sfx.click();sInspect=true;$('#sOver').hidden=true;centerBoard('sudoku',false)};
$('#sRetryBtn').onclick=()=>{sfx.click();sNew(SD.lv)};
$('#sRulesBtn').onclick=()=>{const p=$('#sRulesPanel');p.hidden=!p.hidden;p.textContent='Заповнюйте сітку 9×9 без повторів. Клавіатура: стрілки, 1–9, Backspace/0, N, Ctrl+Z.'};

// Шашки 8x8 / 10x10
let CG=rd('lg.c3',{}),cSize=rd('lg.cSize',8),cLv=rd('lg.cl',2),cSide=rd('lg.cSide','w'),CK=null,cSel=-1,cUndo=[];
function cInitBoard(n){const rows=n===10?4:3,b=Array(n*n).fill(0);for(let r=0;r<n;r++)for(let c=0;c<n;c++)if((r+c)%2===1){if(r<rows)b[r*n+c]=-1;else if(r>=n-rows)b[r*n+c]=1}return b}
function cNew(lv=cLv,sz=cSize){cSize=+sz===10?10:8;cLv=clamp(+lv||2,1,4);CK=CG[cSize+'_'+cLv]={size:cSize,lv:cLv,b:cInitBoard(cSize),turn:'w',side:cSide,over:null,elapsed:0,counted:0};cSel=-1;cUndo=[];$('#cOver').hidden=true;cEnd();centerBoard('checkers',true);if(cSide==='b')setTimeout(cBotMove,260)}
function cEnsure(){const k=cSize+'_'+cLv;if(!CK||CK.size!==cSize||CK.lv!==cLv)CK=CG[k]||(CG[k]={size:cSize,lv:cLv,b:cInitBoard(cSize),turn:'w',side:cSide,over:null,elapsed:0,counted:0});return CK}
function cMovesForPiece(b,n,idx,turn){
  const v=b[idx];if(!v)return{caps:[],steps:[]};
  const isW=turn==='w';if(isW&&v<0||!isW&&v>0)return{caps:[],steps:[]};
  const isKing=Math.abs(v)===2,r=(idx/n)|0,c=idx%n,dirs=[[-1,-1],[-1,1],[1,-1],[1,1]];
  const caps=[],steps=[];
  for(const[dr,dc]of dirs){
    if(!isKing){
      const mr=r+dr,mc=c+dc,tr=r+dr*2,tc=c+dc*2;
      if(mr>=0&&mc>=0&&mr<n&&mc<n&&tr>=0&&tc>=0&&tr<n&&tc<n){
        const mid=b[mr*n+mc];
        if(mid!==0&&(isW?mid<0:mid>0)&&b[tr*n+tc]===0)caps.push({from:idx,to:tr*n+tc,cap:mr*n+mc});
      }
      const fwd=isW?-1:1;
      if(dr===fwd){const nr=r+dr,nc=c+dc;if(nr>=0&&nc>=0&&nr<n&&nc<n&&b[nr*n+nc]===0)steps.push({from:idx,to:nr*n+nc,cap:-1})}
    }else{
      let seenCap=-1;
      for(let step=1;step<n;step++){
        const nr=r+dr*step,nc=c+dc*step;if(nr<0||nc<0||nr>=n||nc>=n)break;
        const cell=b[nr*n+nc];
        if(cell===0){
          if(seenCap>=0)caps.push({from:idx,to:nr*n+nc,cap:seenCap});
          else steps.push({from:idx,to:nr*n+nc,cap:-1});
        }else{
          if(isW?cell>0:cell<0)break;
          if(seenCap>=0)break;
          seenCap=nr*n+nc;
        }
      }
    }
  }
  return{caps,steps};
}
function cAllMoves(b,n,turn){
  const caps=[],steps=[];
  for(let i=0;i<n*n;i++){const m=cMovesForPiece(b,n,i,turn);caps.push(...m.caps);steps.push(...m.steps)}
  return caps.length?caps:steps;
}
function cApplyMove(st,mv){
  if(!st.counted){STATS.checkers.played++;st.counted=1;sv('lg.stats',STATS)}
  const n=st.size,b=st.b;
  b[mv.to]=b[mv.from];b[mv.from]=0;
  if(mv.cap>=0){b[mv.cap]=0;if(st.turn===cSide){STATS.checkers.captures++;sv('lg.stats',STATS)}}
  const r=(mv.to/n)|0;
  if(b[mv.to]===1&&r===0)b[mv.to]=2;
  if(b[mv.to]===-1&&r===n-1)b[mv.to]=-2;
  if(mv.cap>=0){
    const more=cMovesForPiece(b,n,mv.to,st.turn).caps;
    if(more.length)return true;
  }
  st.turn=st.turn==='w'?'b':'w';
  return false;
}
function cCheckOver(st){
  const n=st.size;
  let wC=0,bC=0;
  for(const v of st.b){if(v>0)wC++;else if(v<0)bC++}
  const moves=cAllMoves(st.b,n,st.turn);
  if(!wC||!bC||!moves.length){
    st.over=wC===0||(!moves.length&&st.turn==='w')?'b':'w';
    const userWon=st.over===cSide;
    if(userWon){recordWin('checkers',st.elapsed||0);sfx.win()}else{recordLoss('checkers');sfx.err()}
    $('#cOverTitle').textContent=userWon?'Перемога!':'Поразка';
    $('#cOverSub').textContent=`${st.over==='w'?'Білі':'Чорні'} перемогли · ${fmtTime(st.elapsed||0)}`;
    $('#cOverStats').innerHTML=buildOverStatsHtml('checkers');
    $('#cOver').hidden=false;
  }
}
function cCloneBoard(b){return b.slice()}
function cEvalBoard(b,n,botTurn){
  let score=0;
  for(let i=0;i<n*n;i++){
    const v=b[i];if(!v)continue;
    const isBot=botTurn==='w'?v>0:v<0;
    const r=(i/n)|0,c=i%n;
    const isKing=Math.abs(v)===2;
    let val=isKing?32:10;
    // Бонус за просування до дамки та центр
    if(!isKing)val+=(v>0?(n-1-r):r)*0.6;
    if(c>0&&c<n-1)val+=0.4;
    if(c===0||c===n-1)val+=0.3;
    score+=isBot?val:-val;
  }
  return score;
}
function cSimMove(b,n,mv,turn){
  const nb=b.slice();
  nb[mv.to]=nb[mv.from];nb[mv.from]=0;
  if(mv.cap>=0)nb[mv.cap]=0;
  const r=(mv.to/n)|0;
  if(nb[mv.to]===1&&r===0)nb[mv.to]=2;
  if(nb[mv.to]===-1&&r===n-1)nb[mv.to]=-2;
  return nb;
}
function cMinimax(b,n,turn,depth,alpha,beta,botTurn){
  const moves=cAllMoves(b,n,turn);
  if(depth===0||!moves.length){
    if(!moves.length)return turn===botTurn?-9999-depth:9999+depth;
    return cEvalBoard(b,n,botTurn);
  }
  const isMax=turn===botTurn;
  if(isMax){
    let best=-99999;
    for(const m of moves){
      const nb=cSimMove(b,n,m,turn);
      const chain=m.cap>=0&&cMovesForPiece(nb,n,m.to,turn).caps.length>0;
      const val=cMinimax(nb,n,chain?turn:(turn==='w'?'b':'w'),chain?depth:depth-1,alpha,beta,botTurn);
      if(val>best)best=val;
      if(best>alpha)alpha=best;
      if(beta<=alpha)break;
    }
    return best;
  }else{
    let best=99999;
    for(const m of moves){
      const nb=cSimMove(b,n,m,turn);
      const chain=m.cap>=0&&cMovesForPiece(nb,n,m.to,turn).caps.length>0;
      const val=cMinimax(nb,n,chain?turn:(turn==='w'?'b':'w'),chain?depth:depth-1,alpha,beta,botTurn);
      if(val<best)best=val;
      if(best<beta)beta=best;
      if(beta<=alpha)break;
    }
    return best;
  }
}
function cBotMove(){
  const st=cEnsure();if(st.over||st.turn===cSide)return;
  const n=st.size,turn=st.turn,moves=cAllMoves(st.b,n,turn);
  if(!moves.length){cCheckOver(st);cEnd();return}
  let chosen=moves[R(moves.length)];
  if(cLv===1){
    // Рівень 1 (Легкий): випадковий хід, іноді помиляється та віддає шашки
    chosen=moves[R(moves.length)];
  }else if(cLv===2){
    // Рівень 2 (Середній): жадібний пошук на 1 хід уперед + легкий рандом
    let best=-99999;
    for(const m of moves){
      const nb=cSimMove(st.b,n,m,turn);
      const sc=cEvalBoard(nb,n,turn)+(m.cap>=0?6:0)+(Math.random()*2.5);
      if(sc>best){best=sc;chosen=m}
    }
  }else if(cLv===3){
    // Рівень 3 (Складний): minimax глибина 2
    let best=-99999;
    for(const m of moves){
      const nb=cSimMove(st.b,n,m,turn);
      const chain=m.cap>=0&&cMovesForPiece(nb,n,m.to,turn).caps.length>0;
      const sc=cMinimax(nb,n,chain?turn:(turn==='w'?'b':'w'),chain?2:1,-99999,99999,turn)+Math.random()*0.4;
      if(sc>best){best=sc;chosen=m}
    }
  }else{
    // Рівень 4 (Експерт): minimax глибина 4 (на 10×10 — глибина 3 для швидкодії)
    const depth=n===10?3:4;
    let best=-99999;
    for(const m of moves){
      const nb=cSimMove(st.b,n,m,turn);
      const chain=m.cap>=0&&cMovesForPiece(nb,n,m.to,turn).caps.length>0;
      const sc=cMinimax(nb,n,chain?turn:(turn==='w'?'b':'w'),chain?depth:depth-1,-99999,99999,turn);
      if(sc>best){best=sc;chosen=m}
    }
  }
  const chain=cApplyMove(st,chosen);cCheckOver(st);cEnd();
  if(!st.over&&(chain||st.turn!==cSide))setTimeout(cBotMove,260);
}
const cEnd=()=>{sv('lg.c3',CG);sv('lg.cSize',cSize);sv('lg.cl',cLv);sv('lg.cSide',cSide);cDraw();applyTransform('checkers')};
function cDraw(){
  const st=cEnsure(),n=st.size,board=$('#cBoard');board.style.gridTemplateColumns=`repeat(${n},var(--cell))`;
  const hints=new Set();
  if(cSel>=0&&!st.over){
    const all=cAllMoves(st.b,n,st.turn);
    all.filter(m=>m.from===cSel).forEach(m=>hints.add(m.to));
  }
  const html=[];
  for(let i=0;i<n*n;i++){
    const r=(i/n)|0,c=i%n,dk=(r+c)%2===1,v=st.b[i];
    const p=v?`<div class="piece ${v>0?'w':'b'} ${Math.abs(v)===2?'king':''}"></div>`:'';
    html.push(`<div class="sq ${dk?'dk':'lt'} ${i===cSel?'sel':''} ${hints.has(i)?'hint':''}" data-i="${i}">${p}</div>`);
  }
  board.innerHTML=html.join('');
  $('#cInfo').textContent=st.over?`Кінець (${st.over==='w'?'Білі':'Чорні'}) · ${fmtTime(st.elapsed)}`:`${st.turn==='w'?'Хід білих':'Хід чорних'} · ${fmtTime(st.elapsed)}`;
  const sb=$('#cSideBtn span');if(sb)sb.textContent=`Сторона: ${cSide==='w'?'Білі':'Чорні'}`;
  [...$('#cSize').children].forEach(b=>b.classList.toggle('on',+b.dataset.sz===n));
  mark($('#cLv'),String(st.lv));
  if(st.over){$('#cOverStats').innerHTML=buildOverStatsHtml('checkers');$('#cOver').hidden=false}
}
$('#cSize').addEventListener('click',e=>{const b=e.target.closest('[data-sz]');if(!b)return;sfx.click();cNew(cLv,+b.dataset.sz)});
$('#cBoard').addEventListener('pointerup',e=>{
  if(e.button===2||!allowedPointer(e))return;
  const sq=e.target.closest('[data-i]');if(!sq)return;
  const st=cEnsure();if(st.over||st.turn!==cSide)return;
  const n=st.size,idx=+sq.dataset.i,moves=cAllMoves(st.b,n,st.turn);
  if(cSel>=0){
    const mv=moves.find(m=>m.from===cSel&&m.to===idx);
    if(mv){
      cUndo.push({b:st.b.slice(),turn:st.turn});
      const chain=cApplyMove(st,mv);sfx.cMove();
      cSel=chain?mv.to:-1;cCheckOver(st);cEnd();
      if(!st.over&&!chain&&st.turn!==cSide)setTimeout(cBotMove,260);
      return;
    }
  }
  if(moves.some(m=>m.from===idx)){cSel=idx;sfx.click();cEnd()}
  else{cSel=-1;cEnd()}
});
$('#cUndo').onclick=()=>{const st=cEnsure();if(!cUndo.length)return;const prev=cUndo.pop();st.b=prev.b;st.turn=prev.turn;st.over=null;$('#cOver').hidden=true;cSel=-1;sfx.click();cEnd()};
$('#cNew').onclick=()=>askConfirm('Оновити партію?','Оновити',()=>cNew(cLv,cSize));
$('#cRetryBtn').onclick=()=>{sfx.click();cNew(cLv,cSize)};
$('#cSideBtn').onclick=()=>{cSide=cSide==='w'?'b':'w';sfx.click();cNew(cLv,cSize)};
$('#cRulesBtn').onclick=()=>{const p=$('#cRulesPanel');p.hidden=!p.hidden;p.textContent='Взяття обов’язкове, дамка ходить по діагоналі. На ПК права кнопка мишки затискає руку ✋.'};

/* Клавіатура для Судоку та навігації */
window.addEventListener('keydown',e=>{
  if(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='SELECT'||e.target.tagName==='TEXTAREA'))return;
  if(e.key==='Escape'){if(!$('#modal').hidden){$('#modal').hidden=true;return}}
  if(curScreen==='sudoku'&&SD&&!SD.w&&!SD.lost){
    let i=SD.sel<0?0:SD.sel;
    if(e.key==='ArrowRight'){e.preventDefault();SD.sel=(i+1)%81;sfx.sCell();sEnd();return}
    if(e.key==='ArrowLeft'){e.preventDefault();SD.sel=(i+80)%81;sfx.sCell();sEnd();return}
    if(e.key==='ArrowDown'){e.preventDefault();SD.sel=(i+9)%81;sfx.sCell();sEnd();return}
    if(e.key==='ArrowUp'){e.preventDefault();SD.sel=(i+72)%81;sfx.sCell();sEnd();return}
    if(e.key>='1'&&e.key<='9'){e.preventDefault();if(SD.sel<0)SD.sel=0;sIn(+e.key);return}
    if(e.key==='Backspace'||e.key==='Delete'||e.key==='0'){e.preventDefault();if(SD.sel<0)SD.sel=0;sIn(0);return}
    if(e.key.toLowerCase()==='n'){e.preventDefault();SD.nt^=1;sDraw();return}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$('#sUndo').click();return}
  }
});

// Про версію (від v20)
const CHANGELOG=[
  {ver:'v3.8 — Оптимізація',items:['Замінили текстовий прапорець у Сапері на намальований елемент (без виділення для копіювання на ПК та телефоні).','Покращили сенсорне керування: двома пальцями тепер можна і масштабувати, і вільно переміщувати поле в усі боки.','Заблокували випадкові натискання по клітинках під час масштабування двома пальцями та одразу після нього.','Оптимізували автопідгонку поля Судоку та Сапера (зокрема режиму «Любитель» 16×16) на телефонах, щоб усе поле поміщалося на екрані, і розширили мінімальний масштаб зменшення.']},
  {ver:'v3.7 — Фініш',items:['Перевірили та оновили складність бота в Шашках: рівень 1 (випадкові ходи), рівень 2 (жадібний пошук на 1 хід), рівень 3 (minimax глибина 2), рівень 4 (minimax глибина 4, на 10×10 — глибина 3).','Добавили тематичний фон із дрібних іконок за межами ігрового поля у кожній грі (Сапер, Судоку, Шашки) з автоматичною зміною кольору під чорну, сіру та білу теми.','Покращили адаптивність кнопок для смартфонів, планшетів та комп’ютерів, щоб усі елементи зручно влазили в екран. Повернули прапорець у Сапері на ПК (довге затискання ЛКМ, ПКМ або Ctrl/Alt+клік) та збільшили тематичні іконки всіх ігор на фоні головного меню.']},
  {ver:'v3.6',items:['Добавили кнопку «Оглянути поле» у вікні після виграшу чи програшу в Сапері та Судоку.','Зменшили вікно завершення гри (компактніші відступи, шрифти та ширина).']},
  {ver:'v3.5 — Minimalism',items:['Перемалювали дошку та фігурки Шашок для чіткого контрасту (тепла дерев’яна дошка, виразні ободки у білих і чорних шашок).','Покращили видимість клітинок у Сапері (чіткіше розділення закритих і відкритих зон).','Зробили музику в головному меню та в Сапері повільнішою, м’якшою та мелодійнішою; у Судоку залишили без змін.']},
  {ver:'v3.4 — 32-bit Music Style',items:['Переробили музику під 32-bit багатоголосий синтез (64-крокові фрази, модуляції, арпеджіо, фільтр та індивідуальні повороти для меню, Сапера, Судоку й Шашок).','Розширили статистику (загальний час у грі, перемоги, невдачі, вінрейт, серії, рекорди, дії/помилки/взяття) та додали блок статистики цієї гри у фінальне меню Сапера, Судоку й Шашок.']},
  {ver:'v3.3 — Mini Fix',items:['Виправили перетягування поля правою кнопкою мишки (ПКМ вмикає руку ✋), додали масштабування двома пальцями (pinch), відновили клавіатуру у Судоку та прибрали важке blur-розмиття.']},
  {ver:'v3.2',items:['Окремі мелодії для меню та ігор, режим вводу, меню завершення гри, оновлена логіка Шашок.']},
  {ver:'v3.1 — Bug Fix',items:['Зменшили та вирівняли кнопки в усіх іграх, виправили теми.']},
  {ver:'v3.0 — Restyle',items:['Обновили SVG-іконки та адаптив.']},
  {ver:'v2.9',items:['Оновили 3D-графіку та масштабування.']},
  {ver:'v2.5',items:['Прибрали гру «Парковка», обмежили Про-режим Сапера до 50×50, добавили Шашки з 4 рівнями бота.']},
  {ver:'v20',items:['Вставили базову структуру PWA та опис версій.']}
];
function renderAbout(){$('#aboutList').innerHTML=CHANGELOG.map(e=>`<div class="about-card"><h2>${e.ver}</h2><ul>${e.items.map(i=>`<li>${i}</li>`).join('')}</ul></div>`).join('')}
$('#expJson')?.addEventListener('click',()=>{const b=new Blob([JSON.stringify({ver:'lg-v3.8-opt',cfg,MG,SG,CG,STATS},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='logic-games-v3.8-opt.json';a.click()});
$('#rstStats')?.addEventListener('click',()=>askConfirm('Скинути статистику?','Скинути',()=>{STATS=normalizeStats(null);sv('lg.stats',STATS);renderStats()}));


function applyGameBgs(){
  const c=cfg.theme==='white'?'%2309090b':(cfg.theme==='gray'?'%23f9fafb':'%23fafafa');
  const mineSvg=`url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'%3E%3Cg fill='${c}' stroke='${c}' stroke-linecap='round'%3E%3Ccircle cx='18' cy='20' r='5'/%3E%3Cpath d='M18 11v3M18 26v3M9 20h3M24 20h3M12 14l2 2M22 24l2 2M24 14l-2 2M14 24l-2 2' stroke-width='1.8'/%3E%3Cpath d='M44 48V34m0 0l9 4-9 4' stroke-width='2' fill='none'/%3E%3C/g%3E%3C/svg%3E")`;
  const sudSvg=`url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'%3E%3Cg fill='${c}' font-family='system-ui,sans-serif' font-weight='800' font-size='14'%3E%3Ctext x='10' y='24'%3E3%3C/text%3E%3Ctext x='42' y='24'%3E7%3C/text%3E%3Ctext x='26' y='44'%3E9%3C/text%3E%3Ctext x='10' y='56'%3E5%3C/text%3E%3Ctext x='44' y='56'%3E1%3C/text%3E%3C/g%3E%3C/svg%3E")`;
  const chkSvg=`url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'%3E%3Cg fill='none' stroke='${c}' stroke-width='2'%3E%3Ccircle cx='18' cy='20' r='7'/%3E%3Ccircle cx='18' cy='20' r='3.5'/%3E%3Ccircle cx='46' cy='46' r='7'/%3E%3Cpath d='M42 46h8' stroke-width='1.8'/%3E%3C/g%3E%3C/svg%3E")`;
  const mb=document.querySelector('.wrap-bg[data-bg="mines"]');if(mb)mb.style.backgroundImage=mineSvg;
  const sb=document.querySelector('.wrap-bg[data-bg="sudoku"]');if(sb)sb.style.backgroundImage=sudSvg;
  const cb=document.querySelector('.wrap-bg[data-bg="checkers"]');if(cb)cb.style.backgroundImage=chkSvg;
}

function apply(){
  const d=document.documentElement;d.dataset.theme=cfg.theme;
  d.style.setProperty('--cell',cfg.cell+'px');d.style.setProperty('--note',cfg.note+'px');d.style.setProperty('--ui',cfg.ui+'px');d.style.setProperty('--btn',clamp(+cfg.btnScale||84,75,125)/100);
  sv('lg.cfg',cfg);applyGameBgs();syncInputUI();syncZoomHud();syncMusicUI();renderAbout();renderStats();mDraw();sDraw();cDraw();
  if(curScreen==='mines'||curScreen==='sudoku'||curScreen==='checkers')applyTransform(curScreen);
}
[['cTheme','theme'],['cCell','cell'],['cBtn','btnScale'],['cVib','vib'],['cSnd','snd'],['cVol','vol'],['cHl','hl'],['cDup','dup']].forEach(([id,k])=>{const e=$('#'+id),b=e.type==='checkbox';b?e.checked=cfg[k]:e.value=cfg[k];e.oninput=()=>{cfg[k]=b?e.checked:+e.value||e.value;apply()}});
window.addEventListener('resize',()=>{if(curScreen==='mines'||curScreen==='sudoku'||curScreen==='checkers')centerBoard(curScreen,true)});
setInterval(()=>{
  if(document.hidden)return;
  STATS.totalTimeSec=(STATS.totalTimeSec||0)+1;
  if(curScreen==='mines'&&M&&M.pl&&!M.go&&!M.w){M.elapsed=(M.elapsed||0)+1;STATS.mines.timeSec++;$('#mInfo').textContent=`Міни: ${M.n-M.st.filter(s=>s==2).length} · ${fmtTime(M.elapsed)}`}
  if(curScreen==='sudoku'&&SD&&!SD.w&&!SD.lost){SD.elapsed=(SD.elapsed||0)+1;STATS.sudoku.timeSec++;$('#sInfo').textContent=`Помилки: ${SD.err}/${DEFAULT_S_RULES[SD.lv].max} · ${fmtTime(SD.elapsed)}`}
  if(curScreen==='checkers'&&CK&&!CK.over){CK.elapsed=(CK.elapsed||0)+1;STATS.checkers.timeSec++;$('#cInfo').textContent=`${CK.turn==='w'?'Хід білих':'Хід чорних'} · ${fmtTime(CK.elapsed)}`}
  if(STATS.totalTimeSec%5===0)sv('lg.stats',STATS);
},1000);
apply();
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js');
