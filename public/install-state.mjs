export const installedModes=["standalone","fullscreen","minimal-ui","window-controls-overlay"];
export function isInstalledDisplay(standalone,modeMatches){return standalone===true||installedModes.some(modeMatches);}
export function installVisible({installed,accepted,available,mobile}){return !installed&&!accepted&&(available||mobile);}
export function manualInstallSteps(appleMobile){return appleMobile?["In Safari, open the Wardrobe Vault home page.","Tap Share, then Add to Home Screen.","Check that the icon is the Wardrobe Vault emblem and the name is Wardrobe Vault.","Enable Open as Web App if shown, then tap Add."]:["Open your browser’s menu.","Choose Install app or Add to Home screen.","Confirm installation."];}
