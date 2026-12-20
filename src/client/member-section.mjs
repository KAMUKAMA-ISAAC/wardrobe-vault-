const sections=Object.freeze({listings:"My listings",sell:"Sell a piece",offers:"Offers",offer:"Make an offer",concierge:"Concierge",notifications:"Notifications",orders:"Purchases and sales",checkout:"Checkout",vault:"Your vault"});
const legacy=Object.freeze({myListingsPanel:"listings",submissionPanel:"sell",offersPanel:"offers",conciergePanel:"concierge",notificationsPanel:"notifications",ordersPanel:"orders"});
export function memberSection(search="",hash="",selling=false){
 const params=new URLSearchParams(search);
 if(selling)return "sell";
 if(params.has("purchase"))return "checkout";
 if(params.has("offer"))return "offer";
 const requested=params.get("section");
 if(requested&&Object.hasOwn(sections,requested)&&!["checkout","offer"].includes(requested))return requested;
 if(params.has("concierge"))return "concierge";
 return Object.hasOwn(legacy,hash.slice(1))?legacy[hash.slice(1)]:"vault";
}
export function memberTitle(section){return sections[section]||sections.vault;}
