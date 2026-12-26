export const breakers = /* wgsl */ `
// Positive depth points below the surface. Return additional height gradient,
// elevation and foam coverage. The same routine also handles exposed whitecaps.
fn waterBreakers(p:vec2f,dx:vec2f,dy:vec2f,t:f32,wind:vec2f,
                 depth:f32,gradient:vec2f,waves:vec4f)->vec4f{
 let power=length(wind);
 let direction=wind/max(.0001,power);
 let crest=smoothstep(.055,.158,waves.z)*smoothstep(.018,.106,-dot(waves.xy,direction));
 let caps=crest*smoothstep(.42,.96,power);
 let shoreDepth=(.124+.78*power)/.78;
 if(depth>1.62*shoreDepth||depth<-.18){return vec4f(0.,0.,0.,caps);}
 let grade=length(gradient);
 let normal=gradient/max(.014,grade);
 let shoal=smoothstep(.003,.019,grade)*(1.-.82*smoothstep(.062,.47,grade));
 let reach=shoreDepth*(.78-.23*dot(normal,direction));
 let section=depth/max(.06,reach);
 let bank=shoal*smoothstep(-.18,.01,depth)*(1.-smoothstep(.74,1.6,section));
 // Integrate c=sqrt(g*d) along a locally inclined bottom. Only the spatial
 // term depends on depth, so the phase of adjacent shoals cannot drift apart.
 let depthRoot=sqrt(max(0.,depth)+.04);
 let turn=worldNoise(p*.081+vec2f(.054,-.025)*t);
 let edge=worldNoise(p*.31+direction*.19*t+turn);
 let run=2.64*t+1.686*(depthRoot-.2)/max(.014,grade)+5.4*turn+1.62*edge;
 let phaseStep=normal*(.843/depthRoot);
 let pixel=length(vec2f(dot(dx,phaseStep),dot(dy,phaseStep)));
 let keep=1.-smoothstep(.36,2.65,pixel);
 let amount=bank*(.027+.126*power)*keep;
 let wave=sin(run);
 let height=amount*(wave+.17*(wave*wave-.5));
 let slope=amount*cos(run)*(1.+.34*wave)*phaseStep;
 let eddy=worldNoise(p*1.29+vec2f(.42,-.19)*t+vec2f(turn,edge));
 let tissue=mix(.5,eddy,1.-smoothstep(.19,1.1,max(length(dx),length(dy))));
 let energy=smoothstep(.11,.74,.28*turn+.38*edge+.34*tissue+waves.z*1.38);
 let foam=smoothstep(.55,1.08,wave+.83*(tissue-.5)+.55*(edge-.5));
 let trail=smoothstep(.1,.88,cos(run))*(.052+.26*edge);
 let surf=mix(.14,(foam+trail)*energy,keep);
 return vec4f(slope,height,saturate(caps+bank*surf));
}
`;
