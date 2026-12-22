import {createAuthClient} from "@neon/auth";
export async function startShopAuth(){
 try{const config=await fetch("/api/auth-config",{cache:"no-store"});if(!config.ok)return null;const {baseUrl}=await config.json();const auth=createAuthClient(baseUrl);const session=await auth.getSession();if(session.data?.user?.emailVerified!==true)return null;return {async token(){const t=await auth.token();return t.data?.token||null;}};}catch{return null;}
}
