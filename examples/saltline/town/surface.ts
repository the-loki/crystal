import { type Memory, textureBytes } from "@crystal/resources";

const names = [
  "AURORA",
  "LIMONE",
  "CAFFÈ",
  "MARE",
  "OLIVA",
  "LOGGIA",
  "HOTEL",
  "VILLA",
  "ROSA",
  "TERRAZZA",
  "PORTO",
  "RIVIERA",
];
const size = 1024;
const bytes = textureBytes({ width: size, height: size, format: "rgba8unorm" });

function labels() {
  const canvas = new OffscreenCanvas(size, size);
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) throw Error("No lettering canvas available");
  g.fillStyle = "white";
  g.fillRect(0, 0, size, size);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "bold 47px serif";
  const h = size / names.length;
  for (const [i, name] of names.entries()) {
    const y = i * h;
    g.fillStyle = ["#142927", "#371308", "#122331"][i % 3];
    g.fillRect(515, y, 505, h);
    g.lineWidth = 1.54;
    g.strokeStyle = "#d7983a";
    g.strokeRect(539, y + 9, 459, h - 18);
    g.fillStyle = "#ffde8b";
    g.fillText(name, 768, y + h * 0.52, 401);
    for (const x of [569, 965]) {
      g.beginPath();
      g.ellipse(x, y + h * 0.5, 3.6, 5, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  return new Uint8Array(g.getImageData(0, 0, size, size).data.buffer);
}

export function signs(device: GPUDevice, memory?: Memory) {
  const scratch = memory?.reserve("Shop lettering", { ram: bytes * 2 });
  try {
    const allocation = memory?.reserve("Town nameplates", { vram: bytes });
    const texture = (() => {
      try {
        return device.createTexture({
          label: "Nameplates",
          format: "rgba8unorm",
          size: [size, size],
          usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
        });
      } catch (error) {
        allocation?.release();
        throw error;
      }
    })();
    function destroy() {
      texture.destroy();
      allocation?.release(device.queue.onSubmittedWorkDone());
    }
    try {
      const sampler = device.createSampler({
        addressModeU: "repeat",
        magFilter: "linear",
        minFilter: "linear",
      });
      device.queue.writeTexture({ texture }, labels(), { bytesPerRow: size * 4 }, [size, size]);
      return { view: texture.createView(), sampler, bytes, destroy };
    } catch (error) {
      destroy();
      throw error;
    }
  } finally {
    scratch?.release();
  }
}

export const townSurfaceWGSL = /* wgsl */ `
if(materialVariant()==600u){
  let k=u32(floor(uv.x));
  let q=vec2f((fract(uv.x)-.035)/.43,(uv.y-.02)/.96);
  let w=f.world;
  let p2=vec2f(w.x*.735+w.z*.667,w.y);
  let ground=select(p2,w.xz,abs(s.normal.y)>.66);
  let grit=noise(ground*121.);
  s.roughness=.82;
  switch k {
    case 0u,17u:{
      // The unseen cap of a plaster wall can share the silhouette row at long range.
      if(k==0u && abs(f.normal.y)>.999 && (frame.eye.y-w.y)*f.normal.y<0.){discard;}
      let weather=noise(ground*1.28);
      let breakUp=noise(ground*5.92);
      let salt=noise(ground*42.+weather*3.);
      let stain=noise(ground*vec2f(16.,1.71)+weather*3.);
      let old=smoothstep(.52,.82,.54*weather+.3*breakUp+.16*salt);
      let edge=(1.-smoothstep(0.,.23,q.y))*.28+.12*smoothstep(.865,1.,q.y);
      let patina=(.81+.105*salt+.154*grit+.112*breakUp-.156*old-edge*.78*stain);
      s.albedo*=mix(vec3f(1.),vec3f(.83,.81,.74),old)*patina;
      s.normal=unit(s.normal+vec3f(grit-.5,breakUp-.5,salt-.5)*.13);
    }
    case 1u,2u:{
      var cell=ground*select(vec2f(1.78,3.45),vec2f(1.52,2.34),k==2u);
      cell.x+=.48*(floor(cell.y)%2.);
      cell+=(noise(ground*24.)-.5)*.056;
      let gap=abs(fract(cell)-.5);
      let mortar=smoothstep(.435,.51,max(gap.x,gap.y));
      let n=noise(ground*8.6);
      s.albedo*=.612+.339*hash(floor(cell))+.15*grit+.169*n-.363*mortar;
      s.albedo*=.86+.19*noise(ground*1.28);
      s.normal=unit(s.normal+.23*vec3f(n-.5,grit-.5,.3-mortar));
    }
    case 3u:{
      let fade=1.-smoothstep(.13,.43,max(uvWidth.x*87.,uvWidth.y*18.));
      let ridges=sin(q.x*238.76);
      let row=fract(q.y*18.);
      let tile=hash(floor(q*vec2f(38.,18.)));
      let edge=.315*(1.-smoothstep(.03,.17,row));
      s.albedo*=mix(.934,.753+.159*ridges+.343*tile+.1*grit-edge,fade);
      s.normal=unit(s.normal+vec3f(cos(q.x*238.76)*.21,edge,.12*ridges)*fade);
      s.roughness=.73;
    }
    case 4u,18u:{
      let toEye=unit(frame.eye.xyz-w);
      let highlight=pow(1.-saturate(dot(s.normal,toEye)),3.);
      let reflected=reflect(-toEye,s.normal);
      let local=noise(reflected.xz*8.+p2*.032);
      let uv2=q+vec2f(dot(reflected,vec3f(-s.normal.z,0.,s.normal.x)),reflected.y)*.133;
      let curtain=smoothstep(.185,.365,abs(uv2.x-.5))*(.7+.28*sin(uv2.x*104.));
      let glow=1.-smoothstep(.09,.39,length((uv2-vec2f(.48,.653))*vec2f(.9,1.44)));
      let edge=smoothstep(.28,.523,abs(q.y-.5));
      let rooms=smoothstep(.42,.72,local)*glow;
      s.albedo*=.36+.36*local+.24*q.y;
      s.albedo=mix(s.albedo,vec3f(.224,.166,.096),curtain*.63)*(1.-edge*.65);
      s.emission+=vec3f(.131,.063,.016)*rooms;
      if(k==18u){
         let shelf=fract(uv2.y*4.38);
         let cell=floor(uv2*vec2f(22.,4.38));
         let r=hash(cell);
         let bottle=abs(fract(uv2.x*22.)-.5);
         let display=select(0.,1.,shelf>.089&&shelf<.385+r*.413&&bottle<.18+.152*r);
         let objects=mix(vec3f(.119,.014,.002),vec3f(.54,.318,.045),r);
         let lamps=vec2f(fract((uv2.x-.053)*3.)-.5,uv2.y*4.-3.06);
         let glowLamp=exp(-dot(lamps,lamps)*19.);
         s.albedo*=.436;
         s.albedo+=select(vec3f(0.),vec3f(.088,.027,.01),shelf<.089);
         s.emission+=objects*display*.19+vec3f(.712,.379,.106)*glowLamp;
      }
      s.emission+=mix(vec3f(.011,.014,.019),vec3f(.126,.17,.197),local*highlight);
      s.roughness=.235;
    }
    case 5u:{
      let slit=fract(q.y*19.);
      let framed=min(q.x,1.-q.x)<.131 || min(q.y,1.-q.y)<.067;
      s.albedo*=select(.54+.568*slit,.94,framed)*(.84+.284*grit);
      s.roughness=.65;
    }
    case 6u,9u,16u:{
      s.roughness=select(.398,.257,k==9u);
      s.metallic=select(.67,.89,k==9u);
      s.albedo*=.78+.31*grit;
    }
    case 7u:{s.albedo*=.74+noise(q*vec2f(36.,6.))*.42;}
    case 8u:{
      let fold=sin(q.x*34.55752);
      s.albedo=mix(s.albedo,vec3f(.968,.879,.716),smoothstep(-.04,.04,fold));
      s.albedo*=.86+.112*grit+.032*abs(fold);
    }
    case 10u:{s.emission+=s.albedo*.058;s.roughness=.46;}
    case 11u,15u:{
      let tint=noise(p*21.);
      s.albedo*=.54+.42*tint+.352*grit;
      s.normal=unit(s.normal+vec3f(grit-.5,tint-.5,0.)*.37);
      s.occlusion*=.74;
    }
    case 12u:{
      let x=abs(q.x-.5);
      let y=abs(q.y-.5);
      let shutter=x>.334;
      let edge=x>.29||y>.442;
      let pane=select(vec3f(.034,.063,.073)*(.59+.45*q.y),vec3f(.71,.571,.367),edge);
      s.albedo=select(pane,s.albedo*(.72+.188*sin(q.y*81.)),shutter);
    }
    case 13u:{s.occlusion=.314;}
    case 19u:{
       // Trade subpixel chalk specks for word-sized strokes as the board recedes.
       let footprint=uvWidth/vec2f(.43,.96);
       let grain=footprint*vec2f(90.,31.);
       let chalk=smoothstep(.38,.89,noise(q*vec2f(90.,31.)));
       let line=q.y*14.+.2855;
       let words=noise(vec2f(q.x*14.,floor(line)));
       let detail=smoothstep(.42,1.48,max(grain.x,grain.y));
       let ink=mix(chalk,.039+.386*smoothstep(.21,.81,words),detail);
       let end=.39+.31*hash(vec2f(floor(line),3.));
       let edge=max(.11-q.x,q.x-end);
       let dx=.5*footprint.x;
       let dy=min(.5,7.*footprint.y);
       let rows=1.-smoothstep(.2145-dy,.2145+dy,abs(fract(line)-.5));
       s.albedo+=.78*ink*rows*(1.-smoothstep(-dx,dx,edge));
       if(q.y<.115||q.y>.87){s.albedo+=vec3f(.21,.182,.067);}
    }
    case 22u:{
      s.emission+=s.albedo*1.977;
      s.roughness=.271;
      s.coat=.316;
      s.coatRoughness=.152;
    }
    case 23u:{
      let hot=select(0.,1.,s.albedo.r>s.albedo.g);
      let sea=mix(vec3f(.017,.104,.128),vec3f(.156,.018,.021),hot);
      let dusk=mix(vec3f(.306,.693,.605),vec3f(.914,.374,.117),hot);
      let poster=mix(sea,dusk,1.-smoothstep(.17,.956,q.y));
      let disc=1.-smoothstep(.273,.285,length((q-vec2f(.34+.28*hot,.681))*vec2f(1.,1.718)));
      let sun=mix(poster,vec3f(.989,.596,.111),disc);
      let coast=.241+.137*sin(8.*q.x+hot*2.)+.035*sin(18.*q.x);
      let ridge=1.-smoothstep(coast,coast+.009,q.y);
      let crest=1.-smoothstep(.008,.018,abs(q.y-coast-.048));
      s.albedo=mix(mix(sun,sea*.419,ridge),dusk,crest);
      s.emission=s.albedo*.672;
      s.roughness=.252;
    }
    case 24u:{
      let rim=1.-saturate(dot(s.normal,unit(frame.eye.xyz-w)));
      s.emission=s.albedo*(.064+.084*rim*rim);
      s.roughness=.901;
    }
    case 25u:{
      let letters=smoothstep(.039,.744,s.albedo.r);
      s.albedo=mix(vec3f(.011,.019,.021),vec3f(.43,.21,.044),letters);
      s.roughness=.812;
      s.emission=vec3f(1.73,1.086,.419)*letters;
    }
    case 26u:{
      let view=unit(frame.eye.xyz-w);
      let rim=1.-saturate(dot(view,s.normal));
      let sheet=mix(0.,.113,noise(w.xz*1.71));
      let dark=smoothstep(.643,.961,q.y);
      let x=q.x+.243*dot(view,vec3f(s.normal.z,0.,-s.normal.x));
      let arch=length(vec2f(fract(x)-.5,(q.y-.732)*2.8));
      let edge=1.-smoothstep(.006,.033,abs(arch-.371));
      let bollard=1.-smoothstep(.08,.121,abs(fract(x)-.5));
      let drape=.611+.231*sin(x*39.);
      let flare=exp(-23.*arch*arch)+edge*.248+bollard*.166;
      let interior=mix(vec3f(.097,.013,.007),vec3f(.641,.27,.029),flare);
      s.albedo=vec3f(.011,.019,.024)+vec3f(.091,.167,.174)*(sheet+rim*rim);
      s.emission=interior*(.672+dark*.238)*drape+vec3f(.613,.193,.031)*flare;
      s.roughness=.216;
      s.coat=.671;s.coatRoughness=.153;
    }
    case 21u:{
       let ripple=noise(w.xz*13.+w.y*5.+frame.eye.w*.93);
       let spray=noise(w.xz*29.+w.y*14.+frame.eye.w*3.15);
       s.normal=unit(s.normal+vec3f(ripple-.5,spray-.5,ripple-spray)*.264);
       s.albedo*=.62+.236*ripple+.41*spray;
       s.roughness=.144;
       s.emission+=vec3f(.163,.473,.52)*smoothstep(.47,.879,spray*ripple);
    }
    default:{}
  }
}`;
