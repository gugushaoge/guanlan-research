import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {lab} from '../prototype/lab-release.js';
import {labRelease} from '../build/lab-version.mjs';
const json=async file=>JSON.parse(await readFile(file,'utf8'));
const pkg=await json('package.json'),lock=await json('package-lock.json');
test('Lab version is consistent across the package lock and browser',()=>{
 assert.deepEqual(lab,labRelease(pkg,lock));
 assert.throws(()=>labRelease(pkg,{...lock,version:'0.0.0'}));
 assert.throws(()=>labRelease(pkg,{...lock,packages:{}}));
});
test('Lab sequence accepts multi-digit previews on the next patch and rejects stable or design labels',()=>{
 const build=version=>labRelease({version,guanlanLab:{commit:lab.commit,base:'v1.0.1'}},{version,packages:{'':{version}}});
 for(const x of ['1.0.1+lab.1','1.0.2','7.2.0','1.0.2-lab.01','1.0.1-lab.2','1.0.2-lab.0','1.0.2-lab.1a'])assert.throws(()=>build(x));
 for(const i of [1,2,10])assert.equal(build('1.0.2-lab.'+i).version,'1.0.2-lab.'+i);
});
test('Desktop defaults use private directories and retain explicit test paths',async()=>{
 const main=await readFile('desktop/main.cjs','utf8');
 assert.match(main,/app\.setPath\('userData',path\.join\(app\.getPath\('appData'\),'Guanlan Lab'\)\)/);
 assert.match(main,/app\.setPath\('sessionData',app\.getPath\('userData'\)\)/);
 assert.match(main,/app\.setPath\('userData',customData\)/);
 assert.doesNotMatch(main,/autoUpdater|setAsDefaultProtocolClient/);
});
