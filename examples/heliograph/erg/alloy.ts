export const alloy = /*wgsl*/ `
  if(kind==1950u||kind==1954u) {
   let n=abs(s.normal);
   let y=f.world.y-132.;
   let plane=select(vec2f(q.x,y),vec2f(q.y,y),n.x>n.z+.001);
   let st=select(select(plane,q,n.y>.766),uv*vec2f(22.,17.),kind==1954u);
   let detail=1.-smoothstep(.079,.581,pixel);
   let mottle=noise(st*.293);
   let water=noise(st*vec2f(1.118,.095)+mottle*.252);
   let dust=noise(st*4.153);
   let panel=st/vec2f(4.864,2.779);
   let cell=abs(fract(panel)-.5);
   let edge=max(cell.x,cell.y);
   let gap=clamp(pixel*.098,.003,.121);
   let skin=max(0.,1.-smoothstep(.115,.439,pixel));
   let seam=smoothstep(.478-gap,.498,edge)*skin;
   let score=smoothstep(.447,.488,edge)*skin;
   let mount=(1.-smoothstep(.009,.018+gap,length(cell-vec2f(.436,.408))))*skin;
   let grit=mix(.5,dust,detail);
   let coat=.702+.119*water+.194*mottle+.117*grit+.143*mix(.5,hash(floor(panel)),skin);
   let indentation=.487*seam+.317*mount-.127*score;
   let aged=mix(s.albedo,vec3f(.418,.325,.198),.023*water);
   s.albedo=aged*(coat-indentation);
   s.roughness=.393+.123*grit-.17*water+.077*seam;
   s.normal=unit(s.normal+detail*.089*vec3f(grit-.5,.44-mottle,grit-.5));
   s.occlusion=.944-.254*seam;
   if(layer==4u){
    let w=uv*select(vec2f(112.,3.),vec2f(8.,1.),kind==1954u);
    let pane=abs(fract(w)-.5);
    let split=smoothstep(.411,.46,max(pane.y,pane.x));
    let interior=hash(floor(w));
    s.albedo=vec3f(.016,.062,.086)*(1.158-.677*split);
    let shade=mix(vec3f(.204,.619,.626),vec3f(1.,.56,.235),smoothstep(.588,.621,interior));
    let glow=(.029+pow(interior,4.)*.29)*(1.-split);
    s.emission=shade*glow;
    s.metallic=.52;
    s.roughness=.18;
   }
  }
`;
