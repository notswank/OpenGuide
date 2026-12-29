/* OpenGuide shared screenshot-border detection (MIT). No image leaves the browser. */
(function(root){
  'use strict';
  // Only trim substantial, roughly balanced bands of almost uniform black.
  // This deliberately leaves ordinary dark themes, thin borders and asymmetric
  // content alone. A wholly black frame is returned unchanged.
  function detect(data,w,h){
    if(!data||!Number.isInteger(w)||!Number.isInteger(h)||w<40||h<40||data.length<w*h*4)return null;
    function blackLine(vertical,n){
      const span=vertical?h:w, allowed=Math.floor(span*.002), stride=vertical?w*4:4;
      let at=vertical?n*4:n*w*4, other=0;
      for(let i=0;i<span;i++,at+=stride){
        // Transparent pixels are not black padding; avoid modifying uploaded PNGs
        // that intentionally use transparency.
        if(data[at]>16||data[at+1]>16||data[at+2]>16||data[at+3]<250){if(++other>allowed)return false}
      }
      return true;
    }
    function extent(vertical,fromEnd){const length=vertical?w:h;let n=0;while(n<length&&blackLine(vertical,fromEnd?length-1-n:n))n++;return n}
    function pair(a,b,len){const min=Math.max(10,Math.ceil(len*.015));
      return a>=min&&b>=min&&a+b<=len*.75&&Math.abs(a-b)<=Math.max(5,Math.max(a,b)*.18)?[a,b]:[0,0];
    }
    const [top,bottom]=pair(extent(false,false),extent(false,true),h);
    const [left,right]=pair(extent(true,false),extent(true,true),w);
    if(!(top||bottom||left||right))return null;
    const width=w-left-right,height=h-top-bottom;if(width<40||height<40)return null;
    // An all-black or near-black frame is never trimmed.
    return {x:left,y:top,width,height,sourceWidth:w,sourceHeight:h};
  }
  function remapMarker(marker,crop){
    if(!marker||!Number.isFinite(marker.x)||!Number.isFinite(marker.y))return null;
    if(!crop)return {x:marker.x,y:marker.y};
    const x=(marker.x*crop.sourceWidth/100-crop.x)*100/crop.width;
    const y=(marker.y*crop.sourceHeight/100-crop.y)*100/crop.height;
    if(x<0||x>100||y<0||y>100)return null;
    return {x,y};
  }
  function markerForCapture(marker,crop,kind){
    if(!marker||!crop)return remapMarker(marker,null);
    // tabCapture video can be letterboxed inside a fixed-size frame. Recorder
    // coordinates are percentages of the real viewport, not the padded video.
    // When the cropped aspect matches that viewport, keep the original position.
    if(kind==='stream'){
      const ratio=marker.viewportWidth/marker.viewportHeight;
      if(!Number.isFinite(ratio)||ratio<=0||Math.abs((crop.width/crop.height)/ratio-1)<.08)return remapMarker(marker,null);
    }
    return remapMarker(marker,crop);
  }
  function canvasCrop(canvas,makeCanvas){
    const w=canvas.width,h=canvas.height;
    if(!w||!h||w*h>25000000)return null;
    const ctx=canvas.getContext('2d');const rect=detect(ctx.getImageData(0,0,w,h).data,w,h);if(!rect)return null;
    const out=makeCanvas(rect.width,rect.height);out.width=rect.width;out.height=rect.height;
    out.getContext('2d').drawImage(canvas,rect.x,rect.y,rect.width,rect.height,0,0,rect.width,rect.height);
    return {canvas:out,rect};
  }
  async function cropDataUrl(image){
    // MV3 worker path for captureVisibleTab fallback. If these browser APIs are
    // unavailable the unchanged screenshot is retained by the caller.
    const blob=await (await fetch(image)).blob(),bitmap=await createImageBitmap(blob);
    try{if(bitmap.width*bitmap.height>25000000)return null;const src=new OffscreenCanvas(bitmap.width,bitmap.height);src.getContext('2d',{willReadFrequently:true}).drawImage(bitmap,0,0);
      const result=canvasCrop(src,(w,h)=>new OffscreenCanvas(w,h));if(!result)return null;
      const b=await result.canvas.convertToBlob({type:'image/jpeg',quality:.85}),bytes=new Uint8Array(await b.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768));
      return {image:'data:image/jpeg;base64,'+btoa(raw),crop:result.rect};
    }finally{bitmap.close()}
  }
  root.OpenGuideCrop={detect,remapMarker,markerForCapture,canvasCrop,cropDataUrl};
  if(typeof module==='object'&&module.exports)module.exports=root.OpenGuideCrop;
})(globalThis);
