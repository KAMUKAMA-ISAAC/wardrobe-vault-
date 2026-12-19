import { HttpError } from "./http.mjs";
const endpoint="https://api.flutterwave.com/v3";
export const paymentRef=id=>"wv-"+id;
export function verifiedPayment(transaction,order){
 return Boolean(transaction&&transaction.status==="successful"&&transaction.tx_ref===paymentRef(order.id)&&transaction.currency==="UGX"&&Number.isSafeInteger(Number(transaction.amount))&&Number(transaction.amount)===Number(order.buyer_total)&&Number.isSafeInteger(Number(transaction.id))&&Number(transaction.id)>0);
}
function key(){if(process.env.CHECKOUT_ENABLED!=="true"||!process.env.FLW_SECRET_KEY)throw new HttpError(503,"Flutterwave checkout has not been opened");return process.env.FLW_SECRET_KEY;}
async function call(path,options={}){
 const r=await fetch(endpoint+path,{...options,headers:{Authorization:"Bearer "+key(),"Content-Type":"application/json"},signal:AbortSignal.timeout(10000)});
 const j=await r.json();if(!r.ok||j.status!=="success")throw new HttpError(502,"Payment provider unavailable");return j.data;
}
export async function createCheckout(order,customer,redirect){
 const amount=Number(order.buyer_total);
 if(!Number.isSafeInteger(amount)||amount<=0||order.currency!=="UGX")throw new HttpError(400,"Invalid order amount");
 const url=new URL(redirect);if(url.protocol!=="https:"||url.username||url.password)throw new HttpError(503,"Invalid checkout return URL");
 const data=await call("/payments",{method:"POST",body:JSON.stringify({tx_ref:paymentRef(order.id),amount,currency:"UGX",redirect_url:url.href,customer,customizations:{title:"Wardrobe Vault"},configuration:{session_duration:15,max_retry_attempt:3}})});
 const payment=new URL(data.link);if(payment.protocol!=="https:"||payment.hostname!=="checkout.flutterwave.com"||payment.username||payment.password)throw new HttpError(502,"Invalid payment link");return payment.href;
}
export async function verifyCheckout(order){const transaction=await call("/transactions/verify_by_reference?tx_ref="+encodeURIComponent(paymentRef(order.id)));return {transaction,valid:verifiedPayment(transaction,order)};}
