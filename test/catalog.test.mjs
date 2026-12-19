import { test } from "node:test";
import assert from "node:assert/strict";
import { publicListing } from "../src/domain/catalog.mjs";
const row={id:"123",title:"Evening dress",seller:"Test seller",asking_price:"1000000",buyer_bps:1000,seller_bps:500,image_url:"https://example.com/photo.jpg",private_document_key:"private",auth_subject:"private"};
test("public price and no private fields",()=>{const item=publicListing(row);assert.equal(item.price,1100000);assert.equal(item.imageUrl,"https://example.com/photo.jpg");assert.equal("private_document_key" in item,false);assert.equal("auth_subject" in item,false);assert.equal("asking_price" in item,false);});
test("invalid image URL hidden",()=>{for(const image_url of ["javascript:alert(1)","https://person:pass@example.org","private/key.jpg",null])assert.equal(publicListing({...row,image_url}).imageUrl,null);});
