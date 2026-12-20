/* Run: node tools/form_first_regression.cjs [index.html]
   A controlled CPU transport and solver smoke test, not a photo-reconstruction guarantee. */
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const file = process.argv[2] || 'index.html';
globalThis.onmessage = null;
globalThis.postMessage = m => { if(m.type === 'error') throw Error(m.error); };
vm.runInThisContext(fs.readFileSync(file,'utf8').match(/<script[^>]*id="engine"[^>]*>([\s\S]*?)<\/script>/)[1],{filename:file});

function field(n,flat=false) {
 const d=new Float32Array(n**3);
 for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  let dx=x-n*.5,dy=y-n*.49,dz=z-n*.5;
  d[(z*n+y)*n+x] = flat? +(dx*dx+dy*dy<(n*.28)**2&&Math.abs(dz)<1) :
    smooth((1-Math.min(Math.hypot(dx,dy,dz)/(n*.28),Math.hypot(dx+n*.14,dy+n*.13,dz-n*.07)/(n*.19)))*n*.8);
 }
 return d;
}

(async()=>{
 const n=48, truth=field(n), sheet=field(n,true);
 assert(Pinterface(48).width>Pinterface(192).width,'coarse surface must be softer');
 assert(Pinterface(48).fringe>Pinterface(192).fringe,'coarse fringe must be broader');
 const a=PvolumeAudit(truth,n),b=PvolumeAudit(sheet,n);
 assert(PvolumeOK(a,a),'unchanged cloud must pass');
 assert(!PvolumeOK(a,b),'flattened image-like sheet must fail');
 assert(!PvolumeOK(a,PvolumeAudit(new Float32Array(n**3),n)),'deleted volume must fail');
 N=n;
 const ov=truth.map(v=>Pvd({qref:1,gain:3.2*n/55,n},v)),sd=[.67,.63,-.39],L=PphysFields(ov,sd,true);
 const m={phys:true,n,d:truth,ts:L.ts,tu:L.tu,td:L.td,sv:L.tu.map(t=>Math.exp(-.15*t)),Cp:[.75,.25,.10,.02,.82,.31,.08,.02,.9,.46,.07,.02],bg:Array.from({length:3},()=>Array(6).fill(0)),psun:sd,gain:3.2*n/55};
 const ref=PphysRows(m,0,0,n,0,n,true,true),px=new Uint8ClampedArray(n*n*4),full=new Uint8ClampedArray(n*n*4);
 for(let i=0;i<px.length;i+=4){for(let c=0;c<3;c++){px[i+c]=enc(ref[i+c]/Math.max(.001,ref[i+3]));full[i+c]=enc(ref[i+c]);}px[i+3]=Math.round(255*ref[i+3]);full[i+3]=255;}
 PFULL.set(n,full);PTRANS=true;
 const t=performance.now(),startN=32,fine=resamplePixels(px,n,n);
 await Pfit(resamplePixels(px,n,startN),startN,12,false,{fine:[{n,pixels:fine,full}],coarseSteps:2,fineSteps:2,lanes:1});
 assert(best?.physModel,'fit produced no model');
 assert(best.refinement.shape.ok,'invalid parametric lobe hierarchy');
 assert(best.refinement.lobes.major>0,'no major lobe detected');
 assert(best.form.every(p=>p.ax===p.ay&&p.ay===p.az),'an active primitive was stretched');
 const stretched=Bcopy(best.form);stretched[0].az*=2;assert(!Lshape(stretched).ok,'stretched primitive was accepted');
 const root=best.form.find(p=>p.major),reshaped=Lmove(best.form,root.family,'z',.1);
 if(reshaped){for(let i=0;i<best.form.length;i++)if(best.form[i].family===root.family){assert(Math.abs(reshaped[i].z-best.form[i].z-.1)<1e-6);assert.equal(reshaped[i].r,best.form[i].r)}}
 assert.deepEqual(Lfield(best.form,N),best.d,'density was not rebuilt from persistent billows');
 const core=best.refinement.lobes,erased={...core,visible:core.visible-1,cores:core.cores.map((q,i)=>i===0?{...q,visible:0}:q)};
 assert(!Lgate(core,erased),'lost visible main lobe accepted');
 assert(!best.physModel.app&&!best.physModel.tone,'nonphysical fitted appearance must not activate');
 assert(best.refinement.volumeAudit.mass>0,'empty final volume');
 assert(best.refinement.detailAudit.faces.front.samples>0,'front audit missing');
 const before=best.refinement.volumeAudit,initialLobes=best.refinement.lobes;
 const score=PfullVerify(PphysRows(best.physModel,0,0,n,0,n,true,true),full,best.physModel.bg,n);
 assert(Number.isFinite(score.rgb)&&Number.isFinite(score.alpha),'nonfinite verification');
 for(const [az,el] of [[0,0],[90,0],[180,0],[270,0],[0,90],[0,-90]]){
  const v=PphysRows(best.physModel,az,el,64,0,64,true,false,false);
  assert(v.every(Number.isFinite),'nonfinite view');
  assert(v.some((x,i)=>i%4===3&&x>.5),'empty view');
 }
 await Pfit(null,N,12,true,{maxEpochs:1,epochSteps:2,lanes:1});
 assert(best?.physModel,'continuous refinement lost model');
 assert(PvolumeOK(before,best.refinement.volumeAudit),'continuous refinement broke volume guard');assert(Lgate(initialLobes,best.refinement.lobes),'continuous refinement lost ownership');
 const elapsed=(performance.now()-t)/1000;
 console.log(JSON.stringify({status:'passed',seconds:elapsed,sourceRGB:score.rgb,silhouetteRMSE:score.alpha,volume:before,detailDeficit:best.refinement.detailAudit.deficit,continuousEpoch:best.refinement.epoch,sixViews:true,lobes:best.refinement.lobes.visible,lobeCount:best.refinement.lobes.major,rigidRebuild:true},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
