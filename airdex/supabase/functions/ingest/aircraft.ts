import model from "./weights.json" with { type: "json" };

// IPTC source labels in C2PA/XMP can survive both PNG and JPEG encoding.
// A label is a review signal only. Missing or edited metadata proves nothing.
export function markedSynthetic(raw: Uint8Array) {
  const marker = /digitalsourcetype\/(?:trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|algorithmicMedia)/i;
  const decoder = new TextDecoder("latin1");
  for (let i=0;i<raw.length;i+=65536)
    if (marker.test(decoder.decode(raw.subarray(i,i+65664)))) return true;
  return false;
}

// Binary aircraft resemblance, not an authenticity or aircraft type probability.
// Average 8x8 subsamples per cell across the entire oriented frame.
export function aircraftScore(img:{width:number;height:number;data:Uint8Array | Uint16Array | Uint8ClampedArray}, channels:number, orientation:number) {
  const gray=new Float64Array(1024);
  const x=new Float64Array(176);
  for(let y=0;y<256;y++) for(let col=0;col<256;col++){
    const u=orientation===6||orientation===8?y:col;
    const v=orientation===6||orientation===8?col:y;
    const a=orientation===8||orientation===3?255-u:u;
    const b=orientation===6||orientation===3?255-v:v;
    const src=channels*(Math.floor((a+.5)*img.width/256)+img.width*Math.floor((b+.5)*img.height/256));
    for(let k=0;k<3;k++){
      const value=img.data[src+k]/(64*255);
      gray[(y>>3)*32+(col>>3)]+=value/3;
      x[128+k*16+(y>>6)*4+(col>>6)]+=value/64;
    }
  }
  // A featureless image can otherwise score highly because of the sky prior.
  if (Math.max(...gray)-Math.min(...gray)<0.12) return 0;
  for(let y=1;y<31;y++) for(let col=1;col<31;col++){
    const i=y*32+col, dx=gray[i+1]-gray[i-1],dy=gray[i+32]-gray[i-32];
    const bin=Math.round(Math.atan2(dy,dx)*8/Math.PI)&7;
    x[((y>>3)*4+(col>>3))*8+bin]+=Math.hypot(dx,dy);
  }
  for(let i=0;i<128;i+=8){
    const sum=x.subarray(i,i+8).reduce((a,b)=>a+b,.5);
    for(let k=i;k<i+8;k++) x[k]=Math.sqrt(x[k]/sum);
  }
  const logit=model.weights.reduce((v,w,i)=>v+w*x[i],model.bias);
  return 1/(1+Math.exp(-logit));
}
