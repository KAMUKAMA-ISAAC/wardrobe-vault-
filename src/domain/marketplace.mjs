export function quote(base, buyerBps=1000, sellerBps=500) {
  if (!Number.isSafeInteger(base)||base<=0) throw new Error("Invalid base price");
  for (const bps of [buyerBps,sellerBps]) if(!Number.isInteger(bps)||bps<0||bps>10000) throw new Error("Invalid fee");
  const fee = bps=>Number((BigInt(base)*BigInt(bps)+5000n)/10000n);
  const buyerFee=fee(buyerBps),sellerFee=fee(sellerBps);
  const buyerTotal=base+buyerFee, sellerPayout=base-sellerFee, vaultRevenue=buyerFee+sellerFee;
  if(!Number.isSafeInteger(buyerTotal)||!Number.isSafeInteger(vaultRevenue)) throw new Error("Price too large");
  return {base,buyerFee,sellerFee,buyerTotal,sellerPayout,vaultRevenue};
}

export function isPurchasable(listing,now) {
  const expiry=Date.parse(listing.expiresAt), time=Date.parse(now);
  return listing.status==="published"&&listing.sellerVerified===true&&listing.agreementAccepted===true&&Number.isFinite(expiry)&&Number.isFinite(time)&&time<expiry;
}

export function validateOffer(listing,buyerId,base,now) {
  if(!isPurchasable(listing,now)) throw new Error("Listing unavailable");
  if(!buyerId||buyerId===listing.sellerId) throw new Error("Invalid buyer");
  if(!Number.isSafeInteger(base)||base<=0||base>=listing.askingPrice) throw new Error("Offer must be below asking price");
  return quote(base,listing.buyerFeeBps,listing.sellerFeeBps);
}
