/* ---------- gravity wells ----------
   Warping into a planet's or the sun's gravity well throws the ship out of warp, and that costs something: one
   penalty drawn from WELL_PENALTIES. A few seconds before a well the nav screen and a toast warn you. Drop out
   yourself in that window and it's a clean drop: the drive spools down gently and coasts you in to the edge of
   the well, for nothing. */
const WELL_WARN=4;     // seconds of warp travel before a well that the warning shows, and a manual drop counts as clean
const WELL_COOL=30;    // seconds the warp drive stays locked after the coils overheat

/* each: id, weight, ok(P) whether it can apply now (P: the planet, or null for the sun), run(P) does it and says so */
const WELL_PENALTIES=[
  {id:'hull', w:1.2, ok:()=>G.hull>12, run:()=>Hull.hit(6,'Thrown out of warp hard. The hull takes the jolt')},
  {id:'fuel', w:1, ok:()=>G.fuel>8, run:()=>{ const n=Math.min(Math.round(SHIPS[G.shipId].fuel*0.06),G.fuel-4); G.fuel-=n;
    UI.toast(`Thrown out of warp hard. Fuel sloshes out of the vents · Fuel −${n}`,'warn'); }},
  {id:'fault', w:0.6, ok:()=>Faults.list().length<Faults.MAX, run:()=>{ UI.toast('Thrown out of warp hard. Something aboard shakes loose','warn'); setTimeout(()=>Faults.random('thrown out of warp'),900); }},
  {id:'cool', w:1, ok:P=>!P||Nav.target()!==P, run:()=>{ Well.cool=WELL_COOL; UI.toast(`Thrown out of warp hard. The warp coils overheat: the drive is locked for ${WELL_COOL} seconds`,'warn'); }},
  {id:'clock', w:1, ok:()=>G.cargo.some(c=>Cargo.decays(c)&&c.est!=null), run:()=>{ for(const c of G.cargo) if(Cargo.decays(c)&&c.est!=null){ c.el+=30; c.pay=Cargo.value(c); } Cockpit.drawManifest();
    UI.toast('Thrown out of warp hard. The nav computer reboots: 30 seconds lost on every delivery clock','warn'); }},
  {id:'cargo', w:1, ok:()=>G.cargo.some(c=>c.fragile||c.lic==='livestock'), run:()=>{ for(const c of G.cargo) if(c.fragile||c.lic==='livestock') c.dmg=Math.min(0.7,(c.dmg||0)+0.12); Cockpit.drawManifest();
    UI.toast('Thrown out of warp hard. The crates slam into the hold walls: fragile cargo and livestock are shaken up','warn'); }},
  {id:'fine', w:1, ok:P=>!!P, run:P=>{ const n=Math.max(10,Math.round(30*Econ.scale()/5)*5); Fx.cr(-n,`Thrown out of warp hard. ${P.port} traffic control fines you for an unannounced well entry`); }},
  {id:'pax', w:0.8, ok:()=>Cargo.pax().length>0, run:()=>Rep.add(-1,'Thrown out of warp hard. Your passengers spill their drinks and will tell everyone')},
];

const Well = {
  ahead:null,   // {P, rem, t}: the next well on your heading while in warp (P null for the sun), or null
  glide:null,   // the planet a clean drop is coasting you in to
  cool:0, told:null, last:null,
  /* the nearest well on the ship's heading, and how many seconds of warp travel away its edge is */
  scan(){ const s=G.ship; this.ahead=null; if(!s.warp||G.mode!=='flight') return null;
    const fwd=new V3(0,0,-1).applyQuaternion(s.quat), sp=Math.max(s.speed,1); let best=null;
    for(const P of PLANETS){ const to=P.pos.clone().sub(s.pos), d=to.length(); if(to.normalize().dot(fwd)<=0.2) continue; const rem=Math.max(0,d-P.dropR); if(!best||rem<best.rem) best={P,rem}; }
    const sunD=s.pos.length(); if(s.pos.clone().normalize().dot(fwd)<0){ const rem=Math.max(0,sunD-SUN_R*4); if(!best||rem<best.rem) best={P:null,rem}; }
    if(best){ best.t=best.rem/sp; if(best.t<=WELL_WARN) this.ahead=best; }
    return this.ahead; },
  name(P){ return P?P.name:'the sun'; },
  key(){ return TouchUI.on?'WARP':Controls.k('warp'); },
  update(dt){ if(this.cool>0) this.cool=Math.max(0,this.cool-dt);
    const a=this.scan(), id=a?(a.P?a.P.idx:'sun'):null;
    if(a&&this.told!==id){ this.told=id; UI.toast(`Gravity well ahead: ${this.name(a.P)}. ${TouchUI.on?'Tap':'Press'} ${this.key()} to drop out cleanly`,'warn'); if(Sfx.ok()){ Sfx.beep(740); setTimeout(()=>Sfx.beep(740),180); } }
    if(!G.ship.warp) this.told=null; },
  /* the player switched the drive off: inside the warning window it's a clean drop */
  manual(){ const a=this.ahead; if(!a) return false; this.ahead=null; this.told=null;
    if(a.P){ this.glide=a.P; UI.toast(`Clean drop. Coasting in to ${a.P.name}`,'good'); } else UI.toast('Clean drop, clear of the sun','good');
    return true; },
  /* the coast after a clean drop: fast at first, easing to cruise as the well's edge comes up. Burns fuel as warp would, for the distance */
  coast(dt){ const P=this.glide, s=G.ship; if(!P) return; const def=SHIPS[G.shipId], to=P.pos.clone().sub(s.pos), rem=to.length()-P.dropR*0.92, fwd=new V3(0,0,-1).applyQuaternion(s.quat);
    if(s.warp||rem<=0||to.normalize().dot(fwd)<=0.2||G.mode!=='flight'){ this.glide=null; if(rem<=0&&s.throttle<7) s.throttle=7; return; }
    const v=Math.min(def.warp,rem*1.6+s.cruise); if(v>s.speed){ s.speed=v; if(G.fuel>0) G.fuel=Math.max(0,G.fuel-dt*1.5*(v/def.warp)*Faults.fuelMul()); } },
  /* thrown out by a well: pick one penalty that applies, not the same as last time if there's a choice */
  penalty(P){ this.ahead=null; this.told=null; this.glide=null;
    let L=WELL_PENALTIES.filter(p=>p.ok(P)); if(L.length>1) L=L.filter(p=>p.id!==this.last); if(!L.length) return;
    let r=Math.random()*L.reduce((a,p)=>a+p.w,0), p=L[0]; for(const q of L){ r-=q.w; if(r<=0){ p=q; break; } }
    this.last=p.id; setTimeout(()=>{ if(G.mode==='flight') p.run(P); },700); },
  reset(){ this.ahead=null; this.glide=null; this.cool=0; this.told=null; },
};
