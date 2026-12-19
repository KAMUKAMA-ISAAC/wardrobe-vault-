import test from "node:test";
import assert from "node:assert/strict";
import { categoryOf,futureDate,allowedFulfillment } from "../src/domain/shop.mjs";
import { publicListing,safeCatalogImage } from "../src/domain/catalog.mjs";
const id="12345678-1234-1234-1234-123456789abc";
test("private photos require the authenticated photo route",()=>{assert.equal(safeCatalogImage("uploaded/"+id,true),"/api/photo?id="+id+"&private=1");assert.equal(safeCatalogImage("https://example.com/private.jpg",true),null);});
test("gallery preserves safe approved image order",()=>{const item=publicListing({title:"Coat",asking_price:100000,buyer_bps:1000,seller_bps:500,images:[{key:"uploaded/"+id,alt:"Front"},{key:"javascript:alert(1)",alt:"bad"},{key:"https://example.com/back.jpg",alt:"Back"}]});assert.equal(item.photos.length,2);assert.equal(item.photos[0].alt,"Front");assert.equal(item.price,110000);});
test("category and inspection dates are validated",()=>{assert.equal(categoryOf("Handbags"),"Handbags");assert.throws(()=>categoryOf("unknown"));assert.throws(()=>futureDate("2020-01-01","date",Date.parse("2026-01-01")));assert.equal(futureDate("2027-01-01","date",Date.parse("2026-01-01")),"2027-01-01T00:00:00.000Z");});
test("fulfillment cannot fabricate payment or skip steps",()=>{assert.equal(allowedFulfillment("paid","collection"),"collection");assert.throws(()=>allowedFulfillment("payment_pending","paid"));assert.throws(()=>allowedFulfillment("paid","delivered"));assert.throws(()=>allowedFulfillment("payout_pending","closed"));});
