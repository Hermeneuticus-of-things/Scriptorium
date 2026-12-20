const { screen } = require('electron');
function panelWindows(owner, isAppUrl) {
  const panels = new Map();
  function recover(win) {
    if (win.isDestroyed()) return;
    const {x,y,width,height} = win.getBounds();
    if (screen.getAllDisplays().some(({workArea:a}) =>
      y >= a.y && y+32 <= a.y+a.height && x+width >= a.x+100 && x <= a.x+a.width-100)) return;
    const a = screen.getDisplayMatching(owner.getBounds()).workArea;
    win.setBounds({ x:a.x+8, y:a.y+8, width:Math.min(width,a.width-16), height:Math.min(height,a.height-16) });
  }
  owner.webContents.on('did-create-window',(child,details)=>{
    const key = details.frameName;
    if (!key.startsWith('preuma-')) return;
    panels.set(key,child);
    child.setMenu(null);
    child.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    for (const event of ['will-navigate','will-redirect','will-attach-webview','will-frame-navigate'])
      child.webContents.on(event,e=>e.preventDefault());
    const heal = () => { if (!owner.isDestroyed()) recover(child); };
    screen.on('display-removed',heal);
    screen.on('display-metrics-changed',heal);
    child.once('closed',()=>{
      panels.delete(key);
      screen.removeListener('display-removed',heal);
      screen.removeListener('display-metrics-changed',heal);
    });
    heal();
  });
  owner.once('closed',()=>{ for (const w of panels.values()) if (!w.isDestroyed()) w.destroy(); });
  return ({url,frameName}) => {
    if (url !== 'about:blank' || !['preuma-ai','preuma-notes'].includes(frameName) || panels.has(frameName) || !isAppUrl(owner.webContents.getURL())) return null;
    return {action:'allow',overrideBrowserWindowOptions:{
      title:'Pneuma Sofer', width:820, height:720, minWidth:340,minHeight:280,
      resizable:true, autoHideMenuBar:true,
      webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:'',webSecurity:true}
    }};
  };
}
module.exports = {panelWindows};
