export const cirrus = /* wgsl */ `
fn cirrusDistance(d:vec3f,level:f32)->f32 {
  let height=weather.origin.y;
  let hit=sphere(d.y,height,level);
  let ground=sphere(d.y,height,0.);
  let t=select(hit.y,hit.x,height>level);
  if(t<=0.||t>=weather.profile.y||(ground.x>=0.&&t>ground.x)){return 0.;}
  return t;
}
fn cirrus(d:vec3f,bg:vec3f,level:f32,limit:f32)->vec4f {
  let t=cirrusDistance(d,level);
  if(t<=0.||t>=limit){return vec4f(0.,0.,0.,1.);}

  // A thin high-altitude ice layer stretches along a separate horizontal axis.
  let pos=(weather.origin.xz+d.xz*t)/weather.origin.w;
  let uv=vec2f(dot(pos,vec2f(.91,.41)),dot(pos,vec2f(-.41,.91)));
  let curl=textureSampleLevel(volumes,repeatNoise,vec3f(uv*.019,.68),0.);
  let q=vec3f(uv*vec2f(.022,.106)+curl.ra*vec2f(.065,.14),.14);
  let sheet=textureSampleLevel(volumes,repeatNoise,q,0.);
  let streak=textureSampleLevel(volumes,repeatNoise,q*vec3f(1.6,4.16,1.)+sheet.arg*.094,0.);
  let far=smoothstep(9.,35.,t/weather.origin.w);
  let fine=mix(.19*streak.g+.17*streak.a,.36*sheet.g,far);
  let f=.39*sheet.r+.25*sheet.a+fine;
  let opacity=weather.profile.w*smoothstep(.42,.71,f)*smoothstep(.27,.71,curl.r)*
              (1.-smoothstep(.55,1.,t/weather.profile.y));
  let phase=cloudPhase(dot(d,weather.key.xyz),.62);
  let light=weather.ambient.rgb*.56+weather.cloudLight.rgb*(.057+.027*phase);
  let color=mix(bg,light,exp(-.011*t));
  return vec4f(opacity*color,1.-opacity);
}

fn layered(d:vec3f,bg:vec3f,seed:f32,limit:f32,steps:u32)->vec4f {
  let low=march(d,bg,seed,limit,steps);
  if(weather.profile.w==0.){return low;}
  let level=max(9.8,weather.layer.x+weather.layer.y+2.);
  let high=cirrus(d,bg,level,limit);
  var color=low.rgb+low.a*(high.rgb-bg*(1.-high.a));
  if(weather.origin.y>level){color=high.rgb+high.a*low.rgb;}
  return vec4f(color,low.a*high.a);
}
`;
