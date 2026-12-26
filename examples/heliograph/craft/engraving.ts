// Original single-stroke stencil. Each pair of hexadecimal digits is a point on a
// 9 by 13 grid. Pack two connected strokes per word, at most eight per letter.
const stencil: Record<string, string[]> = {
  H: ["00 0c", "80 8c", "06 86"],
  R: ["00 0c 6c 8a 88 66 06", "46 80"],
  "-": ["16 76"],
  O: ["20 60 82 8a 6c 2c 0a 02 20"],
  "0": ["20 60 82 8a 6c 2c 0a 02 20"],
  "7": ["0c 8c 8a 20"],
  E: ["8c 0c 00 80", "06 66"],
  L: ["0c 00 80"],
  I: ["1c 7c", "4c 40", "10 70"],
  G: ["8a 6c 2c 0a 02 20 80 86 46"],
  A: ["00 09 3c 5c 89 80", "05 85"],
  P: ["00 0c 6c 8a 88 66 06"],
};

function strokes(letter: string) {
  const words = [0, 0, 0, 0];
  let i = 0;
  for (const line of stencil[letter]) {
    const points = line.split(" ");
    for (let j = 1; j < points.length; j++) {
      const segment = Number.parseInt(points[j - 1] + points[j], 16);
      words[i >> 1] += segment * (i % 2 ? 65536 : 1);
      i++;
    }
  }
  return words.map((word) => `0x${word.toString(16)}u`).join(",");
}
const titles = ["HR-07", "HELIOGRAPH"];
const codes = titles.join("").split("");
const labels = Array.from(new Set(codes), (letter) => {
  const indices = codes.flatMap((code, i) => (letter === code ? [`${i}u`] : []));
  return `case ${indices.join(",")}: { lines=vec4u(${strokes(letter)}); }`;
}).join("\n");

export const engraving = /* wgsl */ `
  if(id==1201u||id==1209u){
    var legend=0u;
    var glyph=vec2f(50.);
    var px=1.;
    if(id==1201u){
      let port=uv.x>0.;
      legend=select(1u,0u,port);
      let center=select(3.497,3.376,port);
      let font=select(.0116,.0174,port);
      glyph=vec2f((center-abs(uv.x))*sign(uv.x),uv.y+1.61)/font;
      px=max(uvWidth.x,uvWidth.y)*.58/font;
    }else{
      let a=6.283185*uv.x;
      let baseline=1.082*(uv.y-.632)-cos(a)*mix(1.078,.36,uv.y);
      glyph=vec2f(sign(sin(a))*baseline,(uv.y-.632)*1.416)/.0133;
      px=max(uvWidth.x*4.08,uvWidth.y*1.416)*39.;
    }
    let origin=select(30.,60.,legend==1u);
    if(abs(glyph.y)<8.2&&abs(glyph.x)<origin&&px<3.5){
      let index=u32(floor((glyph.x+origin)/12.))+5u*legend;
      let cell=vec2f(fract((glyph.x+origin)/12.)*12.-2.,glyph.y+6.);
      var lines=vec4u(0u);
      switch index {
        ${labels}
        default: {}
      }
      var distance2=256.;
      for(var i=0u;i<8u;i++){
        let stroke=(lines[i>>1u]>>((i&1u)*16u))&65535u;
        if(stroke==0u){break;}
        let a=vec2f(f32(stroke>>12u),f32((stroke>>8u)&15u));
        let b=vec2f(f32((stroke>>4u)&15u),f32(stroke&15u));
        let v=b-a;
        let d=cell-a-v*saturate(dot(cell-a,v)/dot(v,v));
        distance2=min(distance2,dot(d,d));
      }
      let w=max(.19,px);
      let ink=(1.-smoothstep(.945-w,.945+w,sqrt(distance2)))*(1.-smoothstep(.99,3.45,w));
      s.albedo=mix(s.albedo,vec3f(.009,.015,.021),ink);
      s.roughness=mix(s.roughness,.473,ink);
    }
  }
`;
