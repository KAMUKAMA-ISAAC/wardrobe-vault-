import test from "node:test";
import assert from "node:assert/strict";
import { decodePhoto } from "../src/server/photos.mjs";
import { publicListing } from "../src/domain/catalog.mjs";
test("photo upload rejects non-image and oversized data",()=>{
 assert.throws(()=>decodePhoto(Buffer.from("<svg onload='x'>bad</svg>").toString("base64")),/JPEG/);
 assert.throws(()=>decodePhoto("A".repeat(4000004)),/3 MB/);
});
test("photo upload detects PNG content",()=>{
 const bytes=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0,0,0,0,0]);
 assert.equal(decodePhoto(bytes.toString("base64")).contentType,"image/png");
});
test("catalogue serves stored photo only through the gated route",()=>{
 const row={asking_price:100000,buyer_bps:500,seller_bps:500,image_url:"uploaded/12345678-1234-1234-1234-123456789abc"};
 assert.equal(publicListing(row).imageUrl,"/api/photo?id=12345678-1234-1234-1234-123456789abc");
 assert.equal(publicListing({...row,image_url:"uploaded/../../bad"}).imageUrl,null);
});
