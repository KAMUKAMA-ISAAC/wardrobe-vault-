import {isPageNavigation,activeTab} from "./navigation.mjs?v=profile-nav1";
import {installedModes,isInstalledDisplay,installVisible,manualInstallSteps} from "./install-state.mjs?v=ios-install2";
const themeButton=document.getElementById("themeButton"),installButton=document.getElementById("installButton");
let theme="light";try{theme=localStorage.getItem("wv:theme")||"light";}catch{}
function applyTheme(){document.documentElement.dataset.theme=theme;if(themeButton){themeButton.textContent=theme==="dark"?"Light mode":"Dark mode";themeButton.setAttribute("aria-pressed",String(theme==="dark"));}}
applyTheme();themeButton?.addEventListener("click",()=>{theme=theme==="dark"?"light":"dark";try{localStorage.setItem("wv:theme",theme);}catch{}applyTheme();});
const appleMobile=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
const mobileDevice=appleMobile||/Android|Mobile/i.test(navigator.userAgent);
const compact=matchMedia("(max-width: 700px)");
const modes=installedModes.map(mode=>matchMedia("(display-mode: "+mode+")"));
let installPrompt=null,installing=false,accepted=false,seenPrompt=false;
try{accepted=sessionStorage.getItem("wv:installed-this-session")==="1";}catch{}
const installed=()=>isInstalledDisplay(navigator.standalone,mode=>modes[installedModes.indexOf(mode)].matches);
function updateInstall(){if(!installButton)return;installButton.hidden=!installVisible({installed:installed(),accepted,available:!!installPrompt||seenPrompt||typeof navigator.install==="function",mobile:mobileDevice||compact.matches});installButton.disabled=installing;}
function didInstall(){accepted=true;installPrompt=null;try{sessionStorage.setItem("wv:installed-this-session","1");}catch{}const dialog=document.getElementById("installDialog");if(dialog?.open)dialog.close();updateInstall();}
function manualInstall(){const dialog=document.getElementById("installDialog"),steps=document.getElementById("installSteps");if(!dialog||!steps||installed()||accepted)return;if(appleMobile&&(location.pathname!=="/"||location.search||location.hash)){try{sessionStorage.setItem("wv:install-from-home","1");}catch{}location.assign("/");return;}steps.replaceChildren(...manualInstallSteps(appleMobile).map(step=>{const li=document.createElement("li");li.textContent=step;return li;}));if(!dialog.open)dialog.showModal();}
document.getElementById("installDone")?.addEventListener("click",()=>document.getElementById("installDialog")?.close());
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();if(installed())return;installPrompt=event;seenPrompt=true;accepted=false;try{sessionStorage.removeItem("wv:installed-this-session");}catch{}updateInstall();});
window.addEventListener("appinstalled",didInstall);
for(const mode of [...modes,compact]){if(mode.addEventListener)mode.addEventListener("change",updateInstall);else mode.addListener?.(updateInstall);}
window.addEventListener("pageshow",updateInstall);updateInstall();
if(appleMobile&&location.pathname==="/"&&!location.search&&!location.hash){try{if(sessionStorage.getItem("wv:install-from-home")==="1"){sessionStorage.removeItem("wv:install-from-home");manualInstall();}}catch{}}
installButton?.addEventListener("click",async()=>{
 if(installing||installed()||accepted)return;
 installing=true;updateInstall();
 try{if(installPrompt){const prompt=installPrompt;installPrompt=null;const result=await prompt.prompt();const choice=result?.outcome?result:await prompt.userChoice;if(choice?.outcome==="accepted")didInstall();}else if(typeof navigator.install==="function"){await navigator.install();didInstall();}else manualInstall();}
 catch(error){if(error?.name!=="AbortError")manualInstall();}
 finally{installing=false;updateInstall();}
});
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
function updateAppTabs(){const selected=activeTab(location.pathname,collectionVisible===null?location.hash:"",collectionVisible===true,location.search);for(const tab of document.querySelectorAll("[data-app-tab]")){if(tab.dataset.appTab===(selected==="collection"?"home":selected))tab.setAttribute("aria-current","page");else tab.removeAttribute("aria-current");}}
updateAppTabs();window.addEventListener("hashchange",()=>{collectionVisible=null;updateAppTabs();});window.addEventListener("pageshow",()=>{collectionVisible=null;updateAppTabs();});
const collection=document.getElementById("collection");if(collection&&typeof IntersectionObserver==="function"){const observer=new IntersectionObserver(entries=>{collectionVisible=entries[0].isIntersecting;updateAppTabs();},{rootMargin:"-22% 0px -55% 0px"});observer.observe(collection);}
