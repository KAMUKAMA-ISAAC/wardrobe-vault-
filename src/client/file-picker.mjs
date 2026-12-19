import {uiIcon} from "../../public/ui-icons.mjs";
export function selectionLabel(files){return files.length===0?"":files.length===1?files[0].name:files.length+" photos selected";}
export function decorateFilePicker(input,action="Choose photos"){
 const form=input.form;const frame=document.createElement("span");frame.className="file-picker";
 const icon=document.createElement("span");icon.className="file-picker-icon";icon.append(uiIcon("image"));
 const title=document.createElement("span");title.className="file-picker-action";title.textContent=action;
 const selection=document.createElement("span");selection.className="file-picker-selection";selection.setAttribute("aria-live","polite");
 const sync=()=>{const files=Array.from(input.files||[]);selection.textContent=selectionLabel(files);frame.classList.toggle("has-selection",files.length>0);title.textContent=files.length?(input.multiple?"Change photos":"Change photo"):action;};
 frame.append(icon,title,selection,input);input.addEventListener("change",sync);input.addEventListener("input",sync);
 // The original input retains its name, accept list, required state, and native picker.
 form?.addEventListener("reset",()=>queueMicrotask(sync));sync();return frame;
}
export function mountFilePickers(root=document){
 for(const input of root.querySelectorAll("input[type=file]")){if(input.closest(".file-picker"))continue;const parent=input.parentElement;parent.append(decorateFilePicker(input,input.multiple?"Choose photos":"Choose photo"));}
}
