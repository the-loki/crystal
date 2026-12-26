export const detail = /* wgsl */ `
override sceneHDR:bool;
fn reconstruct(uv:vec2f,dimensions:vec2f)->vec3f {
  if(settings.detail.z==0.0){return fetch(uv);}
  let pixel=uv*dimensions-0.5;
  let t=fract(pixel);
  let center=floor(pixel)+0.5;
  let left=t*(t*(1.0-0.5*t)-0.5);
  let right=t*t*(0.5*t-0.5);
  let middle=1.0-left-right;
  let portion=t*(0.5+t*(2.0-1.5*t))/middle;
  let start=(center-1.0)/dimensions;
  let pair=(center+portion)/dimensions;
  let end=(center+2.0)/dimensions;
  let xs=vec3f(start.x,pair.x,end.x);
  let ys=vec3f(start.y,pair.y,end.y);
  let wx=vec3f(left.x,middle.x,right.x);
  let wy=vec3f(left.y,middle.y,right.y);
  var result=vec3f(0.0);
  for(var y=0u;y<3u;y++){
    for(var x=0u;x<3u;x++){
      result+=fetch(vec2f(xs[x],ys[y]))*wx[x]*wy[y];
    }
  }
  if(sceneHDR){return max(result,vec3f(0));}
  return saturate(result);
}

struct Cross {
  up:vec3f,
  down:vec3f,
  left:vec3f,
  right:vec3f,
}
fn luma(rgb:vec3f)->f32 {
  return sqrt(luminance(rgb));
}
fn antialias(uv:vec2f,step:vec2f,c:vec3f,n:Cross,mean:vec3f)->vec3f {
  let up=luma(n.up);
  let down=luma(n.down);
  let left=luma(n.left);
  let right=luma(n.right);
  let center=luma(c);
  let lo=min(center,min(min(up,down),min(left,right)));
  let hi=max(center,max(max(up,down),max(left,right)));
  let span=hi-lo;
  if(span<max(0.04,0.125*hi)){return c;}
  let tangent=vec2f(up-down,right-left);
  let direction=step*tangent/max(length(tangent),0.0001);
  let along=(fetch(uv+direction*0.7)+fetch(uv-direction*0.7))*0.5;
  let discontinuity=abs(center-(up+down+left+right)*0.25)/span;
  let weight=smoothstep(0.15,0.88,discontinuity);
  let edge=mix(c,along,0.55);
  return mix(edge,mean,0.34*weight);
}

fn resolve(uv:vec2f)->vec3f {
  let dims=vec2f(textureDimensions(image));
  let color=reconstruct(uv,dims);
  if(settings.detail.x==0.0&&settings.detail.y==0.0){return color;}
  let texel=1.0/dims;
  let dx=vec2f(texel.x,0.0);
  let dy=vec2f(0.0,texel.y);
  let n=Cross(fetch(uv-dy),fetch(uv+dy),fetch(uv-dx),fetch(uv+dx));
  let mean=(n.up+n.down+n.left+n.right)*0.25;
  var edge=color;
  if(settings.detail.x>0.0){edge=antialias(uv,texel,color,n,mean);}
  let lo=min(color,min(min(n.up,n.down),min(n.left,n.right)));
  let hi=max(color,max(max(n.up,n.down),max(n.left,n.right)));
  let residual=(edge-mean)*(1.0-0.7*saturate(hi-lo));
  return clamp(edge+settings.detail.y*residual,lo,hi);
}
`;
