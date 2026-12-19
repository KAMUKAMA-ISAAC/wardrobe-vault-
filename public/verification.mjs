// Display only verification provided by the server, never email or role alone.
export function verificationTick(doc){
 const tick=doc.createElement("span");tick.className="verification-tick";tick.setAttribute("role","img");tick.setAttribute("aria-label","Verified member");tick.title="Verified by Wardrobe Vault";tick.textContent="✓";return tick;
}
export function verifiedName(node,name,verified=false){
 node.textContent=String(name??"");
 if(verified===true)node.append(verificationTick(node.ownerDocument));
 return node;
}
