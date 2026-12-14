// The Explore page's "hologram" globe look (dotted land cloud at low zoom, dark body with a
// fresnel rim and a halftone land fill at high zoom, an atmosphere halo, graticule, and
// coastlines/borders) factored out of app.js so other pages can reuse the same look without also
// pulling in Explore's events/voyages/wind/timeline/chat code. Built on top of globe-core.js's
// createGlobe(). Needs EARTH (src/js/data.js), TOPO (topo110m.js/topo50m.js), and the d3/topojson
// globals loaded as classic scripts, same as index.html and app.js.
//
// app.js still has its own, separate copy of this (CLAUDE.md already flags moving it onto a shared
// module as a pending cleanup) -- this file doesn't change app.js, only gives a second page the same
// look without duplicating it a second time by hand. The city-lights part of the original dot shader
// is left out: the LIGHTS layer itself was removed from the project in log.md entry 27, so that code
// was already dead weight, not a deliberate omission introduced here.
import {THREE} from "./globe-core.js";

const D2R = Math.PI / 180;
const smoothstep = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const decode = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };

export function createEarthBody(G) {
  const landBits = decode(EARTH.land), LW = EARTH.landW, LH = EARTH.landH;
  const isLand = (x, y) => { x = ((x % LW) + LW) % LW; y = clamp(y, 0, LH - 1); const i = y * LW + x; return (landBits[i >> 3] >> (7 - (i & 7))) & 1; };
  const lightMap = decode(EARTH.light);
  const lightAt = (lat, lon) => lightMap[clamp(Math.floor((90 - lat) / 180 * 360), 0, 359) * 720 + clamp(Math.floor((lon + 180) / 360 * 720), 0, 719)] / 255;
  const vec = (lat, lon) => { const a = lat * D2R, b = lon * D2R; return {x: Math.cos(a) * Math.sin(b), y: Math.sin(a), z: Math.cos(a) * Math.cos(b)}; };

  /* ---- map geometry (TopoJSON -> GeoJSON), 110m/50m ---- */
  const GEO = {};
  function loadGeo(r) {
    if (GEO[r] || !TOPO[r]) return;
    const t = TOPO[r], land = topojson.feature(t, t.objects.land);
    for (const f of land.features) { // a few tiny islands have reversed winding; flip them
      const g = f.geometry; if (g.type !== "MultiPolygon") continue;
      g.coordinates = g.coordinates.map(poly => d3.geoArea({type: "Polygon", coordinates: poly}) > 2 * Math.PI ? poly.map(ring => ring.slice().reverse()) : poly);
    }
    GEO[r] = {land, borders: topojson.mesh(t, t.objects.countries, (a, b) => a !== b)};
  }
  loadGeo("110m"); loadGeo("50m");

  /* ---- land dots (fibonacci sphere), for the low-zoom hologram look ---- */
  let PX, PY, PZ, PC, NP;
  {
    const N = 230000, ga = Math.PI * (1 + Math.sqrt(5)), tmp = [];
    for (let i = 0; i < N; i++) {
      const phi = Math.acos(1 - 2 * (i + .5) / N), th = ga * (i + .5);
      const lat = 90 - phi / D2R, lon = ((th / D2R) % 360 + 540) % 360 - 180;
      const x = Math.floor((lon + 180) / 360 * LW), y = Math.floor((90 - lat) / 180 * LH);
      if (!isLand(x, y)) continue;
      let coast = 0; for (const [dx, dy] of [[3,0],[-3,0],[0,3],[0,-3],[2,2],[-2,-2],[2,-2],[-2,2]]) if (!isLand(x + dx, y + dy)) coast = 1;
      const p = vec(lat, lon); tmp.push(p.x, p.y, p.z, coast);
    }
    NP = tmp.length / 4; [PX, PY, PZ, PC] = [0, 0, 0, 0].map(() => new Float32Array(NP));
    for (let i = 0; i < NP; i++) { PX[i] = tmp[i*4]; PY[i] = tmp[i*4+1]; PZ[i] = tmp[i*4+2]; PC[i] = tmp[i*4+3]; }
  }

  /* ---- body sphere: dark + fresnel rim + halftone land fill at high zoom ---- */
  function buildLandTexture() {
    const c = document.createElement("canvas"); c.width = 4096; c.height = 2048; const x = c.getContext("2d");
    const pr = d3.geoEquirectangular().scale(2048 / Math.PI).translate([2048, 1024]);
    x.fillStyle = "#fff"; x.beginPath(); d3.geoPath(pr, x)(GEO["50m"].land); x.fill();
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  }
  const bodyMat = new THREE.ShaderMaterial({
    uniforms: {uLand: {value: buildLandTexture()}, uHt: {value: 0}, uPR: {value: G.PR}},
    vertexShader: `varying vec3 vObj;varying vec3 vN;
      void main(){vObj=position;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D uLand;uniform float uHt,uPR;varying vec3 vObj;varying vec3 vN;
      const float PI=3.14159265;
      void main(){
        float nz=clamp(vN.z,0.,1.);
        float a=pow(1.-nz,2.6)*.6;
        vec3 col=mix(vec3(0.,6.,15.)/255.,vec3(38.,153.,255.)/255.,a);
        if(uHt>.01){
          vec3 p=normalize(vObj);
          vec2 uv=vec2((atan(p.x,p.z)+PI)/(2.*PI),(asin(clamp(p.y,-1.,1.))+PI*.5)/PI);
          float land=texture2D(uLand,uv).r;
          float s=6.*uPR;vec2 q=mod(gl_FragCoord.xy,s);
          float d=min(length(q-vec2(s*.25)),length(q-vec2(s*.75)));
          float dotM=1.-smoothstep(1.05*uPR-.6,1.05*uPR+.6,d);
          float rr=sqrt(max(0.,1.-nz*nz));
          float fade=1.-.7*clamp((rr-.55)/.45,0.,1.);
          col+=uHt*land*(dotM*fade*vec3(60.,165.,225.)/255.+.1*vec3(20.,90.,140.)/255.);
        }
        gl_FragColor=vec4(col,1.);
      }`,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 80), bodyMat); body.renderOrder = 0; G.globe.add(body);

  /* ---- atmosphere halo (screen-aligned, not in the rotating group) ---- */
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: {uAtmo: {value: 1}},
    vertexShader: `varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uAtmo;varying vec2 vP;
      void main(){
        float d=length(vP);float r=d/1.18;if(r>1.)discard;
        float v=max(0.,.78-sqrt(max(0.,1.-r*r)));
        float a=min(1.,pow(v,4.)*1.3)*uAtmo*smoothstep(1.,.88,r);
        vec3 c=vec3(51.,166.,255.)/255.*a;
        gl_FragColor=vec4(c,a);
      }`,
    transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  });
  const atmo = new THREE.Mesh(new THREE.PlaneGeometry(2.36, 2.36), atmoMat); atmo.renderOrder = 1; G.scene.add(atmo);

  /* ---- land dots as GPU points ---- */
  const dotGeo = new THREE.BufferGeometry();
  { const pos = new Float32Array(NP * 3); for (let i = 0; i < NP; i++) { pos[i*3] = PX[i]; pos[i*3+1] = PY[i]; pos[i*3+2] = PZ[i]; }
    dotGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    dotGeo.setAttribute("aCoast", new THREE.BufferAttribute(PC, 1)); }
  const dotUniforms = {uBaseD: {value: 2.5}, uPR: {value: G.PR}, uAlpha: {value: 1}};
  const dotMat = new THREE.ShaderMaterial({
    uniforms: dotUniforms,
    vertexShader: `attribute float aCoast;uniform float uBaseD,uPR,uAlpha;varying vec3 vCol;
      void main(){
        vec3 v=(modelMatrix*vec4(position,0.)).xyz;
        float size;
        if(v.z<=0.){float k=.07*(1.+v.z)*(.8+.8*aCoast)*200./255.;vCol=vec3(.22,.72,1.)*k;size=1.;}
        else{float k=(.8+.8*aCoast)*(.25+.75*pow(v.z,.6))*205./255.;vCol=vec3(.22,.72,1.)*k;size=uBaseD*uPR;}
        vCol*=uAlpha;gl_PointSize=size;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec3 vCol;
      void main(){float r=length(gl_PointCoord-.5);
        float w=r<.15?1.:r>.5?0.:1.-(r-.15)/.35;if(w<=0.)discard;
        gl_FragColor=vec4(vCol*w,1.);}`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const dots = new THREE.Points(dotGeo, dotMat); dots.renderOrder = 2; dots.frustumCulled = false; G.globe.add(dots);

  /* ---- graticule + coastline + border lines, via globe-core's own line helpers ---- */
  const gridMat = G.lineMaterial(0x40a6ff, 1, {additive: true}), gridBackMat = G.lineMaterial(0x40a6ff, 1, {additive: true, depthTest: false});
  gridBackMat.opacity = .035;
  const graticules = {};
  const graticule = step => graticules[step] || (graticules[step] = d3.geoGraticule().step([step, step]).precision(1)());
  const GRID = {};
  const gridLine = step => GRID[step] || (GRID[step] = G.addLines(graticule(step), gridMat, {radius: 1.0008, order: 3}));
  const gridBack = G.addLines(graticule(10), gridBackMat, {radius: 1.0008, order: 3});

  const coastGlowMat = G.lineMaterial(0x5fd8ff, 4, {additive: true}), coastMat = G.lineMaterial(0xa0ebff, 1.1, {additive: true});
  const borderMat = G.lineMaterial(0x78c8ff, .8, {additive: true, dash: true});
  const MAPL = {};
  function mapLines(res) {
    if (MAPL[res]) return MAPL[res];
    const g = GEO[res];
    return MAPL[res] = {
      coastGlow: G.addLines(g.land, coastGlowMat, {order: 4}),
      coast: G.addLines(g.land, coastMat, {order: 4}),
      borders: G.addLines(g.borders, borderMat, {order: 5}),
    };
  }
  mapLines("110m"); mapLines("50m");
  const show = (o, v) => { if (o) o.visible = v; };

  G.onFrame(() => {
    const Z = G.view.z, res = Z < 2.2 ? "110m" : "50m";
    const dotA = 1 - smoothstep(1.25, 2.1, Z), htA = 1 - dotA;
    bodyMat.uniforms.uHt.value = htA;
    dots.visible = dotA > 0.01; dotUniforms.uAlpha.value = dotA;
    // smaller dots on a smaller (phone) globe, same rule as app.js (log.md entry 23): at a fixed 2.5 px the
    // 230k land dots merge into a solid bright fill once the globe is only ~170 px across (log.md entry 46)
    dotUniforms.uBaseD.value = 2.5 * Math.max(1, Math.sqrt(Z)) * Math.min(1, Math.max(.5, G.Rcss / Z / 320));
    const step = Z < 2 ? 10 : Z < 5 ? 5 : Z < 12 ? 2 : 1;
    for (const s of [10, 5, 2, 1]) show(s === step ? gridLine(s) : GRID[s], s === step);
    gridMat.opacity = Z < 2 ? .19 : .13; gridBack.visible = Z < 1.6;
    for (const k in MAPL) if (k !== res) { const m = MAPL[k]; show(m.coastGlow, false); show(m.coast, false); show(m.borders, false); }
    const ml = mapLines(res), coastA = 0.15 + 0.65 * smoothstep(1, 2.2, Z);
    coastGlowMat.opacity = coastA * .22; coastMat.opacity = coastA; show(ml.coastGlow, true); show(ml.coast, true);
    show(ml.borders, true); borderMat.opacity = 0.06 + 0.32 * smoothstep(1, 3, Z);
    borderMat.dashSize = 4 / G.Rcss; borderMat.gapSize = 3 / G.Rcss;
  });
}
