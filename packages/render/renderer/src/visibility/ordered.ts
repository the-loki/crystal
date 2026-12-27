// The sun never reads transparent instances. Its odd slots can temporarily hold visibility masks.
export const orderedCamera = -2;
export const groupSize = 256;
export const stripSize = 4096;

const writeVisible = /* wgsl */ `
fn writeVisible(lane:u32,base:u32,offset:u32,masks:vec2u)->u32 {
  let word=lane>>5u;
  let bit=1u<<(lane&31u);
  let low=countOneBits(masks.x);
  if((masks[word]&bit)!=0u){
    let rank=countOneBits(masks[word]&(bit-1u))+select(0u,low,word==1u);
    visible[2u*(offset+rank)]=base+lane;
  }
  return low+countOneBits(masks.y);
}
`;

export const orderedVisibility =
  writeVisible +
  /* wgsl */ `
var<workgroup> keep:array<atomic<u32>,${groupSize / 32}>;

fn retain(thread:u32,count:u32) {
  let lane=thread&63u;
  let first=(thread>>6u)*${groupSize}u;
  let size=min(count-first,${groupSize}u);
  for(var local=lane;local<size;local+=64u){
    if(cameraVisible(first+local)){atomicOr(&keep[local>>5u],1u<<(local&31u));}
  }
  workgroupBarrier();
  if(count<=${groupSize}u){
    var total=0u;
    for(var base=0u;base<size;base+=64u){
      let word=base>>5u;
      let masks=vec2u(atomicLoad(&keep[word]),atomicLoad(&keep[word+1u]));
      total+=writeVisible(lane,base,total,masks);
    }
    if(lane==0u){atomicStore(&commands.draw[0].count,total);}
  }else if(lane*32u<size){
    visible[((first>>5u)+lane)*2u+1u]=atomicLoad(&keep[lane]);
  }
}
`;

// Each strip reconstructs its own starting rank from the compact masks. There is no
// spin wait or dependency on workgroup scheduling, including for sparse final strips.
export const expandVisibility = /* wgsl */ `
var<workgroup> prior:atomic<u32>;
fn bitsAt(word:u32)->u32 {return visible[2u*word+1u];}

@compute @workgroup_size(64)
fn expand(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) lane:u32) {
  let count=u32(bounds.center.w);
  let start=group.x*${stripSize}u;
  let end=min(count,start+${stripSize}u);
  var prefix=0u;
  for(var word=lane;word<(start>>5u);word+=64u){
    prefix+=countOneBits(bitsAt(word));
  }
  if(prefix!=0u){atomicAdd(&prior,prefix);}
  workgroupBarrier();
  var offset=atomicLoad(&prior);
  for(var base=start;base<end;base+=64u){
    let word=base>>5u;
    var masks=vec2u(bitsAt(word),0u);
    if(base+32u<end){masks.y=bitsAt(word+1u);}
    offset+=writeVisible(lane,base,offset,masks);
  }
  if(lane==0u && end==count){atomicStore(&commands.draw[0].count,offset);}
}
`;
