import {dailyReader} from './daily-pack.mjs';

const {registerDesktopChart}=await import('../server.mjs');
// Only the local desktop utility process may offer the fixed research file.
if(process.env.GUANLAN_DESKTOP_TOKEN&&process.env.GUANLAN_DATA_DIR&&!process.env.GUANLAN_WEB_ORIGIN){
  registerDesktopChart(options=>dailyReader(options,process.env.GUANLAN_DATA_DIR));
}
