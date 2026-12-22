/** Übernimmt die Version aus package.json in das Xcode-Projekt (README, „Version“) */
import { readFileSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const project = new URL('App/App.xcodeproj/project.pbxproj', import.meta.url);
const text = readFileSync(project, 'utf8');
writeFileSync(project, text.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`));
