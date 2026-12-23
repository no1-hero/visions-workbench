import {existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {artBucketCount,artBucketNumber,packArtBytes} from './art-buckets.js';
// Source transforms below match LF even on Windows checkouts.
const read = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const addon = path => process.env.WORKSHOP_PARTIAL_BUILD==='1'&&!existsSync(path)?'':read(path);
const criticalMathSource=read('worker/battle-critical-math.js');
const damageStateSource=read('worker/damage-conditional.js');
// Use the Calculator's exact pure hit function in the private WBEL asset.
const wbelHitFn=read('worker/damage-calc.js').match(/^export function forecastHitChance\([\s\S]*?^}\s*$/m)?.[0];
if(!wbelHitFn)throw Error('WBEL hit model source not found');
const damageUnitSpeciesSource='const damageUnitSpeciesById = '+JSON.stringify(JSON.parse(read('worker/damage-unit-species.json')).units)+';\n';
const assets = {
  '/wbel-rules.v1.js': read('worker/wbel-rules.js'),
  '/wbel-draft.v1.js': read('worker/wbel-draft.js'),
  '/wbel-draft-ui.v1.js': read('worker/wbel-draft-ui.js'),
  '/wbel-match-ledger.v1.js': read('worker/wbel-match-ledger.js'),
  '/wbel-matches-ui.v1.js': read('worker/wbel-matches-ui.js'),
  '/wbel-event-desk-ui.v1.js': read('worker/wbel-event-desk-ui.js'),
  '/wbel-organizer-identity.v1.js': read('worker/wbel-organizer-identity-ui.js'),
  '/wbel-organizer-roster.v1.js': read('worker/wbel-organizer-roster-ui.js'),
  '/wbel-draft-ui.v2.js': read('worker/wbel-draft-ui.js'),
  '/wbel-unit-picker.v1.js': read('worker/workshop-filter-state.js') + '\n' + read('worker/wbel-unit-picker.js'),
  '/wbel-draft-ui.v3.js': read('worker/wbel-draft-ui.js'),
  '/wbel-ui.v2.js': read('worker/wbel-ui.js'),
  '/wbel-ui.v1.js': read('worker/wbel-ui.js'),
  '/workshop-unified.v1.css': addon('worker/workshop-unified.css'),
  '/workshop-unified.v2.css': addon('worker/workshop-unified.css'),
  '/workshop-unified.v3.css': addon('worker/workshop-unified.css'),
  '/workshop-unified.v4.css': addon('worker/workshop-unified.css'),
  '/workshop-unified.v5.css': addon('worker/workshop-unified.css'),
  '/workshop-unified.v6.css': addon('worker/workshop-unified.css'),
  '/workshop-unified.v7.css': addon('worker/workshop-unified.css')+'\n'+read('worker/workshop-ux-foundation.css'),
  '/workshop-unified.v8.css': addon('worker/workshop-unified.css')+'\n'+read('worker/workshop-ux-foundation.css'),
  '/wbel.v1.css': read('worker/wbel.css'),
  '/wbel.v2.css': read('worker/wbel.css'),
  '/wbel-accuracy.v1.css': read('worker/wbel-accuracy.css'),
  '/wbel-accuracy.v1.js': 'const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));\n'+wbelHitFn.replace('export ','')+'\n'+read('worker/wbel-accuracy-ui.js'),
  '/wbel.v3.css': read('worker/wbel.css'),
  '/wbel.v4.css': read('worker/wbel.css'),
  '/wbel.v5.css': read('worker/wbel.css'),
  '/wbel.v8.css': read('worker/wbel.css'),
  '/wbel.v7.css': read('worker/wbel.css'),
  '/wbel.v6.css': read('worker/wbel.css'),
  '/import-buffs.js': read('worker/lookup-text.js') + '\n' +read('worker/esper-filters.js') + '\n' + read('worker/party-ability-set.js') + '\n' + read('worker/unit-build-presets.js') + '\n' + read('worker/party-gear-swap.js') + '\n' + read('worker/damage-recent-loads.js').replace(/^export /gm,'') + '\n' + read('worker/workshop-stat-rules.js') + '\n' + read('worker/workshop-filter-state.js') + '\n' + read('worker/import-buffs.js') + '\n' + read('worker/live-filter-panels.js') + '\n' + read('worker/esper-path.js') + '\n' + read('worker/equipment-search.js') + '\n' + read('worker/vc-mechanics.js') + '\n' + read('worker/party-member-ux.js') + '\n' + read('worker/normalized-suggestions.js'),
  '/archive.css': [read('worker/style.css'),read('worker/dossier-art.css'),read('worker/party-ability-set.css'),read('worker/damage-calc.css'),
    addon('worker/formation-redesign.css'),read('worker/formation-active-buffs.css'),addon('worker/workshop-navigation.css'),addon('worker/catalog-comparison.css'),read('worker/rework-tracker.css'),addon('worker/unit-usability-pass.css'),addon('worker/mobile-reference.css'),read('worker/matchup-lab.css'),read('worker/map-browser.css'),read('worker/map-browser-catalog.css'),addon('worker/map-turn-ui.css'),read('worker/map-turn-study.css'),read('worker/map-turn-threats.css'),read('worker/vc-mechanics.css'),addon('worker/mobile-palette.css'),read('worker/damage-attacker-effects-report.css'),addon('worker/turn-calculator.css'),read('worker/battle-tools.css'),read('worker/eye-travel.css'),read('worker/workshop-suggestions.css'),read('worker/information-displays.css')].join('\n'),
  '/damage-calc.js': damageUnitSpeciesSource + criticalMathSource + '\n' + damageStateSource + '\n' + read('worker/formation-buff-scenario.js') + '\n' + read('worker/damage-target-effect-rules.js') + '\n' + read('worker/unit-build-presets.js') + '\n' + read('worker/matchup-lab.js') + '\n' + read('worker/damage-attacker-effects-report.js') + '\n' + read('worker/damage-recent-builds.js') + '\n' + read('worker/damage-recent-loads.js') + '\n' + read('worker/damage-calc.js'),
  '/map-browser.v4.js': read('worker/map-browser-controls.js'),
  '/map-terrain-projection.v3.js': read('worker/map-terrain-projection.js'),
  '/map-terrain-view.v5.js': read('worker/map-terrain-view.js'),
  '/map-browser-placement.v7.js': read('worker/map-browser-placement.js'),
  '/map-turn-launch.v92.js': read('worker/map-turn-launch.js'),
  '/map-turn-insights.v4.js': read('worker/map-turn-insights.js'),
  '/map-turn-modifiers.v1.js': read('worker/map-turn-modifiers.js'),
  '/map-turn-engine.v32.js': read('worker/map-ct-gain-guard.js')+'\n'+read('worker/map-turn-engine.js'),
  '/map-turn-ui.v90.js': addon('worker/map-turn-ui.js'),
  '/map-turn-study.v15.js': read('worker/map-turn-study.js'),
  '/map-turn-threats.v2.js': read('worker/map-turn-threats.js'),
  '/map-turn-replay.v1.js': read('worker/map-turn-replay.js'),
  '/map-turn-replay-ui.v1.js': read('worker/map-turn-replay-ui.js'),
  '/map-turn-actions.v79.js': read('worker/map-ct-gain-guard.js')+'\n'+read('worker/map-action-library.js')+'\nconst mapArchiveAiProfiles = '+read('worker/map-ai-profiles.json').trim()+';\nconst mapArchiveMaleAllies = new Set('+read('worker/map-male-ally-index.json').trim()+');\n'+addon('worker/map-turn-actions.js'),
  '/guild-war-usage-controls.v2.js': read('worker/guild-war-usage-controls.js'),
  '/release-board.v2.js': read('worker/rework-release-board-ui.js'),
  '/rework-tracker-controls.js': read('worker/rework-tracker-controls.js'),
  '/formation-matchup.v10.js': addon('worker/formation-matchup.js'),
  '/matchup-map-handoff.v1.js': addon('worker/matchup-map-handoff.js'),
  '/horizontal-roster.js': addon('worker/horizontal-roster.js'),
  '/workshop-navigation.js': addon('worker/workshop-navigation.js'),
  '/catalog-comparison.js': addon('worker/catalog-comparison.js'),
  '/formation-active-buffs.v12.js': read('worker/formation-buff-scenario.js')+'\n'+addon('worker/formation-active-buff-data.js')+'\n'+read('worker/formation-active-buff-ui.js'),
  '/battle-critical-math.js': criticalMathSource,
  '/calculator-inputs.js': read('worker/calculator-inputs.js'),
  '/battle-calculators.js': criticalMathSource+'\n'+read('worker/battle-calculators.js').replaceAll('\r\n','\n').replace(/^import \{criticalRate,healingEstimate\}[^\n]*\nexport \{criticalRate,healingEstimate\};\n/m,''),
  '/turn-calculator.js': read('worker/turn-calculator.js'),
  '/damage-tempo.v2.js': read('worker/damage-tempo.js'),
  '/calculator-scenario.v2.js': read('worker/calculator-scenario-v2.mjs'),
  '/calculator-local-replay.v1.js': read('worker/calculator-local-replay.mjs'),
  '/damage-targets.json': read('worker/damage-targets.json')
};
assets['/workbench-formation-component.v1.js']=read('worker/workbench-formation-scope.js')+
  '\nfunction runWorkbenchFormationControllers({document,window,location,history,localStorage,sessionStorage,globalThis,fetch,setTimeout,clearTimeout}){\n'+
  assets['/import-buffs.js']+'\n'+assets['/formation-active-buffs.v12.js']+'\n}\n';
// Run each canonical Calculator module in its own lexical scope under the local mount.
const scopedCalculatorModule=(...names)=>'\n(()=>{\n"use strict";\n'+names.map(name=>assets['/'+name+'.js']
  .replace(/^import .*?;[ \t]*$/gm,'').replace(/^export /gm,'')).join('\n')+'\n})();\n';
assets['/workbench-formation-component.v1.js']+=
  '\nfunction runWorkbenchCalculatorControllers({document,window,location,history,localStorage,sessionStorage,globalThis,fetch,setTimeout,clearTimeout}){\n'+
  scopedCalculatorModule('calculator-inputs','turn-calculator','damage-tempo.v2')+
  scopedCalculatorModule('calculator-inputs','battle-calculators')+
  scopedCalculatorModule('damage-calc')+'\n}\n';
// Large browser-only JavaScript, CSS and JSON do not need allocating or parsing at Worker startup.
const encodedAssets=Object.fromEntries(Object.entries(assets).map(([path,body])=>[path,gzipSync(body,{level:6}).toString('base64')]));
const jsonSource=body=>'JSON.parse('+JSON.stringify(body)+')';
const catalogArt = JSON.parse(read('worker/catalog-art.json'));
const artFiles = readdirSync('worker/art');
const isDossierFullArt = name => /^unit-full-[a-z0-9-]+\.avif$/.test(name);
const embedArt = names => Object.fromEntries(names.map(name=>[name,readFileSync('worker/art/'+name).toString('base64')]));
const artBuckets=Array.from({length:artBucketCount},()=>({}));
const addArt=(entries)=>{for(const [name,payload] of Object.entries(entries))artBuckets[artBucketNumber(name)][name]=payload;};
addArt(catalogArt.images);
addArt(embedArt(artFiles.filter(name=>!isDossierFullArt(name))));
addArt(embedArt(artFiles.filter(isDossierFullArt)));
const artBlobs=artBuckets.map(bucket=>Object.keys(bucket).length?packArtBytes(gzipSync(JSON.stringify(bucket),{level:7})):null);
// Compact embedded reference records to stay within the host's uncompressed Worker limit.
const unitProfiles = JSON.stringify(JSON.parse(read('worker/unit-profiles.json')));
const visuals = JSON.stringify(JSON.parse(read('worker/visuals.json')));
const rosterArt = JSON.stringify(JSON.parse(read('worker/unit-roster-art.json')));
const hollowKnightPortraitFrames = JSON.stringify(JSON.parse(read('worker/hollow-knight-portrait-frames.json')));
const unitFullArt = JSON.stringify(JSON.parse(read('worker/unit-full-art.json')));
const apiSource = read('worker/api-source.json').trim();
const abilityNames = read('worker/ability-names.json').trim();
const apiBlobs = Object.fromEntries(readdirSync('worker/api-data').map(name => [name.replace(/\.(?:json|bin)\.gz$/,''),readFileSync('worker/api-data/'+name).toString('base64')]));
mkdirSync('dist/server', {recursive:true});
const workerSource = damageUnitSpeciesSource + 'const hollowKnightKits = '+read('worker/hollow-knight-kits.json').trim()+';\n'+'const hollowKnightBalance = '+read('worker/hollow-knight-balance.json').trim()+';\n'+'const hollowKnightPowerBudget = '+JSON.stringify(JSON.parse(read('worker/hollow-knight-power-budget.json')))+';\n'+ read('worker/hollow-knight-balance.js')+'\n'+read('worker/hollow-knight-dossiers.js')+'\n'+read('worker/hollow-knight-weapons.js')+'\n'+read('worker/lookup-text.js') + '\n' +read('worker/esper-filters.js') + '\nconst customKitSource = '+read('worker/custom-kit-source.json')+';\nconst sterneDisplay = '+read('worker/sterne-display.json')+';\nconst assets = ' + JSON.stringify(encodedAssets) + ';\nconst roster = ' + jsonSource(JSON.stringify(JSON.parse(read('worker/roster.json')))) + ';\nconst unitRelations = ' + read('worker/roster-relations.json').trim() + ';\n' + read('worker/art-buckets.js').replace(/^export /gm,'') + '\nconst catalogArtIds = ' + JSON.stringify({...catalogArt.ids,'vision-card-reference':JSON.parse(read('worker/vc-reference-art.json')),espers:JSON.parse(read('worker/esper-art.json')),'esper-battle':JSON.parse(read('worker/esper-battle-art.json'))}) + ';\nconst visuals = ' + visuals + ';\nconst rosterArt = ' + rosterArt + ';\nconst hollowKnightPortraitFrames = ' + hollowKnightPortraitFrames + ';\nconst unitFullArt = ' + unitFullArt + ';\nconst apiBlobs = ' + JSON.stringify(apiBlobs) + ';\nconst apiSource = ' + apiSource + ';\nconst abilityNames = ' + abilityNames + ';\n' + 'const unitProfiles = ' + unitProfiles + ';\n' + read('worker/request-body-limits.js') + '\n' + read('worker/design-api.js') + '\n' + read('worker/leonis-mont-live.js')+'\n'+'\nconst workshopApprovedBsu = '+read('worker/bsu-approved-stats.json').trim()+';\n'+read('worker/bsu-approved-stats.js')+'\nconst dec12Patch = '+read('worker/dec12-patch-overlay.json').trim()+';\n'+read('worker/dec12-patch-overlay.js')+'\n'+read('worker/api.js') + '\n' + read('worker/calculator-public-build.js') + '\n' + 'const equipmentTypeData = '+read('worker/equipment-types.json').trim()+';\nconst workshopReliquaryEquipment = '+read('worker/reliquary-equipment.json').trim()+';\n'+('const workshopNativeSignatureWeapons = '+read('worker/dossier-signature-weapons.json').trim()+';\n'+read('worker/library.js')) + '\n' + read('worker/party-share-link.js') + '\nconst erasTierData = ' + read('worker/eras-tiers.json').trim() + ';\n' + read('worker/index.js') + '\n' + '\nconst commanderData = '+read('worker/commander-data.json').trim()+';\nconst commanderConditions = '+read('worker/commander-conditions.json').trim()+';\n'+read('worker/commander.js')+'\n' + read('worker/formation-workbench-provider.js')+'\n'+read('worker/formation-native-coverage.js')+'\n'+read('worker/team-builder.js')+'\n'+read('worker/formation-job25.js') + '\nconst visionMasteryData = ' + read('worker/vision-mastery-data.json').trim() + ';\nconst permanentUnitBoard = ' + read('worker/permanent-unit-board.json').trim() + ';\nconst permanentJobData = ' + read('worker/permanent-job-data.json').trim() + ';\n' + read('worker/permanent-job-baseline.js') + '\n' + '\nconst accountStatData = '+read('worker/account-stat-data.json').trim()+';\n' + read('worker/party-permanent-stats.js') + '\n' + read('worker/stat-loadout.js')+'\n'+read('worker/unit-native-comparison.js') + '\nconst esperLayout = ' + read('worker/esper-layout.json') + ';\n' + read('worker/enhancement-lab.js') + '\n' + read('worker/materia-reference.js') + '\n' + read('worker/esper-path.js') + '\n' + read('worker/esper-picks.js') + '\n' + 'const equipmentWearerAllowlists = '+read('worker/equipment-wearer-allowlists.json').trim()+';\n' + read('worker/equipment-search.js') + '\nconst vcReleaseOrder = ' + read('worker/vc-release-order.json').trim() + ';\n' + read('worker/mastery-report.js') + '\nconst esperCatalogMeta = ' + read('worker/esper-catalog.json').trim() + ';\nconst workshopJobGroups = ' + read('worker/job-groups.json').trim() + ';\nlet effectsGuideArchiveCache;const effectsGuideArchive=()=>effectsGuideArchiveCache??=' + jsonSource(read('worker/effects-guide-data.json').trim()) + ';\n' + read('worker/effects-guide.js') + '\n' + read('worker/roster-effect-filter.js') + '\n' + read('worker/quick-search.js');
const fullWorkerSource = [workerSource,existsSync('worker/wotv-record-workbench-local.js')?read('worker/wotv-record-workbench-local.js'):'',read('worker/formation-beta-local.js'),'const wotvCalcUnitDates = '+read('worker/unit-release-dates.json').trim()+';','const nativeMainJobArt = '+read('worker/native-main-job-art.json').trim()+';','const workshopCrystalIcon = '+JSON.stringify(read('worker/workshop-crystal.svg'))+';',addon('worker/formation-active-buff-data.js'),read('worker/formation-active-buff-page.js'),'const wbelRoster = '+read('worker/wbel-roster.json')+';',read('worker/workshop-unified-ui.js'),read('worker/wbel.js'),read('worker/wbel-accuracy.js'),read('worker/wbel-event-desk.js'),read('worker/wbel-matches.js'),'const wbelSheetRows = '+read('worker/wbel-sheet-rows.json').trim()+';',read('worker/wbel-sheet-charts.js'),read('worker/wbel-organizer-identity.js'),read('worker/wbel-organizer.js'),read('worker/catalog-visuals.js'),read('worker/release-history.js'),read('worker/workshop-suggestions.js'),read('worker/damage-calc-page.js'),read('worker/turn-calculator-page.js'),read('worker/battle-calculator-page.js'),addon('worker/formation-matchup-page.js'),
  'const damageSkillConditions = '+read('worker/damage-skill-conditions.json')+';',damageStateSource.replace(/^export /gm,''),
  'const mapDebuffCountLinks = '+read('worker/map-debuff-count-links.json')+';',
  'const mapBoostIndex = '+read('worker/map-boost-index.json')+';',
  'const mapGrantedRemovalIndex = '+read('worker/map-granted-removal-index.json')+';',
  'const mapCriticalResourceIndex = '+read('worker/map-critical-resource-index.json')+';',
  'const mapGrantedDebuffIndex = '+read('worker/map-granted-debuff-index.json')+';',
  'const mapGrantedSealIndex = '+read('worker/map-granted-seal-index.json')+';',
  'const mapSequenceIndex = '+read('worker/map-sequence-index.json')+';',
  'const mapHealDistanceIndex = '+read('worker/map-heal-distance-index.json')+';',
  'const mapStatusLinkedIndex = '+read('worker/map-status-linked-index.json')+';',
  read('worker/map-effect-coverage.js'),read('worker/workshop-stat-rules.js'),addon('worker/formation-damage-source.js'),addon('worker/catalog-comparison-server.js'),read('worker/vc-mechanics.js'),
  'const workshopReworkData = '+read('worker/rework-tracker-data.json')+';',
  'const workshopBsuProposal = '+JSON.stringify(JSON.parse(read('worker/rework-bsu-proposal.json')))+';','const workshopBalancePacket = '+JSON.stringify(JSON.parse(read('worker/rework-balance-packet.json')))+';','let rawKitCache; const workshopRawKitProposal = () => rawKitCache ??= '+jsonSource(JSON.stringify(JSON.parse(read('worker/rework-kit-raw-proposal.json'))))+';',read('worker/rework-proposal-export.js'),'const workshopCoverageGzip = '+JSON.stringify(gzipSync(read('worker/map-coverage-page-data.json'),{level:8}).toString('base64'))+';',read('worker/rework-map-coverage.js'),'const balanceDamageCalculator = (()=>{\n'+read('worker/damage-calc.js').split("if(typeof document!=='undefined')")[0].replace(/^export /gm,'')+'\nreturn calculateWorkshopDamage;})();',read('worker/balance-evidence.js'),read('worker/rework-system-changes.js'),read('worker/rework-release-board.js'),read('worker/rework-current-work.js'),read('worker/rework-tracker.js'),read('worker/rework-short-handoff.js'),read('worker/guild-war-usage.js'),
  'const mapOpeningJobAp = '+read('worker/map-opening-job-ap.json')+';',
  'let friendPvpMapCache;const workshopFriendPvpMaps=()=>friendPvpMapCache??='+jsonSource(JSON.stringify(JSON.parse(read('worker/friend-pvp-maps.json'))))+';',read('worker/map-browser.js')].join('\n');
const indexTestSource = fullWorkerSource + '\nexport {profileSearchIndexForBuild,buildWbelAccuracySnapshot,wbelProjectionKey,listApiUnits,wbelLocalProjectionDb};';
const {profileSearchIndexForBuild,buildWbelAccuracySnapshot,wbelProjectionKey,listApiUnits,wbelLocalProjectionDb} = await import('data:text/javascript;base64,' + Buffer.from(indexTestSource).toString('base64'));
const siteAbilitySearch = await profileSearchIndexForBuild();
console.log('Indexed', Object.values(siteAbilitySearch).reduce((n, rows) => n + rows.length, 0), 'named abilities.');
const wbelBuildUnits=await listApiUnits(wbelLocalProjectionDb);
const [wbelBuildKey,wbelBuildPayload]=await Promise.all([wbelProjectionKey(wbelBuildUnits),buildWbelAccuracySnapshot(wbelBuildUnits)]);
const wbelBuildPrivate={key:wbelBuildKey,gzip:gzipSync(JSON.stringify(wbelBuildPayload),{level:8}).toString('base64')};
console.log('Prepared',wbelBuildPayload.rows.length,'private WBEL projections.');
// Art shards are not needed by the search indexer or ordinary HTML requests.
writeFileSync('dist/server/index.js',fullWorkerSource + '\nconst wbelAccuracyBuilt='+JSON.stringify(wbelBuildPrivate)+';\nlet abilitySearchCache;const siteAbilitySearch=()=>abilitySearchCache??='+jsonSource(JSON.stringify(siteAbilitySearch))+';\nconst artBlobs = ['+artBlobs.map(blob=>blob?'()=>'+JSON.stringify(blob):'null').join(',')+']'+';\n');
