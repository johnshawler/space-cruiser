/* ---------- the tow: its own cutscene ----------
   Out of fuel (or with a breached hull) a Grondar tow-barge comes for you. Three shots, about twelve seconds:
   1. dead in space: the ship drifts dark, the barge noses in from the distance and swings its stern round;
   2. the tow line shoots across and locks on with a clunk, the barge lights its engines and takes up the slack;
   3. a cut to the planet: the barge hauls you in, lets go of the line and peels away, and the landing takes over.
   The barge is built here from plain shapes: a squat yellow tug with a cab, a tow boom and two big engine bells. */
const TOW_T = { arrive:4.2, latch:5.4, pull:7.4, cut:8.0, release:11.0, end:12.4 };

function buildBarge(L){
  const g=new THREE.Group(), std=(c,r,m,ex)=>new THREE.MeshStandardMaterial(Object.assign({color:C(c),roughness:r,metalness:m},ex||{}));
  const hull=std('#b98a2a',0.7,0.25), dark=std('#2b2d31',0.7,0.5), steel=std('#8a9099',0.4,0.8), glass=new THREE.MeshBasicMaterial({color:HDR('#ffd9a0',1.6)});
  // hazard stripes on the stern, where the line comes out
  const cv=makeCanvas(256,128), x=cv.getContext('2d'); x.fillStyle='#e3b230'; x.fillRect(0,0,256,128); x.fillStyle='#1d1d1f';
  for(let i=-4;i<12;i++){ x.beginPath(); x.moveTo(i*32,0); x.lineTo(i*32+16,0); x.lineTo(i*32-48,128); x.lineTo(i*32-64,128); x.closePath(); x.fill(); }
  const stripes=new THREE.MeshStandardMaterial({map:canvasTex(cv),roughness:0.6,metalness:0.3});
  const box=(w,h,d,mat,px,py,pz)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat); m.position.set(px,py,pz); g.add(m); return m; };
  // the barge faces -z (its nose); the stern and the boom are at +z
  box(1.5*L,0.62*L,2.3*L,hull,0,0,0);
  box(1.56*L,0.12*L,2.34*L,dark,0,-0.2*L,0);                  // a dark rubbing strake round the hull
  box(1.5*L,0.62*L,0.02*L,stripes,0,0,1.16*L);                 // striped stern plate
  box(0.8*L,0.36*L,0.62*L,hull,0,0.48*L,-0.7*L);               // the cab
  box(0.82*L,0.1*L,0.2*L,glass,0,0.52*L,-1.02*L);              // its lit windscreen
  for(const sx of [-1,1]){ box(0.06*L,0.06*L,0.06*L,glass,sx*0.36*L,0.52*L,-0.52*L); }
  // the tow boom: an A-frame over the stern with a winch drum at its tip
  for(const sx of [-1,1]){ const a=new THREE.Mesh(new THREE.CylinderGeometry(0.05*L,0.05*L,1.0*L,8),steel); a.position.set(sx*0.32*L,0.62*L,0.95*L); a.rotation.set(0.75,0,sx*0.25); g.add(a); }
  const drum=new THREE.Mesh(new THREE.CylinderGeometry(0.12*L,0.12*L,0.5*L,14),dark); drum.rotation.z=Math.PI/2; drum.position.set(0,0.98*L,1.3*L); g.add(drum);
  // two engine bells at the back, low, either side of the stern plate
  const flames=[]; for(const sx of [-1,1]){ const b=new THREE.Mesh(new THREE.CylinderGeometry(0.2*L,0.32*L,0.5*L,16,1,true),steel); b.rotation.x=Math.PI/2; b.position.set(sx*0.48*L,-0.12*L,1.38*L); g.add(b);
    const f=new THREE.Mesh(new THREE.ConeGeometry(0.26*L,1.6*L,14,1,true),new THREE.MeshBasicMaterial({color:HDR('#ff9a3a',2.2),transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
    f.rotation.x=-Math.PI/2; f.position.set(sx*0.48*L,-0.12*L,2.3*L); g.add(f); flames.push(f); }
  // amber beacons on the cab roof and the boom, blinking out of step
  const beacons=[]; for(const [px,py,pz] of [[0,0.7*L,-0.7*L],[0.0,1.12*L,1.3*L]]){ const s=new THREE.Mesh(new THREE.SphereGeometry(0.07*L,10,8),new THREE.MeshBasicMaterial({color:HDR('#ffb020',3)})); s.position.set(px,py,pz); g.add(s); beacons.push(s); }
  const lamp=new THREE.PointLight(C('#ffd9a0'),0,8*L,1.6); lamp.position.set(0,1.2*L,1.6*L); g.add(lamp);
  g.userData={flames,beacons,lamp,hook:new V3(0,0.98*L,1.42*L)};
  return g;
}

Object.assign(Cine, {
  startTow(P){
    Walk.exit(true); Comms.close(true); if(SysMap.open) SysMap.close(); $('tooltip').hidden=true; $('deep-badge').hidden=true; $('zone-badge').hidden=true; Deep.storm=null;
    G.mode='landing'; this.mode='W'; this.t=0; this.P=P; this.landed=false; G.sys.autopilot=false; const s=G.ship; s.warp=false; s.warpF=0; s.throttle=0; s.speed=0;
    if(this.modelId!==G.shipId||!this.model) this.setModel(G.shipId);
    const m=this.model; World.space.add(m); m.visible=true; m.position.set(0,0,0); m.quaternion.copy(s.quat); this.plasma.visible=false; this.setThrust(0,0);
    const bb=new THREE.Box3().setFromObject(m), L=this.towL=Math.max(4,bb.getSize(new V3()).length()*0.5);
    if(this.barge) World.space.remove(this.barge); this.barge=buildBarge(L*1.05); World.space.add(this.barge);
    // the line: a thin bright rod stretched from the barge's winch to the ship's nose
    if(!this.towLine){ this.towLine=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,8,1,true),new THREE.MeshBasicMaterial({color:HDR('#7fe6ff',2.4),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false})); this.towLine.frustumCulled=false; }
    World.space.add(this.towLine); this.towLine.visible=false;
    // which way is in: towards the planet from where we ran dry, and a frame round that heading
    const hd=this.towH=P.pos.clone().sub(s.pos).normalize(); let up=new V3(0,1,0); if(Math.abs(hd.y)>0.9) up.set(1,0,0);
    this.towS=new V3().crossVectors(hd,up).normalize(); this.towU=new V3().crossVectors(this.towS,hd).normalize(); this.towQ=lookQuat(hd,this.towU);
    this.towQ0=s.quat.clone(); this.towStart=s.pos.clone(); this.towCut=false; this.towClunk=false;
    for(const n of Npc.list) n.mk.visible=false; for(const Q of PLANETS) Q.mk.sprite.visible=false;
    this.fade=1; this.fadeCol.setRGB(0,0,0); this.ui(true,'Under tow','A Grondar tow-barge is on its way. It is not in a hurry.'); World.scenes.list=[{scene:World.space,camera:this.cam}];
    Sfx.roar(4,0.25);
  },
  /* one frame of the tow; returns the field of view */
  towUpdate(dt, time){
    const t=this.t, P=this.P, s=G.ship, cam=this.cam, m=this.model, b=this.barge, B=b.userData, L=this.towL, hd=this.towH, sd=this.towS, up=this.towU, T=TOW_T;
    for(const [i,k] of B.beacons.entries()) k.visible=((time*1.3+i*0.5)%1)<0.35;
    let fov=44;
    if(t<T.cut){
      // shots 1 and 2: out where we ran dry. The ship drifts dark, slowly turning to face the way home once the line is on
      s.pos.copy(this.towStart).addScaledVector(hd,t<T.pull?0:Math.pow(t-T.pull,2)*14*L);
      const lock=smooth(T.latch,T.latch+1.2,t); m.quaternion.copy(this.towQ0).slerp(this.towQ,lock); if(lock<1) m.rotateZ(Math.sin(time*0.4)*0.05*(1-lock)); Models.animate(m,0,time);
      // the barge comes in from far ahead and off to one side, swinging round to present its stern
      const a=smooth(0,T.arrive,t), from=hd.clone().multiplyScalar(30*L).addScaledVector(sd,14*L).addScaledVector(up,5*L), to=hd.clone().multiplyScalar(4.2*L).addScaledVector(up,0.4*L);
      b.position.copy(from).lerp(to,a);   // the ship sits at the origin and the world moves past it, so the pair travel together
      // nose first towards the ship, then a half turn so the stern and the boom face it
      const th=Math.PI*smooth(T.arrive*0.45,T.arrive,t), face=hd.clone().multiplyScalar(-Math.cos(th)).addScaledVector(sd,Math.sin(th)).normalize(); b.quaternion.copy(lookQuat(face,up));
      const eng=smooth(T.latch+0.4,T.pull,t); for(const f of B.flames){ f.material.opacity=eng*(0.75+0.25*Math.sin(time*40)); f.scale.set(1,0.6+eng*0.6,1); } B.lamp.intensity=1.5+eng*2;
      // the line shoots out from the winch and locks onto the nose
      if(t>T.arrive){ const hook=B.hook.clone().applyQuaternion(b.quaternion).add(b.position), nose=new V3(0,0,-L*0.55).applyQuaternion(m.quaternion);
        const k=smooth(T.arrive,T.latch,t), end=hook.clone().lerp(nose,k); this.stretch(hook,end,L*0.035); this.towLine.visible=true;
        if(k>=1&&!this.towClunk){ this.towClunk=true; Sfx.clunk(); Sfx.thump(0.6); this.shake=0.6; } }
      else this.towLine.visible=false;
      this.shake=Math.max(0,this.shake-dt*1.5);
      // the camera: wide and to the side of the ship, taking in the barge's approach, then easing round behind as it pulls
      const c0=sd.clone().multiplyScalar(-6.5*L).addScaledVector(up,2.2*L).addScaledVector(hd,-3*L), c1=hd.clone().multiplyScalar(-7*L).addScaledVector(sd,-4*L).addScaledVector(up,2.2*L);
      const cu=smooth(T.latch,T.cut,t); cam.up.copy(up); cam.position.copy(c0).lerp(c1,cu); cam.lookAt(b.position.clone().multiplyScalar(0.45).addScaledVector(up,-0.9*L));   // aimed a little low, so the pair sit above the caption fov=lerp(46,40,cu);
      if(t>=T.pull){ this.ui(true,'Under tow','Hauled in by the Grondar. Slowly.'); }
      this.fadeCol.setRGB(0,0,0); this.fade=Math.max(1-t/0.8,smooth(T.cut-0.6,T.cut,t));
    } else {
      // shot 3: the planet. A cut, so the haul home takes no time at all
      if(!this.towCut){ this.towCut=true; this.towNear=P.pos.clone().addScaledVector(hd,-P.r*5.2); Sfx.roar(4.5,0.3); }
      const u=t-T.cut; s.pos.copy(this.towNear).addScaledVector(hd,u*0.18*P.r); m.quaternion.copy(this.towQ); Models.animate(m,0,time);
      const rel=smooth(T.release,T.release+0.8,t), peel=Math.max(0,t-T.release);
      b.position.copy(hd).multiplyScalar(4.2*L+peel*peel*3*L).addScaledVector(sd,peel*peel*2.2*L).addScaledVector(up,0.4*L+peel*1.2*L);
      b.quaternion.copy(lookQuat(hd.clone().addScaledVector(sd,peel*0.35).normalize(),up));
      for(const f of B.flames){ f.material.opacity=0.9+0.1*Math.sin(time*40); f.scale.set(1,1.2+peel*0.3,1); }
      if(rel<1){ const hook=B.hook.clone().applyQuaternion(b.quaternion).add(b.position), nose=new V3(0,0,-L*0.55).applyQuaternion(m.quaternion); this.stretch(hook,nose.lerp(hook,rel),L*0.035*(1-rel)+0.001); this.towLine.visible=true; }
      else this.towLine.visible=false;
      if(t>=T.release&&!this.towLet){ this.towLet=true; Sfx.hiss(0.8,0.15); this.ui(true,'Line released','The barge peels off. The bill will follow.'); }
      // the camera rides low behind and beside the pair, with the planet filling the view ahead of them
      cam.up.copy(up); cam.position.copy(hd).multiplyScalar(-6.5*L).addScaledVector(sd,-3.6*L).addScaledVector(up,1.4*L); cam.lookAt(hd.clone().multiplyScalar(6*L)); fov=48;
      this.fadeCol.setRGB(0,0,0); this.fade=Math.max(1-u/0.7,smooth(T.end-0.7,T.end,t));
      if(t>=T.end) this.endTow();
    }
    World.updateDust(hd.clone().multiplyScalar(t<T.pull?20:900),dt,0);
    return fov;
  },
  /* stretch the tow line between two points */
  stretch(a, b, r){ const l=this.towLine, d=b.clone().sub(a), n=d.length(); l.position.copy(a).addScaledVector(d,0.5); l.scale.set(r,Math.max(n,0.001),r); l.quaternion.setFromUnitVectors(new V3(0,1,0),d.normalize()); },
  /* the barge lets go: tidy up and hand over to the usual landing, which starts from where the tow left the ship */
  endTow(land){ if(this.barge){ World.space.remove(this.barge); this.barge=null; } if(this.towLine) this.towLine.visible=false; this.towLet=false; this.shake=0;
    const P=this.P, s=G.ship; s.departed=-1; if(s.pos.distanceTo(P.pos)<P.r*2.3) s.pos.copy(P.pos).addScaledVector(this.towH,-P.r*2.6);
    if(land!==false) this.startLanding(P); },
});
