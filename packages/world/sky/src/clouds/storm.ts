export const stormShape = /* wgsl */ `
// Shear grows above the updraft. Keep the storm base at the published
// offset while the upper ice spreads downwind.
fn anvilWind(h:f32,strength:f32)->vec3f{
  let heading=weather.twilight.w;
  let lean=.028*smoothstep(.09,.77,h)+.057*smoothstep(.58,.94,h);
  return vec3f(cos(heading),0.,sin(heading))*(lean*strength);
}

fn thunderhead(h:f32,coverage:f32,field:vec4f,lobes:vec4f)->vec2f{
  let cell=.66*lobes.r+.34*field.r;
  let plume=smoothstep(.38,.71,cell+.18*coverage);
  let shelf=smoothstep(.05,.16,h)*(1.-smoothstep(.23,.4,h));
  let root=.025+.081*lobes.a+.027*(1.-plume);
  let peak=smoothstep(.72,.95,plume)*smoothstep(.35,.72,lobes.g);
  let cap=.82+.048*field.g+.037*lobes.r+.073*peak;
  let roof=.38+.49*plume+.076*lobes.g;
  let trunk=smoothstep(root,root+.065,h)*(1.-smoothstep(roof-.16,roof,h));
  let ice=.63*field.r+.17*field.g+.20*lobes.r+.34*coverage;
  let canopy=smoothstep(.61,.748,h)*(1.-smoothstep(cap-.082,cap,h));
  let shape=max(trunk,canopy*smoothstep(.32,.6,ice));
  let column=.42*lobes.r+.18*lobes.g+.16*lobes.b+.24*field.r;
  let wall=column+.44*coverage-.546+.104*(plume-.48)+.046*shelf;
  let density=mix(wall,ice-.53,canopy*.79)-.39*(1.-shape);
  return vec2f(shape,density);
}
`;

export const stormLight = /* wgsl */ `
// Light trapped in the core loses direction faster than the light
// transmitted by the icy canopy. Keep a skylight floor in the darkest rain.
fn stormLight(h:f32,tau:f32,phase:f32,mu:f32,diffusion:f32,powder:f32)->vec3f{
  let ice=smoothstep(.53,.87,h);
  let shallow=exp(-tau*.36);
  let middle=exp(-tau*.105);
  let core=exp(-tau*.028);
  let diffuse=(.46*shallow+.158*middle+.047*core)*(.23+1.47*h+.39*ice);
  let silver=cloudPhase(mu,.895)*.14*exp(-tau*.76)*(.73+.77*ice);
  let direct=.098*phase*exp(-tau)*diffusion+.082*silver;
  let rim=direct/(1.+.31*direct);
  let beam=weather.cloudLight.rgb*(rim+.091*diffuse*diffusion);
  let depth=(.104+.81*h+.25*ice)*(.74+.26*middle);
  let sky=weather.ambient.rgb*vec3f(.83,.92,1.08)*depth*(1.-.093*powder);
  let ground=weather.ground.rgb*.0045*weather.cloudLight.rgb*(1.-h);
  return beam+sky+ground;
}
`;
