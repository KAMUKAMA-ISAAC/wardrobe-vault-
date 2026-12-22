import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("collection offers only search, category and sorting without a seller dropdown",()=>{
 const html=read("public/index.html"),app=read("public/app.js");
 assert.doesNotMatch(html,/All sellers|sellerFilter/);
 assert.doesNotMatch(app,/sellerFilter/);
 const filters=html.match(/<div class="filters"[^>]*>([\s\S]*?)<\/div>/)[1];
 assert.deepEqual([...filters.matchAll(/<(?:input|select) id="([^"]+)"/g)].map(x=>x[1]),["search","category","sort"]);
 assert.match(app,/\[i.title,i.designer,i.seller,i.size,i.category\]/);
 assert.match(app,/seller=selectedSeller/);
 assert.match(app,/query\.set\("sellerId",id\)/);
 assert.match(app,/\(!seller\|\|i.sellerId===seller\)/);
});
test("responsive collection toolbar has a wide search and two balanced filter fields",()=>{
 const css=read("public/styles.css"),html=read("public/index.html");
 assert.match(css,/\.collection \.filters\{grid-template-columns:minmax\(0,2fr\) minmax\(0,1fr\) minmax\(0,1fr\)/);
 assert.match(css,/\.collection \.filters\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/\.collection \.filters \.search-wrap\{grid-column:1\/-1\}/);
 const preload=html.match(/rel="modulepreload" href="(\/app\.js\?v=[^"]+)"/);
 assert.ok(preload);assert.ok(html.includes(`type="module" src="${preload[1]}"`));
});
