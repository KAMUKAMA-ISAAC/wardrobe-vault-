import test from "node:test";
import assert from "node:assert/strict";
import { verifiedPayment,paymentRef } from "../src/server/flutterwave.mjs";
const order={id:"test-order",buyer_total:110000};
const paid={id:33,tx_ref:paymentRef(order.id),currency:"UGX",amount:110000,status:"successful"};
test("only exact successful UGX order payment verifies",()=>{assert.equal(verifiedPayment(paid,order),true);for(const change of [{currency:"USD"},{amount:100000},{amount:120000},{tx_ref:"wrong"},{status:"pending"},{id:0}])assert.equal(verifiedPayment({...paid,...change},order),false);});
