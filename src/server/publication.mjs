import {HttpError} from "./http.mjs";
// This audited approval is distinct from a physical inspection or an accepted agreement.
// Only the current approval, recorded by the approving administrator, qualifies.
export function directApproval(listing="l"){
 if(!/^[a-z][a-z0-9_]*$/.test(listing))throw new Error("Invalid SQL alias");
 return `EXISTS(SELECT 1 FROM audit_events review WHERE review.entity_id=${listing}.id AND review.action='listing.direct_approved' AND review.actor_id=${listing}.approved_by AND review.created_at>=${listing}.approved_at)`;
}
export function publishedReview(listing="l",seller="s"){
 if(!/^[a-z][a-z0-9_]*$/.test(seller))throw new Error("Invalid SQL alias");
 const direct=directApproval(listing);
 return `(${listing}.archived_at IS NULL AND ${seller}.deactivated_at IS NULL AND ${listing}.approved_at IS NOT NULL AND ${seller}.seller_verified_at IS NOT NULL AND (${direct} OR (${listing}.inspection_at IS NOT NULL AND EXISTS(SELECT 1 FROM agreements a WHERE a.listing_id=${listing}.id AND a.seller_accepted_at IS NOT NULL AND a.admin_approved_at IS NOT NULL AND a.starts_at<=now() AND a.expires_at>now()))))`;
}
export function checkDirectReview(listing,{approvedPhotos,uploadedPhotos,confirmPermission=false}){
 if(!["submitted","inspection","agreement"].includes(listing.status))throw new HttpError(409,"Only pending pieces can be approved");
 if(!listing.seller_verified_at)throw new HttpError(409,"Verify the seller before approving this piece");
 if(approvedPhotos<1&&!(confirmPermission===true&&uploadedPhotos>0))throw new HttpError(409,"At least one photo with publication permission is required");
}
