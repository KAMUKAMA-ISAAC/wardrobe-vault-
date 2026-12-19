export const adminSections=Object.freeze(["admin-overview","admin-listings","admin-orders","admin-members","admin-concierge","admin-drops","admin-promotions","admin-settings","admin-audit"]);
export function adminSection(hash){const value=String(hash||"").replace(/^#/,"");return adminSections.includes(value)?value:"admin-overview";}
export function isAdminRoute(path,hash=""){return /^\/admin(?:\.html)?\/?$/.test(path)||(/^\/account\.html$/.test(path)&&adminSections.includes(String(hash).replace(/^#/,"")));}
export function recordMatches(text,query){const words=String(query||"").trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);const content=String(text||"").toLocaleLowerCase();return words.every(word=>content.includes(word));}
