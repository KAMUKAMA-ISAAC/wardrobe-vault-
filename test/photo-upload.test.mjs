import test from "node:test";
import assert from "node:assert/strict";
import {photoKind,photoAccept,preparePhoto} from "../src/client/photo-upload.mjs";
const ascii=s=>Uint8Array.from([...s].map(c=>c.charCodeAt(0)));
test("recognizes common raster photo signatures, independent of extension or MIME",()=>{
 const cases=[
  [Uint8Array.from([255,216,255,0,0,0,0,0,0,0,0,0]),"jpeg"],
  [Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0]),"png"],
  [ascii("RIFF1234WEBP"),"webp"],
  [ascii("GIF89a123456"),"gif"],[ascii("BM1234567890"),"bmp"],
  [Uint8Array.from([73,73,42,0,0,0,0,0,0,0,0,0]),"tiff"],
  [Uint8Array.from([77,77,0,42,0,0,0,0,0,0,0,0]),"tiff"],
  [ascii("1234ftypavif0000mif1"),"avif"],
  [ascii("1234ftypheic0000"),"heif"],
  [ascii("1234ftypmif10000heix"),"heif"]
 ];
 for(const [bytes,kind] of cases)assert.equal(photoKind(bytes),kind);
 for(const ext of [".jpg",".png",".webp",".heic",".heif",".avif",".gif",".bmp",".tiff"])assert.ok(photoAccept.split(",").includes(ext));
});
test("rejects non-image, SVG, video and truncated payloads",()=>{
 for(const bytes of [ascii("<svg><script>"),ascii("%PDF-1.7 xxxxx"),ascii("1234ftypmp420000"),ascii("GIF89a")])assert.equal(photoKind(bytes),null);
});
test("rejects oversized, empty and mislabeled uploads before image decoding",async()=>{
 await assert.rejects(preparePhoto(new Blob([])),/non-empty/);
 await assert.rejects(preparePhoto({size:30_000_001}),/30 MB/);
 await assert.rejects(preparePhoto(new Blob(["not an image file"],{type:"image/jpeg"})),/supported photo/);
 assert.equal(await preparePhoto(null),null);
});
