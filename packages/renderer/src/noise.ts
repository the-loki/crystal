/** Continuous value noise for signed lattice coordinates, including far from the scene origin. */
export const worldNoiseWGSL = /* wgsl */ `
fn worldNoise(p:vec2f)->f32 {
 let i=vec2u(vec2i(floor(p)));
 let x=(i.x+vec4u(0u,1u,0u,1u))*0x1f123bb5u;
 let y=(i.y+vec4u(0u,0u,1u,1u))*0x54e21af3u;
 let seed=x^y;
 let h=(seed^(seed>>vec4u(15u)))*0x2c1b3c6du;
 let v=vec4f(h)*2.3283064e-10;
 let f=fract(p);
 let t=f*f*(3.-2.*f);
 let row=mix(v.xz,v.yw,t.x);
 return mix(row.x,row.y,t.y);
}
`;
