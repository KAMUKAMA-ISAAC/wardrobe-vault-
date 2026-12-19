export const installedModes=["standalone","fullscreen","minimal-ui","window-controls-overlay"];
export function isInstalledDisplay(standalone,modeMatches){return standalone===true||installedModes.some(modeMatches);}
export function installVisible({installed,accepted,available,mobile}){return !installed&&!accepted&&(available||mobile);}
export function manualInstallSteps(appleMobile){return appleMobile?["Open your browser’s Share menu.","Choose Add to Home Screen.","Enable Open as Web App if shown, then tap Add."]:["Open your browser’s menu.","Choose Install app or Add to Home screen.","Confirm installation."];}
