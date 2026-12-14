// ES module (see the importmap in index.html): three.js only ships as modules.
// The classic scripts loaded before this one (d3, topojson, TOPO, EARTH, COUNTRY_INFO, PLACES)
// are still plain globals.
import * as THREE from "three";
import {LineSegments2} from "three/addons/lines/LineSegments2.js";
import {LineSegmentsGeometry} from "three/addons/lines/LineSegmentsGeometry.js";
import {LineMaterial} from "three/addons/lines/LineMaterial.js";
import {findLatestRun,getField,sample,ARCHIVE_START} from "./weather/gfs.js"; // real wind (same code as the Weather page)
/* =====================================================================
   CONSTANTS (the placeholder data that used to live here was removed in log.md entry 27)
   ===================================================================== */
const MONTHS=["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
const MONTHS_LONG=["January","February","March","April","May","June","July","August","September","October","November","December"];
const DOW=["SUN","MON","TUE","WED","THU","FRI","SAT"];
/* =====================================================================
   STATE
   ===================================================================== */
// opens on today's (UTC) date, so the real NOAA wind (2021 onward) and the latest events show straight away
const S=(()=>{const n=new Date();return {y:n.getUTCFullYear(),m:n.getUTCMonth()+1,d:n.getUTCDate()}})();
const $=id=>document.getElementById(id);
// new Date(y,...) silently adds 1900 to any y in [0,99], so build via setFullYear instead —
// matters here since the timeline now reaches historical (even BCE, as negative y) dates.
function makeDate(y,m,d){const dt=new Date(0,m-1,d);dt.setFullYear(y);return dt}
const dim=(y,m)=>{const dt=new Date(0,0,1);dt.setFullYear(y,m,0);return dt.getDate()};
const yearStr=y=>y<0?`${-y} BCE`:y<1000?`${y} CE`:`${y}`;

/* =====================================================================
   GLOBE v4 — three.js (WebGL), orthographic camera, deep zoom.
   The globe is a unit sphere in a Group whose matrix is the view rotation
   below, seen through an OrthographicCamera, so it looks exactly like the
   old d3 orthographic view but every layer is drawn on the GPU.
   Ideas still borrowed from cambecc/earth (MIT): Natural Earth TopoJSON at
   110m/50m/10m switched by zoom, animated wind particles with fading
   trails (still a 2D canvas overlay for now), click-to-probe readouts.
   ===================================================================== */
const canvas=$("globe");
const windCv=$("wind"), wctx=windCv.getContext("2d");
const QUALITY=Math.min(devicePixelRatio||1,1.25);
const D2R=Math.PI/180;
const smoothstep=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ZMIN=0.75, ZMAX=40;
const view={lon:18,lat:12,vlon:0,vlat:0,tLon:null,tLat:null,z:1,tz:1};
const LAYERS={wind:true,grid:true,borders:true,events:true,voyages:true};

function decode(b64){const s=atob(b64),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a}
const landBits=decode(EARTH.land), LW=EARTH.landW, LH=EARTH.landH;
const isLand=(x,y)=>{x=((x%LW)+LW)%LW;y=clamp(y,0,LH-1);const i=y*LW+x;return (landBits[i>>3]>>(7-(i&7)))&1};
const landAt=(lat,lon)=>isLand(Math.floor((lon+180)/360*LW),Math.floor((90-lat)/180*LH));
const lightMap=decode(EARTH.light);
const lightAt=(lat,lon)=>lightMap[clamp(Math.floor((90-lat)/180*360),0,359)*720+clamp(Math.floor((lon+180)/360*720),0,719)]/255;
const vec=(lat,lon)=>{const a=lat*D2R,b=lon*D2R;return {x:Math.cos(a)*Math.sin(b),y:Math.sin(a),z:Math.cos(a)*Math.cos(b)}};

/* ---------- map geometry (TopoJSON -> GeoJSON), multi-resolution ---------- */
const GEO={};
function loadGeo(r){if(GEO[r]||!TOPO[r])return;const t=TOPO[r];
  const land=topojson.feature(t,t.objects.land);
  // a few tiny 10m islands have reversed winding (they'd fill the whole sphere): flip them
  for(const f of land.features){const g=f.geometry;if(g.type!=="MultiPolygon")continue;
    g.coordinates=g.coordinates.map(poly=>d3.geoArea({type:"Polygon",coordinates:poly})>2*Math.PI?poly.map(ring=>ring.slice().reverse()):poly)}
  GEO[r]={land,borders:topojson.mesh(t,t.objects.countries,(a,b)=>a!==b),countries:topojson.feature(t,t.objects.countries)};}
loadGeo("110m");loadGeo("50m");
let activeRes="110m";

/* ---------- state/province borders (separate, self-contained topology) ---------- */
const GEO_STATES={};
function loadStatesGeo(key){if(GEO_STATES[key]||!TOPO[key])return;const t=TOPO[key];
  GEO_STATES[key]={features:topojson.feature(t,t.objects.states).features,mesh:topojson.mesh(t,t.objects.states,(a,b)=>a!==b)};}
loadStatesGeo("110m_states");loadStatesGeo("50m_states");
const statesKeyFor=res=>res==="110m"?"110m_states":"50m_states";
function featureAt(features,lon,lat){
  if(!features)return null;
  for(let i=0;i<features.length;i++) if(d3.geoContains(features[i],[lon,lat])) return features[i];
  return null;
}
let hiResLoading=false;
function requestHiRes(){ // 10m data is large: only fetched when the user zooms in deep
  if(GEO["10m"]||hiResLoading)return;hiResLoading=true;
  const s=document.createElement("script");s.src="src/data/topo10m.js";s.onload=()=>{loadGeo("10m");needsRedraw=true};document.head.appendChild(s);
}
const graticules={};
function graticule(step){return graticules[step]||(graticules[step]=d3.geoGraticule().step([step,step]).precision(1)())}

/* ---------- land dots (fibonacci sphere) for the low-zoom hologram look ---------- */
let PX,PY,PZ,PC,PL,PLS,PS,NP;
{
  const N=230000, ga=Math.PI*(1+Math.sqrt(5)), tmp=[];
  for(let i=0;i<N;i++){
    const phi=Math.acos(1-2*(i+.5)/N), th=ga*(i+.5);
    const lat=90-phi/D2R, lon=((th/D2R)%360+540)%360-180;
    const x=Math.floor((lon+180)/360*LW), y=Math.floor((90-lat)/180*LH);
    if(!isLand(x,y)) continue;
    let coast=0; for(const [dx,dy] of [[3,0],[-3,0],[0,3],[0,-3],[2,2],[-2,-2],[2,-2],[-2,2]]) if(!isLand(x+dx,y+dy)) coast=1;
    const p=vec(lat,lon); tmp.push(p.x,p.y,p.z,coast,lightAt(lat,lon),Math.random());
  }
  NP=tmp.length/6;[PX,PY,PZ,PC,PL,PS]=[0,0,0,0,0,0].map(()=>new Float32Array(NP));
  for(let i=0;i<NP;i++){PX[i]=tmp[i*6];PY[i]=tmp[i*6+1];PZ[i]=tmp[i*6+2];PC[i]=tmp[i*6+3];PL[i]=tmp[i*6+4];PS[i]=tmp[i*6+5]}
  PLS=new Float32Array(NP);for(let i=0;i<NP;i++)PLS[i]=PL[i]*smoothstep(0.03,0.25,PL[i]);
}

/* ---------- renderer, camera & layout ---------- */
// W/H/cx/cy/R are in "QUALITY" device px: they size the 2D wind canvas and drive invert()/projectLL().
// Rcss is the globe radius in CSS px, which is also how many CSS px one scene unit spans.
let W=0,H=0,cx=0,cy=0,R=0,Rcss=300,baseR=300;
const PR=Math.min(devicePixelRatio||1,2);
// colours below are written exactly as the old canvas code used them (sRGB values), no colour management
THREE.ColorManagement.enabled=false;
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
renderer.outputColorSpace=THREE.LinearSRGBColorSpace;renderer.setClearColor(0x000000,0);
const scene=new THREE.Scene();
const camera=new THREE.OrthographicCamera(-1,1,1,-1,-10,10);
// every globe layer lives in this group; its matrix is the view rotation (r00..r22 below)
const globe=new THREE.Group();globe.matrixAutoUpdate=false;scene.add(globe);
const lineMats=[];
function radiusFor(d){return Math.tan(Math.asin(1/d))/Math.tan(15*D2R)*innerHeight/2}
function layout(){
  W=Math.round(innerWidth*QUALITY);H=Math.round(innerHeight*QUALITY);
  windCv.width=W;windCv.height=H;windCv.style.width=innerWidth+"px";windCv.style.height=innerHeight+"px";
  renderer.setPixelRatio(PR);renderer.setSize(innerWidth,innerHeight);
  for(const m of lineMats)m.resolution.set(innerWidth,innerHeight);
  baseR=Math.min(radiusFor(5.3),innerWidth*0.46);cx=W/2;cy=H/2; // width cap: phones in portrait
  updateScale();wclear();
}
function updateScale(){
  Rcss=baseR*view.z;R=Rcss*QUALITY;
  // orthographic frustum sized so 1 scene unit (the globe radius) = Rcss CSS px: zoom is just this
  const hw=innerWidth/2/Rcss,hh=innerHeight/2/Rcss;
  camera.left=-hw;camera.right=hw;camera.top=hh;camera.bottom=-hh;camera.updateProjectionMatrix();
}

let r00,r01,r02,r10,r11,r12,r20,r21,r22;
function setRot(){
  const a=-view.lon*D2R,b=view.lat*D2R,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  r00=ca;r01=0;r02=sa; r10=sa*sb;r11=cb;r12=-ca*sb; r20=-sa*cb;r21=sb;r22=ca*cb;
}
const rot=p=>({x:r00*p.x+r01*p.y+r02*p.z,y:r10*p.x+r11*p.y+r12*p.z,z:r20*p.x+r21*p.y+r22*p.z});
// screen (device px) -> [lon,lat] or null if off-globe
function invert(sx,sy){
  const X=(sx-cx)/R,Y=(cy-sy)/R,q=X*X+Y*Y;if(q>1)return null;const Z=Math.sqrt(1-q);
  const x=r00*X+r10*Y+r20*Z,y=r01*X+r11*Y+r21*Z,z=r02*X+r12*Y+r22*Z;
  return [Math.atan2(x,z)/D2R,Math.asin(clamp(y,-1,1))/D2R];
}
function projectLL(lon,lat){const q=rot(vec(lat,lon));return {x:cx+q.x*R,y:cy-q.y*R,z:q.z}}

/* ---------- globe body: dark sphere + fresnel rim + halftone land fill at high zoom ---------- */
// land mask for the halftone: 50m land rasterised once to an equirectangular texture
function buildLandTexture(){
  const c=document.createElement("canvas");c.width=4096;c.height=2048;const x=c.getContext("2d");
  const pr=d3.geoEquirectangular().scale(2048/Math.PI).translate([2048,1024]);
  x.fillStyle="#fff";x.beginPath();d3.geoPath(pr,x)(GEO["50m"].land);x.fill();
  const t=new THREE.CanvasTexture(c);t.wrapS=THREE.RepeatWrapping;t.anisotropy=4;return t;
}
const bodyMat=new THREE.ShaderMaterial({
  uniforms:{uLand:{value:buildLandTexture()},uHt:{value:0},uPR:{value:PR}},
  vertexShader:`varying vec3 vObj;varying vec3 vN;
    void main(){vObj=position;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform sampler2D uLand;uniform float uHt,uPR;varying vec3 vObj;varying vec3 vN;
    const float PI=3.14159265;
    void main(){
      float nz=clamp(vN.z,0.,1.);
      float a=pow(1.-nz,2.6)*.6;                                     // fresnel rim
      vec3 col=mix(vec3(0.,6.,15.)/255.,vec3(38.,153.,255.)/255.,a);
      if(uHt>.01){
        vec3 p=normalize(vObj);
        vec2 uv=vec2((atan(p.x,p.z)+PI)/(2.*PI),(asin(clamp(p.y,-1.,1.))+PI*.5)/PI);
        float land=texture2D(uLand,uv).r;
        float s=6.*uPR;vec2 q=mod(gl_FragCoord.xy,s);                 // staggered halftone dot grid, in screen px
        float d=min(length(q-vec2(s*.25)),length(q-vec2(s*.75)));
        float dotM=1.-smoothstep(1.05*uPR-.6,1.05*uPR+.6,d);
        float rr=sqrt(max(0.,1.-nz*nz));                              // radial distance from the disc centre
        float fade=1.-.7*clamp((rr-.55)/.45,0.,1.);
        col+=uHt*land*(dotM*fade*vec3(60.,165.,225.)/255.+.1*vec3(20.,90.,140.)/255.);
      }
      gl_FragColor=vec4(col,1.);
    }`,
});
const body=new THREE.Mesh(new THREE.SphereGeometry(1,160,80),bodyMat);body.renderOrder=0;globe.add(body);

/* ---------- atmosphere halo (screen-aligned, so not in the rotating group) ---------- */
const atmoMat=new THREE.ShaderMaterial({
  uniforms:{uAtmo:{value:1}},
  vertexShader:`varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float uAtmo;varying vec2 vP;
    void main(){
      float d=length(vP);                       // in globe radii
      float r=d/1.18;if(r>1.)discard;
      float v=max(0.,.78-sqrt(max(0.,1.-r*r)));
      float a=min(1.,pow(v,4.)*1.3)*uAtmo*smoothstep(1.,.88,r); // fade out at the edge (it used to stop in a bright ring)
      vec3 c=vec3(51.,166.,255.)/255.*a;
      gl_FragColor=vec4(c,a);                   // premultiplied, added on top ("lighter")
    }`,
  transparent:true,depthTest:false,depthWrite:false,
  blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneFactor,
});
const atmo=new THREE.Mesh(new THREE.PlaneGeometry(2.36,2.36),atmoMat);atmo.renderOrder=1;scene.add(atmo);

/* ---------- land dots (the fibonacci sphere above) as GPU points ---------- */
const dotGeo=new THREE.BufferGeometry();
{const pos=new Float32Array(NP*3);for(let i=0;i<NP;i++){pos[i*3]=PX[i];pos[i*3+1]=PY[i];pos[i*3+2]=PZ[i]}
  dotGeo.setAttribute("position",new THREE.BufferAttribute(pos,3));
  dotGeo.setAttribute("aCoast",new THREE.BufferAttribute(PC,1));dotGeo.setAttribute("aLight",new THREE.BufferAttribute(PL,1));
  dotGeo.setAttribute("aLightS",new THREE.BufferAttribute(PLS,1));dotGeo.setAttribute("aSeed",new THREE.BufferAttribute(PS,1));}
const dotUniforms={uGrowth:{value:.7},uTime:{value:0},uLights:{value:0},uBaseD:{value:2.5},uPR:{value:PR},uAlpha:{value:1}};
function dotMaterial(lightsOnly){return new THREE.ShaderMaterial({
  defines:lightsOnly?{LIGHTS_ONLY:""}:{},
  uniforms:{...dotUniforms,uAlpha:{value:1}},
  vertexShader:`attribute float aCoast,aLight,aLightS,aSeed;
    uniform float uGrowth,uTime,uLights,uBaseD,uPR,uAlpha;varying vec3 vCol;
    void main(){
      vec3 v=(modelMatrix*vec4(position,0.)).xyz;               // rotated unit vector: x,y on screen, z toward viewer
      float lit=(uLights>.5&&aLight>.03&&aSeed*.9<=uGrowth*1.05)?aLightS:0.;
      #ifdef LIGHTS_ONLY
        if(lit<.05||v.z<=0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
      #endif
      float size;
      if(v.z<=0.){                                              // far side: faint single pixels
        float k=.07*(1.+v.z)*(.8+.8*aCoast)*200./255.;vCol=vec3(.22,.72,1.)*k;size=1.;
      }else{
        #ifdef LIGHTS_ONLY
          float b=1.6*lit;
        #else
          float b=.8+.8*aCoast+(lit>0.?2.2*lit*.85:0.); // steady city lights (they used to twinkle)
        #endif
        float m=min(1.,lit*1.4+aCoast*.3);
        float k=b*(.25+.75*pow(v.z,.6))*205./255.;
        vCol=vec3(.22+.53*m,.72+.23*m,1.)*k;
        #ifdef LIGHTS_ONLY
          size=2.4*(1.+lit)*uPR;
        #else
          size=(lit>.05?uBaseD*(1.+lit*.5):uBaseD)*uPR;
        #endif
      }
      vCol*=uAlpha;gl_PointSize=size;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader:`varying vec3 vCol;
    void main(){float r=length(gl_PointCoord-.5);                // same soft-disc falloff as the old sprites
      float w=r<.15?1.:r>.5?0.:1.-(r-.15)/.35;if(w<=0.)discard;
      gl_FragColor=vec4(vCol*w,1.);}`,
  transparent:true,depthTest:false,depthWrite:false,blending:THREE.AdditiveBlending,
})}
const dots=new THREE.Points(dotGeo,dotMaterial(false));dots.renderOrder=2;dots.frustumCulled=false;globe.add(dots);

/* ---------- vector lines (graticule, coastlines, borders, hover) as screen-width GPU lines ---------- */
// GeoJSON -> flat [x,y,z, x,y,z, ...] segment pairs on a sphere of radius r; long edges are
// subdivided along the great circle so they hug the surface instead of cutting through it
function segs(geo,r){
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
// opacity is driven per frame; additive blending = the old canvas "lighter" mode
function lineMat(color,width,o={}){
  const m=new LineMaterial({color,linewidth:width,transparent:true,depthWrite:false,depthTest:o.depthTest!==false,blending:THREE.AdditiveBlending});
  if(o.dash)m.dashed=true;
  m.resolution.set(innerWidth||1,innerHeight||1);lineMats.push(m);return m;
}
function makeLine(pos,mat,order){
  const g=new LineSegmentsGeometry();g.setPositions(pos);
  const l=new LineSegments2(g,mat);if(mat.dashed)l.computeLineDistances();
  l.renderOrder=order;l.frustumCulled=false;l.visible=false;globe.add(l);return l;
}
const MAT={
  grid:lineMat(0x40a6ff,1), gridBack:lineMat(0x40a6ff,1,{depthTest:false}),
  coastGlow:lineMat(0x5fd8ff,4), coast:lineMat(0xa0ebff,1.1),
  borders:lineMat(0x78c8ff,.8,{dash:true}), states:lineMat(0x96e1ff,.6,{dash:true}),
  hoverState:lineMat(0xffffff,1.3), hoverCountry:lineMat(0xffffff,1.7),
};
MAT.gridBack.opacity=.035;MAT.hoverState.opacity=.85;MAT.hoverCountry.opacity=.95;
// built lazily the first time each resolution / step is shown
const GRID={},MAPL={},STATEL={};
function gridLine(step){return GRID[step]||(GRID[step]=makeLine(segs(graticule(step),1.0008),MAT.grid,3))}
const gridBack=makeLine(segs(graticule(10),1.0008),MAT.gridBack,3);
function mapLines(res){
  if(MAPL[res])return MAPL[res];const g=GEO[res];
  const coast=segs(g.land,1.0015);
  return MAPL[res]={coastGlow:makeLine(coast,MAT.coastGlow,4),coast:makeLine(coast,MAT.coast,4),borders:makeLine(segs(g.borders,1.0015),MAT.borders,5)};
}
function stateLines(key){return STATEL[key]||(STATEL[key]=GEO_STATES[key]?makeLine(segs(GEO_STATES[key].mesh,1.0015),MAT.states,5):null)}
let hoverKey="",hoverStateLine=null,hoverCountryLine=null;
function syncHoverLines(){
  const k=(hoverCountry?hoverCountry.id+":"+hoverCountry.properties.name:"")+"|"+(hoverState?hoverState.properties.name+":"+hoverState.properties.admin:"");
  if(k===hoverKey)return;hoverKey=k;
  for(const l of [hoverStateLine,hoverCountryLine])if(l){globe.remove(l);l.geometry.dispose()}
  hoverStateLine=hoverState?makeLine(segs(hoverState,1.002),MAT.hoverState,6):null;
  hoverCountryLine=hoverCountry?makeLine(segs(hoverCountry,1.002),MAT.hoverCountry,6):null;
}

/* ---------- stars ---------- */
function drawStars(){
  const c=$("stars"),x=c.getContext("2d");c.width=innerWidth*devicePixelRatio;c.height=innerHeight*devicePixelRatio;
  for(let i=0;i<500;i++){const r=Math.random();x.fillStyle=`rgba(${r<.3?"170,200,255":"230,240,255"},${.15+Math.pow(Math.random(),3)*.7})`;
    x.beginPath();x.arc(Math.random()*c.width,Math.random()*c.height,(Math.random()<.95?.6:1.3)*devicePixelRatio,0,7);x.fill();}
}

function flyTo(lat,lon,zoom){view.tLat=clamp(view.z>1.5?lat:lat*0.85,-85,85);view.tLon=lon;if(zoom)view.tz=zoom;wclear()}

/* ---------- real wind: NOAA GFS 10 m wind for the selected date (log.md entry 22) ----------
   Same source and code as the Weather page (src/js/weather/gfs.js, checked against airport
   observations). NOAA's public archive on AWS starts 1 Jan 2021 and the forecast reaches 16 days
   ahead. Past days use the 12:00 UTC analysis, today uses the current hour, and future days use the
   newest run's forecast for 12:00 UTC. Outside that range there's no real wind to show, so the
   particles are hidden and the WIND button says why (no more made-up wind). */
const WIND={u:null,v:null,label:"loading NOAA wind…",key:""};
let windTimer=null,latestWindRun=null;
const fmtUTC=t=>{const d=new Date(t);return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${String(d.getUTCHours()).padStart(2,"0")}:00 UTC`};
async function windSourceFor(d){
  if(d.y<2021)return {none:"NOAA's public wind archive starts in 2021"};
  const now=Date.now(),day=new Date(0);day.setUTCFullYear(d.y,d.m-1,d.d);day.setUTCHours(12,0,0,0);
  const today=new Date(now),isToday=d.y===today.getUTCFullYear()&&d.m===today.getUTCMonth()+1&&d.d===today.getUTCDate();
  const t=isToday?now:day.getTime();
  if(t<ARCHIVE_START)return {none:"NOAA's public wind archive starts in 2021"};
  if(!latestWindRun)latestWindRun=await findLatestRun("0p50");
  const latest=latestWindRun.getTime();
  if(t>=latest){ // today/future: forecast from the newest run (3-hourly steps on the 0.5° grid)
    const fh=Math.round((t-latest)/108e5)*3;
    if(fh>384)return {none:"beyond NOAA's 16-day forecast"};
    return {run:latestWindRun,fh,label:`NOAA GFS forecast for ${fmtUTC(latest+fh*36e5)}`};
  }
  const run=new Date(Math.min(latest,Math.round(t/216e5)*216e5)); // nearest 6-hourly analysis
  return {run,fh:0,label:`NOAA GFS analysis, ${fmtUTC(run.getTime())}`};
}
function setWind(u,v,label){
  WIND.u=u;WIND.v=v;WIND.label=label;wclear();P.n=0;
  const b=document.querySelector('[data-layer="wind"]');
  if(b){b.classList.toggle("nodata",!u);b.title=u?`Wind: ${label}`:`No wind shown: ${label}`}
  if(probe&&!shownEvent&&!shownVoyage)setProbe(probe.lon,probe.lat); // don't replace an open event/voyage card
  updateRealStats();
}
async function loadWind(){
  const d={y:S.y,m:S.m,d:S.d},key=`${d.y}-${d.m}-${d.d}`;
  if(key===WIND.key)return;WIND.key=key;
  try{
    const src=await windSourceFor(d);if(key!==WIND.key)return;
    if(src.none){setWind(null,null,src.none);return}
    const [u,v]=await Promise.all([getField(src.run,"0p50",src.fh,"UGRD","10 m above ground"),getField(src.run,"0p50",src.fh,"VGRD","10 m above ground")]);
    if(key!==WIND.key)return;
    setWind(u,v,src.label);
  }catch(e){if(key!==WIND.key)return;console.warn("wind:",e);setWind(null,null,"couldn't load NOAA wind for this date");WIND.key=""}
}
// the timeline can change several times a second while playing: wait for it to settle before downloading
function scheduleWind(){clearTimeout(windTimer);windTimer=setTimeout(loadWind,playing?800:250)}
function windAt(lon,lat){return WIND.u?[sample(WIND.u,lon,lat),sample(WIND.v,lon,lat)]:[NaN,NaN]}
/* particles live in screen space, like earth's animator */
const MAXP=4500; const P={x:new Float32Array(MAXP),y:new Float32Array(MAXP),age:new Int16Array(MAXP),n:0};
const WCOL=["rgba(70,170,230,.55)","rgba(95,216,255,.75)","rgba(160,235,255,.85)","rgba(235,250,255,.95)"];
function spawn(i){
  for(let k=0;k<12;k++){const x=Math.random()*W,y=Math.random()*H;
    const dx=x-cx,dy=y-cy;if(dx*dx+dy*dy<R*R*0.995){P.x[i]=x;P.y[i]=y;P.age[i]=Math.floor(Math.random()*90);return}}
  P.age[i]=999;
}
function wclear(){wctx.clearRect(0,0,W,H);windPause=6}
let windPause=0;
function stepWind(){
  if(!LAYERS.wind){return}
  const vis=Math.PI*R*R/(QUALITY*QUALITY), area=Math.min(vis,innerWidth*innerHeight);
  const target=Math.min(MAXP,Math.round(area/160));
  while(P.n<target)spawn(P.n++);P.n=Math.min(P.n,target);
  // fade old trails
  wctx.globalCompositeOperation="destination-in";wctx.fillStyle="rgba(0,0,0,.93)";wctx.fillRect(0,0,W,H);
  wctx.globalCompositeOperation="lighter";
  if(!WIND.u)return; // no real wind for this date
  if(windPause>0){windPause--;return}
  const k=0.016/Math.pow(view.z,0.75), buckets=[new Path2D(),new Path2D(),new Path2D(),new Path2D()];
  for(let i=0;i<P.n;i++){
    if(P.age[i]++>100){spawn(i);continue}
    const ll=invert(P.x[i],P.y[i]);if(!ll){spawn(i);continue}
    const [u,v]=windAt(ll[0],ll[1]),sp=Math.hypot(u,v);
    const lat=ll[1]+v*k, lon=ll[0]+u*k/Math.max(Math.cos(ll[1]*D2R),.1);
    const p=projectLL(lon,lat);
    if(p.z<0.02||p.x<0||p.y<0||p.x>W||p.y>H){spawn(i);continue}
    const b=sp<6?0:sp<11?1:sp<17?2:3;
    buckets[b].moveTo(P.x[i],P.y[i]);buckets[b].lineTo(p.x,p.y);
    P.x[i]=p.x;P.y[i]=p.y;
  }
  wctx.lineWidth=1.1*QUALITY;
  buckets.forEach((b,i)=>{wctx.strokeStyle=WCOL[i];wctx.stroke(b)});
}

/* ---------- location info (left panel): population + timezone, bundled static dataset ---------- */
const tzLabel=lon=>{const off=Math.round(lon/15);return `UTC${off>=0?"+":""}${off}`};
function countryInfoAt(lat,lon){
  const geo=GEO[activeRes]||GEO["110m"];
  const f=geo.countries?featureAt(geo.countries.features,lon,lat):null;
  if(!f)return null;
  const info=COUNTRY_INFO[f.id]||COUNTRY_INFO[f.properties.name];
  return {name:f.properties.name,info};
}
function stateInfoAt(lat,lon){
  const sg=GEO_STATES["50m_states"]||GEO_STATES["110m_states"];
  return sg?featureAt(sg.features,lon,lat):null;
}
function nearestCity(lat,lon){
  // searches the full ~7,300-place world dataset (src/data/places.js), not just the 18
  // demo city list that used to drive the (removed) light index — so e.g. a click in Washington state
  // finds Tacoma, not whichever of the 18 happens to be least-far-away.
  const p=vec(lat,lon);let best=null,bestDot=-2;
  for(const place of PLACES){
    const q=vec(place[1],place[2]);
    const dot=p.x*q.x+p.y*q.y+p.z*q.z;
    if(dot>bestDot){bestDot=dot;best=place}
  }
  return {city:{name:best[0]},km:Math.round(Math.acos(clamp(bestDot,-1,1))*6371)};
}
function showLocationInfo(lat,lon){
  const ci=countryInfoAt(lat,lon), land=landAt(lat,lon), st=stateInfoAt(lat,lon);
  $("statsGlobal").style.display="none";$("statsLocation").style.display="grid";
  $("heroDefault").style.display="none";$("heroLocation").style.display="block";
  const countryName=ci?ci.name:(st?st.properties.admin:null);
  // Natural Earth's population estimate (about 2019). Shown as that, whatever date is selected:
  // there's no real historical population data here yet.
  const pop=ci&&ci.info?ci.info[1]:null;
  if(ci&&ci.info){
    $("locPop").textContent=pop?fmt(pop):"—";
    $("locCountry").textContent=ci.name;
    $("locContinent").textContent=ci.info[2];
  }else{
    $("locPop").textContent="—";$("locCountry").textContent="";
    $("locContinent").textContent=land?"Unclaimed":"Ocean region";
  }
  $("locTz").textContent="≈ "+tzLabel(lon); // from longitude, not real time-zone borders
  $("locSurface").textContent=land?"Land":"Ocean";
  if(st){
    $("locHeroTitle").innerHTML=`${st.properties.name}<br><span>${countryName||st.properties.admin||""}</span>`;
  }else if(countryName){
    $("locHeroTitle").innerHTML=countryName;
  }else{
    $("locHeroTitle").innerHTML=land?"Unclaimed Territory":"Open Ocean";
  }
  const bits=[];
  if(pop)bits.push(`Population ~${fmt(pop)} (country-wide, 2019 estimate)`);
  bits.push(`Timezone ≈ ${tzLabel(lon)}`);
  bits.push(land?"Landmass":"Ocean region");
  if(ci&&ci.info)bits.push(ci.info[2]);
  $("locHeroDesc").textContent=bits.join(" · ");
}
function hideLocationInfo(){
  $("statsGlobal").style.display="grid";$("statsLocation").style.display="none";
  $("heroDefault").style.display="block";$("heroLocation").style.display="none";
}

/* ---------- probe marker (click anywhere, like earth's location readout) ---------- */
let probe=null;
const dirName=a=>["N","NE","E","SE","S","SW","W","NW"][Math.round(((a%360)+360)%360/45)%8];
// builds the click-style probe bubble at a point, without touching chatLoc (setProbe below does that;
// timeTravel() below reuses this so "take me to" shows the same bubble a real click would)
function renderProbeAt(lat,lon){
  probe={lon,lat,v:vec(lat,lon)};shownEvent=null;shownVoyage=null;
  const [u,v]=windAt(lon,lat),sp=Math.hypot(u,v)*3.6,from=(Math.atan2(-u,-v)/D2R+360)%360;
  const land=landAt(lat,lon), nc=nearestCity(lat,lon);
  $("probeCard").innerHTML=`<div class="pc-h mono"><span>${Math.abs(lat).toFixed(2)}°${lat>=0?"N":"S"} ${Math.abs(lon).toFixed(2)}°${lon>=0?"E":"W"}</span><button class="pc-x" onclick="clearProbe()">×</button></div>
   <div class="pc-r"><span class="mono">NEAREST CITY</span><b>${nc.city.name}</b><i>${fmt(nc.km)} km</i></div>
   ${sp===sp?`<div class="pc-r"><span class="mono">WIND</span><b>${sp.toFixed(0)} km/h</b><i>from ${dirName(from)} ${from.toFixed(0)}°</i></div>`:`<div class="pc-r"><span class="mono">WIND</span><b>—</b><i>${WIND.label}</i></div>`}
   <div class="pc-r"><span class="mono">SURFACE</span><b>${land?"Land":"Ocean"}</b></div>
   ${WIND.u?`<div class="pc-f mono">WIND: ${WIND.label.toUpperCase()}</div>`:""}`;
  $("probe").style.display="block";
  showLocationInfo(lat,lon);
  return nc;
}
function setProbe(lon,lat){
  const nc=renderProbeAt(lat,lon);
  return setChatLocation(nc.city.name,lat,lon);
}
function clearProbe(){probe=null;shownEvent=null;shownVoyage=null;$("probe").style.display="none";hideLocationInfo()}
window.clearProbe=clearProbe;

/* =====================================================================
   REAL EVENTS — NOAA NCEI significant earthquakes, eruptions, tsunamis
   (src/data/events.js, generated by scripts/fetch-ncei.js). Loaded in the
   background after the globe is up, drawn as GPU points, filtered by date.
   ===================================================================== */
const EV_TYPES={eq:{label:"Earthquake",color:[1,.7,.28]},vo:{label:"Volcanic eruption",color:[1,.36,.29]},ts:{label:"Tsunami",color:[.3,.72,1]}};
const NCEI_PAGE={eq:"earthquake",vo:"volcano",ts:"tsunami"};
let EV=[],EV_BY_ID=new Map(),evPoints=null;
const evYear=e=>e.y+((e.m||7)-1)/12+((e.d||15)-1)/365;           // fractional year (unknown month/day -> mid)
const curYear=()=>S.y+(S.m-1)/12+(S.d-1)/365;
// how far either side of the selected date events stay visible: ~1/30 of the dial's span (≈4 years in
// the Modern era, ≈80 years in the Ancient era), so every era shows a readable handful at a time
const evWindow=()=>Math.max(0.5,(yearMax-yearMin)/30);
const MON3=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const evDate=e=>`${e.d?e.d+" ":""}${e.m?MON3[e.m-1]+" ":""}${yearStr(e.y)}`;
const DEATH_ORD={1:"1–50",2:"51–100",3:"101–1,000",4:"over 1,000"}, DMG_ORD={1:"under $1M",2:"$1–5M",3:"$5–25M",4:"over $25M"};
const evDeaths=e=>e.deaths!=null?fmt(e.deaths):e.dOrd?DEATH_ORD[e.dOrd]:null;
const evDamage=e=>e.dmg!=null?`$${fmt(Math.round(e.dmg))}M`:e.gOrd?DMG_ORD[e.gOrd]:null;
const evUrl=e=>`https://www.ngdc.noaa.gov/hazel/view/hazards/${NCEI_PAGE[e.t]}/event-more-info/${e.id.slice(2)}`;

function loadEvents(){
  const s=document.createElement("script");s.src="src/data/events.js";
  s.onload=()=>initEvents(EVENTS);s.onerror=()=>console.error("couldn't load src/data/events.js");
  document.head.appendChild(s);
}
function initEvents(list){
  EV=list;EV_BY_ID=new Map(list.map(e=>[e.id,e]));
  const n=list.length,pos=new Float32Array(n*3),yr=new Float32Array(n),sig=new Float32Array(n),col=new Float32Array(n*3);
  list.forEach((e,i)=>{const v=vec(e.lat,e.lon);e._v=v;e._y=evYear(e);
    pos.set([v.x*1.003,v.y*1.003,v.z*1.003],i*3);yr[i]=e._y;sig[i]=e.sig||0;col.set(EV_TYPES[e.t].color,i*3)});
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.BufferAttribute(pos,3));g.setAttribute("aYear",new THREE.BufferAttribute(yr,1));
  g.setAttribute("aSig",new THREE.BufferAttribute(sig,1));g.setAttribute("aCol",new THREE.BufferAttribute(col,3));
  const m=new THREE.ShaderMaterial({
    uniforms:{uYear:{value:2000},uWin:{value:4},uPR:{value:PR},uScale:{value:1}},
    vertexShader:`attribute float aYear,aSig;attribute vec3 aCol;uniform float uYear,uWin,uPR,uScale;varying vec3 vCol;varying float vA;
      void main(){
        float c=1.-abs(aYear-uYear)/uWin;                       // 1 at the selected date, 0 at the window's edge
        if(c<=0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
        vCol=aCol;vA=.35+.65*c;
        gl_PointSize=(4.+11.*aSig)*(.6+.4*c)*uScale*uPR;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 vCol;varying float vA;
      void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;
        float core=smoothstep(.55,.35,r),ring=smoothstep(1.,.8,r)*smoothstep(.6,.8,r);
        gl_FragColor=vec4(mix(vCol*.9,vec3(1.),core*.35),(core*.9+ring)*vA);}`,
    transparent:true,depthWrite:false,depthTest:true,
  });
  evPoints=new THREE.Points(g,m);evPoints.renderOrder=6;evPoints.frustumCulled=false;globe.add(evPoints);
  needsRedraw=true;
  $("eventsCount").textContent=fmt(n);
  rebuildHist(yearMin,yearMax);updateRealStats();
  if(chatOpen&&!currentEvent)surfaceNearestEvent();
}
function updateEventUniforms(Z){
  if(!evPoints)return;
  evPoints.visible=LAYERS.events;
  const u=evPoints.material.uniforms;u.uYear.value=curYear();u.uWin.value=evWindow();u.uScale.value=Math.min(1.8,1+Math.log2(Z)*.15);
}
/** the visible event nearest a CSS-pixel point (within its marker radius + a few px), or null */
function eventAtScreen(x,y){
  if(!evPoints||!LAYERS.events)return null;
  const Y=curYear(),W2=evWindow(),sc=Math.min(1.8,1+Math.log2(view.z)*.15);let best=null,bd=1e9;
  for(const e of EV){
    const c=1-Math.abs(e._y-Y)/W2;if(c<=0)continue;
    const q=rot(e._v);if(q.z<0.05)continue;
    const dx=innerWidth/2+q.x*Rcss-x,dy=innerHeight/2-q.y*Rcss-y,d=Math.hypot(dx,dy);
    const rad=(4+11*(e.sig||0))*(.6+.4*c)*sc/2+5;
    if(d<rad&&d-rad<bd){bd=d-rad;best=e}
  }
  return best;
}
/**
 * The query layer the chat (and later a real AI model) uses: filter + rank the event list.
 * {from, to} years (BCE negative), types ["eq","vo","ts"], country / text substring, near {lat, lon, km},
 * sort "sig" | "deaths" | "date", limit. Returns events, most relevant first.
 */
function searchEvents({from=-1e9,to=1e9,exact=false,types=null,country=null,text=null,near=null,sort="sig",limit=10}={}){
  const tx=text&&text.toLowerCase(),cy=country&&country.toLowerCase();
  const nv=near&&vec(near.lat,near.lon),ncos=near&&Math.cos((near.km||500)/6371);
  const end=exact?to:to+1; // whole years are inclusive ("1900 to 1950" includes all of 1950); exact = fractional window
  const out=EV.filter(e=>e._y>=from&&e._y<end&&(!types||types.includes(e.t))&&(!cy||(e.country||"").toLowerCase()===cy)&&
    (!tx||(e.name+" "+(e.country||"")).toLowerCase().includes(tx))&&(!nv||e._v.x*nv.x+e._v.y*nv.y+e._v.z*nv.z>=ncos));
  const deaths=e=>e.deaths??[0,25,75,500,5000][e.dOrd||0];
  const size=e=>e.t==="eq"?e.mag??0:e.t==="vo"?e.vei??0:e.wh??0; // physical size: magnitude, VEI, wave height
  out.sort(sort==="deaths"?(a,b)=>deaths(b)-deaths(a):sort==="date"?(a,b)=>a._y-b._y:sort==="size"?(a,b)=>size(b)-size(a)||b.sig-a.sig:(a,b)=>b.sig-a.sig||deaths(b)-deaths(a));
  return out.slice(0,limit);
}
window.searchEvents=searchEvents; // handy from the browser console while developing

function eventRows(e){
  const r=(k,v,i)=>v==null||v===""?"":`<div class="pc-r"><span class="mono">${k}</span><b>${v}</b>${i?`<i>${i}</i>`:""}</div>`;
  const link=id=>{const x=EV_BY_ID.get(id);return x?`<a class="pc-link" onclick="showEventById('${id}')">${EV_TYPES[x.t].label.toLowerCase()} ↗</a>`:""};
  return (e.t==="eq"?r("MAGNITUDE",e.mag!=null?e.mag.toFixed(1):"unknown",e.depth!=null?`${e.depth} km deep`:""):"")+
    (e.t==="eq"&&e.mmi?r("INTENSITY",`MMI ${e.mmi}`,"Modified Mercalli"):"")+
    (e.t==="vo"?r("VEI",e.vei!=null?e.vei:"unknown","explosivity, 0–8"):"")+
    (e.t==="vo"&&e.kind?r("VOLCANO",e.kind,e.elev!=null?`${fmt(e.elev)} m`:""):"")+
    (e.t==="ts"?r("CAUSE",e.cause||"unknown",e.mag?`M${e.mag}`:""):"")+
    (e.t==="ts"&&e.wh!=null?r("MAX WAVE",`${e.wh} m`,e.runups?`${e.runups} runup sites`:""):"")+
    r("DEATHS",evDeaths(e))+r("INJURIES",e.injuries!=null?fmt(e.injuries):null)+r("DAMAGE",evDamage(e))+
    r("HOMES LOST",e.houses!=null?fmt(e.houses):null)+
    ((e.tsu||e.eq||e.vo)?`<div class="pc-r"><span class="mono">LINKED</span>${[e.eq,e.vo,e.tsu].filter(Boolean).map(link).join(" ")}</div>`:"");
}
let shownEvent=null;
function showEvent(e,fly=false){
  shownEvent=e;shownVoyage=null;
  probe={lon:e.lon,lat:e.lat,v:e._v};
  $("probeCard").innerHTML=`<div class="pc-h mono"><span style="color:rgb(${EV_TYPES[e.t].color.map(c=>c*255|0)})">◆ ${EV_TYPES[e.t].label.toUpperCase()} · ${evDate(e).toUpperCase()}</span><button class="pc-x" onclick="clearProbe()">×</button></div>
   <div class="pc-t">${e.name}</div>${eventRows(e)}
   <div class="pc-f mono"><a href="${evUrl(e)}" target="_blank" rel="noopener">NOAA NCEI RECORD ↗</a></div>`;
  $("probe").style.display="block";
  showLocationInfo(e.lat,e.lon);
  $("locHeroTitle").innerHTML=`${e.name}<br><span>${evDate(e)}</span>`;
  $("locHeroDesc").textContent=[EV_TYPES[e.t].label,e.place,evDeaths(e)?`${evDeaths(e)} deaths`:null].filter(Boolean).join(" · ");
  if(fly)flyTo(e.lat,e.lon);
}
window.showEventById=id=>{const e=EV_BY_ID.get(id);if(!e)return;
  // jump the timeline to the event (and its era) so it's actually drawn, then show it
  if(e.y<yearMin||e.y>yearMax){const era=ERAS.find(x=>e.y>=x.ymin&&e.y<=x.ymax)||ERAS[0];yearMin=era.ymin;yearMax=era.ymax;rebuildHist(yearMin,yearMax);rebuildTicks(yearMin,yearMax)}
  S.y=e.y;S.m=e.m||S.m;S.d=Math.min(e.d||S.d,dim(S.y,S.m));update();showEvent(e,true);
  if(chatOpen){currentEvent=e;lastChatDate=ds()}}; // so the chat doesn't treat this jump as "the date changed"
loadEvents();

/* =====================================================================
   HISTORICAL VOYAGES — src/data/voyages.js (log.md entry 28)
   Route lines (sailed / drift / planned), cited markers, a protected-area
   ring, and a ship marker on the voyage's days. Shown around the voyage's
   dates with the same window as the events.
   ===================================================================== */
const VOY_KIND={port:{label:"Port of call",color:[.6,.88,1],size:9},waypoint:{label:"Route waypoint",color:[.6,.88,1],size:7},
  position:{label:"Position at sea",color:[.86,.95,1],size:7},ice:{label:"Ice warning",color:[.8,.97,1],size:8},
  collision:{label:"Iceberg collision",color:[1,.42,.33],size:12},cqd:{label:"Distress-call position",color:[1,.8,.3],size:10},
  wreck:{label:"Wreck",color:[1,.6,.22],size:10},zone:{label:"Protected wreck site",color:[1,.6,.22],size:6},
  planned:{label:"Planned, never reached",color:[.58,.66,.76],size:7},
  beset:{label:"Trapped in the ice",color:[.75,.9,1],size:11},abandon:{label:"Ship abandoned",color:[1,.62,.4],size:11},
  lost:{label:"Sinking (logged position)",color:[1,.42,.33],size:11},camp:{label:"Camp on the ice",color:[.86,.95,1],size:8},
  boats:{label:"Boats launched",color:[.62,1,.8],size:10},landing:{label:"Landing",color:[.62,1,.8],size:10}};
const VOY_CERT={recorded:"Recorded in a primary or official source",reconstructed:"Researcher's reconstruction (estimate)",approximate:"Approximate location"};
const VOY=[];let shownVoyage=null;
const voyMat={sailed:lineMat(0xffe2a8,1.6),drift:lineMat(0xffb36b,1.3,{dash:true}),planned:lineMat(0x9fb3c8,1,{dash:true}),zone:lineMat(0xffa040,1.3),
  boat:lineMat(0x9fffcc,1.4),foot:lineMat(0xffffff,1.3,{dash:true}),gap:lineMat(0x9fb3c8,.9,{dash:true})};
voyMat.sailed.opacity=.95;voyMat.drift.opacity=.95;voyMat.planned.opacity=.55;voyMat.zone.opacity=.9;voyMat.boat.opacity=.9;voyMat.foot.opacity=.9;voyMat.gap.opacity=.3;
const VOY_DASHED=["drift","planned","foot","gap"];
const voyPad=n=>String(n).padStart(2,"0");
const voyYear=d=>d.y+(d.m-1)/12+(d.d-1)/365;
const dms=(v,pos,neg)=>{const a=Math.abs(v),d=Math.floor(a),m=(a-d)*60;return `${d}° ${m.toFixed(1)}′ ${v>=0?pos:neg}`};
function voyPointsShader(){return new THREE.ShaderMaterial({
  uniforms:{uPR:{value:PR},uScale:{value:1}},
  vertexShader:`attribute vec3 aCol;attribute float aSize;uniform float uPR,uScale;varying vec3 vCol;
    void main(){vCol=aCol;gl_PointSize=aSize*uScale*uPR;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 vCol;
    void main(){vec2 q=abs(gl_PointCoord-.5)*2.;float d=q.x+q.y;if(d>1.)discard;     // diamond: unlike the round event markers
      float edge=smoothstep(1.,.78,d),core=smoothstep(.62,.45,d);
      gl_FragColor=vec4(mix(vec3(.02,.05,.09),vCol,core),edge);}`,
  transparent:true,depthWrite:false,depthTest:true})}
function initVoyages(){
  if(typeof VOYAGES==="undefined")return;
  for(const v of VOYAGES){
    const P=Object.fromEntries(v.points.map(p=>[p.id,p]));
    const at=t=>t.ref?P[t.ref]:t;
    // route lines: each track entry's `leg` is the segment arriving at it
    const legs={sailed:[],drift:[],boat:[],foot:[],gap:[]};
    for(let i=1;i<v.track.length;i++){if(v.track[i].line===false)continue;const a=at(v.track[i-1]),b=at(v.track[i]);legs[v.track[i].leg||"sailed"].push([[a.lon,a.lat],[b.lon,b.lat]])}
    const objs=[];
    for(const k in legs)if(legs[k].length)objs.push(makeLine(segs({type:"MultiLineString",coordinates:legs[k]},1.002),voyMat[k],6));
    if(v.planned)objs.push(makeLine(segs({type:"LineString",coordinates:v.planned.map(t=>{const p=at(t);return [p.lon,p.lat]})},1.002),voyMat.planned,6));
    // protected-area rings (true size: 1 km is only visible when zoomed far in)
    for(const z of v.points.filter(p=>p.radiusKm)){const ring=[];for(let i=0;i<=48;i++){const t=i/48*Math.PI*2;
      ring.push([z.lon+z.radiusKm/(111.32*Math.cos(z.lat*D2R))*Math.sin(t),z.lat+z.radiusKm/111.32*Math.cos(t)])}
      objs.push(makeLine(segs({type:"LineString",coordinates:ring},1.002),voyMat.zone,6))}
    // markers
    const pts=v.points.map(p=>({...p,_v:vec(p.lat,p.lon),_size:VOY_KIND[p.kind]?.size||8}));
    const g=new THREE.BufferGeometry(),pos=new Float32Array(pts.length*3),col=new Float32Array(pts.length*3),sz=new Float32Array(pts.length);
    pts.forEach((p,i)=>{pos.set([p._v.x*1.004,p._v.y*1.004,p._v.z*1.004],i*3);col.set((VOY_KIND[p.kind]||VOY_KIND.position).color,i*3);sz[i]=p._size});
    g.setAttribute("position",new THREE.BufferAttribute(pos,3));g.setAttribute("aCol",new THREE.BufferAttribute(col,3));g.setAttribute("aSize",new THREE.BufferAttribute(sz,1));
    const markers=new THREE.Points(g,voyPointsShader());markers.renderOrder=7;markers.frustumCulled=false;globe.add(markers);objs.push(markers);
    // ship marker (one point, moved to the selected day's position)
    const sg=new THREE.BufferGeometry();sg.setAttribute("position",new THREE.BufferAttribute(new Float32Array(3),3));
    sg.setAttribute("aCol",new THREE.BufferAttribute(new Float32Array([1,1,1]),3));sg.setAttribute("aSize",new THREE.BufferAttribute(new Float32Array([15]),1));
    const ship=new THREE.Points(sg,voyPointsShader());ship.renderOrder=8;ship.frustumCulled=false;ship.visible=false;globe.add(ship);
    // the whole track as a list of points, for "N nautical miles along from X"
    const line=v.track.map(at);
    // for date-placed ship markers: cumulative distance and "who" along the track
    let cum=0,who=v.ship;const tl=v.track.map((t,i)=>{if(i)cum+=voyNm(line[i-1],line[i]);if(t.who)who=t.who;return {p:line[i],leg:t.leg||"sailed",cum,who}});
    const yrs=[voyYear(v.from),voyYear(v.to)+1/365];
    VOY.push({v,P,pts,objs,markers,ship,line,tl,yrs,shipAt:null});
  }
}
// great-circle distance in nautical miles, and a point `nm` along the track after point `fromId`
const voyNm=(a,b)=>2*3440.065*Math.asin(Math.sqrt(Math.sin((b.lat-a.lat)*D2R/2)**2+Math.cos(a.lat*D2R)*Math.cos(b.lat*D2R)*Math.sin((b.lon-a.lon)*D2R/2)**2));
function voyAlong(o,fromId,nm){
  let i=o.line.indexOf(o.P[fromId]);if(i<0)return null;
  for(;i<o.line.length-1;i++){const a=o.line[i],b=o.line[i+1],d=voyNm(a,b);
    if(nm<=d){const t=nm/d,A=vec(a.lat,a.lon),B=vec(b.lat,b.lon),x=A.x+(B.x-A.x)*t,y=A.y+(B.y-A.y)*t,z=A.z+(B.z-A.z)*t,r=Math.hypot(x,y,z);
      return {lat:Math.asin(y/r)/D2R,lon:Math.atan2(x,z)/D2R}}
    nm-=d}
  return o.line[o.line.length-1];
}
// ship marker for a voyage without hand-written `days`: exact on a dated point's date (or stay), otherwise in
// proportion to time between the two nearest dated points along the track; null across a "gap" (no sources)
const voyDay=s=>Date.parse(s)/864e5;
function voyShipOnTrack(o,key){
  const D=voyDay(key),L=o.tl,dated=L.map((e,i)=>i).filter(i=>L[i].p.date);
  for(const i of dated){const q=L[i].p;if(D>=voyDay(q.date)&&D<=voyDay(q.until||q.date))
    return {lat:q.lat,lon:q.lon,label:`${L[i].who}: ${q.name}, ${q.when}`,certainty:q.certainty,note:q.note,src:q.src}}
  for(let k=0;k<dated.length-1;k++){const i=dated[k],j=dated[k+1],a=L[i].p,b=L[j].p,t0=voyDay(a.until||a.date),t1=voyDay(b.date);
    if(D<=t0||D>=t1)continue;
    if(L.slice(i+1,j+1).some(e=>e.leg==="gap"))return null;
    const want=L[i].cum+(D-t0)/(t1-t0)*(L[j].cum-L[i].cum);let m=i;while(m<j-1&&L[m+1].cum<want)m++;
    const A=L[m].p,B=L[m+1].p,seg=L[m+1].cum-L[m].cum,f=seg?(want-L[m].cum)/seg:0;
    const VA=vec(A.lat,A.lon),VB=vec(B.lat,B.lon),x=VA.x+(VB.x-VA.x)*f,y=VA.y+(VB.y-VA.y)*f,z=VA.z+(VB.z-VA.z)*f,r=Math.hypot(x,y,z);
    return {lat:Math.asin(y/r)/D2R,lon:Math.atan2(x,z)/D2R,label:`${L[j].who}: between ${a.name} (${a.until?"left ":""}${a.until||a.date}) and ${b.name} (${b.date}), estimated`,
      certainty:"approximate",note:o.v.shipNote,src:[...new Set([...(a.src||[]),...(b.src||[])])]}}
  return null;
}
const voyVisible=o=>LAYERS.voyages&&curYear()>=o.yrs[0]-evWindow()&&curYear()<=o.yrs[1]+evWindow();
function updateVoyages(Z){
  const key=`${S.y}-${voyPad(S.m)}-${voyPad(S.d)}`;
  for(const o of VOY){
    const vis=voyVisible(o);for(const ob of o.objs)ob.visible=vis;
    o.markers.material.uniforms.uScale.value=Math.min(1.6,1+Math.log2(Z)*.12);o.ship.material.uniforms.uScale.value=o.markers.material.uniforms.uScale.value;
    // where the ship marker goes today: a hand-written `days` entry, or placed from the dated track points
    if(o._key!==key){o._key=key;const day=o.v.days?o.v.days.find(d=>d.date===key):null;
      const p=o.v.days?(day&&(day.ref?{...o.P[day.ref],label:day.label}:{...voyAlong(o,day.along.from,day.along.nm),label:day.label})):voyShipOnTrack(o,key);
      o.shipAt=p?{date:key,lat:p.lat,lon:p.lon,label:p.label,certainty:o.v.days?null:p.certainty,note:o.v.days?null:p.note,src:o.v.days?null:p.src,_v:vec(p.lat,p.lon)}:null;
      if(o.shipAt){o.ship.geometry.attributes.position.array.set([o.shipAt._v.x*1.006,o.shipAt._v.y*1.006,o.shipAt._v.z*1.006]);o.ship.geometry.attributes.position.needsUpdate=true}}
    o.ship.visible=!!(vis&&o.shipAt);
  }
  for(const k of VOY_DASHED){voyMat[k].dashSize=5/Rcss;voyMat[k].gapSize=4/Rcss}
}
/** the voyage marker (or ship) nearest a CSS-pixel point, or null */
function voyageAtScreen(x,y){
  if(!LAYERS.voyages)return null;let best=null,bd=1e9;
  const sc=Math.min(1.6,1+Math.log2(view.z)*.12),test=(v3,size,hit)=>{const q=rot(v3);if(q.z<0.05)return;
    const d=Math.hypot(innerWidth/2+q.x*Rcss-x,innerHeight/2-q.y*Rcss-y),rad=size*sc/2+5;if(d<rad&&d-rad<bd){bd=d-rad;best=hit}};
  for(const o of VOY){if(!voyVisible(o))continue;
    if(o.ship.visible&&o.shipAt)test(o.shipAt._v,15,{o,ship:true});
    for(const p of o.pts)test(p._v,p._size,{o,p})}
  return best;
}
function voyageTip(h){return h.ship?`<b>${h.o.v.ship}</b><br>${h.o.shipAt.label}`:`<b>${h.p.name}</b><br>${VOY_KIND[h.p.kind]?.label||""} · ${h.p.when}`}
function showVoyagePoint(h){
  shownVoyage=h;shownEvent=null;const o=h.o,v=o.v;
  const p=h.ship?{name:v.ship,lat:o.shipAt.lat,lon:o.shipAt.lon,when:o.shipAt.label,certainty:o.shipAt.certainty||"reconstructed",
    note:o.shipAt.note||v.shipNote||"",src:o.shipAt.src||v.shipSrc||[],kind:"position"}:h.p;
  probe={lon:p.lon,lat:p.lat,v:vec(p.lat,p.lon)};
  const r=(k,val)=>val?`<div class="pc-r"><span class="mono">${k}</span><b>${val}</b></div>`:"";
  $("probeCard").innerHTML=`<div class="pc-h mono"><span style="color:rgb(${(VOY_KIND[p.kind]||VOY_KIND.position).color.map(c=>c*255|0)})">◇ ${h.ship?"SHIP":(VOY_KIND[p.kind]?.label||"").toUpperCase()} · ${v.ship.toUpperCase()}</span><button class="pc-x" onclick="clearProbe()">×</button></div>
   <div class="pc-t">${p.name}</div>${r("WHEN",p.when)}${r("POSITION",`${dms(p.lat,"N","S")}, ${dms(p.lon,"E","W")}`)}
   <div class="pc-r"><span class="mono">CERTAINTY</span><b class="cert cert-${p.certainty}">${VOY_CERT[p.certainty]||p.certainty}</b></div>
   <div class="pc-note">${p.note||""}</div>
   <div class="pc-src mono">SOURCES</div>${(p.src||[]).map(k=>v.sources[k]?`<a class="pc-srcl" href="${v.sources[k].url}" target="_blank" rel="noopener">${v.sources[k].title} ↗</a>`:"").join("")}`;
  $("probe").style.display="block";
  showLocationInfo(p.lat,p.lon);
  $("locHeroTitle").innerHTML=`${p.name}<br><span>${v.name}</span>`;
  $("locHeroDesc").textContent=v.summary;
}
window.showVoyageById=(id,pointId,date)=>{const o=VOY.find(x=>x.v.id===id);if(!o)return;
  pointId=pointId||o.v.focus?.point;
  // timeline date: the one asked for, else the point's own date, else the voyage's focus date
  date=date||o.P[pointId]?.date||o.v.focus?.date;
  const f=date?.split("-").map(Number),d=f?{y:f[0],m:f[1],d:f[2]}:o.v.from;
  if(d.y<yearMin||d.y>yearMax){const era=ERAS.find(x=>d.y>=x.ymin&&d.y<=x.ymax)||ERAS[ERAS.length-1];yearMin=era.ymin;yearMax=era.ymax;rebuildHist(yearMin,yearMax);rebuildTicks(yearMin,yearMax)}
  S.y=d.y;S.m=d.m;S.d=d.d;update();const p=o.P[pointId];if(p){showVoyagePoint({o,p:{...p,_v:vec(p.lat,p.lon)}});flyTo(p.lat,p.lon,2.5)}};
initVoyages();
/* ---------- chat about a voyage (log.md entry 49) ----------
   A question naming a voyage's `keywords` is answered here from voyages.js and never sent to the model,
   so it can't come back with invented positions -- the same rule as trade routes. `ask` picks the point. */
function matchVoyage(text){
  if(typeof VOYAGES==="undefined")return null;
  const t=normWords(text),v=VOYAGES.find(v=>(v.keywords||[]).some(k=>t.includes(normWords(k))));
  if(!v)return null;
  const a=(v.ask||[]).find(a=>a.words.some(w=>t.includes(normWords(w))));
  return {v,point:a?.point||v.focus?.point,date:a?.date};
}
const voyDateStr=d=>`${d.d} ${MONTHS_LONG[d.m-1]} ${d.y}`;
const voyPos=p=>`${Math.abs(p.lat).toFixed(2)}°${p.lat<0?"S":"N"}, ${Math.abs(p.lon).toFixed(2)}°${p.lon<0?"W":"E"}`;
function voyageReply({v,point,date}){
  showVoyageById(v.id,point,date);
  // the chat reply carries everything the card would (and the sources); don't stack the card on top of it
  if(shownVoyage)clearProbe();
  if(chatOpen)lastChatDate=ds(); // so the chat doesn't greet again as if the user had moved the date
  const p=v.points.find(x=>x.id===point);
  const topics=(v.ask||[]).map(a=>a.words[0]).filter(w=>!/^(depart|left)$/.test(w)).slice(0,8).join(", ");
  return `${bold(esc(v.name))}: ${voyDateStr(v.from)} – ${voyDateStr(v.to)}.<br><br>${esc(v.summary)}`
    +(p?`<div class="pc-src mono" style="margin-top:10px">SHOWN ON THE GLOBE</div>${bold(esc(p.name))}<br>${esc(p.when)} · ${voyPos(p)}`
      +`<br><b class="cert cert-${p.certainty}">${esc(VOY_CERT[p.certainty]||p.certainty)}</b><br>${esc(p.note)}`
      +`<div class="pc-src mono">SOURCES</div>${(p.src||[]).map(k=>v.sources[k]).filter(Boolean).map(s=>`<a class="pc-srcl" href="${s.url}" target="_blank" rel="noopener">${esc(s.title)} ↗</a>`).join("")}`:"")
    +`<div class="mono" style="font-size:10px;color:#86aebd;margin-top:8px">FROM THE APP'S SOURCED VOYAGE DATA, NOT THE AI MODEL · ALSO ASK ABOUT: ${esc(topics.toUpperCase())}</div>`;
}

/* =====================================================================
   TRADE ROUTES — src/data/traderoutes.js
   Drawn in two cases (updateTradeRoutes()):
   - the chat is asked about one by name/keyword (matchTradeRoute(), called
     from getAIResponse()); cleared the next time an unrelated question
     comes in;
   - since log.md entry 45, whenever the VOYAGES layer is on and the
     selected date falls within the route's `years`; it's also listed in
     "Near this date" then, and clicking it gives the same chat reply. Schematic lines, not forensic
   tracks -- see the file's own header comment for why.
   ===================================================================== */
const TR=[];let currentTradeRoute=null;
// solid, not dashed: a dashed LineMaterial needs its dashSize/gapSize rescaled every frame as the
// camera zooms (see voyMat.drift/planned in updateVoyages()), which this simpler, occasional-use
// line doesn't have wired up -- a dash pattern without that would render at the wrong scale.
const trMat=lineMat(0xffcf6b,1.8);trMat.opacity=.85;
function initTradeRoutes(){
  if(typeof TRADE_ROUTES==="undefined")return;
  for(const r of TRADE_ROUTES){
    const line=makeLine(segs({type:"LineString",coordinates:r.points.map(p=>[p.lon,p.lat])},1.002),trMat,6);
    line.visible=false;
    const pts=r.points.map(p=>({...p,_v:vec(p.lat,p.lon)}));
    const g=new THREE.BufferGeometry(),pos=new Float32Array(pts.length*3),col=new Float32Array(pts.length*3),sz=new Float32Array(pts.length);
    pts.forEach((p,i)=>{pos.set([p._v.x*1.004,p._v.y*1.004,p._v.z*1.004],i*3);col.set([1,.81,.42],i*3);sz[i]=8});
    g.setAttribute("position",new THREE.BufferAttribute(pos,3));g.setAttribute("aCol",new THREE.BufferAttribute(col,3));g.setAttribute("aSize",new THREE.BufferAttribute(sz,1));
    const markers=new THREE.Points(g,voyPointsShader());markers.renderOrder=7;markers.frustumCulled=false;markers.visible=false;globe.add(markers);
    TR.push({r,line,markers,pts});
  }
}
initTradeRoutes();
function matchTradeRoute(text){
  const t=normWords(text);
  return TRADE_ROUTES.find(r=>r.keywords.some(k=>t.includes(normWords(k))));
}
function showTradeRoute(id){currentTradeRoute=TRADE_ROUTES.find(r=>r.id===id)||null;needsRedraw=true}
function clearTradeRoute(){currentTradeRoute=null;needsRedraw=true}
// on the timeline: VOYAGES layer on and the selected year inside the route's `years`
const trOnTimeline=r=>LAYERS.voyages&&r.years&&curYear()>=r.years.from&&curYear()<=r.years.to+1;
function updateTradeRoutes(){for(const o of TR){const vis=o.r===currentTradeRoute||trOnTimeline(o.r);o.line.visible=vis;o.markers.visible=vis}}
// "Near this date" row click: open the chat (if closed) and give the same reply as asking about it
async function showTradeRouteInChat(id){
  const r=TRADE_ROUTES.find(x=>x.id===id);if(!r)return;
  // opening the chat greets and surfaces the nearest NOAA event (opening its card); the user asked about
  // the route, so close that card again rather than leave an unrelated earthquake on top
  if(!chatOpen){$("openChat").classList.add("on");await openChat();if(shownEvent)clearProbe()}
  add(tradeRouteReply(r));
}
function tradeRouteReply(r){
  // flies to the midpoint of the route's points, a reasonable "show the whole thing" default
  const lats=r.points.map(p=>p.lat),lons=r.points.map(p=>p.lon);
  flyTo((Math.min(...lats)+Math.max(...lats))/2,(Math.min(...lons)+Math.max(...lons))/2,1.4);
  showTradeRoute(r.id);
  const stops=r.points.map(p=>`<div class="pc-r"><span class="mono">${esc(p.name.split(",")[0].toUpperCase())}</span></div>`).join("");
  return `${bold(r.name)} — ${esc(r.period)}.<br><br>${esc(r.summary)}<br><br><i>${esc(r.note)}</i>`
    +`<div class="pc-src mono" style="margin-top:10px">ROUTE SHOWN ON THE GLOBE</div>${stops}`
    +`<div class="pc-src mono">SOURCES</div>${r.sources.map(s=>`<a class="pc-srcl" href="${s.url}" target="_blank" rel="noopener">${esc(s.title)} ↗</a>`).join("")}`;
}

/* ---------- narrow screens: expose the timeline panel's height to CSS as --timeH ---------- */
const timeH=()=>innerWidth<=900?document.querySelector(".time").offsetHeight+12:0; // full-width at the bottom there
new ResizeObserver(()=>document.documentElement.style.setProperty("--timeH",document.querySelector(".time").offsetHeight+"px")).observe(document.querySelector(".time"));
// the nav banner wraps to two rows on narrow screens (layer bar inside it): expose its height as --navH
new ResizeObserver(()=>document.documentElement.style.setProperty("--navH",document.querySelector("nav").offsetHeight+"px")).observe(document.querySelector("nav"));

/* ---------- interaction ---------- */
let drag=null,lastMove=0,downAt=null;
// touch: one finger drags, two fingers pinch-zoom (log.md entry 23). ptrs = every pointer currently down.
const ptrs=new Map();let pinch=null;
const pinchInfo=()=>{const [p,q]=[...ptrs.values()];return {d:Math.hypot(p.x-q.x,p.y-q.y),x:(p.x+q.x)/2,y:(p.y+q.y)/2}};
const interacting=()=>drag||pinch||view.tLon!=null||Math.abs(view.tz-view.z)>0.002||Math.abs(view.vlon)+Math.abs(view.vlat)>0.01;
canvas.addEventListener("pointerdown",e=>{
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});try{canvas.setPointerCapture(e.pointerId)}catch{} // capture can fail for a pointer the browser already released
  view.tLon=view.tLat=null;view.vlon=view.vlat=0;
  if(ptrs.size===2){pinch=pinchInfo();drag=null;downAt=null;return} // second finger: switch from drag to pinch
  if(ptrs.size>2)return;
  drag={x:e.clientX,y:e.clientY};downAt={x:e.clientX,y:e.clientY,t:performance.now(),tol:e.pointerType==="touch"?10:4};canvas.classList.add("drag");
});
canvas.addEventListener("pointermove",e=>{
  if(ptrs.has(e.pointerId))ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pinch&&ptrs.size===2){const p=pinchInfo();if(pinch.d>10&&p.d>10)zoomBy(p.d/pinch.d,p.x,p.y);pinch=p;wclear();return}
  if(!drag)return;
  const k=1/Rcss/D2R*0.9; // degrees per pixel, scales with zoom
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag={x:e.clientX,y:e.clientY};
  view.lon-=dx*k;view.lat=clamp(view.lat+dy*k,-85,85);view.vlon=-dx*k;view.vlat=dy*k;lastMove=performance.now();if(dx||dy)wclear()});
function pointerEnd(e){
  ptrs.delete(e.pointerId);
  if(pinch){if(ptrs.size<2)pinch=null;
    // one finger left after a pinch: carry on dragging from where it is, without a jump or a tap
    if(ptrs.size===1){const p=[...ptrs.values()][0];drag={x:p.x,y:p.y}}else{drag=null;canvas.classList.remove("drag")}
    return}
  drag=null;downAt=null;canvas.classList.remove("drag");
}
canvas.addEventListener("pointerup",e=>{
  if(downAt&&!pinch&&Math.hypot(e.clientX-downAt.x,e.clientY-downAt.y)<downAt.tol&&performance.now()-downAt.t<400){
    view.vlon=view.vlat=0;
    const ll=invert(e.clientX*QUALITY,e.clientY*QUALITY);
    const vp=voyageAtScreen(e.clientX,e.clientY),ev=vp?null:eventAtScreen(e.clientX,e.clientY);
    if(vp)showVoyagePoint(vp);else if(ev)showEvent(ev);else if(ll){setProbe(ll[0],ll[1])}else{clearProbe();hideLocationInfo()}
  }
  pointerEnd(e)});
canvas.addEventListener("pointercancel",pointerEnd);

/* ---------- hover highlight + tooltip for country / state outlines ---------- */
let hoverCountry=null,hoverState=null,lastHoverCheck=0,tipIsEvent=false;
const geoTip=$("geoTip");
canvas.addEventListener("pointermove",e=>{
  // touch has no hover: a finger drag/pinch would otherwise leave a stale country label on screen
  if(e.pointerType==="touch"){geoTip.classList.remove("show");return}
  if(!drag)geoTip.style.transform=`translate(${e.clientX+16}px,${e.clientY+18}px)`;
  if(drag)return;
  const now=performance.now();if(now-lastHoverCheck<70)return;lastHoverCheck=now;
  // event markers take priority over country/state names in the tooltip
  const hv=voyageAtScreen(e.clientX,e.clientY),he=hv?null:eventAtScreen(e.clientX,e.clientY);canvas.style.cursor=hv||he?"pointer":"";
  if(hv){geoTip.innerHTML=voyageTip(hv);geoTip.classList.add("show");tipIsEvent=true;return}
  if(he){geoTip.innerHTML=`<b>${he.name}</b><br>${evDate(he)}`;geoTip.classList.add("show");tipIsEvent=true;return}
  if(tipIsEvent){tipIsEvent=false;geoTip.classList.remove("show");hoverCountry=hoverState=undefined}
  if(!LAYERS.borders)return;
  const ll=invert(e.clientX*QUALITY,e.clientY*QUALITY);
  let hc=null,hs=null;
  if(ll){
    const geo=GEO[activeRes]||GEO["110m"];
    hc=geo.countries?featureAt(geo.countries.features,ll[0],ll[1]):null;
    const sg=GEO_STATES["50m_states"]||GEO_STATES["110m_states"];if(sg)hs=featureAt(sg.features,ll[0],ll[1]);
  }
  if(hc!==hoverCountry||hs!==hoverState){
    hoverCountry=hc;hoverState=hs;needsRedraw=true;
    if(hs){geoTip.innerHTML=`<b>${hs.properties.name}</b><br>${hs.properties.admin||(hc?hc.properties.name:"")}`;geoTip.classList.add("show")}
    else if(hc){geoTip.innerHTML=`<b>${hc.properties.name}</b>`;geoTip.classList.add("show")}
    else geoTip.classList.remove("show");
  }
});
canvas.addEventListener("pointerleave",()=>{if(hoverCountry||hoverState){hoverCountry=hoverState=null;needsRedraw=true}geoTip.classList.remove("show")});
function zoomBy(f,mx,my){
  const nz=clamp(view.tz*f,ZMIN,ZMAX);
  if(mx!=null){ // zoom toward the cursor: nudge the view centre toward the point under it
    const ll=invert(mx*QUALITY,my*QUALITY);
    if(ll&&nz>view.tz){const t=1-view.tz/nz;
      let dl=((ll[0]-view.lon+540)%360)-180;view.lon+=dl*t;view.lat=clamp(view.lat+(ll[1]-view.lat)*t,-85,85)}
  }
  view.tz=nz;wclear();
}
canvas.addEventListener("wheel",e=>{e.preventDefault();zoomBy(Math.exp(-e.deltaY*0.0015),e.clientX,e.clientY)},{passive:false});
canvas.addEventListener("dblclick",e=>zoomBy(2,e.clientX,e.clientY));
function resize(){drawStars();layout();needsRedraw=true}
addEventListener("resize",resize);

/* ---------- layer bar ---------- */
document.querySelectorAll("[data-layer]").forEach(b=>{b.classList.toggle("on",LAYERS[b.dataset.layer]);
  b.onclick=()=>{const k=b.dataset.layer;LAYERS[k]=!LAYERS[k];b.classList.toggle("on",LAYERS[k]);if(k==="wind"){wclear();P.n=0}if(k==="voyages"&&!LAYERS.voyages&&shownVoyage)clearProbe();if(k==="voyages")update();needsRedraw=true}});
$("zIn").onclick=()=>zoomBy(1.6);$("zOut").onclick=()=>zoomBy(1/1.6);
$("zReset").onclick=()=>{view.tz=1;flyTo(12,18);clearProbe()};
addEventListener("keydown",e=>{if(e.target.tagName==="INPUT"&&e.target.type!=="range")return;if(e.key==="+"||e.key==="=")zoomBy(1.4);if(e.key==="-")zoomBy(1/1.4)});

/* ---------- drawing: update uniforms / visibility, then one WebGL render ---------- */
let needsRedraw=true;
const show=(o,v)=>{if(o)o.visible=v};
function renderGlobe(t){
  setRot();
  globe.matrix.set(r00,r01,r02,0, r10,r11,r12,0, r20,r21,r22,0, 0,0,0,1);globe.matrixWorldNeedsUpdate=true;
  const Z=view.z;
  // resolution switching by zoom (the GPU no longer needs the old "110m while dragging" downgrade)
  let res=Z<2.2?"110m":"50m";
  if(Z>7){requestHiRes();if(GEO["10m"])res="10m"}
  activeRes=res;
  const dotA=1-smoothstep(1.25,2.1,Z), htA=1-dotA;
  // body, atmosphere
  bodyMat.uniforms.uHt.value=htA;
  atmoMat.uniforms.uAtmo.value=R<Math.hypot(W,H)?1:0;
  // land dots at low zoom, lights-only dots over the vector map at high zoom
  dotUniforms.uTime.value=t;
  dotUniforms.uBaseD.value=2.5*Math.max(1,Math.sqrt(Z))*clamp(baseR/320,.5,1); // smaller dots on a smaller (phone) globe, so they don't merge into a bright fill
  dots.visible=dotA>0.01;dots.material.uniforms.uAlpha.value=dotA;
  // graticule
  const step=Z<2?10:Z<5?5:Z<12?2:1;
  for(const s of [10,5,2,1])show(s===step&&LAYERS.grid?gridLine(s):GRID[s],s===step&&LAYERS.grid);
  MAT.grid.opacity=Z<2?.19:.13;gridBack.visible=LAYERS.grid&&Z<1.6;
  // coastlines + country borders for the active resolution only
  for(const k in MAPL)if(k!==res){const m=MAPL[k];show(m.coastGlow,false);show(m.coast,false);show(m.borders,false)}
  const ml=mapLines(res);
  const coastA=0.15+0.65*smoothstep(1,2.2,Z);
  MAT.coastGlow.opacity=coastA*.22;MAT.coast.opacity=coastA;show(ml.coastGlow,true);show(ml.coast,true);
  show(ml.borders,LAYERS.borders);MAT.borders.opacity=0.06+0.32*smoothstep(1,3,Z);
  // dashes are in scene units (1 unit = Rcss CSS px), so rescale them to stay 4px/3px on screen
  MAT.borders.dashSize=4/Rcss;MAT.borders.gapSize=3/Rcss;MAT.states.dashSize=3/Rcss;MAT.states.gapSize=2/Rcss;
  // state/province borders past 2x zoom
  const sk=statesKeyFor(res),showStates=LAYERS.borders&&Z>2;
  for(const k in STATEL)if(k!==sk)show(STATEL[k],false);
  if(showStates)show(stateLines(sk),true);else show(STATEL[sk],false);
  MAT.states.opacity=smoothstep(2,4,Z)*.3;
  // hover outlines
  syncHoverLines();
  show(hoverStateLine,LAYERS.borders&&Z>2);show(hoverCountryLine,LAYERS.borders);
  updateEventUniforms(Z);updateVoyages(Z);updateTradeRoutes();
  renderer.render(scene,camera);
}

/* ---------- loop ---------- */
let lastT=performance.now(),lastDraw=0;
function frame(now){
  requestAnimationFrame(frame);
  const active=interacting()||LAYERS.wind||needsRedraw;
  if(!active&&now-lastDraw<32)return;       // idle cap ~30fps
  if(LAYERS.wind&&!interacting()&&now-lastDraw<30)return;
  const dt=Math.min((now-lastT)/1000,0.05);lastT=now;lastDraw=now;const t=now/1000;needsRedraw=false;
  if(!drag){
    if(view.tLon!=null){
      let d=((view.tLon-view.lon+540)%360)-180;view.lon+=d*Math.min(1,dt*3);view.lat+=(view.tLat-view.lat)*Math.min(1,dt*3);
      if(Math.abs(d)<0.05&&Math.abs(view.tLat-view.lat)<0.05){view.tLon=view.tLat=null;wclear()}
    }else{
      view.lon+=view.vlon;view.lat=clamp(view.lat+view.vlat,-85,85);view.vlon*=0.9;view.vlat*=0.9;
      if(Math.abs(view.vlon)+Math.abs(view.vlat)>0.01)wclear();
      // gentle auto-spin only at overview zoom, like a screensaver
      else if(!probe&&view.z<1.3) view.lon+=dt*2.2;
    }
  }
  const pz=view.z;view.z+=(view.tz-view.z)*Math.min(1,dt*7);if(Math.abs(view.tz-view.z)<0.001)view.z=view.tz;
  if(view.z!==pz)updateScale();
  renderGlobe(t);
  stepWind();
  // overlays that sit on top of the canvas
  if(probe){const q=rot(probe.v),x=innerWidth/2+q.x*Rcss,y=innerHeight/2-q.y*Rcss;
    const pe=$("probe");pe.style.transform=`translate(${x}px,${y}px)`;pe.style.opacity=q.z>0.05?1:0;
    pe.classList.toggle("flipx",x>innerWidth-250);pe.classList.toggle("flipy",y>innerHeight-timeH()-260);
    // keep the whole card on screen (tall voyage cards, phones): nudge it back inside the free area
    const pc=$("probeCard"),w=pc.offsetWidth,h=pc.offsetHeight,top=document.querySelector("nav").offsetHeight+8,bot=innerHeight-timeH()-8;
    const L=pe.classList.contains("flipx")?x-18-w:x+18,T=pe.classList.contains("flipy")?y-18-h:y+18;
    pc.style.translate=`${Math.round(clamp(L,8,Math.max(8,innerWidth-8-w))-L)}px ${Math.round(clamp(T,top,Math.max(top,bot-h))-T)}px`}
  $("zLbl").textContent=view.z<10?view.z.toFixed(1)+"×":Math.round(view.z)+"×";
  $("coords").innerHTML=`CAM&nbsp;&nbsp;LAT ${view.lat.toFixed(2)}°&nbsp;&nbsp;LON ${(((view.lon+540)%360)-180).toFixed(2)}°&nbsp;&nbsp;ZOOM ${view.z.toFixed(1)}×<br>DRAG TO ROTATE · SCROLL / DOUBLE-CLICK TO ZOOM · CLICK TO PROBE`;
}

/* =====================================================================
   UI: timeline, stats, regions
   ===================================================================== */
const yearEl=$("year"),monthEl=$("month"),dayEl=$("day");
const hist=$("hist");
// default range matches the "Modern" era card (1900-Today) below, so the dial and the era
// strip agree from first load instead of the dial showing its own separate 1990-2026 default
let yearMin=1900,yearMax=new Date().getUTCFullYear(); // "Today" end of the Modern era (was fixed at 2026)
function rebuildHist(min,max){
  hist.innerHTML="";
  const span=max-min,bars=Math.max(1,Math.min(span,40)),stepSize=Math.max(1,Math.round(span/bars)),counts=[];
  for(let y=min;y<=max;y+=stepSize){
    const i=document.createElement("i");
    // bar height = how many NOAA events fall in this slice of the dial (square-root scaled)
    const end=Math.min(y+stepSize,max+1); // the last bar stops at the dial's end year
    const n=EV.length?EV.reduce((c,e)=>c+(e._y>=y&&e._y<end?1:0),0):0;
    counts.push([i,n]);
    i.title=`${yearStr(y)}${stepSize>1?"–"+yearStr(Math.min(max,y+stepSize-1)):""}: ${fmt(n)} NOAA event${n===1?"":"s"}`;i.dataset.y=y;
    i.onclick=()=>{S.y=y;update()};
    hist.appendChild(i);
  }
  const maxN=Math.max(1,...counts.map(c=>c[1]));for(const [i,n] of counts)i.style.height=(n?12+88*Math.sqrt(n/maxN):4)+"%";
}
function niceStep(raw){
  if(raw<=0)return 1;
  const mag=Math.pow(10,Math.floor(Math.log10(raw)));
  for(const n of [1,2,5,10])if(raw<=n*mag)return n*mag;
  return 10*mag;
}
function rebuildTicks(min,max){
  const el=$("yearTicks");if(!el)return;el.innerHTML="";
  const step=niceStep((max-min)/4);
  const ticks=[min];let y=min+step;
  while(y<max){ticks.push(y);y+=step}
  ticks.push(max);
  el.innerHTML=ticks.map(y=>`<span>${yearStr(y)}</span>`).join("");
}
rebuildHist(yearMin,yearMax);rebuildTicks(yearMin,yearMax);

/* ---------- historical era strip: clicking an era re-scopes the whole year dial to its real range ---------- */
const ERAS=[
  {k:"ANCIENT",range:"3000 BCE – 500 BCE",event:"Pyramids of Giza · c. 2500 BCE",ymin:-3000,ymax:-500,anchor:-2500,
   icon:'<svg viewBox="0 0 24 24"><path d="M12 4 L21 20 H3 Z"/><path d="M8 20 V15 M12 20 V11 M16 20 V15"/></svg>'},
  {k:"CLASSICAL",range:"500 BCE – 500 CE",event:"Fall of the Western Roman Empire · 476 CE",ymin:-500,ymax:500,anchor:476,
   icon:'<svg viewBox="0 0 24 24"><path d="M4 9 L12 4 L20 9 M3 20 H21 M5 9 V20 M9 9 V20 M15 9 V20 M19 9 V20"/></svg>'},
  {k:"MEDIEVAL",range:"500 – 1500",event:"Magna Carta Signed · 1215",ymin:500,ymax:1500,anchor:1215,
   icon:'<svg viewBox="0 0 24 24"><path d="M4 21 V11 H8 V21 M16 21 V11 H20 V21 M8 17 H16 M5 11 V7 H6.5 V11 M17.5 11 V7 H19 V11 M9.5 11 L12 5 L14.5 11"/></svg>'},
  {k:"RENAISSANCE",range:"1500 – 1700",event:"Printing Press Invented · c. 1450",ymin:1500,ymax:1700,anchor:1600,
   icon:'<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="8" ry="6"/><circle cx="9" cy="10.5" r=".8"/><circle cx="14.5" cy="9.5" r=".8"/><circle cx="15" cy="13.5" r=".8"/><circle cx="10" cy="14.5" r=".8"/></svg>'},
  {k:"INDUSTRIAL",range:"1700 – 1900",event:"Steam Engine Developed · c. 1769",ymin:1700,ymax:1900,anchor:1769,
   icon:'<svg viewBox="0 0 24 24"><path d="M3 20 H21 M5 20 V12 H19 V20 M8 12 V8 H10 V12 M13 12 V7 H15 V12 M5 15 H19 M3 9 L5.5 6.5"/></svg>'},
  {k:"MODERN",range:"1900 – Today",event:"Moon Landing · 1969",ymin:1900,ymax:new Date().getUTCFullYear(),anchor:1969,
   icon:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><path d="M4.5 10 H19.5 M4.5 14 H19.5 M12 5 C9 8 9 16 12 19 C15 16 15 8 12 5Z"/></svg>'},
];
const erasRow=$("erasRow");
erasRow.innerHTML=ERAS.map((e,i)=>`<button class="era mono" data-i="${i}">${e.icon}<b>${e.k}</b><span class="rng">${e.range}</span><span class="evt">${e.event}</span></button>`).join("");
erasRow.querySelectorAll(".era").forEach(b=>b.onclick=()=>{
  const e=ERAS[+b.dataset.i];
  yearMin=e.ymin;yearMax=e.ymax;yearEl.min=yearMin;yearEl.max=yearMax;
  rebuildHist(yearMin,yearMax);rebuildTicks(yearMin,yearMax);
  S.y=e.anchor;update();
});
function markEra(){
  let idx=ERAS.findIndex(e=>S.y>=e.ymin&&S.y<=e.ymax);
  if(idx<0)idx=S.y<ERAS[0].ymin?0:ERAS.length-1;
  erasRow.querySelectorAll(".era").forEach((b,i)=>b.classList.toggle("now",i===idx));
}
const erasTab=$("erasTab"),erasWrap=$("erasWrap");let erasOpen=false;
erasTab.onclick=()=>{erasOpen=!erasOpen;erasWrap.classList.toggle("open",erasOpen);erasTab.textContent=(erasOpen?"▼":"▲")+" HISTORICAL ERAS"};
// pinned "pull tab" buttons (see .sideTab in style.css) that slide a whole fixed-position panel off
// past the right edge of the screen and back -- same open/close idea as erasTab/erasWrap, but for
// panels anchored on the right instead of the bottom, so "collapse" means "gone, not just shorter."
function sideTab(tabId,panelId,label){
  const tab=$(tabId),panel=$(panelId);let open=true;
  const setText=()=>tab.textContent=`${open?"▸":"◂"} ${label}`;
  setText();
  tab.onclick=()=>{open=!open;panel.classList.toggle("closed",!open);setText()};
}
sideTab("panelTab","panel","NOAA EVENTS");
sideTab("timeTab","timePanel","TIMELINE");
/* ---------- left-panel stats + "near this date" list: real numbers only (log.md entry 27) ---------- */
function updateRealStats(){
  if(EV.length){
    const Y=curYear(),w=evWindow(),near=searchEvents({from:Y-w,to:Y+w,exact:true,limit:1e6});
    $("stNear").textContent=fmt(near.length);$("stNearSub").textContent=`±${w<10?w.toFixed(0):Math.round(w)} yrs`;
    $("stEra").textContent=fmt(searchEvents({from:yearMin,to:yearMax,limit:1e6}).length);
    const vRows=VOY.filter(voyVisible).map(o=>`<div class="region" data-voyage="${o.v.id}"><div class="r"><b style="background:#ffe2a8;border-radius:2px;transform:rotate(45deg)"></b>${o.v.name}<span class="mono">${o.v.from.y}</span></div><div class="rsub">${o.v.summary.split(".")[0]}</div></div>`).join("");
    const trRows=(typeof TRADE_ROUTES==="undefined"?[]:TRADE_ROUTES.filter(trOnTimeline)).map(r=>`<div class="region" data-route="${r.id}"><div class="r"><b style="background:#ffcf6b;border-radius:2px;transform:rotate(45deg)"></b>${esc(r.name.replace(/ \(.*\)$/,""))}<span class="mono">${yearStr(r.years.from)}–${yearStr(r.years.to)}</span></div><div class="rsub">Trade route · schematic line through its main hubs</div></div>`).join("");
    const nRoutes=(vRows.match(/data-voyage/g)||[]).length+(trRows.match(/data-route/g)||[]).length;
    $("nearList").innerHTML=vRows+trRows+near.slice(0,Math.max(2,5-nRoutes)).map(e=>`<div class="region" data-id="${e.id}"><div class="r"><b style="background:rgb(${EV_TYPES[e.t].color.map(c=>c*255|0)})"></b>${e.name.replace(/ · .*/,"")}<span class="mono">${e.y<0?yearStr(e.y):e.y}</span></div><div class="rsub">${e.place||e.country||""}${evDeaths(e)?` · ${evDeaths(e)} deaths`:""}</div></div>`).join("")||'<div class="rsub" style="padding:6px 2px">No significant NOAA events within this window.</div>';
    $("nearList").querySelectorAll(".region").forEach(r=>r.onclick=()=>r.dataset.voyage?showVoyageById(r.dataset.voyage):r.dataset.route?showTradeRouteInChat(r.dataset.route):showEventById(r.dataset.id));
  }
  // strongest 10 m wind anywhere in the loaded NOAA field (so "—" when there's no real wind for the date)
  if(WIND.u){let best=0,bi=0;const U=WIND.u.values,V=WIND.v.values;for(let i=0;i<U.length;i++){const s=U[i]*U[i]+V[i]*V[i];if(s>best){best=s;bi=i}}
    const lat=WIND.u.la1-Math.floor(bi/WIND.u.ni)*WIND.u.dj,lon=((bi%WIND.u.ni)*WIND.u.di+180)%360-180;
    $("stWind").textContent=`${Math.round(Math.sqrt(best)*3.6)}`;$("stWindSub").textContent=`km/h · ${Math.abs(lat).toFixed(0)}°${lat>=0?"N":"S"} ${Math.abs(lon).toFixed(0)}°${lon>=0?"E":"W"}`;}
  else{$("stWind").textContent="—";$("stWindSub").textContent="no data";}
}
function setFill(el){el.style.setProperty("--p",((el.value-el.min)/(el.max-el.min)*100)+"%")}
function fmt(n){return n.toLocaleString("en-US")}
function update(){
  S.d=Math.min(S.d,dim(S.y,S.m));
  yearEl.min=yearMin;yearEl.max=yearMax;yearEl.value=S.y;monthEl.value=S.m;dayEl.max=dim(S.y,S.m);dayEl.value=S.d;$("dMax").textContent=dayEl.max;
  [yearEl,monthEl,dayEl].forEach(setFill);
  $("yLbl").textContent=yearStr(S.y);$("mLbl").textContent=MONTHS[S.m-1];$("dLbl").textContent=S.d;
  $("dateTxt").textContent=`${MONTHS_LONG[S.m-1]} ${S.d}, ${yearStr(S.y)}`;
  $("dow").textContent=DOW[makeDate(S.y,S.m,S.d).getDay()];
  $("ctx").textContent=`CONTEXT · ${MONTHS[S.m-1]} ${S.d} ${yearStr(S.y)}`;
  [...hist.children].forEach(b=>b.classList.toggle("a",+b.dataset.y===S.y));
  markEra();
  $("sYears").textContent=`${yearStr(yearMin)}–${yearStr(yearMax)}`;
  updateRealStats();
  scheduleWind();
  if(shownEvent)showEvent(shownEvent);else if(shownVoyage)showVoyagePoint(shownVoyage.ship&&!shownVoyage.o.shipAt?{o:shownVoyage.o,p:{...shownVoyage.o.P[shownVoyage.o.v.focus.point]}}:shownVoyage);else if(probe)showLocationInfo(probe.lat,probe.lon);
  onDateChange();
}
yearEl.oninput=()=>{S.y=+yearEl.value;update()};
monthEl.oninput=()=>{S.m=+monthEl.value;update()};
dayEl.oninput=()=>{S.d=+dayEl.value;update()};

// play controls
const SPEEDS=[[1,"1 DAY"],[7,"1 WEEK"],[30,"1 MONTH"],[365,"1 YEAR"]];let spd=0,playing=null;
function step(days){const dt=makeDate(S.y,S.m,S.d+days);let y=dt.getFullYear();if(y>yearMax||y<yearMin){stop();return}S.y=y;S.m=dt.getMonth()+1;S.d=dt.getDate();update()}
function stop(){clearInterval(playing);playing=null;$("playBtn").classList.remove("on");$("playBtn").textContent="▶"}
$("playBtn").onclick=()=>{if(playing)return stop();playing=setInterval(()=>step(SPEEDS[spd][0]),180);$("playBtn").classList.add("on");$("playBtn").textContent="❚❚"};
$("fwd").onclick=()=>{spd=(spd+1)%SPEEDS.length;$("spd").textContent=SPEEDS[spd][1]+" / TICK"};
$("back").onclick=()=>step(-30);
addEventListener("keydown",e=>{if(e.target.tagName==="INPUT"&&e.target.type!=="range")return;
  if(e.key===" "){e.preventDefault();$("playBtn").click()} if(e.key==="ArrowRight")step(1); if(e.key==="ArrowLeft")step(-1)});

/* =====================================================================
   AI CHAT — two answer sources, picked per question:
   1. NOAA NCEI real events (earthquakes/eruptions/tsunamis, see the "REAL
      EVENTS" section above): rule-based parseQuestion() -> searchEvents().
      $0, instant, and can't hallucinate — it only ever returns real
      records. Used whenever a question clearly names a disaster type
      (quake/eruption/tsunami) or a known volcano (see getAIResponse).
   2. Everything else: a real LLM (Groq, see api/chat.js), grounded only by
      the clicked place/date context sent alongside the question. No
      retrieval step for this path — general knowledge has no equivalent
      to NOAA's dataset to check against, so this path can state something
      wrong with full confidence; accepted deliberately (log.md entry 16).
   ===================================================================== */
const msgs=$("msgs");let chatOpen=false,lastChatDate="",lastChatLocKey="";
let chatLoc=null; // {name, country, state, lat, lon} — set by setProbe()
let chatHistory=[]; // [{role,content},...] sent to /api/chat for short-term multi-turn context
let currentEvent=null; // the NOAA event currently in view in the chat (card shown / discussed)
function add(html,cls="bot",who="TERRA AI"){
  const w=document.createElement("div");w.className="who mono"+(cls==="user"?" me":"");w.textContent=who+" · "+new Date().toTimeString().slice(0,5);
  const m=document.createElement("div");m.className="m "+cls;m.innerHTML=html;msgs.append(w,m);msgs.scrollTop=msgs.scrollHeight;return m}
function typing(ms){return new Promise(r=>{const t=document.createElement("div");t.className="typing";t.innerHTML="<i></i><i></i><i></i>";msgs.appendChild(t);msgs.scrollTop=msgs.scrollHeight;setTimeout(()=>{t.remove();r()},ms)})}
function chips(list){const c=document.createElement("div");c.className="chips";
  list.forEach(([label,fn],i)=>{const b=document.createElement("button");b.className="chip"+(i===0?" p":"");b.textContent=label;b.onclick=()=>{c.remove();ask(label,fn)};c.appendChild(b)});
  msgs.appendChild(c);msgs.scrollTop=msgs.scrollHeight}
const ds=()=>`${MONTHS_LONG[S.m-1]} ${S.d}, ${yearStr(S.y)}`;
const bold=s=>`<b style="color:#fff">${s}</b>`;

function setChatLocation(name,lat,lon){
  chatLoc={name,country:countryInfoAt(lat,lon)?.name||null,state:stateInfoAt(lat,lon)?.properties?.name||null,lat,lon};
  if(chatOpen)return maybeGreet();
}
function placeLabel(){return chatLoc?(chatLoc.country?`${chatLoc.name}, ${chatLoc.country}`:chatLoc.name):null}

// one event as a chat card (same look as the old sample-event card)
function evCard(e){
  const facts=[
    e.t==="eq"&&e.mag!=null?[e.mag.toFixed(1),"MAGNITUDE"]:null, e.t==="vo"&&e.vei!=null?[e.vei,"VEI"]:null,
    e.t==="ts"&&e.wh!=null?[e.wh+" m","MAX WAVE"]:null, evDeaths(e)?[evDeaths(e),"DEATHS"]:null, evDamage(e)?[evDamage(e),"DAMAGE"]:null,
  ].filter(Boolean).slice(0,3);
  return `<div class="ev"><div class="k mono"><span>◆ ${EV_TYPES[e.t].label.toUpperCase()}</span><i>NOAA NCEI</i></div><h4>${e.name}</h4>
    <div class="loc mono">${(e.country||e.place||"").toUpperCase()} · ${evDate(e).toUpperCase()}</div>
    ${facts.length?`<div class="facts">${facts.map(([v,l])=>`<div><b>${v}</b><span class="mono">${l}</span></div>`).join("")}</div>`:""}</div>`;
}
// clickable list of events; clicking jumps the timeline + globe to that event
const evList=list=>`<div class="evlist">${list.map(e=>`<button class="evi" onclick="showEventById('${e.id}')">${e.name}<small>${evDate(e)}${evDeaths(e)?` · ${evDeaths(e)} deaths`:""}</small></button>`).join("")}</div>`;

// Shows the most significant NOAA event near the selected date as a bridge into the event-search
// feature, if the dataset has loaded and has anything nearby. Called after greet() and (if the
// dataset was still loading when the chat first opened) from initEvents() once it's ready.
async function surfaceNearestEvent(){
  if(!EV.length)return;
  const Y=curYear(),w=evWindow(),top=searchEvents({from:Y-w,to:Y+w,exact:true,limit:1});
  if(!top.length)return;
  const e=currentEvent=top[0];
  await typing(500);
  add(`The most significant natural disaster NOAA has on record within ±${Math.round(w)} years of this date:${evCard(e)}`);
  showEvent(e);
  chips([["Tell me more",more],["Show it up close",showIt],["What else happened around then?",other]]);
}
async function greet(isDateChange){
  lastChatDate=ds();lastChatLocKey=chatLoc?`${chatLoc.name}|${chatLoc.lat}|${chatLoc.lon}`:"";
  chatHistory=[];currentEvent=null; // fresh grounding context — don't drag old Q&A into a new place/date
  const place=placeLabel();
  $("ctx").textContent=place?`CONTEXT · ${place.toUpperCase()} · ${ds()}`:"CONTEXT · —";
  await typing(500);
  add(place
    ? (isDateChange
        ? `The date changed — now on ${bold(ds())}, still at ${bold(place)}.`
        : `Welcome to ${bold(place)}, on ${bold(ds())}. Ask me anything about this place and time.`)
    : "Click anywhere on the globe to set a location, then ask me anything about it.");
  await surfaceNearestEvent();
}
function maybeGreet(){
  const key=chatLoc?`${chatLoc.name}|${chatLoc.lat}|${chatLoc.lon}`:"";
  if(key&&key!==lastChatLocKey)return greet(false);
}
async function ask(text,fn){add(text,"user","YOU");await typing(500);if(fn){await fn()}else{add(await getAIResponse(text))}}
async function more(){
  const e=currentEvent;if(!e)return;
  const linked=[e.eq,e.vo,e.tsu].map(id=>EV_BY_ID.get(id)).filter(Boolean);
  const bits=[];
  if(e.t==="eq")bits.push(`magnitude ${e.mag!=null?e.mag.toFixed(1):"unknown"}${e.depth!=null?` at ${e.depth} km depth`:""}${e.mmi?`, shaking intensity MMI ${e.mmi}`:""}`);
  if(e.t==="vo")bits.push(`${e.volcano} (${e.kind||"volcano"}${e.elev!=null?`, ${fmt(e.elev)} m`:""})${e.vei!=null?`, Volcanic Explosivity Index ${e.vei}`:""}`);
  if(e.t==="ts")bits.push(`caused by: ${(e.cause||"unknown").toLowerCase()}${e.wh!=null?`, waves up to ${e.wh} m`:""}${e.runups?`, observed at ${e.runups} sites`:""}`);
  if(evDeaths(e))bits.push(`${evDeaths(e)} deaths${e.injuries!=null?`, ${fmt(e.injuries)} injured`:""}`);
  if(evDamage(e))bits.push(`damage ${evDamage(e)}${e.houses!=null?`, ${fmt(e.houses)} homes destroyed`:""}`);
  add(`${bold(e.name)} · ${evDate(e)}<br><br>${bits.map(b=>"• "+b).join("<br>")}`+
    (linked.length?`<br><br>Linked events in NOAA's records:${evList(linked)}`:"")+
    `<br><a href="${evUrl(e)}" target="_blank" rel="noopener" style="color:#9fe9ff">Full NOAA NCEI record ↗</a>`);
  chips([["Show it up close",showIt],["What else happened around then?",other]]);
}
async function showIt(){const e=currentEvent;if(!e)return;showEvent(e);flyTo(e.lat,e.lon,5);
  add(`Zoomed in on ${bold(e.place||e.name)}. Click other markers for their details, or scrub the timeline to see what came before and after.`);
  chips([["Tell me more",more],["Zoom back out",async()=>{view.tz=1;add("Done, back to the full view.")}]]);}
async function other(){
  const Y=curYear(),w=evWindow(),list=searchEvents({from:Y-w,to:Y+w,exact:true,limit:7}).filter(e=>e!==currentEvent).slice(0,6);
  if(!list.length){add(`Nothing else significant within ±${Math.round(w)} years in NOAA's records.`);return}
  add(`Other significant events within ±${Math.round(w)} years of ${bold(ds())}:${evList(list)}`);
}

/* ---------- rule-based question answering over the NOAA events: $0, instant, can't hallucinate ----------
   Turns a question into a searchEvents() call. getAIResponse() only takes this path when the question
   clearly names a disaster type or a known volcano (see disasterIntent below) — a bare year/country/
   sort word alone ("who was governor in 2010") is too weak a signal and routes to the LLM instead. */
// matched as whole words against the normalised question (lower-case, punctuation -> spaces)
const COUNTRY_ALIASES={"united states":"USA","america":"USA","usa":"USA","u s":"USA","britain":"UK","united kingdom":"UK","england":"UK","uk":"UK"};
const normWords=s=>" "+s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()+" ";
function parseQuestion(q){
  const t=" "+q.toLowerCase().replace(/[?!]/g," ")+" ",tw=normWords(q),f={};
  const types=[];if(/quake|seismic/.test(t))types.push("eq");if(/volcan|erupt/.test(t))types.push("vo");if(/tsunami|tidal wave/.test(t))types.push("ts");
  if(types.length)f.types=types;
  if(/deadl|most deaths|killed|fatal|death toll/.test(t))f.sort="deaths";
  else if(/biggest|largest|strongest|most powerful|highest magnitude|most explosive|tallest/.test(t))f.sort="size";
  else if(/first|earliest|oldest/.test(t))f.sort="date";
  else if(/latest|most recent|recent|last /.test(t))f.sort="recent";
  // time: "between 1800 and 1850", "1990s", "1900s" (century), "19th century", "500 bce", "in 1906"
  let m;
  if((m=t.match(/(?:between|from)\s+(\d{1,4})\s*(bce|bc)?\s+(?:and|to|-)\s+(\d{1,4})\s*(bce|bc)?/))){
    f.from=m[2]?-+m[1]:+m[1];f.to=m[4]?-+m[3]:+m[3];if(f.from>f.to)[f.from,f.to]=[f.to,f.from];
  }else if((m=t.match(/(\d{1,2})(?:st|nd|rd|th)\s+century\s*(bce|bc)?/))){
    const n=+m[1];[f.from,f.to]=m[2]?[-n*100,-(n-1)*100-1]:[(n-1)*100+1,n*100];
  }else if((m=t.match(/\b(\d{3,4})s\b/))){
    const y=+m[1];[f.from,f.to]=y%100===0?[y,y+99]:[y,y+9];
  }else if((m=t.match(/\b(\d{1,4})\s*(bce|bc)\b/))){f.from=f.to=-+m[1]}
  else if((m=t.match(/\b(1\d{3}|20[0-2]\d|\d{3})\b/))){f.from=f.to=+m[1]}
  else if(/ever|all time|in history|recorded|of all/.test(t)){f.from=-1e9;f.to=1e9}
  // place: a country name from the data (or a common alias), else a volcano / place name
  const countries=[...new Set(EV.map(e=>e.country).filter(Boolean))];
  for(const [a,c] of Object.entries(COUNTRY_ALIASES))if(tw.includes(" "+a+" ")){f.country=c;break}
  if(!f.country){const hit=countries.filter(c=>tw.includes(normWords(c))).sort((a,b)=>b.length-a.length)[0];if(hit)f.country=hit}
  if(!f.country){const names=[...new Set(EV.filter(e=>e.volcano).map(e=>e.volcano.toLowerCase()))].filter(n=>n.length>3);
    const v=names.find(n=>tw.includes(normWords(n)));if(v)f.text=v}
  f.around=/around (then|this|that)|this (year|date|era|time)|at the time|back then|happened (then|that|this)/.test(t);
  f.understood=!!(f.types||f.sort||f.from!=null||f.country||f.text||f.around);
  return f;
}
function describeFilter(f,total,shown){
  const kind=f.types?f.types.map(x=>({eq:"earthquakes",vo:"volcanic eruptions",ts:"tsunamis"})[x]).join(" and "):"events";
  const when=f.from==null?"":f.from<-1e8?" in all of NOAA's records":!Number.isInteger(f.from)?` within ±${Math.round(evWindow())} years of ${ds()}`:f.from===f.to?` in ${yearStr(f.from)}`:` from ${yearStr(f.from)} to ${yearStr(f.to)}`;
  const where=f.country?` in ${f.country}`:f.text?` matching “${f.text}”`:"";
  const order=f.sort==="deaths"?"deadliest":f.sort==="size"?(f.types&&f.types.length===1?{eq:"strongest",vo:"most explosive",ts:"highest-wave"}[f.types[0]]:"largest"):f.sort==="date"?"earliest":f.sort==="recent"?"most recent":"most significant";
  return `The ${shown} ${order} ${kind}${where}${when}${total>shown?` (of ${fmt(total)} matches)`:""}:`;
}
async function searchEventsReply(q){
  const f=parseQuestion(q);
  let exact=false;
  if(f.from==null){if(f.around){const Y=curYear(),w=evWindow();f.from=Y-w;f.to=Y+w;exact=true}else{f.from=-1e9;f.to=1e9}}
  const run=()=>searchEvents({from:f.from,to:f.to,exact,types:f.types,country:f.country,text:f.text,sort:f.sort==="recent"?"date":f.sort||"sig",limit:1e6});
  let all=run(),widened="";
  if(!all.length&&f.from===f.to&&f.from>-1e8){const y=f.from,w=Math.max(10,Math.round(evWindow()));f.from=y-w;f.to=y+w;all=run();
    widened=`Nothing is recorded for ${yearStr(y)} itself, so I widened the search to ±${w} years. `}
  if(f.sort==="recent")all.reverse();
  if(!all.length)return `No matching events in NOAA's records${f.country?` for ${f.country}`:""}${f.from>-1e8?` between ${yearStr(f.from)} and ${yearStr(f.to)}`:""}. Try a wider time range.`;
  const top=all.slice(0,6),caption=widened+describeFilter(f,all.length,top.length);
  currentEvent=top[0];showEventById(top[0].id);
  return `${caption}${evList(top)}I've jumped the globe and timeline to the first one.`;
}
/* ---------- the LLM's tool: search_events -> searchEvents() (log.md entry 21) ----------
   api/chat.js offers Groq's model one tool over the NOAA records. The records live here in the
   browser, so when the model calls it, the server hands the call back and we run it here. */
const TOOL_TYPES={earthquake:"eq",volcano:"vo",tsunami:"ts"};
function normCountry(c){
  if(!c)return null;const n=normWords(c);
  for(const [a,v] of Object.entries(COUNTRY_ALIASES))if(n===" "+a+" ")return v;
  return [...new Set(EV.map(e=>e.country).filter(Boolean))].find(x=>normWords(x)===n)||c;
}
function toolRecord(e){ // compact, model-friendly view of one event (no internal fields)
  const linked=[e.eq,e.vo,e.tsu].map(id=>EV_BY_ID.get(id)).filter(Boolean).map(x=>x.name);
  const r={id:e.id,kind:EV_TYPES[e.t].label,name:e.name,date:evDate(e),place:e.place,country:e.country,lat:e.lat,lon:e.lon,
    magnitude:e.mag,depth_km:e.depth,mmi:e.mmi,vei:e.vei,max_wave_m:e.wh,cause:e.cause,
    deaths:evDeaths(e),injuries:e.injuries,missing:e.missing,damage:evDamage(e),homes_destroyed:e.houses,linked_events:linked.length?linked:undefined};
  for(const k in r)if(r[k]==null)delete r[k];return r;
}
function runEventTool(args){
  if(!EV.length)return {error:"NOAA records are still loading; answer without them and say so."};
  const types=Array.isArray(args.types)?args.types.map(t=>TOOL_TYPES[t]).filter(Boolean):null;
  const near=Number.isFinite(args.near_lat)&&Number.isFinite(args.near_lon)?{lat:args.near_lat,lon:args.near_lon,km:Math.min(5000,args.near_km||500)}:null;
  const sort={deaths:"deaths",size:"size",date:"date",recent:"date"}[args.sort]||"sig";
  const all=searchEvents({from:Number.isFinite(args.from_year)?args.from_year:-1e9,to:Number.isFinite(args.to_year)?args.to_year:1e9,
    types:types&&types.length?types:null,country:normCountry(args.country),text:args.text||null,near,sort,limit:1e6});
  if(args.sort==="recent")all.reverse();
  const n=Math.max(1,Math.min(10,args.limit|0||6));
  return {total_matches:all.length,returned:Math.min(n,all.length),
    note:"Deaths/damage given as a range when NOAA only has an order of magnitude.",events:all.slice(0,n).map(toolRecord)};
}
// the model's text is untrusted: escape it, then allow only **bold** and line breaks
const esc=s=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const renderReply=s=>esc(s.trim()).replace(/\*\*(.+?)\*\*/g,"<b>$1</b>").replace(/\n/g,"<br>");
// a question that reads like a list/lookup goes straight to the instant NOAA search; open-ended
// ones ("how did…", "tell me about…") go to the model, which can still call the search as a tool
const isListQuestion=(q,t)=>/\b(list|show|which|deadliest|biggest|largest|strongest|most explosive|earliest|oldest|latest|most recent|top|find|search)\b/.test(t)||q.trim().split(/\s+/).length<=4;

async function askModel(q){
  const steps=[],found=[];
  const loc=chatLoc?{lat:chatLoc.lat,lon:chatLoc.lon}:{};
  for(let round=0;round<=3;round++){
    const res=await fetch("/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({
      message:q,place:placeLabel(),...loc,date:ds(),history:chatHistory,steps})});
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.error||`HTTP ${res.status}`);
    if(Array.isArray(data.toolCalls)&&data.toolCalls.length){
      const results=data.toolCalls.map(tc=>{
        let args={};try{args=JSON.parse(tc.arguments||"{}")}catch{}
        const out=tc.name==="search_events"?runEventTool(args):{error:"unknown tool"};
        for(const ev of out.events||[]){const e=EV_BY_ID.get(ev.id);if(e&&!found.includes(e))found.push(e)}
        return {tool_call_id:tc.id,content:JSON.stringify(out)};
      });
      steps.push({tool_calls:data.toolCalls.map(tc=>({id:tc.id,function:{name:tc.name,arguments:tc.arguments}})),results});
      continue;
    }
    if(!data.reply)throw new Error("empty reply");
    return {reply:data.reply,found};
  }
  throw new Error("too many tool calls");
}

/* ---------- "take me to ..." : jumps the globe + timeline (and era display) to a time/place ----------
   NOAA first (free, can't hallucinate) when the request names a disaster type or known volcano;
   otherwise asks Groq to resolve the place+year, since NOAA has no general historical knowledge. */
function jumpToTime(lat,lon,y,m=1,d=1){
  if(y<yearMin||y>yearMax){const era=ERAS.find(x=>y>=x.ymin&&y<=x.ymax)||ERAS[0];yearMin=era.ymin;yearMax=era.ymax;rebuildHist(yearMin,yearMax);rebuildTicks(yearMin,yearMax)}
  S.y=y;S.m=m;S.d=Math.min(d,dim(y,m));update();flyTo(lat,lon,3);
}
async function resolveTimeTravel(text){
  const res=await fetch("/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({mode:"locate",message:text})});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw new Error(data.error||`HTTP ${res.status}`);
  let j;try{j=JSON.parse((data.reply||"").trim().replace(/^```(?:json)?\s*|\s*```$/g,""))}catch{return null}
  if(!j||!Number.isFinite(j.lat)||!Number.isFinite(j.lon)||!Number.isFinite(j.year))return null;
  return {lat:clamp(j.lat,-85,85),lon:((+j.lon+540)%360)-180,year:Math.round(j.year),
    month:Number.isFinite(j.month)?Math.min(12,Math.max(1,j.month|0)):1,
    day:Number.isFinite(j.day)?Math.max(1,j.day|0):1,
    label:typeof j.label==="string"?j.label.slice(0,80):null};
}
async function timeTravel(q){
  const rest=q.replace(/^.*?\btake me (?:back )?to\b\s*/i,"").trim()||q;
  // named historical trade route (src/data/traderoutes.js), same instant/hand-sourced path as
  // getAIResponse() uses -- "take me to the spice trade" should draw it just like asking about it would
  const tr=typeof TRADE_ROUTES!=="undefined"&&matchTradeRoute(rest);
  if(tr)return `Taking you to ${tradeRouteReply(tr)}`;
  const vm=matchVoyage(rest); // a named voyage: the sourced data, never the model (log.md entry 49)
  if(vm){if(currentTradeRoute)clearTradeRoute();return `Taking you to ${voyageReply(vm)}`}
  if(currentTradeRoute)clearTradeRoute(); // a different "take me to": stop showing the old route
  if(EV.length){
    const f=parseQuestion(rest);
    if(f.types||f.text){ // clearly a NOAA-tracked disaster/volcano: use the real record, never the model
      const top=searchEvents({from:f.from??-1e9,to:f.to??1e9,types:f.types,text:f.text,country:f.country,
        sort:f.sort==="recent"?"date":f.sort||"sig",limit:1});
      if(top.length){
        const e=top[0];
        jumpToTime(e.lat,e.lon,e.y,e.m||1,e.d||1);
        showEvent(e); // the same bubble/card a click on its marker would show
        currentEvent=e;if(chatOpen)lastChatDate=ds();
        return `Taking you to ${bold(e.name)} — ${bold(evDate(e))}${e.place?`, ${e.place}`:""}.`+evCard(e);
      }
    }
  }
  // not a NOAA-tracked disaster (or no match): fall back to the model for general historical knowledge.
  // It can still be confidently wrong here -- there's no retrieval step for this, same caveat as any
  // other question outside NOAA's records (see CLAUDE.md).
  try{
    const loc=await resolveTimeTravel(rest);
    if(!loc)return `I couldn't work out a specific place and time for "${esc(rest)}" — try naming a place, person or event more directly.`;
    jumpToTime(loc.lat,loc.lon,loc.year,loc.month,loc.day);
    const nc=renderProbeAt(loc.lat,loc.lon); // same bubble a click on the globe would show
    const label=loc.label||nc.city.name;
    currentEvent=null;
    chatLoc={name:label,country:countryInfoAt(loc.lat,loc.lon)?.name||null,state:stateInfoAt(loc.lat,loc.lon)?.properties?.name||null,lat:loc.lat,lon:loc.lon};
    lastChatDate=ds();lastChatLocKey=`${chatLoc.name}|${loc.lat}|${loc.lon}`;
    const head=`Taking you to ${bold(label)} — ${bold(yearStr(loc.year))}.`;
    // ask the same model for the usual "what's going on here" context, now grounded on the new place/date
    try{
      const {reply,found}=await askModel(rest);
      chatHistory.push({role:"user",content:rest},{role:"assistant",content:reply});
      if(chatHistory.length>20)chatHistory=chatHistory.slice(-20);
      if(found.length)currentEvent=found[0];
      return `${head}<br><br>${renderReply(reply)}`+(found.length?`<div class="mono" style="font-size:10px;color:#86aebd;margin-top:8px">FROM NOAA NCEI RECORDS</div>${evList(found.slice(0,5))}`:"");
    }catch{
      return head; // the jump still worked even if the follow-up summary didn't
    }
  }catch(err){
    return `The AI service couldn't work that out: ${esc((err.message||"no response").replace(/\.+$/,""))}.`;
  }
}

async function getAIResponse(q){
  if(/\btake me (?:back )?to\b/i.test(q))return timeTravel(q);
  // named historical trade route (src/data/traderoutes.js): instant, hand-sourced, drawn on the
  // globe -- never sent to the model, so it can't be redrawn with hallucinated waypoints
  const tr=typeof TRADE_ROUTES!=="undefined"&&matchTradeRoute(q);
  if(tr)return tradeRouteReply(tr);
  if(currentTradeRoute)clearTradeRoute(); // a new, unrelated question: stop showing the old route
  // named voyage (src/data/voyages.js): same rule -- answered from the sourced data, never the model
  const vm=matchVoyage(q);
  if(vm)return voyageReply(vm);
  const t=q.toLowerCase(),e=currentEvent;
  // deterministic intents about the NOAA event currently in view, if any
  if(e&&/\b(where|location)\b/.test(t)&&!/\b(quake|erupt|volcan|tsunami)/.test(t))
    return `${bold(e.name)} was at ${bold(e.place||e.country||"")} (${Math.abs(e.lat).toFixed(2)}°${e.lat>=0?"N":"S"}, ${Math.abs(e.lon).toFixed(2)}°${e.lon>=0?"E":"W"}). It's marked on the globe.`;
  if(e&&/\b(why|cause|caused)\b/.test(t)&&!/\b(quake|erupt|volcan|tsunami)s\b/.test(t)){
    if(e.t==="ts")return `NOAA lists the cause of this tsunami as: ${bold((e.cause||"unknown").toLowerCase())}.`+(e.eq&&EV_BY_ID.get(e.eq)?evList([EV_BY_ID.get(e.eq)]):"");
    if(e.t==="eq")return `Earthquakes happen when stress built up along a fault is suddenly released. This one was magnitude ${e.mag??"unknown"}${e.depth!=null?` at ${e.depth} km depth`:""}. NOAA's record doesn't go into the specific fault.`;
    return `Eruptions happen when magma pressure beneath ${e.volcano||"the volcano"} exceeds what the rock above can hold. NOAA's record has the impacts, not the trigger.`;
  }
  // does the question clearly name a disaster type or a known volcano? (used by several rules below)
  const f=EV.length?parseQuestion(q):{};
  const disaster=!!(f.types||f.text);
  // deterministic intents about the clicked place (unrelated to NOAA events)
  if(!disaster&&/\b(where|location)\b/.test(t)&&chatLoc)
    return `It's at ${bold(placeLabel())} — ${Math.abs(chatLoc.lat).toFixed(1)}°${chatLoc.lat>=0?"N":"S"} ${Math.abs(chatLoc.lon).toFixed(1)}°${chatLoc.lon>=0?"E":"W"}.`;
  // (not for disaster questions: "how did Krakatau affect the climate?" belongs to the model + NOAA records)
  if(!disaster&&/\b(weather|climate|temperature|forecast|wind|rain|storm)\b/.test(t))
    return `I don't have live weather built into this chat, but the app does — open the <a href="weather.html" target="_blank" rel="noopener">Weather page</a> for current global conditions from NOAA/NASA.`;
  // NOAA disaster search, instant and free — for list/lookup-style questions that clearly name a
  // disaster type or a known volcano. Open-ended ones go to the model below, which can search too.
  if(disaster&&isListQuestion(q,t))return searchEventsReply(q);
  // everything else: the real LLM (Groq), grounded on the clicked place/date and, through its
  // search_events tool, on the NOAA records — see api/chat.js
  try{
    const {reply,found}=await askModel(q);
    chatHistory.push({role:"user",content:q},{role:"assistant",content:reply});
    if(chatHistory.length>20)chatHistory=chatHistory.slice(-20);
    if(found.length)currentEvent=found[0];
    return renderReply(reply)+(found.length?`<div class="mono" style="font-size:10px;color:#86aebd;margin-top:8px">FROM NOAA NCEI RECORDS</div>${evList(found.slice(0,5))}`:"");
  }catch(err){
    // AI unavailable (no key, rate limit, network): a disaster question can still be answered from the records
    if(disaster)return `The AI service isn't available right now (${esc((err.message||"no response").replace(/\.+$/,""))}), so here's what NOAA's records show. `+await searchEventsReply(q);
    return `Sorry — the AI service didn't answer: ${esc((err.message||"no response").replace(/\.+$/,""))}. If this keeps happening, check that GROQ_API_KEY is set in Vercel and the site's been redeployed since.`;
  }
}
$("form").onsubmit=e=>{e.preventDefault();const q=$("q").value.trim();if(!q)return;$("q").value="";ask(q)};
function openChat(){chatOpen=true;$("chat").classList.add("open");$("left").classList.add("hide");$("coords").classList.add("hide");
  const key=chatLoc?`${chatLoc.name}|${chatLoc.lat}|${chatLoc.lon}`:"";
  // returns greet()'s promise (or undefined if it didn't greet) so a caller that cares -- see
  // the RANDOM DATE handler below -- can tell when surfaceNearestEvent()'s probe-hijack (next
  // comment) is done, rather than guessing a delay
  if(!msgs.children.length||key!==lastChatLocKey||lastChatDate!==ds())return greet(msgs.children.length>0);}
function closeChat(){chatOpen=false;$("chat").classList.remove("open");$("left").classList.remove("hide");$("coords").classList.remove("hide")}
// the banner button toggles the chat and shows whether it's open
$("openChat").onclick=()=>{chatOpen?closeChat():openChat();$("openChat").classList.toggle("on",chatOpen)};
$("closeChat").onclick=()=>{closeChat();$("openChat").classList.remove("on")};
let dateTimer=null;
function onDateChange(){if(!chatOpen||playing)return;clearTimeout(dateTimer);dateTimer=setTimeout(()=>{if(lastChatDate!==ds())greet(true)},900)}

/* ---------- RANDOM DATE: an animated jump to a random date + place, then opens the chat there ----------
   Picks from the same overall span the Historical Eras strip covers (ERAS[0].ymin..ERAS[last].ymax)
   and the same ~7,300-place world dataset nearestCity() searches (src/data/places.js), so it can land
   anywhere either of those already can. The rapid-fire preview is cosmetic (just the big date readout
   and a text line, not real probe/camera updates every tick -- flying the camera or doing full location
   lookups 16 times in ~1s would be wasted work for something that's about to be overwritten), landing on
   whichever date/place the last tick drew; jumpToTime()/setProbe()/openChat() below are the same real
   functions a manual "take me to" or a globe click would use, so the end state is no different from
   getting there by hand. */
const randomBtn=$("randomDateBtn"),randomPreview=$("randomPreview");let randomizing=false;
randomBtn.onclick=()=>{
  if(randomizing)return;randomizing=true;
  randomBtn.disabled=true;randomBtn.classList.add("spin");
  const ymin=ERAS[0].ymin,ymax=ERAS[ERAS.length-1].ymax;
  let n=0;const TICKS=16;
  const timer=setInterval(()=>{
    n++;
    const y=ymin+Math.floor(Math.random()*(ymax-ymin+1));
    const m=1+Math.floor(Math.random()*12);
    const d=1+Math.floor(Math.random()*dim(y,m));
    const place=PLACES[Math.floor(Math.random()*PLACES.length)];
    $("dateTxt").textContent=`${MONTHS_LONG[m-1]} ${d}, ${yearStr(y)}`;
    $("dow").textContent=DOW[makeDate(y,m,d).getDay()];
    randomPreview.textContent=place[0].toUpperCase();
    if(n>=TICKS){
      clearInterval(timer);
      jumpToTime(place[1],place[2],y,m,d); // real jump: switches era if needed, sets the date, flies the camera
      // setProbe() itself greets (and can trigger the probe-hijack described below) when the chat is
      // *already* open -- it fires that off before openChat() ever runs, so the promise worth waiting
      // on can come from either call, never both (whichever one finds the chat not-yet-greeted-for-
      // this-place does it; see setChatLocation()/maybeGreet()/openChat(), all now return it instead
      // of firing it and forgetting).
      const g1=setProbe(place[2],place[1]); // same probe card + chat location a real click there would set
      $("openChat").classList.add("on");
      const g2=openChat();
      // greet()'s own surfaceNearestEvent() (a deliberate feature elsewhere: "bridge" from wherever
      // you are into a nearby NOAA disaster) finds the most significant event near the *date*, with
      // no location filter, and re-points the shared probe marker at it -- often somewhere else on
      // Earth entirely, where it renders invisible (off-screen/behind the globe) since the camera
      // never flew there. That's what made the random place's own card "pop up and disappear": it
      // was still showing, just silently swapped for an invisible one. Once whichever greet() above
      // actually ran (and whatever it awaits) is done, re-assert the random place so that's what's
      // actually left on screen; chatLoc is unchanged so this doesn't trigger a second greeting, just
      // redraws the probe/card.
      Promise.resolve(g1||g2).then(()=>setProbe(place[2],place[1]));
      randomBtn.disabled=false;randomBtn.classList.remove("spin");
      randomPreview.textContent="";
      randomizing=false;
    }
  },70);
};

resize();update();requestAnimationFrame(frame);
