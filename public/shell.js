const themeButton=document.getElementById("themeButton"),installButton=document.getElementById("installButton");
let theme="light";try{theme=localStorage.getItem("wv:theme")||"light";}catch{}
function applyTheme(){document.documentElement.dataset.theme=theme;if(themeButton){themeButton.textContent=theme==="dark"?"Light mode":"Dark mode";themeButton.setAttribute("aria-pressed",String(theme==="dark"));}}
applyTheme();themeButton?.addEventListener("click",()=>{theme=theme==="dark"?"light":"dark";try{localStorage.setItem("wv:theme",theme);}catch{}applyTheme();});
let installPrompt;window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;if(installButton)installButton.hidden=false;});
const appleMobile=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(/Mac/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);if(appleMobile&&!navigator.standalone&&installButton)installButton.hidden=false;
installButton?.addEventListener("click",async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;installButton.hidden=true;}else if(appleMobile&&!navigator.standalone){const dialog=document.getElementById("detailsDialog");if(dialog){document.getElementById("dialogTitle").textContent="Install Wardrobe Vault";const p=document.createElement("p");p.textContent="In Safari, open the Share menu, choose Add to Home Screen, then tap Add.";document.getElementById("dialogBody").replaceChildren(p);if(!dialog.open)dialog.showModal();}}});
if("serviceWorker"in navigator)navigator.serviceWorker.register("/sw.js").catch(()=>{});
