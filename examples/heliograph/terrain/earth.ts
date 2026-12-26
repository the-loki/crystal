export const terrainFunctions = /* wgsl */ `
struct Soil {
 reflectance:vec3f,
 slope:vec2f,
 roughness:f32,
}
fn soilMap(p:vec2f,dx:vec2f,dy:vec2f,tile:vec2f,scale:f32)->Soil{
 let uv=tile*.5+.03125+fract(p/scale)*.4375;
 let du=dx*(.4375/scale);
 let dv=dy*(.4375/scale);
 let albedo=textureSampleGrad(albedoMap,materialSampler,uv,du,dv).rgb;
 let detail=textureSampleGrad(tangentMap,materialSampler,uv,du,dv).rgb;
 return Soil(albedo,detail.xy*2.-1.,detail.z);
}

fn earth(s:Surface,w:vec3f,dx:vec3f,dy:vec3f)->Surface{
 var soil=s;
 let q=w.xz;
 let footprint=max(length(dx),length(dy));
 let mask=virtualSampleGrad(.5+q/32768.,dx.xz/32768.,dy.xz/32768.);
 let deposits=worldNoise(q*.00128);
 let veins=worldNoise(q*.0071+deposits);
 let fleck=worldNoise(q*.0628+veins);
 let aridity=worldNoise(q*.000202);
 let stratum=w.y+38.*veins+112.*deposits;
 let seam=sin(stratum*.081)+.68*sin(stratum*.127)+.48*sin(stratum*.248);
 let pale=smoothstep(.26,.79,aridity*.62+.27*veins+seam*.114);
 let red=vec3f(.324,.121,.048);
 let buff=vec3f(.616,.39,.199);
 let rock=mix(red,buff,pale);
 let salt=1.-smoothstep(2.,14.,w.y+7.*(veins-.5)+1.6*fleck);
 let dunes=smoothstep(8100.,12340.,q.y)*smoothstep(6800.,10740.,q.x);
 let pit=1.-smoothstep(1950.,2800.,distance(q,vec2f(-8620.,-5350.)));
 let cliff=1.-smoothstep(.71,.96,s.normal.y+.078*(fleck-.5)+.06*(veins-.5));
 let fine=1.-smoothstep(.113,.38,footprint);
 let wind=mix(.28*aridity+.31*veins+.33*(1.-mask.b),1.,dunes);
 let dust=mix(vec3f(.33,.20,.115),vec3f(.55,.31,.146),wind);
 let chalk=mix(vec3f(.42,.375,.298),vec3f(.756,.69,.588),deposits);
 let runoff=smoothstep(.39,.88,mask.a)*.42+smoothstep(.43,.91,mask.g)*.47;
 let valley=mix(dust,rock*.58,runoff);
 let stone=mix(rock*.75,vec3f(.123,.091,.072),.42*mask.b+pit*.3);
 var color=mix(valley,stone,cliff);
 color=mix(color,chalk,salt);
 var relief=vec3f(0.);
 var rough=.86;
 if(fine>.001 && cliff<1.){
    let tile=select(vec2f(1.,0.),vec2f(0.,1.),salt>.31);
    let a=soilMap(q,dx.xz,dy.xz,tile,6.5);
    let b=soilMap(q,dx.xz,dy.xz,vec2f(1.),3.7);
    let k=smoothstep(.38,.84,wind+.92*(fleck-.48))*(1.-salt);
    let detail=mix(dot(a.reflectance,vec3f(.9,3.,.82)),dot(b.reflectance,vec3f(2.,4.,2.)),k);
    let d=fine*(1.-cliff);
    color*=mix(1.,detail,d);
    rough=mix(rough,max(.63,mix(a.roughness,b.roughness,k)),d);
    relief+=d*vec3f(mix(a.slope.x,b.slope.x,k),0.,-mix(a.slope.y,b.slope.y,k));
 }
 let exposed=cliff*(1.-smoothstep(1.05,3.6,footprint));
 if(exposed>.001){
    let faceX=soilMap(vec2f(w.z,-w.y),vec2f(dx.z,-dx.y),vec2f(dy.z,-dy.y),vec2f(0.),34.);
    let faceZ=soilMap(vec2f(w.x,-w.y),vec2f(dx.x,-dx.y),vec2f(dy.x,-dy.y),vec2f(0.),34.);
    let weight=smoothstep(-.24,.24,abs(s.normal.x)-abs(s.normal.z));
    let wall=mix(faceZ.reflectance,faceX.reflectance,weight);
    color*=mix(vec3f(1.),wall*vec3f(4.61,10.8,28.),exposed);
    relief+=exposed*mix(vec3f(faceZ.slope,0.),vec3f(0.,faceX.slope.yx),weight);
 }
 let scatter=1.+(deposits-.5)*.25+(veins-.5)*.22+(fleck-.5)*.16;
 let wet=1.-smoothstep(-.67,.54,w.y+fleck*.13);
 let ao=mask.r*(1.-.33*runoff);
 soil.albedo=color*scatter*mix(.49,1.,ao)*(1.-.67*wet);
 soil.emission=vec3f(0.);
 soil.occlusion=ao;
 soil.normal=unit(s.normal+relief*.87*(1.-.69*wet));
 soil.roughness=mix(rough,.27,wet);
 return soil;
}
`;

export const terrainBody = /* wgsl */ `
if(materialVariant()==1100u){
 return earth(s,f.world,worldDx,worldDy);
}
`;
