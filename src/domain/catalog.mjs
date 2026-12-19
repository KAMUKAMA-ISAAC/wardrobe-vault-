import { quote } from "./marketplace.mjs";
export function publicListing(row){
 const unit=Number(row.asking_price);
 const fees=quote(unit,Number(row.buyer_bps),Number(row.seller_bps));
 let imageUrl=null;
 try{const u=new URL(row.image_url);if(u.protocol==="https:"&&!u.username&&!u.password)imageUrl=u.href;}catch{}
 return {id:row.id,title:row.title,designer:row.designer,story:row.story,seller:row.seller,size:row.size,condition:row.condition,price:fees.buyerTotal,currency:"UGX",imageUrl};
}
