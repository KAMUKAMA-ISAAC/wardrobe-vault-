const themeButton=document.getElementById("themeButton"),installButton=document.getElementById("installButton");
let theme="light";try{theme=localStorage.getItem("wv:theme")||"light";}catch{}
function applyTheme(){document.documentElement.dataset.theme=theme;if(themeButton){themeButton.textContent=theme==="dark"?"Light mode":"Dark mode";themeButton.setAttribute("aria-pressed",String(theme==="dark"));}}
applyTheme();themeButton?.addEventListener("click",()=>{theme=theme==="dark"?"light":"dark";try{localStorage.setItem("wv:theme",theme);}catch{}applyTheme();});
let installPrompt;window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;if(installButton)installButton.hidden=false;});
installButton?.addEventListener("click",async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;installButton.hidden=true;}});
if("serviceWorker"in navigator)navigator.serviceWorker.register("/sw.js").catch(()=>{});
