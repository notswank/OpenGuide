'use strict';
const video=document.querySelector('video'), canvas=document.querySelector('canvas');
let stream=null, session=null;
function stop(){
  session=null;
  if(stream)stream.getTracks().forEach(t=>t.stop());
  stream=null;video.srcObject=null;canvas.width=canvas.height=1;
}
async function start(m){
  stop();
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:m.streamId}}});
    session=m.session;
    const current=stream;
    for(const t of stream.getTracks())t.addEventListener('ended',()=>{
      if(stream===current && session){const ended=session;stop();chrome.runtime.sendMessage({type:'streamEnded',session:ended}).catch(()=>{})}
    });
    video.srcObject=stream;
    await video.play();
    // Metadata may be ready before a drawable video frame exists.
    if(!video.videoWidth||video.readyState<2)await new Promise((resolve,reject)=>{
      let timer;const done=()=>{clearTimeout(timer);video.removeEventListener('loadeddata',done);resolve()};
      timer=setTimeout(()=>{video.removeEventListener('loadeddata',done);reject(Error('No video frame received.'))},4000);
      video.addEventListener('loadeddata',done,{once:true});
      if(video.videoWidth&&video.readyState>=2)done();
    });
    if(!video.videoWidth||video.readyState<2)throw Error('No video frame received.');
    return {};
  }catch(e){stop();throw e}
}
function frame(m){
  if(!stream||session!==m.session||!video.videoWidth||video.readyState<2)throw Error('Tab screenshot stream is not ready.');
  const scale=Math.min(1,1920/video.videoWidth);
  canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});ctx.drawImage(video,0,0,canvas.width,canvas.height);
  let trimmed=null;try{trimmed=OpenGuideCrop.canvasCrop(canvas,()=>document.createElement('canvas'))}catch(e){console.warn('Black-border crop skipped:',e)}
  const image=(trimmed?.canvas||canvas).toDataURL('image/jpeg',0.85);
  const crop=trimmed?.rect||null;
  // Never persist recordings or a frame buffer. Only return this requested still image.
  canvas.width=canvas.height=1;
  return {image,crop};
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(m.target!=='capture')return false;
  Promise.resolve().then(()=>{
    if(m.type==='startStream')return start(m);
    if(m.type==='stopStream'){stop();return {}}
    if(m.type==='frame')return frame(m);
    throw Error('Unknown capture request.');
  }).then(v=>respond({ok:true,...v}),e=>respond({ok:false,error:e.message}));
  return true;
});
