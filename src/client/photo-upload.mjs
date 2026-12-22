
/* Keep storage raster-only. Decode accepted formats locally and upload a bounded JPEG. */
export const photoAccept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,image/tiff,image/heic,image/heif,.jpg,.jpeg,.jfif,.png,.webp,.gif,.avif,.bmp,.tif,.tiff,.heic,.heif";
export const photoHelp="JPG, PNG, WebP, HEIC/HEIF, AVIF, GIF, BMP or TIFF. Up to 30 MB each; optimized automatically.";
const maxInput=30_000_000,maxPixels=60_000_000,maxOutput=2_900_000;
const ascii=(x,start,end)=>String.fromCharCode(...x.slice(start,end));
export function photoKind(bytes){
 if(bytes.length<12)return null;
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return "jpeg";
 if([137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b))return "png";
 if(ascii(bytes,0,4)==="RIFF"&&ascii(bytes,8,12)==="WEBP")return "webp";
 if(["GIF87a","GIF89a"].includes(ascii(bytes,0,6)))return "gif";
 if(ascii(bytes,0,2)==="BM")return "bmp";
 if((bytes[0]===73&&bytes[1]===73&&bytes[2]===42&&bytes[3]===0)||(bytes[0]===77&&bytes[1]===77&&bytes[2]===0&&bytes[3]===42))return "tiff";
 if(ascii(bytes,4,8)==="ftyp"){
  const brands=[ascii(bytes,8,12)];
  for(let i=16;i+4<=bytes.length&&i<128;i+=4)brands.push(ascii(bytes,i,i+4));
  if(brands.some(x=>["avif","avis"].includes(x)))return "avif";
  if(brands.some(x=>["heic","heix","hevc","hevx","heim","heis","hevm","hevs","mif1","msf1"].includes(x)))return "heif";
 }
 return null;
}
function dimensions(w,h){if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w*h>maxPixels)throw new Error("Choose a photo below 60 megapixels.");}
function canvas(w,h){const c=document.createElement("canvas");c.width=w;c.height=h;return c;}
async function nativeImage(blob){
 const url=URL.createObjectURL(blob);
 try{const img=new Image();img.src=url;await img.decode();dimensions(img.naturalWidth,img.naturalHeight);return img;}
 finally{URL.revokeObjectURL(url);}
}
async function sourceImage(file,kind){
 const type=kind==="heif"?"image/heic":kind==="tiff"?"image/tiff":"image/"+kind;
 const blob=new Blob([file],{type});
 if(kind==="tiff"){
  const {default:UTIF}=await import("utif");
  const buf=await file.arrayBuffer(),ifd=UTIF.decode(buf)[0];
  if(!ifd)throw new Error("This TIFF has no readable image.");
  const w=Number(ifd.t256?.[0]),h=Number(ifd.t257?.[0]);dimensions(w,h);
  UTIF.decodeImage(buf,ifd);
  const rgba=UTIF.toRGBA8(ifd),c=canvas(w,h),ctx=c.getContext("2d");
  if(!ctx||rgba.length!==w*h*4)throw new Error("This TIFF cannot be decoded.");
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba),w,h),0,0);return c;
 }
 if(kind==="heif"){
  try{return await nativeImage(blob);}catch{}
  const {default:heic2any}=await import("heic2any");
  const result=await heic2any({blob,toType:"image/jpeg",quality:.92});
  return nativeImage(Array.isArray(result)?result[0]:result);
 }
 return nativeImage(blob);
}
function jpeg(c,quality){return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error("Unable to optimize this photo.")),"image/jpeg",quality));}
async function prepare(file,maxEdge=2400,maxBytes=maxOutput){
 if(!file||!file.size)throw new Error("Choose a non-empty photo.");
 if(file.size>maxInput)throw new Error("Choose a photo under 30 MB.");
 const kind=photoKind(new Uint8Array(await file.slice(0,128).arrayBuffer()));
 if(!kind)throw new Error("Choose a supported photo: JPG, PNG, WebP, HEIC/HEIF, AVIF, GIF, BMP or TIFF.");
 let src;
 try{src=await sourceImage(file,kind);}catch(e){throw new Error(e?.message?.includes("megapixels")?e.message:"This photo could not be decoded. Try exporting it as JPG or PNG.");}
 const w=src.naturalWidth||src.width,h=src.naturalHeight||src.height;
 dimensions(w,h);
 let edge=maxEdge;
 for(let pass=0;pass<5;pass++){
  const scale=Math.min(1,edge/Math.max(w,h)),c=canvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))),ctx=c.getContext("2d",{alpha:false});
  if(!ctx)throw new Error("Unable to prepare photo on this device.");
  ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(src,0,0,c.width,c.height);
  for(const quality of [.91,.82,.72,.62]){const out=await jpeg(c,quality);if(out.size<=maxBytes)return out;}
  edge=Math.floor(edge*.75);
 }
 throw new Error("This photo is too large to optimize. Try a smaller image.");
}
const cache=new WeakMap();
export function preparePhoto(file){if(!file)return Promise.resolve(null);let p=cache.get(file);if(!p){p=prepare(file);cache.set(file,p);p.catch(()=>cache.delete(file));}return p;}
export async function photoDataUrl(file){const blob=await preparePhoto(file);if(!blob)return null;return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(new Error("Could not read the optimized photo."));r.readAsDataURL(blob);});}
export async function encodePhoto(file){const data=await photoDataUrl(file);return data?data.split(",")[1]:null;}

// Avatars need a much smaller optimized payload than full listing photographs.
export async function encodeAvatarPhoto(file){const blob=await prepare(file,768,400_000);return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(new Error("Could not read your profile photo."));reader.readAsDataURL(blob);});}
