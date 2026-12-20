/* CPU-only controlled recursive subdivision regression.
   Run: node tools/adaptive_subdivision_regression.cjs index.html
   Optional workers are implemented with Node worker_threads, not a browser. */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path'), {Worker:Thread}=require('node:worker_threads');
const file=path.resolve(process.argv[2]||'index.html'),source=fs.readFileSync(file,'utf8').match(/<script[^>]*id="engine"[^>]*>([\s\S]*?)<\/script>/)[1];
globalThis.self={location:{href:file}};
globalThis.Worker=class {
 constructor(url){this.w=new Thread(`const {parentPort,workerData}=require('node:worker_threads');const vm=require('node:vm');globalThis.onmessage=null;globalThis.postMessage=(m,t)=>parentPort.postMessage(m,t);vm.runInThisContext(workerData);parentPort.on('message',data=>onmessage({data}));`,{eval:true,workerData:source});this.w.on('message',data=>this.onmessage?.({data}));this.w.on('error',e=>this.onerror?.(e))}
 postMessage(m,t){this.w.postMessage(m,t)}terminate(){this.w.terminate()}
};
globalThis.onmessage=null;globalThis.postMessage=m=>{if(m.type==='error')throw Error(m.error)};
vm.runInThisContext(source,{filename:file});
function child(form,parent,dir,r){
 let p=form[parent],h=Math.hypot(...dir),t=1-.58*r/p.r,x=p.x+t*p.r*dir[0]/h,y=p.y+t*p.r*dir[1]/h,z=p.z+t*p.r*dir[2]/h;
 form.push({...Bpoint(x,y,z,r,1,1,1,'daughter',parent),family:p.family,major:false,level:p.level+1,cx:x,cy:y,cr:r,rho:p.rho});
 return form.length-1
}
(async()=>{
 let n=112;N=n;let root=Lroot(n*.49,n*.49,n*.5,n*.237,1,true,'Synthetic primary'),root2=Lroot(n*.66,n*.60,n*.49,n*.145,2,true,'Synthetic secondary'),base=[root,root2],truth=Bcopy(base);
 let dirs=[[1,.4,.5],[-1,-.4,.5],[.05,-1,.2],[.15,1,-.3],[.4,-.15,-1],[-.4,.4,-1],[.2,.1,1],[-.7,.6,.7]];
 for(let i=0;i<dirs.length;i++){
  let idx=child(truth,0,dirs[i],root.r*(.34+(i%3)*.045));
  for(let j=0;j<3;j++){let q=dirs[i].map((v,k)=>v+(k===j?.58:-.23)),sub=child(truth,idx,q,truth[idx].r*.42);child(truth,sub,q,truth[sub].r*.45)}
 }
 base=truth.filter(p=>p.level<=1).map(p=>({...p}));assert(Lshape(base).ok,'coarse synthetic hierarchy invalid');assert(Lshape(truth).ok,'synthetic nested form invalid');assert(truth.some(p=>p.level===3),'synthetic third level missing');
 let a=Ratlas(truth,n);assert(a.owner.every(o=>o.some(i=>i>=0)),'missing axial exposure');
 const index=2,ids=Rsubtree(truth,index),pruned=Rchange(truth,index,'prune');assert(pruned);assert.equal(pruned.length,truth.length-ids.size);assert(Lshape(pruned).ok);
 let turned=Rchange(truth,index,'swing',.09);assert(turned);for(let i=0;i<truth.length;i++)assert.equal(turned[i].r,truth[i].r);assert(Lshape(turned).ok,'rotation damaged attachment');
 let stretched=Bcopy(truth);stretched[index].ax*=2;assert(!Lshape(stretched).ok,'stretch accepted');
 // Generate a known physical target, then reconstruct detail from the smooth
 // primary forms. The target is never used as a direct density texture.
 let d=Lfield(truth,n),ov=d.map(v=>Pvd({qref:1,gain:3.2*n/55,n},v)),sd=[.65,.55,-.45],L=PphysFields(ov,sd,true),
     model={phys:true,n,d,ts:L.ts,tu:L.tu,td:L.td,sv:L.tu.map(t=>Math.exp(-.15*t)),Cp:[.75,.25,.10,.02,.82,.31,.08,.02,.9,.46,.07,.02],bg:Array.from({length:3},()=>Array(6).fill(0)),psun:sd,gain:3.2*n/55},
     ref=PphysRows(model,0,0,n,0,n,true,true),pixels=new Uint8ClampedArray(n*n*4),full=new Uint8ClampedArray(n*n*4);
 for(let i=0;i<pixels.length;i+=4){for(let c=0;c<3;c++){pixels[i+c]=enc(ref[i+c]/Math.max(.001,ref[i+3]));full[i+c]=enc(ref[i+c])}pixels[i+3]=Math.round(255*ref[i+3]);full[i+3]=255}
 PTRANS=true;PFULL.set(n,full);Pcount=2;await Pinit(pixels,n);PsetTF();
 let c=Lcandidate({form:base,sd,profile:0,ambient:0,optical:1,local:0});assert(c);
 let proposed=Rpopulate(c,2,3,'balanced',80);assert(proposed&&proposed.length>base.length,'no exposed subdivision proposed');
 let exposed=Ratlas(proposed,n),seen=new Set();for(let v of exposed.owner)for(let i of v)if(i>=base.length)seen.add(i);
 assert.equal(seen.size,proposed.length-base.length,'buried proposals survived filtering');
 let before=Rsummary(c),v0=PvolumeAudit(c.d,N,c.qref),start=performance.now();
 let winner=await Rrefine(c,[1,2,3],()=>new Promise(r=>setTimeout(r,0)),()=>true,{rounds:2,edits:true});
 assert(winner.subdivisionPass.attempted>0,'no subdivision candidate evaluated');assert(PlobeWorkerBatches>0,'parallel subdivision trials not dispatched');
 assert(Lshape(winner.form).ok);assert(Lgate(c.lobes,winner.lobes));assert(PvolumeOK(v0,PvolumeAudit(winner.d,N,winner.qref)));
 assert.deepEqual(Lfield(winner.form,N),winner.d,'geometry field was warped');
 let after=Rsummary(winner);assert(after.coverage<=before.coverage+.008,'coverage regression');
 for(let f of RfaceNames)assert(after.faces[f].bands.length===5&&after.faces[f].depth.length===7,'incomplete directional audit');
 assert(winner.subdivisionPass.accepted>0,'no accepted recursive improvement');
 let m=PphysicalModel(winner);for(let [az,el] of [[0,0],[90,0],[180,0],[270,0],[0,90],[0,-90]]){let r=PphysRows(m,az,el,64,0,64,true,false,false);assert(r.every(Number.isFinite));assert(r.some((x,i)=>i%4===3&&x>.5))}
 console.log(JSON.stringify({status:'passed',seconds:(performance.now()-start)/1000,workerBatches:PlobeWorkerBatches,accepted:winner.subdivisionPass.accepted,attempted:winner.subdivisionPass.attempted,before:before.coverage,after:after.coverage,levels:after.levels,faces:Object.fromEntries(RfaceNames.map(k=>[k,after.faces[k].depth])),beforePhoto:winner.subdivisionPass.beforePhoto,afterPhoto:winner.subdivisionPass.afterPhoto},null,2));
 Pclose();PdropRender()
})().catch(e=>{console.error(e.stack);Pclose();PdropRender();process.exitCode=1});
