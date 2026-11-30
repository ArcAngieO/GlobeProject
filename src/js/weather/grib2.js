// Minimal GRIB2 decoder: just enough to read NOAA GFS fields in the browser.
//
// Supports one message (or several back to back) on a regular lat/lon grid (grid template 3.0)
// packed with simple packing (5.0), complex packing (5.2) or complex packing + spatial
// differencing (5.3, what GFS uses), with an optional bitmap. That covers every GFS
// pgrb2 field this site reads. Anything else throws, so it fails loudly instead of drawing junk.
//
// Spec: WMO Manual on Codes, FM 92 GRIB edition 2. Unpacking follows NCEP's g2clib (comunpack.c).

// GRIB stores signed integers as sign + magnitude, not two's complement
function sm(v, bits){const s=2**(bits-1);return v>=s?-(v-s):v}
const u16=(b,o)=>(b[o]<<8)|b[o+1];
const u32=(b,o)=>((b[o]<<24)>>>0)+(b[o+1]<<16)+(b[o+2]<<8)+b[o+3];
const s16=(b,o)=>sm(u16(b,o),16), s32=(b,o)=>sm(u32(b,o),32);
const f32=(b,o)=>new DataView(b.buffer,b.byteOffset+o,4).getFloat32(0,false);

class Bits{ // big-endian bit reader
  constructor(b,o){this.b=b;this.p=o*8}
  read(n){let v=0;for(let i=0;i<n;i++){const q=this.p++;v=v*2+((this.b[q>>3]>>(7-(q&7)))&1)}return v}
  align(){this.p=Math.ceil(this.p/8)*8}
}

/** Decode every message in a GRIB2 byte buffer. Returns [{values: Float32Array, ni, nj, la1, lo1, di, dj, scan}] */
export function decodeGrib2(buf){
  const b=buf instanceof Uint8Array?buf:new Uint8Array(buf), out=[];
  let o=0;
  while(o+16<=b.length){
    if(b[o]!==0x47||b[o+1]!==0x52||b[o+2]!==0x49||b[o+3]!==0x42){o++;continue} // "GRIB"
    if(b[o+7]!==2)throw new Error("not GRIB edition 2");
    const len=u32(b,o+8)*2**32+u32(b,o+12);
    out.push(decodeMessage(b,o,len));
    o+=len;
  }
  if(!out.length)throw new Error("no GRIB2 message found");
  return out;
}

function decodeMessage(b,start,len){
  let p=start+16,grid=null,drs=null,bitmap=null,dataOff=0,dataLen=0;
  while(p<start+len-4){
    const sl=u32(b,p),sn=b[p+4];
    if(sn===3){
      const t=u16(b,p+12);if(t!==0)throw new Error("unsupported grid template 3."+t);
      grid={npts:u32(b,p+6),ni:u32(b,p+30),nj:u32(b,p+34),
        la1:s32(b,p+46)/1e6,lo1:s32(b,p+50)/1e6,la2:s32(b,p+55)/1e6,lo2:s32(b,p+59)/1e6,
        di:s32(b,p+63)/1e6,dj:s32(b,p+67)/1e6,scan:b[p+71]};
    }else if(sn===5){
      const t=u16(b,p+9);
      if(t!==0&&t!==2&&t!==3)throw new Error("unsupported data representation template 5."+t);
      drs={t,n:u32(b,p+5),R:f32(b,p+11),E:s16(b,p+15),D:s16(b,p+17),nbits:b[p+19]};
      if(t>=2)Object.assign(drs,{split:b[p+21],miss:b[p+22],ng:u32(b,p+31),wref:b[p+35],wbits:b[p+36],
        lref:u32(b,p+37),linc:b[p+41],llast:u32(b,p+42),lbits:b[p+46]});
      if(t===3)Object.assign(drs,{order:b[p+47],noct:b[p+48]});
    }else if(sn===6){
      const ind=b[p+5];
      if(ind===0)bitmap={off:p+6};else if(ind!==255)throw new Error("unsupported bitmap indicator "+ind);
    }else if(sn===7){dataOff=p+5;dataLen=sl-5}
    p+=sl;
  }
  if(!grid||!drs||!dataOff)throw new Error("incomplete GRIB2 message");
  const packed=drs.t===0?unpackSimple(b,dataOff,drs):unpackComplex(b,dataOff,drs);
  const values=new Float32Array(grid.npts);
  if(bitmap){let k=0;for(let i=0;i<grid.npts;i++)values[i]=(b[bitmap.off+(i>>3)]>>(7-(i&7)))&1?packed[k++]:NaN}
  else values.set(packed.subarray(0,grid.npts));
  return {values,...grid};
}

function unpackSimple(b,off,d){
  const out=new Float32Array(d.n),bs=2**d.E,ds=10**-d.D;
  if(d.nbits===0){out.fill(d.R*ds);return out}
  const r=new Bits(b,off);
  for(let i=0;i<d.n;i++)out[i]=(d.R+r.read(d.nbits)*bs)*ds;
  return out;
}

function unpackComplex(b,off,d){
  if(d.miss!==0)throw new Error("complex packing with missing-value management isn't supported");
  const n=d.n,r=new Bits(b,off);
  let ival1=0,ival2=0,minsd=0;
  if(d.t===3){
    const bits=d.noct*8;
    ival1=sm(r.read(bits),bits);if(d.order===2)ival2=sm(r.read(bits),bits);
    minsd=sm(r.read(bits),bits);
  }
  const ng=d.ng,ref=new Float64Array(ng),wid=new Uint8Array(ng),glen=new Uint32Array(ng);
  if(d.nbits)for(let g=0;g<ng;g++)ref[g]=r.read(d.nbits);
  r.align();
  for(let g=0;g<ng;g++)wid[g]=(d.wbits?r.read(d.wbits):0)+d.wref;
  r.align();
  for(let g=0;g<ng;g++)glen[g]=(d.lbits?r.read(d.lbits):0)*d.linc+d.lref;
  glen[ng-1]=d.llast;
  r.align();
  const f=new Float64Array(n);let k=0;
  for(let g=0;g<ng;g++){
    const w=wid[g],L=glen[g],rv=ref[g];
    if(w===0)for(let i=0;i<L;i++)f[k++]=rv;
    else for(let i=0;i<L;i++)f[k++]=rv+r.read(w);
  }
  if(k!==n)throw new Error(`GRIB2 group lengths add up to ${k}, expected ${n}`);
  if(d.t===3){ // undo the spatial differencing
    if(d.order===1){f[0]=ival1;for(let i=1;i<n;i++)f[i]=f[i]+minsd+f[i-1]}
    else if(d.order===2){f[0]=ival1;f[1]=ival2;for(let i=2;i<n;i++)f[i]=f[i]+minsd+2*f[i-1]-f[i-2]}
    else throw new Error("unsupported spatial differencing order "+d.order);
  }
  const out=new Float32Array(n),bs=2**d.E,ds=10**-d.D;
  for(let i=0;i<n;i++)out[i]=(d.R+f[i]*bs)*ds;
  return out;
}
