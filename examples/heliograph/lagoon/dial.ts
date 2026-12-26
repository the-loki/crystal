// Island number painted on the receiver and the sorting house. All strokes
// share a pixel footprint so their outlines thin out together on approach.
export const dial = /* wgsl */ `
  var label=vec2f(0.);
  var width=0.;
  if(kind==1505u && f.normal.y>.84) {
    let offset=f.world.xz-vec2f(4500.,2800.);
    let radius=length(offset);
    let turn=atan2(offset.y,offset.x)*.159154943;
    let blade=fract(turn*32.);
    let rim=min(blade,1.-blade)*radius*.19635;
    let track=abs(radius-32.);
    let grid=abs(fract(radius/4.8)-.5)*4.8;
    width=max(uvWidth.x,uvWidth.y)*43.5;
    let band=1.-smoothstep(1.44,1.51+width,track);
    let dash=abs(fract(turn*96.)-.5);
    let marks=(1.-smoothstep(.4,.52+width,abs(radius-35.)))*(1.-smoothstep(.15,.23+width*.4,dash));
    let line=1.-smoothstep(.022,.097+width,min(grid,rim));
    let bevel=1.-smoothstep(.11,.22+width,min(grid,rim));
    let graphite=vec3f(.022,.047,.06);
    let stripe=vec3f(.83,.095,.017);
    let scale=1.-smoothstep(.11,1.21,width);
    let panel=fract(turn*16.);
    let slot=1.-smoothstep(.25,.31+width*.05,abs(panel-.5));
    let tooth=1.-smoothstep(1.21,1.41+width,abs(radius-39.6));
    let face=1.-smoothstep(1.2,1.36+width,abs(radius-12.4));
    let key=1.-smoothstep(.13,.26+width,abs(track-1.94));
    let variation=worldNoise(vec2f(floor(turn*32.),floor((radius+2.4)/4.8)));
    s.albedo*=.88+.16*variation+.09*bevel;
    s.albedo=mix(s.albedo,graphite,line*.65*scale);
    s.albedo=mix(s.albedo,stripe,band);
    s.albedo=mix(s.albedo,graphite,saturate(marks*scale+key*.64+tooth*slot+face*.82));
    s.albedo=mix(s.albedo,vec3f(.95,.7,.23),band*marks*.85);
    let warning=step(.5,fract(turn*120.))*(1.-smoothstep(.4,.53+width,abs(radius-41.8)));
    s.albedo=mix(s.albedo,graphite,warning*.77*scale);
    label=(sign(offset.y)*offset-vec2f(0.,22.))*.37;
    width*=.37;
  }
  if(kind==1509u) {
    label=vec2f((uv.x-.5)*7.2,(.5-uv.y)*3.24);
    width=max(uvWidth.x*3.6,uvWidth.y*1.62);
  }
  if(width>0. && width<.64 && abs(label.y)<1.62 && abs(label.x)<3.68) {
    let l=label+vec2f(2.28,0.);
    let upright=min(max(abs(l.x+.66),abs(l.y)-1.),max(abs(l.y-1.),abs(l.x)-.66));
    let contour=abs(label)-vec2f(.35,.65);
    let zero=abs(length(max(contour,vec2f(0.)))-.35);
    let r=label-vec2f(2.19,0.);
    let bar=abs(r.x)-.65;
    let three=min(max(bar,min(abs(r.y),abs(abs(r.y)-1.))),max(abs(r.x-.65),abs(r.y)-1.));
    let glyph=min(upright,min(zero,three));
    let ink=1.-smoothstep(.15-width,.18+width,glyph);
    let paint=select(vec3f(.025,.05,.068),vec3f(.95,.91,.77),kind==1509u);
    s.albedo=mix(s.albedo,paint,ink*(1.-smoothstep(.28,.64,width)));
  }
`;
