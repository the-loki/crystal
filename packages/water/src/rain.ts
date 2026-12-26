/** Rain impacts on shallow sheets of water. Requires worldNoiseWGSL. */
export const rainRipplesWGSL = /* wgsl */ `
fn impact(cell:vec2f,time:f32)->vec2f{
 let grid=floor(cell);
 let random=worldNoise(grid);
 let index=floor(time+random);
 let age=fract(time+random);
 let center=vec2f(worldNoise(grid+vec2f(index,-17.)),worldNoise(grid-vec2f(43.,index)));
 let v=fract(cell)-(.268+center*.464);
 let d=length(v);
 let front=d-(.044+.197*age);
 let crest=sin(202.*front);
 let train=exp(-front*front*453.)*(1.-smoothstep(.0,.027,front));
 let travel=smoothstep(.0,.064,age)*(1.-smoothstep(.36,1.,age));
 let amount=travel*train*smoothstep(.001,.029,d);
 return v/max(.0001,d)*(.182*crest*amount);
}

// XZ height gradient, input footprint in metres. Distant rings merge into roughness.
fn rainRipples(p:vec2f,seconds:f32,pixel:f32)->vec2f{
 if(pixel>=.042){return vec2f(0.);}
 let turn=mat2x2f(.8,-.6,.6,.8);
 let fine=impact(p*2.27,seconds*1.65);
 let pattern=turn*p*1.36+31.73;
 let large=transpose(turn)*impact(pattern,seconds*1.09);
 return fine*(1.-smoothstep(.0025,.018,pixel))+
    large*(1.-smoothstep(.004,.042,pixel));
}
`;
