import {isPageNavigation,activeTab} from "./navigation.mjs";
const themeButton=document.getElementById("themeButton"),installButton=document.getElementById("installButton");
let theme="light";try{theme=localStorage.getItem("wv:theme")||"light";}catch{}
function applyTheme(){document.documentElement.dataset.theme=theme;if(themeButton){themeButton.textContent=theme==="dark"?"Light mode":"Dark mode";themeButton.setAttribute("aria-pressed",String(theme==="dark"));}}
applyTheme();themeButton?.addEventListener("click",()=>{theme=theme==="dark"?"light":"dark";try{localStorage.setItem("wv:theme",theme);}catch{}applyTheme();});
let installPrompt;window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;if(installButton)installButton.hidden=false;});
const appleMobile=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);if(appleMobile&&!navigator.standalone&&installButton)installButton.hidden=false;
installButton?.addEventListener("click",async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;installButton.hidden=true;}else if(appleMobile&&!navigator.standalone){const dialog=document.getElementById("detailsDialog");if(dialog){document.getElementById("dialogTitle").textContent="Install Wardrobe Vault";const p=document.createElement("p");p.textContent="In Safari, open the Share menu, choose Add to Home Screen, then tap Add.";document.getElementById("dialogBody").replaceChildren(p);if(!dialog.open)dialog.showModal();}}});
if("serviceWorker"in navigator)navigator.serviceWorker.register("/sw.js").catch(()=>{});

const root=document.documentElement;
let navigationTimer;
function clearNavigation(){clearTimeout(navigationTimer);root.removeAttribute("data-navigation-pending");}
function pendingNavigation(){root.setAttribute("data-navigation-pending","");clearTimeout(navigationTimer);navigationTimer=setTimeout(clearNavigation,10000);}
document.addEventListener("click",event=>{
 const anchor=event.target instanceof Element?event.target.closest("a[href]"):null;if(!anchor)return;
 if(isPageNavigation(location.href,anchor.href,{modified:event.ctrlKey||event.metaKey||event.shiftKey||event.altKey,button:event.button,target:anchor.target,download:anchor.hasAttribute("download"),prevented:event.defaultPrevented}))pendingNavigation();
});
window.addEventListener("pageshow",clearNavigation);window.addEventListener("pagehide",clearNavigation);
let collectionVisible=null;
function updateAppTabs(){const selected=activeTab(location.pathname,collectionVisible===null?location.hash:"",collectionVisible===true);for(const tab of document.querySelectorAll("[data-app-tab]")){if(tab.dataset.appTab===selected)tab.setAttribute("aria-current","page");else tab.removeAttribute("aria-current");}}
updateAppTabs();window.addEventListener("hashchange",()=>{collectionVisible=null;updateAppTabs();});window.addEventListener("pageshow",()=>{collectionVisible=null;updateAppTabs();});
const collection=document.getElementById("collection");if(collection&&typeof IntersectionObserver==="function"){const observer=new IntersectionObserver(entries=>{collectionVisible=entries[0].isIntersecting;updateAppTabs();},{rootMargin:"-22% 0px -55% 0px"});observer.observe(collection);}
