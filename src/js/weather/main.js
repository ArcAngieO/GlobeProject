// weather.html: live global weather from NOAA GFS (plus NASA satellite imagery) on the three.js globe.
// Flow: find the newest published GFS run -> pick a forecast hour (default: closest to now) ->
// download only the field(s) the selected layer needs -> colour them on the sphere with a shader ->
// animate wind particles from the u/v wind fields.
import {createGlobe,THREE,smoothstep} from "../globe-core.js";
import {findLatestRun,forecastHours,getField,sample} from "./gfs.js";
import {LAYERS,byId} from "./layers.js";
import {createParticles} from "./particles.js";

const $=id=>document.getElementById(id);
const G=createGlobe($("globe"),{lon:-40,lat:25,zmax:20});

/* =========================== globe: weather overlay sphere =========================== */
function rampTexture(stops){
  const c=document.createElement("canvas");c.width=256;c.height=1;const x=c.getContext("2d"),g=x.createLinearGradient(0,0,256,0);
  for(const [t,col] of stops)g.addColorStop(t,col);x.fillStyle=g;x.fillRect(0,0,256,1);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;return t;
}
const rampCss=stops=>`linear-gradient(90deg,${stops.map(([t,c])=>`${c} ${t*100}%`).join(",")})`;
const blank=new THREE.DataTexture(new Uint8Array(4),1,1);blank.needsUpdate=true;
const overlayMat=new THREE.ShaderMaterial({
  uniforms:{uData:{value:blank},uRamp:{value:blank},uImg:{value:blank},uGrid:{value:new THREE.Vector2(1,1)},uMode:{value:0},uOpacity:{value:1}},
  vertexShader:`varying vec3 vObj;varying vec3 vN;
    void main(){vObj=position;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform sampler2D uData,uRamp,uImg;uniform vec2 uGrid;uniform float uMode,uOpacity;varying vec3 vObj;varying vec3 vN;
    const float PI=3.14159265;
    void main(){
      vec3 p=normalize(vObj);float lon=atan(p.x,p.z),lat=asin(clamp(p.y,-1.,1.));
      vec3 base=vec3(.025,.06,.1),col=base;
      if(uMode>.5&&uMode<1.5){                 // GFS field: grid starts at 90N, 0E; rows go south, columns east
        float lonE=lon<0.?lon+2.*PI:lon;
        vec2 uv=vec2(lonE/(2.*PI)+.5/uGrid.x,((PI*.5-lat)/PI*(uGrid.y-1.)+.5)/uGrid.y);
        vec4 d=texture2D(uData,uv);
        col=d.a>.5?mix(base,texture2D(uRamp,vec2(d.r,.5)).rgb,uOpacity):base*1.6;
      }else if(uMode>1.5){                      // NASA image: plain equirectangular, -180..180, north at the top
        vec4 t=texture2D(uImg,vec2((lon+PI)/(2.*PI),(lat+PI*.5)/PI));
        col=mix(base,t.rgb,t.a*uOpacity);
      }
      float nz=clamp(vN.z,0.,1.);col+=vec3(.15,.5,.85)*pow(1.-nz,3.)*.35; // soft atmospheric rim
      gl_FragColor=vec4(col,1.);
    }`,
});
const sphere=new THREE.Mesh(new THREE.SphereGeometry(1,192,96),overlayMat);sphere.renderOrder=0;G.globe.add(sphere);

/* coastlines + borders (110m when zoomed out, 50m when zoomed in) */
const coastMat=G.lineMaterial(0xffffff,1,{additive:false,opacity:.6}),borderMat=G.lineMaterial(0xffffff,.7,{additive:false,opacity:.22});
const MAP={};
for(const r of ["110m","50m"]){const t=TOPO[r];
  MAP[r]={coast:G.addLines(topojson.feature(t,t.objects.land),coastMat,{order:5}),
    borders:G.addLines(topojson.mesh(t,t.objects.countries,(a,b)=>a!==b),borderMat,{order:5})}}
G.onFrame(()=>{const hi=G.view.z>2.2;for(const r in MAP){const on=(r==="50m")===hi;MAP[r].coast.visible=on;MAP[r].borders.visible=on}
  borderMat.opacity=.15+.2*smoothstep(1,3,G.view.z)});

const particles=createParticles(G);

/* =========================== state =========================== */
const S={run:null,res:"0p50",hours:forecastHours("0p50"),hi:0,layer:byId("wind"),cur:null,wind:null,token:0,playing:false};
const fh=()=>S.hours[S.hi];
const validDate=()=>new Date(S.run.getTime()+fh()*36e5);
const DAYS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const pad=n=>String(n).padStart(2,"0");
const utcStr=d=>`${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} · ${pad(d.getUTCHours())}:00 UTC`;
const nearestIndex=t=>{let best=0;S.hours.forEach((h,i)=>{if(Math.abs(S.run.getTime()+h*36e5-t)<Math.abs(S.run.getTime()+S.hours[best]*36e5-t))best=i});return best};

/* =========================== UI: layer list, legend, time bar =========================== */
const list=$("layerList");let lastGroup="";
for(const l of LAYERS){
  if(l.group!==lastGroup){lastGroup=l.group;const g=document.createElement("div");g.className="lg";g.textContent=l.group;list.appendChild(g)}
  const b=document.createElement("button");b.className="lb";b.textContent=l.label;b.dataset.id=l.id;
  b.onclick=()=>{S.layer=l;markLayer();load()};list.appendChild(b);
}
const markLayer=()=>{list.querySelectorAll(".lb").forEach(b=>b.classList.toggle("on",b.dataset.id===S.layer.id));$("panelCur").textContent=S.layer.label};
// phones: the layer list is a collapsible menu (CSS hides it unless .open); picking a layer closes it
const panel=$("panel"),narrow=()=>matchMedia("(max-width:700px)").matches;
const setPanel=open=>{panel.classList.toggle("open",open);$("panelToggle").setAttribute("aria-expanded",open)};
$("panelToggle").onclick=()=>{if(narrow())setPanel(!panel.classList.contains("open"))};
list.addEventListener("click",e=>{if(e.target.closest(".lb")&&narrow())setPanel(false)});
$("optParticles").onchange=e=>particles.setVisible(e.target.checked);
$("optHD").onchange=e=>{const t=validDate().getTime();S.res=e.target.checked?"0p25":"0p50";S.hours=forecastHours(S.res);S.hi=nearestIndex(t);setupSlider();load()};

function setLegend(l,extra=""){
  $("legTitle").textContent=l.label;
  if(l.gibs){$("legUnit").textContent="IMAGE";$("legBar").style.background="linear-gradient(90deg,#1a2433,#7aa0c8)";$("legTicks").innerHTML="";}
  else{
    $("legUnit").textContent=l.unit;$("legBar").style.background=rampCss(l.ramp);
    const [lo,hi]=l.range,ticks=[0,.25,.5,.75,1].map(t=>{const u=l.scale==="sqrt"?t*t:t;return lo+(hi-lo)*u});
    $("legTicks").innerHTML=ticks.map(v=>`<span>${+v.toFixed(v<10&&v>0?1:0)}</span>`).join("");
  }
  $("legNote").textContent=[l.note,extra].filter(Boolean).join(" · ");
}

const slider=$("tSlider");
function setupSlider(){
  slider.max=S.hours.length-1;slider.value=S.hi;
  const n=5,ticks=[];for(let i=0;i<n;i++){const h=S.hours[Math.round(i*(S.hours.length-1)/(n-1))];const d=new Date(S.run.getTime()+h*36e5);ticks.push(`${DAYS[d.getUTCDay()]} ${d.getUTCDate()}`)}
  $("tTicks").innerHTML=ticks.map(t=>`<span>${t}</span>`).join("");
}
function showTime(){
  const d=validDate(),h=fh(),ahead=Math.round((d-Date.now())/36e5);
  $("validTxt").textContent=utcStr(d);
  $("validSub").textContent=`${d.toLocaleString(undefined,{weekday:"short",hour:"numeric",minute:"2-digit"})} your time · `+
    (Math.abs(ahead)<=1?"NOW":ahead>0?`FORECAST +${ahead} H`:`${-ahead} H AGO`)+` · GFS RUN ${S.run.getUTCDate()} ${MON[S.run.getUTCMonth()].toUpperCase()} ${pad(S.run.getUTCHours())}Z +${h} H`;
}
let slideTimer=null;
slider.oninput=()=>{S.hi=+slider.value;showTime();clearTimeout(slideTimer);slideTimer=setTimeout(load,180)};
const stepHour=d=>{S.hi=Math.max(0,Math.min(S.hours.length-1,S.hi+d));slider.value=S.hi;showTime();return load()};
$("tPrev").onclick=()=>stepHour(-1);$("tNext").onclick=()=>stepHour(1);
$("tNow").onclick=()=>{S.hi=nearestIndex(Date.now());slider.value=S.hi;showTime();load()};
$("tPlay").onclick=async()=>{
  S.playing=!S.playing;$("tPlay").classList.toggle("on",S.playing);$("tPlay").textContent=S.playing?"❚❚":"▶";
  while(S.playing&&S.hi<S.hours.length-1){await stepHour(1);await new Promise(r=>setTimeout(r,700))}
  S.playing=false;$("tPlay").classList.remove("on");$("tPlay").textContent="▶";
};
const status=(msg,err)=>{const s=$("status");s.textContent=msg||"";s.classList.toggle("err",!!err)};

/* =========================== loading data =========================== */
function encode(layer,fields){
  const f0=fields[0],n=f0.ni*f0.nj,data=new Uint8Array(n*4),raw=new Float32Array(n),[lo,hi]=layer.range,vs=fields.map(f=>f.values);
  for(let i=0;i<n;i++){
    const x=vs.length===1?layer.value(vs[0][i]):layer.value(vs[0][i],vs[1][i]);raw[i]=x;
    if(x===x){let t=Math.min(1,Math.max(0,(x-lo)/(hi-lo)));if(layer.scale==="sqrt")t=Math.sqrt(t);data[i*4]=t*255;data[i*4+3]=255}
  }
  const tex=new THREE.DataTexture(data,f0.ni,f0.nj,THREE.RGBAFormat,THREE.UnsignedByteType);
  tex.wrapS=THREE.RepeatWrapping;tex.magFilter=tex.minFilter=THREE.LinearFilter;tex.generateMipmaps=false;tex.needsUpdate=true;
  return {tex,raw,grid:f0};
}
const imgCache=new Map();
function gibsTexture(l){
  let time="",note="";
  if(l.gibs.daily){ // a day's mosaic is only complete the next day
    const d=new Date(Math.min(validDate().getTime(),Date.now()-864e5));
    time=`${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`;note=`image for ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()} (UTC)`;
  }
  const url="https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0"+
    `&LAYERS=${l.gibs.layer}&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=4096&HEIGHT=2048&FORMAT=${encodeURIComponent(l.gibs.format)}`+
    (l.gibs.format==="image/png"?"&TRANSPARENT=TRUE":"")+(time?`&TIME=${time}`:"");
  if(!imgCache.has(url))imgCache.set(url,new Promise((res,rej)=>new THREE.TextureLoader().setCrossOrigin("anonymous").load(url,t=>{t.wrapS=THREE.RepeatWrapping;res(t)},undefined,()=>{imgCache.delete(url);rej(new Error("NASA GIBS image failed to load"))})));
  return imgCache.get(url).then(tex=>({tex,note}));
}

async function load(){
  if(!S.run)return;
  const token=++S.token,l=S.layer,run=S.run,res=S.res,h=fh();
  status("Loading "+l.label.toLowerCase()+"…");setLegend(l);
  try{
    // wind for the particles: the layer's own level for wind layers, otherwise surface wind
    const wf=l.wind||[["UGRD","10 m above ground"],["VGRD","10 m above ground"]];
    const windP=Promise.all(wf.map(([v,lev])=>getField(run,res,h,v,lev)));
    if(l.gibs){
      const {tex,note}=await gibsTexture(l);if(token!==S.token)return;
      overlayMat.uniforms.uImg.value=tex;overlayMat.uniforms.uMode.value=2;S.cur=null;setLegend(l,note);
    }else{
      const fields=await Promise.all(l.fields.map(([v,lev])=>getField(run,res,h,v,lev)));if(token!==S.token)return;
      const enc=encode(l,fields);
      const old=overlayMat.uniforms.uData.value;
      overlayMat.uniforms.uData.value=enc.tex;overlayMat.uniforms.uRamp.value=rampTexture(l.ramp);
      overlayMat.uniforms.uGrid.value.set(enc.grid.ni,enc.grid.nj);overlayMat.uniforms.uMode.value=1;
      if(old!==blank)old.dispose();
      S.cur={layer:l,raw:{...enc.grid,values:enc.raw}};
    }
    const [u,v]=await windP;if(token!==S.token)return;
    S.wind={u,v};particles.setWind(u,v);
    status("");refreshProbe();
  }catch(e){if(token===S.token){console.error(e);status(e.message+" (this forecast hour may not be published yet)",true)}}
}

/* =========================== probe (click) + hover readout =========================== */
const DIRS=["N","NE","E","SE","S","SW","W","NW"];
const fmtLL=(lon,lat)=>`${Math.abs(lat).toFixed(2)}°${lat>=0?"N":"S"} ${Math.abs(lon).toFixed(2)}°${lon>=0?"E":"W"}`;
function valueAt(lon,lat){
  if(!S.cur)return null;const x=sample(S.cur.raw,lon,lat);
  return x===x?`${x.toFixed(S.cur.layer.digits)} ${S.cur.layer.unit}`:"no data";
}
function windAt(lon,lat){
  if(!S.wind)return null;const u=sample(S.wind.u,lon,lat),v=sample(S.wind.v,lon,lat);if(!(u===u))return null;
  const from=(Math.atan2(-u,-v)*180/Math.PI+360)%360;
  return `${(Math.hypot(u,v)*3.6).toFixed(0)} km/h from ${DIRS[Math.round(from/45)%8]}`;
}
let probe=null;
function refreshProbe(){
  if(!probe){$("probe").style.display="none";return}
  const {lon,lat}=probe,val=valueAt(lon,lat),w=windAt(lon,lat),wl=S.layer.wind?"WIND":"SURFACE WIND";
  $("probeCard").innerHTML=`<div class="h"><span>${fmtLL(lon,lat)}</span><button class="x" id="pX">×</button></div>`+
    (val&&!S.layer.wind?`<div class="r"><span>${S.layer.label.toUpperCase()}</span><b>${val}</b></div>`:"")+
    (w?`<div class="r"><span>${wl}</span><b>${w}</b></div>`:"")+
    `<div class="r"><span>VALID</span><b>${utcStr(validDate())}</b></div>`;
  $("pX").onclick=()=>{probe=null;refreshProbe()};
  $("probe").style.display="block";
}
G.onClick(ll=>{probe=ll?{lon:ll[0],lat:ll[1]}:null;refreshProbe()});
G.onFrame(()=>{if(!probe)return;const p=G.project(probe.lon,probe.lat),el=$("probe");
  el.style.transform=`translate(${p.x}px,${p.y}px)`;el.style.opacity=p.z>0.05?1:0;
  // keep the card on screen: flip it left / above the point near the right / bottom edge
  el.classList.toggle("flipx",p.x>innerWidth-240);el.classList.toggle("flipy",p.y>innerHeight-document.querySelector(".timebar").offsetHeight-200)});
G.onMove((e,ll)=>{
  if(!ll){$("readout").textContent="MOVE OVER THE GLOBE FOR VALUES · CLICK TO PIN";return}
  const val=valueAt(ll[0],ll[1]),w=windAt(ll[0],ll[1]);
  $("readout").textContent=[fmtLL(ll[0],ll[1]),S.layer.wind?w:val,!S.layer.wind&&w?"wind "+w:null].filter(Boolean).join(" · ");
});

/* =========================== start =========================== */
markLayer();setLegend(S.layer);
(async()=>{
  try{
    status("Finding the latest GFS run on NOAA's servers…");
    S.run=await findLatestRun("0p50");
    S.hi=nearestIndex(Date.now());
    $("runInfo").innerHTML=`NOAA GFS · RUN <b>${S.run.getUTCDate()} ${MON[S.run.getUTCMonth()].toUpperCase()} ${pad(S.run.getUTCHours())}Z</b>`;
    setupSlider();showTime();await load();
  }catch(e){console.error(e);status(e.message,true)}
})();
