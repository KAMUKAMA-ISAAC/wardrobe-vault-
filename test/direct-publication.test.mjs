import test from "node:test";import assert from "node:assert/strict";
import {directApproval,publishedReview,checkDirectReview} from "../src/server/publication.mjs";
import {buyerOffer,offerDecision} from "../src/domain/offers.mjs";
const pending={status:"submitted",seller_verified_at:"2026-12-01"};
test("direct review requires a pending item, verified seller and photo permission",()=>{
 assert.doesNotThrow(()=>checkDirectReview(pending,{approvedPhotos:1,uploadedPhotos:1}));
 assert.doesNotThrow(()=>checkDirectReview(pending,{approvedPhotos:0,uploadedPhotos:2,confirmPermission:true}));
 assert.throws(()=>checkDirectReview({...pending,seller_verified_at:null},{approvedPhotos:1,uploadedPhotos:1}),/Verify the seller/);
 assert.throws(()=>checkDirectReview(pending,{approvedPhotos:0,uploadedPhotos:2}),/publication permission/);
 assert.throws(()=>checkDirectReview(pending,{approvedPhotos:0,uploadedPhotos:0,confirmPermission:true}),/publication permission/);
 for(const status of ["published","rejected","sold","removed","reserved"])assert.throws(()=>checkDirectReview({...pending,status},{approvedPhotos:1,uploadedPhotos:1}),/Only pending/);
});
test("direct publication is tied to the approving administrator and current approval timestamp; legacy inspection remains valid",()=>{
 assert.match(directApproval(),/review\.actor_id=l\.approved_by/);assert.match(directApproval(),/review\.created_at>=l\.approved_at/);
 assert.match(publishedReview(),/s\.seller_verified_at IS NOT NULL/);assert.match(publishedReview(),/a\.seller_accepted_at IS NOT NULL/);assert.match(publishedReview(),/a\.expires_at>now/);assert.throws(()=>publishedReview("l","bad;"));
});
test("a directly approved listing supports account-bound offers without a fictitious agreement expiry",()=>{
 const now="2026-12-19T10:00:00Z",listing={status:"published",seller_id:"seller",asking_price:200000,eligible:true,direct_approval:true,expires_at:null};
 const q=buyerOffer({listing,buyerId:"buyer",baseAmount:150000,fee:{buyer_bps:1000,seller_bps:1000},now});
 assert.equal(q.expiresAt,"2026-12-21T10:00:00.000Z");
 assert.equal(offerDecision({offer:{status:"pending",expires_at:q.expiresAt},listing,sellerId:"seller",decision:"accepted",now}),"accepted");
 assert.throws(()=>buyerOffer({listing:{...listing,direct_approval:false},buyerId:"buyer",baseAmount:150000,fee:{buyer_bps:1000,seller_bps:1000},now}),/expired/);
});
