// Shared accessible visibility control for passwords and private-vault passphrases.
const attached=new WeakMap();let sequence=0;
const svgNS="http://www.w3.org/2000/svg";
export function passwordVisibilityState(visible,label="password"){return {type:visible?"text":"password",label:(visible?"Hide ":"Show ")+label,pressed:String(visible)};}
function icon(document,visible){
 const svg=document.createElementNS(svgNS,"svg");
 for(const [name,value] of Object.entries({viewBox:"0 0 24 24",width:"21",height:"21",fill:"none",stroke:"currentColor","stroke-width":"1.7","stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true",focusable:"false"}))svg.setAttribute(name,value);
 const path=document.createElementNS(svgNS,"path");path.setAttribute("d",visible?"M3 3l18 18M10.6 5.1A11 11 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-3 3.9M6.2 6.2C3.5 8.4 2 12 2 12s3.6 7 10 7c1.9 0 3.5-.7 4.9-1.6M10 10a2.8 2.8 0 0 0 4 4":"M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z");svg.append(path);
 if(!visible){const circle=document.createElementNS(svgNS,"circle");circle.setAttribute("cx","12");circle.setAttribute("cy","12");circle.setAttribute("r","3");svg.append(circle);}return svg;
}
export function mountPasswordVisibility(root){
 for(const input of root.querySelectorAll('input[type="password"]')){
  if(attached.has(input))continue;const doc=input.ownerDocument;
  let wrapper=input.parentElement,button;
  if(!wrapper.classList.contains("password-field")){wrapper=doc.createElement("span");input.before(wrapper);wrapper.append(input);}
  wrapper.classList.add("password-field","password-with-eye");button=wrapper.querySelector(".password-toggle");
  if(!button){button=doc.createElement("button");button.type="button";button.className="password-toggle";wrapper.append(button);}
  if(!input.id){do{input.id="wv-secret-"+(++sequence);}while(doc.getElementById(input.id)&&doc.getElementById(input.id)!==input);}
  button.setAttribute("aria-controls",input.id);input.dataset.passwordVisibility="true";
  const update=visible=>{const state=passwordVisibilityState(visible,input.dataset.secretLabel||"password");input.type=state.type;button.setAttribute("aria-label",state.label);button.setAttribute("title",state.label);button.setAttribute("aria-pressed",state.pressed);button.replaceChildren(icon(doc,visible));};
  attached.set(input,update);update(false);button.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();update(input.type==="password");});
  input.form?.addEventListener("reset",()=>update(false));input.form?.addEventListener("submit",()=>update(false));
 }
}
export function concealPasswords(root){for(const input of root.querySelectorAll("[data-password-visibility]"))attached.get(input)?.(false);}
