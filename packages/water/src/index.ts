/** Add after worldNoiseWGSL. Uses metres in the horizontal XZ plane, and seconds. */
export const waterWGSL: string = /* wgsl */ `
// Four deep-water gravity waves. Keep the normal's lost variance for GGX.
fn waterBand(q:vec2f,dx:vec2f,dy:vec2f,t:f32,kx:vec4f,kz:vec4f,steep:vec4f,shift:vec4f)->vec4f{
 let k=sqrt(kx*kx+kz*kz);
 let phase=q.x*kx+q.y*kz+shift-t*sqrt(9.81*k);
 let x=dx.x*kx+dx.y*kz;
 let y=dy.x*kx+dy.y*kz;
 let visibility=1.-smoothstep(vec4f(.34),vec4f(2.72),sqrt(x*x+y*y));
 let amount=steep*visibility/k;
 let wave=sin(phase);
 let height=amount*(wave+.185*visibility*(wave*wave-.5));
 let slope=cos(phase)*amount*(1.+.37*visibility*wave);
 let variance=.5*dot(steep*steep,1.-visibility*visibility);
 return vec4f(dot(slope,kx),dot(slope,kz),dot(height,vec4f(1.)),variance);
}

// Wind length is normalized. Return height gradient in xy, height in z,
// perceptual roughness in w. Use the same derivatives as the shaded position.
fn waterWaves(p:vec2f,dx:vec2f,dy:vec2f,t:f32,wind:vec2f)->vec4f{
 let power=length(wind);
 let direction=select(vec2f(1.,0.),wind/max(.0001,power),power>.0001);
 let basis=mat2x2f(direction,vec2f(-direction.y,direction.x));
 let q=p*basis;
 let x=dx*basis;
 let y=dy*basis;
 let gust=worldNoise(q*vec2f(.022,.043)-vec2f(.12,.013)*t);
 let stream=worldNoise(q*vec2f(.082,.115)-vec2f(.167,-.043)*t);
 let strength=(.16+1.36*sqrt(saturate(power)))*(.61+.78*gust);
 let swell=waterBand(q,x,y,t,vec4f(.251,.43,.84,1.19),vec4f(.08,-.151,.34,-.81),
    vec4f(.015,.019,.015,.017),gust*vec4f(2.7,-1.7,3.2,-2.4));
 let chop=waterBand(q,x,y,t,vec4f(2.16,3.91,6.88,10.52),vec4f(-.91,1.35,-3.7,7.1),
    vec4f(.018,.017,.016,.013),stream*vec4f(-3.5,2.3,4.2,-5.1)+gust);
 let waves=swell+chop;
 let base=.132+.017*strength;
 let variance=waves.w*strength*strength;
 let roughness=sqrt(sqrt(base*base*base*base+.94*variance));
 return vec4f(basis*waves.xy*strength,waves.z*strength,roughness);
}
`;
