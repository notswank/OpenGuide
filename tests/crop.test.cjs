const {test}=require('node:test'),assert=require('node:assert/strict');
const {detect,remapMarker,markerForCapture}=require('../crop.js');
function img(w,h,l,t,r,b,fill=[220,230,240]){const a=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,c=x>=l&&x<w-r&&y>=t&&y<h-b?fill:[0,0,0];a.set([...c,255],i)}return a}
test('letterboxed screenshots crop symmetrical top/bottom or side padding',()=>{
  assert.deepEqual(detect(img(320,320,0,80,0,80),320,320),{x:0,y:80,width:320,height:160,sourceWidth:320,sourceHeight:320});
  assert.deepEqual(detect(img(400,200,60,0,60,0),400,200),{x:60,y:0,width:280,height:200,sourceWidth:400,sourceHeight:200});
  assert.deepEqual(detect(img(320,320,20,60,20,60),320,320),{x:20,y:60,width:280,height:200,sourceWidth:320,sourceHeight:320});
});
test('does not remove normal content, thin borders, asymmetric edges, all-black or transparent frames',()=>{
  assert.equal(detect(img(320,200,0,0,0,0),320,200),null);assert.equal(detect(img(320,200,0,1,0,1),320,200),null);
  assert.equal(detect(img(320,200,0,60,0,0),320,200),null);assert.equal(detect(img(320,200,0,0,0,0,[0,0,0]),320,200),null);
  assert.equal(detect(new Uint8ClampedArray(320*200*4),320,200),null);
  // A nearly black but non-black UI edge remains unchanged.
  assert.equal(detect(img(320,200,0,0,0,0,[30,30,30]),320,200),null);
});
test('viewport marker remains aligned on true video letterboxing; image-relative marker maps to new bounds',()=>{
 const c={x:0,y:80,width:320,height:160,sourceWidth:320,sourceHeight:320};
 assert.deepEqual(markerForCapture({x:30,y:20,viewportWidth:1280,viewportHeight:640},c,'stream'),{x:30,y:20});
 assert.deepEqual(remapMarker({x:30,y:37.5},c),{x:30,y:25});assert.equal(remapMarker({x:30,y:10},c),null);
});
