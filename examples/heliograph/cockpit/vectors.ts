// One hexadecimal nibble per row, top first. Labels are etched into the LCD
// shader, so only the instrument channels cross the CPU/GPU boundary in flight.
const typeface: Record<string, string> = {
  " ": "000000",
  "/": "112448",
  "%": "912489",
  "-": "00f000",
  A: "699f99",
  B: "e9e99e",
  C: "788887",
  D: "e9999e",
  E: "f8e88f",
  F: "f8e888",
  G: "788b97",
  H: "99f999",
  I: "722227",
  J: "111196",
  K: "9acaa9",
  L: "88888f",
  M: "9ff999",
  N: "9ddb99",
  O: "699996",
  P: "e99e88",
  Q: "6999b7",
  R: "e99ea9",
  S: "78611e",
  T: "f22222",
  U: "999996",
  V: "999966",
  W: "999ff9",
  X: "996699",
  Y: "996222",
  Z: "f1248f",
  0: "699996",
  1: "262227",
  2: "e1168f",
  3: "e1611e",
  4: "999f11",
  5: "f8e11e",
  6: "68e996",
  7: "f11244",
  8: "696996",
  9: "699711",
};

export function label(word: string) {
  if (word.length > 4) throw RangeError("Instrument legends take up to four characters");
  const letters = Array.from(word.padEnd(4), (c) => {
    if (!typeface[c]) throw Error(`Missing instrument character ${c}`);
    return `0x${typeface[c]}u`;
  });
  return `vec4u(${letters.join(",")})`;
}

export const matrix = /*wgsl*/ `
fn hrLabel(p:vec2f,word:vec4u,size:f32,px:f32)->f32{
 let pt=vec2f(p.x,-p.y)/size+vec2f(0.,3.);
 if(any(pt<vec2f(0.))||any(pt>=vec2f(22.,6.))){return 0.;}
 let n=floor(pt.x/5.5);
 let x=pt.x-n*5.5;
 if(x>=4.){return 0.;}
 let mark=(word[u32(n)]>>(23u-u32(x)-4u*u32(pt.y)))&1u;
 return f32(mark)*(1.-smoothstep(size*.95,size*2.,px));
}
`;
export const vectors =
  matrix +
  /*wgsl*/ `
fn hrInk(d:f32,px:f32)->f32{
 return 1.-smoothstep(-px*.67,px*.67,d);
}
fn hrBox(p:vec2f,halfSpan:vec2f,px:f32)->f32{
 let d=abs(p)-halfSpan;
 return hrInk(max(d.x,d.y),px);
}
fn hrLine(p:vec2f,a:vec2f,b:vec2f,r:f32,px:f32)->f32{
 let v=b-a;
 return hrInk(length(p-a-v*clamp(dot(p-a,v)/max(dot(v,v),.000001),0.,1.))-r,px);
}
fn hrDigit(p:vec2f,n:u32,px:f32)->f32{
 let glyph=array<u32,10>(63u,6u,91u,79u,102u,109u,125u,7u,127u,111u)[min(9u,n)];
 let h=select(select(8u,1u,p.y>0.),64u,abs(p.y)<.5);
 let v=select(select(16u,32u,p.y>0.),select(4u,2u,p.y>0.),p.x>0.);
 let a=abs(vec2f(p.x,p.y-round(p.y)));
 let b=abs(abs(p)-vec2f(.516,.5));
 let horizontal=max(max(a.x-.493,a.y-.108),a.x+a.y-.526);
 let vertical=max(max(b.x-.103,b.y-.478),b.x+b.y-.516);
 let d=min(select(1.,horizontal,(glyph&h)>0u),select(1.,vertical,(glyph&v)>0u));
 return hrInk(d,px);
}
fn hrDigits(p:vec2f,size:f32,count:u32,value:f32,pad:bool,px:f32)->f32{
 let digitWidth=1.575;
 let q=p/size;
 let col= floor(.5*f32(count)+q.x/digitWidth);
 if(col<0.||col>=f32(count)||abs(q.y)>1.25){return 0.;}
 let place=count-1u-u32(col);
 let divisor=array<u32,5>(1u,10u,100u,1000u,10000u)[place];
 let number=u32(max(0.,round(value)));
 if(!pad&&place!=0u&&divisor>number){return 0.;}
 let center=(col+.5-.5*f32(count))*digitWidth;
 return hrDigit(vec2f(q.x-center,q.y),(number/divisor)%10u,px/size);
}
const hrSea=vec3f(.073,.782,.818);
const hrIce=vec3f(.586,.865,.911);
const hrHeat=vec3f(1.,.368,.084);
const hrDark=vec3f(.0028,.0085,.011);
`;
