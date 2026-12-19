import test from "node:test";
import assert from "node:assert/strict";
import {adminSections,adminSection,isAdminRoute,recordMatches} from "../src/client/admin-navigation.mjs";
test("admin navigation selects only known sections",()=>{assert.equal(adminSections.length,9);for(const section of adminSections)assert.equal(adminSection("#"+section),section);assert.equal(adminSection("#unknown"),"admin-overview");assert.equal(adminSection(""),"admin-overview");});
test("admin routes and legacy links are distinct from personal accounts and selling",()=>{assert.equal(isAdminRoute("/admin"),true);assert.equal(isAdminRoute("/admin.html"),true);assert.equal(isAdminRoute("/account.html","#admin-listings"),true);assert.equal(isAdminRoute("/account.html"),false);assert.equal(isAdminRoute("/sell","#admin-listings"),false);assert.equal(isAdminRoute("/admin-other"),false);});
test("admin record search matches all terms without case sensitivity",()=>{assert.equal(recordMatches("Silk dress / Pending review / Jane","silk JANE"),true);assert.equal(recordMatches("Silk dress","silk sold"),false);assert.equal(recordMatches("Silk dress","  "),true);});
