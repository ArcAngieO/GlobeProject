// Animated wind particles, in the spirit of earth.nullschool.net, but simulated in lat/lon on the
// sphere (not in screen space) so trails stay put while you rotate or zoom.
// Each particle keeps a short history of positions; the history is drawn as fading line segments.
// The simulation is a few thousand bilinear wind lookups per frame on the CPU, and the drawing is
// one GPU draw call.
import {THREE,D2R,clamp} from "../globe-core.js";
import {sample} from "./gfs.js";

export function createParticles(G,{count=4000,trail=14,radius=1.002}={}){
  const N=count,T=trail,S=T-1;
  const hl=new Float32Array(N*T),hn=new Float32Array(N*T); // history: lat, lon (index 0 = newest)
  const len=new Uint8Array(N),age=new Uint16Array(N),life=new Uint16Array(N),spd=new Float32Array(N);
  const pos=new Float32Array(N*S*2*3),alpha=new Float32Array(N*S*2);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("aAlpha",new THREE.BufferAttribute(alpha,1).setUsage(THREE.DynamicDrawUsage));
  const mat=new THREE.ShaderMaterial({
    uniforms:{uColor:{value:new THREE.Color(1,1,1)}},
    vertexShader:`attribute float aAlpha;varying float vA;void main(){vA=aAlpha;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 uColor;varying float vA;void main(){if(vA<=.003)discard;gl_FragColor=vec4(uColor,vA);}`,
    transparent:true,depthWrite:false,depthTest:true,
  });
  const lines=new THREE.LineSegments(geo,mat);lines.frustumCulled=false;lines.renderOrder=8;G.globe.add(lines);
  let wind=null; // {u, v} decoded GFS fields (m/s)

  function spawn(i){
    for(let k=0;k<12;k++){ // random point on screen that lands on the visible globe
      const ll=G.pick(Math.random()*G.width,Math.random()*G.height);
      if(ll){hl[i*T]=ll[1];hn[i*T]=ll[0];len[i]=1;age[i]=0;life[i]=40+Math.random()*90;return}
    }
    len[i]=0;
  }
  function step(dt){
    if(!wind||!lines.visible)return;
    // degrees moved per (m/s) this frame: ~5.5°/s for a 10 m/s wind at 1x zoom, scaled down when zoomed in
    const k=0.55/G.view.z*Math.min(dt,0.05);
    for(let i=0;i<N;i++){
      if(len[i]===0||age[i]>=life[i]){spawn(i);continue}
      const o=i*T,lat=hl[o],lon=hn[o];
      const u=sample(wind.u,lon,lat),v=sample(wind.v,lon,lat);
      if(!(u===u&&v===v)){spawn(i);continue}
      const nl=clamp(lat+v*k,-89.5,89.5),nn=lon+u*k/Math.max(Math.cos(lat*D2R),0.05);
      if(G.project(nn,nl).z<0.02){spawn(i);continue} // went over the horizon
      hl.copyWithin(o+1,o,o+T-1);hn.copyWithin(o+1,o,o+T-1);
      hl[o]=nl;hn[o]=nn;len[i]=Math.min(T,len[i]+1);age[i]++;spd[i]=Math.hypot(u,v);
    }
  }
  function build(){
    const r=radius;
    for(let i=0;i<N;i++){
      const o=i*T,L=len[i],fade=Math.min(1,age[i]/8,(life[i]-age[i])/12);
      const a0=(0.25+Math.min(spd[i]/15,1)*0.65)*Math.max(fade,0); // slow air is fainter
      for(let s=0;s<S;s++){
        const q=(i*S+s)*6,w=(i*S+s)*2;
        if(s+1<L){
          for(let e=0;e<2;e++){
            const la=hl[o+s+e]*D2R,lo=hn[o+s+e]*D2R,c=Math.cos(la);
            pos[q+e*3]=c*Math.sin(lo)*r;pos[q+e*3+1]=Math.sin(la)*r;pos[q+e*3+2]=c*Math.cos(lo)*r;
            alpha[w+e]=a0*(1-(s+e)/S);
          }
        }else{alpha[w]=alpha[w+1]=0;pos[q]=pos[q+3];pos[q+1]=pos[q+4];pos[q+2]=pos[q+5]}
      }
    }
    geo.attributes.position.needsUpdate=true;geo.attributes.aAlpha.needsUpdate=true;
  }
  let want=true; // the user's on/off choice; actually drawn only once wind data is loaded
  G.onFrame(dt=>{lines.visible=want&&!!wind;if(!lines.visible)return;step(dt);build()});
  return {
    setWind(u,v){wind=u&&v?{u,v}:null;len.fill(0)},
    setVisible(on){want=on},
    get visible(){return want},
    setColor(hex){mat.uniforms.uColor.value.set(hex)},
  };
}
