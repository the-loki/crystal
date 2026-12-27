import { plumage } from "./plumage.ts";
import { strand } from "./strand.ts";
export const oasisSurfaceWGSL = /* wgsl */ `
{
 let kind=materialVariant();
 ${plumage}
 if(kind==2503u||kind==2504u){
    let section=u32(round(f.color.a*10.));
    let lodFade=1.-smoothstep(.041,.351,max(uvWidth.x,uvWidth.y));
    if(section==1u&&kind==2503u){
       s.occlusion=.891;
       let bark=worldNoise(uv*vec2f(37.,15.));
       let thread=worldNoise(uv*vec2f(178.,41.)+.914*bark);
       let scars=.5+.5*cos(275.8*uv.y+1.363*cos(uv.x*31.416)+3.42*bark);
       let pattern=lodFade*(.41*(thread-.5)+.281*(scars-.5));
       let peat=.728+.272*smoothstep(.06,.74,uv.y);
       s.albedo=base*(.819+.494*bark+pattern)*peat;
       s.normal=unit(s.normal+vec3f(0.,pattern,0.));
       s.roughness=.864;
       return s;
    }
    if(section==5u){
       let spikes=worldNoise(uv*vec2f(43.,92.));
       let coat=worldNoise(uv*vec2f(17.,32.)+spikes);
       let fleece=lodFade*(.63*(spikes-.5)+.47*(coat-.5));
       let rim=1.-smoothstep(.13,.33,min(uv.y,1.-uv.y));
       s.albedo=base*(.871+.42*rim+fleece);
       s.normal=unit(s.normal+.413*vec3f(fleece,coat-.5,spikes-.5)*lodFade);
       s.occlusion=.91;
       s.roughness=.942;
       return s;
    }
    let view=unit(frame.eye.xyz-f.world);
    let normal=select(s.normal,-s.normal,dot(s.normal,view)<0.);
    let grain=worldNoise(uv*vec2f(18.6,4.1)+.29*p);
    let vein=1.-smoothstep(.028,.14,abs(uv.x-.5));
    let light=saturate(-dot(normal,frame.sun.xyz));
    let rim=1.-saturate(dot(normal,view));
    let wax=select(.48,1.,section==2u);
    let filament=worldNoise(uv*vec2f(29.,6.32)+grain*2.31);
    let fibre=.5+.5*cos(uv.x*46.1+uv.y*2.73+.746*grain);
    let veins=.342*(grain-.5)+.234*(filament-.5)+.152*vein+.156*(fibre-.5);
    s.occlusion=.857;
    let wetland=kind==2504u;
    let sunlet=select(.957, .73+.35*uv.y,wetland);
    let leaf=base*(sunlet+lodFade*veins);
    if(wetland){
       let edge=.43+.57*smoothstep(-.04,.571,uv.y);
       s.occlusion=.887*edge;
    }else{s.occlusion=.857;}
    s.albedo=leaf;
    s.normal=unit(normal+vec3f(.07,select(.389,.611,wetland),0.));
    s.emission=leaf*frame.radiance.rgb*(.089*light+.036*rim*rim)*wax;
    s.roughness=.741-.167*wax+.102*grain;
    s.metallic=0.;
    return s;
 }
 if(kind==2502u){
    let a=f.world;
    let up=saturate(s.normal.y);
    let waterline=60.+16.*f.material.y;
    let h=a.y-waterline;
    let pixel=max(length(worldDx),length(worldDy));
    let close=1.-smoothstep(.012,.136,pixel);
    let middle=1.-smoothstep(.13,.76,pixel);
    let normal=s.normal;
    let blend=normal*normal;
    let angle=blend*blend;
    let weights=angle/dot(angle,vec3f(1.));
    let p0=a.zy+vec2f(.24*a.y,.124*a.z);
    let p1=a.xz+vec2f(.12*a.z,-.112*a.x);
    let p2=a.xy+vec2f(-.221*a.y,.11*a.x);
    let lift=worldNoise(a.xz*.067);
    let rain=worldNoise(vec2f(a.x-.619*a.z,a.y)*vec2f(.321,.043)+lift);
    let seam=worldNoise(vec2f(a.z+.417*a.x,a.y)*vec2f(.079,.27)+lift);
    let strata=worldNoise(vec2f(a.x+a.z*.53,h)*vec2f(.035,.749)+.62*seam);
    let shelf=worldNoise(p0*.173+1.84*rain);
    let well=dot(weights,vec3f(worldNoise(p0*.741+1.37*seam),worldNoise(p1*.741+1.37*seam),worldNoise(p2*.741+1.37*seam)));
    let vein=dot(weights,vec3f(worldNoise(p0*3.22+1.93*well),worldNoise(p1*3.22+1.93*well),worldNoise(p2*3.22+1.93*well)));
    let layer=vec3f(worldNoise(p0*12.71+1.36*vein),worldNoise(p1*12.71+1.36*vein),worldNoise(p2*12.71+1.36*vein));
    let grain=dot(weights,layer);
    let pore=(vein-.5)*middle+.83*(grain-.5)*close;
    let bands=.051*sin(h*2.743+1.24*seam+3.21*strata)+.076*strata;
    let ash=.42*rain+.28*lift+.21*seam+.161*well+.189*pore;
    let carbonate=smoothstep(.39,.919,ash+bands+.127*up);
    let oxide=smoothstep(.401,.848,shelf*.49+.147*rain+.149*well+.35*f.material.x);
    let rust=mix(vec3f(.173,.118,.092),vec3f(.365,.196,.114),oxide);
    let stone=mix(rust,vec3f(.714,.612,.433),carbonate);
    let tidal=h+.24*well+.19*rain+.083*pore;
    let wet=1.-smoothstep(.25,1.41,tidal+1.12*(lift-.52));
    let kelp=smoothstep(.428,.72,.62*rain+.23*lift+.28*well+.19*pore);
    let marl=mix(stone,vec3f(.105,.149,.05),kelp*wet*.82);
    let varnish=.77+.209*rain+.123*well+.329*pore+.147*strata;
    let fissure=1.-smoothstep(.042,.298,.69*well+.31*vein+.22*(seam-.5));
    let detail=vec3f(rain-.51,well-.49,shelf-.53)*.29+.416*close*(layer-.5)+.37*pore;
    s.albedo=base*marl*varnish*(1.-.58*wet)*(1.-.53*fissure);
    s.normal=unit(s.normal+detail-dot(s.normal,detail)*s.normal);
    s.roughness=.79+.2*pore-.39*wet;
    s.metallic=0.;
    return s;
 }
 ${strand}
}
`;
