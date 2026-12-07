// Reusable three.js globe: renderer, orthographic camera, drag/zoom/click interaction, and
// helpers for drawing GeoJSON lines on the sphere. Used by the weather page (weather.html).
// The main page (app.js) still has its own copy of this logic; moving it onto this module is
// a later cleanup.
//
// Conventions (same as app.js): the globe is a unit sphere in `globe` (a Group whose matrix is the
// view rotation), seen through an OrthographicCamera sized so 1 scene unit = Rcss CSS pixels.
// vec(lat,lon): x = east, y = north, z = toward the viewer at lon 0 / lat 0.
import * as THREE from "three";
import {LineSegments2} from "three/addons/lines/LineSegments2.js";
import {LineSegmentsGeometry} from "three/addons/lines/LineSegmentsGeometry.js";
import {LineMaterial} from "three/addons/lines/LineMaterial.js";

export {THREE};
export const D2R=Math.PI/180;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const smoothstep=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
export const vec=(lat,lon)=>{const a=lat*D2R,b=lon*D2R;return {x:Math.cos(a)*Math.sin(b),y:Math.sin(a),z:Math.cos(a)*Math.cos(b)}};

/** GeoJSON -> flat [x,y,z, x,y,z, ...] segment pairs on a sphere of radius r, long edges bent along the great circle */
export function segs(geo,r=1.0015){
  const out=[];
  function arc(a,b){
    const p=vec(a[1],a[0]),q=vec(b[1],b[0]),d=Math.acos(clamp(p.x*q.x+p.y*q.y+p.z*q.z,-1,1));
    const n=Math.max(1,Math.ceil(d/D2R));let prev=p;
    for(let k=1;k<=n;k++){let cur=q;
      if(n>1){const t=k/n,s=Math.sin(d),A=Math.sin((1-t)*d)/s,B=Math.sin(t*d)/s;cur={x:A*p.x+B*q.x,y:A*p.y+B*q.y,z:A*p.z+B*q.z}}
      out.push(prev.x*r,prev.y*r,prev.z*r,cur.x*r,cur.y*r,cur.z*r);prev=cur}
  }
  const line=c=>{for(let i=1;i<c.length;i++)arc(c[i-1],c[i])};
  const walk=o=>{if(!o)return;switch(o.type){
    case "FeatureCollection":o.features.forEach(f=>walk(f.geometry));break;
    case "Feature":walk(o.geometry);break;
    case "GeometryCollection":o.geometries.forEach(walk);break;
    case "LineString":line(o.coordinates);break;
    case "MultiLineString":case "Polygon":o.coordinates.forEach(line);break;
    case "MultiPolygon":o.coordinates.forEach(p=>p.forEach(line));break}};
  walk(geo);return new Float32Array(out);
}

export function createGlobe(canvas,opts={}){
  const ZMIN=opts.zmin??0.75, ZMAX=opts.zmax??25;
  const PR=Math.min(devicePixelRatio||1,2);
  THREE.ColorManagement.enabled=false; // colours are written as plain sRGB values, like the old canvas code
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.outputColorSpace=THREE.LinearSRGBColorSpace;renderer.setClearColor(0x000000,0);renderer.setPixelRatio(PR);
  const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera(-1,1,1,-1,-10,10);
  const globe=new THREE.Group();globe.matrixAutoUpdate=false;scene.add(globe);
  const view={lon:opts.lon??-30,lat:opts.lat??20,vlon:0,vlat:0,tLon:null,tLat:null,z:1,tz:1};
  const lineMats=[], frameHooks=[], clickHooks=[], moveHooks=[];
  let baseR=300,Rcss=300,W=innerWidth,H=innerHeight;
  const m=new Float64Array(9); // rotation r00..r22, row-major

  function radiusFor(d){return Math.tan(Math.asin(1/d))/Math.tan(15*D2R)*H/2}
  function resize(){
    W=innerWidth;H=innerHeight;renderer.setSize(W,H);
    for(const l of lineMats)l.resolution.set(W,H);
    baseR=Math.min(radiusFor(opts.distance??5.3),W*0.46);updateScale(); // width cap: phones in portrait
  }
  function updateScale(){
    Rcss=baseR*view.z;const hw=W/2/Rcss,hh=H/2/Rcss;
    camera.left=-hw;camera.right=hw;camera.top=hh;camera.bottom=-hh;camera.updateProjectionMatrix();
  }
  function setRot(){
    const a=-view.lon*D2R,b=view.lat*D2R,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
    m[0]=ca;m[1]=0;m[2]=sa; m[3]=sa*sb;m[4]=cb;m[5]=-ca*sb; m[6]=-sa*cb;m[7]=sb;m[8]=ca*cb;
    globe.matrix.set(m[0],m[1],m[2],0, m[3],m[4],m[5],0, m[6],m[7],m[8],0, 0,0,0,1);globe.matrixWorldNeedsUpdate=true;
  }
  /** CSS pixel -> [lon,lat], or null when the point is off the globe */
  function pick(px,py){
    const X=(px-W/2)/Rcss,Y=(H/2-py)/Rcss,q=X*X+Y*Y;if(q>1)return null;const Z=Math.sqrt(1-q);
    const x=m[0]*X+m[3]*Y+m[6]*Z,y=m[1]*X+m[4]*Y+m[7]*Z,z=m[2]*X+m[5]*Y+m[8]*Z;
    return [Math.atan2(x,z)/D2R,Math.asin(clamp(y,-1,1))/D2R];
  }
  /** [lon,lat] -> CSS pixel {x,y} and z (>0 = facing the viewer) */
  function project(lon,lat){const p=vec(lat,lon);
    const x=m[0]*p.x+m[1]*p.y+m[2]*p.z,y=m[3]*p.x+m[4]*p.y+m[5]*p.z,z=m[6]*p.x+m[7]*p.y+m[8]*p.z;
    return {x:W/2+x*Rcss,y:H/2-y*Rcss,z};
  }

  /* ---- lines ---- */
  function lineMaterial(color,width,o={}){
    const mat=new LineMaterial({color,linewidth:width,transparent:true,depthWrite:false,depthTest:o.depthTest!==false,blending:o.additive===false?THREE.NormalBlending:THREE.AdditiveBlending});
    if(o.dash)mat.dashed=true;
    mat.opacity=o.opacity??1;mat.resolution.set(W,H);lineMats.push(mat);return mat;
  }
  function addLines(geo,mat,{radius=1.0015,order=5}={}){
    const g=new LineSegmentsGeometry();g.setPositions(geo instanceof Float32Array?geo:segs(geo,radius));
    const l=new LineSegments2(g,mat);if(mat.dashed)l.computeLineDistances();
    l.renderOrder=order;l.frustumCulled=false;globe.add(l);return l;
  }

  /* ---- interaction: drag to rotate, wheel / double-click / two-finger pinch to zoom, click or tap to pick ---- */
  let drag=null,downAt=null,pinch=null;
  const ptrs=new Map(); // every pointer currently down (touch: one finger drags, two pinch)
  const pinchInfo=()=>{const [p,q]=[...ptrs.values()];return {d:Math.hypot(p.x-q.x,p.y-q.y),x:(p.x+q.x)/2,y:(p.y+q.y)/2}};
  const interacting=()=>!!drag||!!pinch||view.tLon!=null||Math.abs(view.tz-view.z)>0.002||Math.abs(view.vlon)+Math.abs(view.vlat)>0.01;
  canvas.addEventListener("pointerdown",e=>{
    ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});try{canvas.setPointerCapture(e.pointerId)}catch{}
    view.tLon=view.tLat=null;view.vlon=view.vlat=0;
    if(ptrs.size===2){pinch=pinchInfo();drag=null;downAt=null;return}
    if(ptrs.size>2)return;
    drag={x:e.clientX,y:e.clientY};downAt={x:e.clientX,y:e.clientY,t:performance.now(),tol:e.pointerType==="touch"?10:4};canvas.classList.add("drag")});
  canvas.addEventListener("pointermove",e=>{
    if(ptrs.has(e.pointerId))ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch&&ptrs.size===2){const p=pinchInfo();if(pinch.d>10&&p.d>10)zoomBy(p.d/pinch.d,p.x,p.y);pinch=p;return}
    if(drag){const k=1/Rcss/D2R*0.9,dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag={x:e.clientX,y:e.clientY};
      view.lon-=dx*k;view.lat=clamp(view.lat+dy*k,-85,85);view.vlon=-dx*k;view.vlat=dy*k}
    for(const h of moveHooks)h(e,drag?null:pick(e.clientX,e.clientY));
  });
  function pointerEnd(e){
    ptrs.delete(e.pointerId);
    if(pinch){if(ptrs.size<2)pinch=null;
      if(ptrs.size===1){const p=[...ptrs.values()][0];drag={x:p.x,y:p.y}}else{drag=null;canvas.classList.remove("drag")} // keep dragging with the finger that's left
      return}
    drag=null;downAt=null;canvas.classList.remove("drag");
  }
  canvas.addEventListener("pointerup",e=>{
    if(downAt&&!pinch&&Math.hypot(e.clientX-downAt.x,e.clientY-downAt.y)<downAt.tol&&performance.now()-downAt.t<400){
      view.vlon=view.vlat=0;const ll=pick(e.clientX,e.clientY);for(const h of clickHooks)h(ll,e);
    }
    pointerEnd(e);
  });
  canvas.addEventListener("pointercancel",pointerEnd);
  canvas.addEventListener("pointerleave",e=>{for(const h of moveHooks)h(e,null)});
  function zoomBy(f,px,py){
    const nz=clamp(view.tz*f,ZMIN,ZMAX);
    if(px!=null){const ll=pick(px,py);
      if(ll&&nz>view.tz){const t=1-view.tz/nz,dl=((ll[0]-view.lon+540)%360)-180;view.lon+=dl*t;view.lat=clamp(view.lat+(ll[1]-view.lat)*t,-85,85)}}
    view.tz=nz;
  }
  canvas.addEventListener("wheel",e=>{e.preventDefault();zoomBy(Math.exp(-e.deltaY*0.0015),e.clientX,e.clientY)},{passive:false});
  canvas.addEventListener("dblclick",e=>zoomBy(2,e.clientX,e.clientY));
  function flyTo(lat,lon,zoom){view.tLat=clamp(lat,-85,85);view.tLon=lon;if(zoom)view.tz=clamp(zoom,ZMIN,ZMAX)}
  addEventListener("resize",resize);

  /* ---- loop ---- */
  let lastT=performance.now();
  function frame(now){
    requestAnimationFrame(frame);
    const dt=Math.min((now-lastT)/1000,0.05);lastT=now;
    if(!drag){
      if(view.tLon!=null){
        const d=((view.tLon-view.lon+540)%360)-180;view.lon+=d*Math.min(1,dt*3);view.lat+=(view.tLat-view.lat)*Math.min(1,dt*3);
        if(Math.abs(d)<0.05&&Math.abs(view.tLat-view.lat)<0.05)view.tLon=view.tLat=null;
      }else{view.lon+=view.vlon;view.lat=clamp(view.lat+view.vlat,-85,85);view.vlon*=0.9;view.vlat*=0.9}
    }
    const pz=view.z;view.z+=(view.tz-view.z)*Math.min(1,dt*7);if(Math.abs(view.tz-view.z)<0.001)view.z=view.tz;
    if(view.z!==pz)updateScale();
    setRot();
    for(const h of frameHooks)h(dt,now/1000);
    renderer.render(scene,camera);
  }
  resize();setRot();requestAnimationFrame(frame);

  return {THREE,renderer,scene,camera,globe,view,PR,
    get Rcss(){return Rcss},get width(){return W},get height(){return H},
    pick,project,flyTo,zoomBy,interacting,lineMaterial,addLines,
    onFrame:h=>frameHooks.push(h),onClick:h=>clickHooks.push(h),onMove:h=>moveHooks.push(h)};
}
