export function testBounds(inverted: boolean) {
  return /* wgsl */ `
@group(1) @binding(0) var hierarchy:texture_2d<f32>;
@group(1) @binding(1) var<uniform> screenSize:vec2u;

fn survives(model:mat4x4f)->bool {
  var lo=vec2f(1);
  var hi=vec2f(0);
  var nearest=${inverted ? "0.0" : "1.0"};
  for(var i=0u;i<8u;i++){
    let side=vec3u(i,i>>1u,i>>2u)&vec3u(1);
    let local=bounds.center.xyz+(vec3f(side)*2.0-1.0)*bounds.extent.xyz;
    let clip=frame.camera*(model*vec4f(local,1));
    // Do not project clipped boxes, especially those crossing the eye or near plane.
    if(clip.w<=1e-5 || clip.z<=1e-5 || clip.z>=clip.w || any(abs(clip.xy)>=vec2f(clip.w))){
      return true;
    }
    let point=clip.xyz/clip.w;
    let uv=point.xy*vec2f(0.5,-0.5)+0.5;
    lo=min(lo,uv);
    hi=max(hi,uv);
    nearest=${inverted ? "max" : "min"}(nearest,point.z);
  }
  let first=vec2i(floor(lo*vec2f(screenSize)))-1;
  let last=vec2i(floor(hi*vec2f(screenSize)))+1;
  if(any(first<vec2i(0))||any(last>=vec2i(screenSize))){return true;}

  // Level zero covers 2x2 pixels. The last cell absorbs any odd tail.
  let span=vec2u(last-first+1);
  let level=min(firstLeadingBit(max(2u,max(span.x,span.y)))-1u,textureNumLevels(hierarchy)-1u);
  let shifts=vec2u(level+1u);
  let edge=textureDimensions(hierarchy,level)-1u;
  let begin=min(vec2u(first)>>shifts,edge);
  let end=min(vec2u(last)>>shifts,edge);
  for(var y=begin.y;y<=end.y;y++){
    for(var x=begin.x;x<=end.x;x++){
      let farthest=textureLoad(hierarchy,vec2u(x,y),level).r;
      if(${inverted ? "nearest>=farthest*(1.0-0.0001)" : "nearest<=farthest+0.0001"}){return true;}
    }
  }
  atomicAdd(&commands.hidden,1u);
  return false;
}
`;
}

export function reduceSource(input: "single" | "msaa" | "level", inverted: boolean) {
  const op = inverted ? "min" : "max";
  const source = {
    single: "texture_depth_2d",
    msaa: "texture_depth_multisampled_2d",
    level: "texture_2d<f32>",
  };
  const read =
    input === "msaa"
      ? `for(var s=0;s<4;s++){farthest=${op}(farthest,textureLoad(source,coord,s));}`
      : `farthest=${op}(farthest,textureLoad(source,coord,0)${input === "level" ? ".r" : ""});`;
  return /* wgsl */ `
@group(0) @binding(0) var source:${source[input]};
@group(0) @binding(1) var destination:texture_storage_2d<r32float,write>;

@compute @workgroup_size(8,8)
fn reduce(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(destination);
  if(any(id.xy>=size)){return;}
  let begin=id.xy*2u;
  // The first level rounds up. Native mips round down, so their last row/column
  // can contain a third source texel. Include every sample from both cases.
  let end=select(begin+2u,textureDimensions(source),id.xy+1u==size);
  var farthest=${inverted ? "1.0" : "0.0"};
  for(var y=begin.y;y<end.y;y++){
    for(var x=begin.x;x<end.x;x++){
      let coord=vec2u(x,y);
      ${read}
    }
  }
  textureStore(destination,id.xy,vec4f(farthest));
}
`;
}
