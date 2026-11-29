import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';const app=await readFile(new URL('../src/App.tsx',import.meta.url),'utf8');
test('active business memberships feed a workspace picker',()=>{assert.match(app,/listMyBusinesses\(\)[\s\S]*setAvailableWorkspaces/);assert.match(app,/workspace-switcher-menu/);assert.match(app,/switchWorkspace\(item\)/)});
test('switching clears the previous tenant context before loading the selected business',()=>{assert.match(app,/setCloudWorkspaceReady\(false\);[\s\S]*setDialog\(null\);[\s\S]*setActive\('overview'\)/);assert.match(app,/business: \{ id: business\.id, name: business\.name, industry: business\.industry \}/)});

test('business settings refresh when the selected workspace changes',()=>{assert.match(app,/setForm\(profile\);[\s\S]*setSaved\(false\);[\s\S]*\}, \[profile\]\)/)});

test('sign-in, sign-up and invitation acceptance refresh the workspace picker',()=>{assert.ok((app.match(/const memberships = await listMyBusinesses\(\);\s*setAvailableWorkspaces\(memberships\.filter\(item => item\.businesses\?\.id\)\);/g)||[]).length >= 5);assert.match(app,/const refreshedMemberships = await listMyBusinesses\(\);\s*setAvailableWorkspaces\(refreshedMemberships\.filter\(item => item\.businesses\?\.id\)\)/)});
