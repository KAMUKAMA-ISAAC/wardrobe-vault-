import { test } from "node:test";
import assert from "node:assert/strict";
import { buyerOffer,offerDecision } from "../src/domain/offers.mjs";
const now="2026-12-19T12:00:00Z",listing={status:"published",seller_id:"seller",eligible:true,asking_price:"1000000",expires_at:"2026-12-20T12:00:00Z"},fee={buyer_bps:1000,seller_bps:500};
test("offer snapshots fees and cannot extend past exclusive period",()=>{const q=buyerOffer({listing,buyerId:"buyer",baseAmount:800000,fee,now});assert.equal(q.buyerTotal,880000);assert.equal(q.sellerPayout,760000);assert.equal(Date.parse(q.expiresAt),Date.parse(listing.expires_at));});
test("self, full-price or expired offers invalid",()=>{assert.throws(()=>buyerOffer({listing,buyerId:"seller",baseAmount:800000,fee,now}));assert.throws(()=>buyerOffer({listing,buyerId:"buyer",baseAmount:1000000,fee,now}));assert.throws(()=>buyerOffer({listing,buyerId:"buyer",baseAmount:800000,fee,now:listing.expires_at}));});
test("only seller may decide a pending offer",()=>{const offer={status:"pending",expires_at:listing.expires_at};assert.throws(()=>offerDecision({offer,listing,sellerId:"other",decision:"accepted",now}));assert.equal(offerDecision({offer,listing,sellerId:"seller",decision:"accepted",now}),"accepted");assert.throws(()=>offerDecision({offer,listing,sellerId:"seller",decision:"accepted",now:listing.expires_at}));});
