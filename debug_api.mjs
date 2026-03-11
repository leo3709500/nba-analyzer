const res = await fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=401810808');
const d = await res.json();

console.log('=== boxscore.teams full stats ===');
const teams = d.boxscore?.teams || [];
teams.forEach(t => {
  console.log(`\nTeam: ${t.team?.shortDisplayName} (id=${t.team?.id})`);
  t.statistics?.forEach(s => console.log(`  ${s.name} = ${s.displayValue} (abbr: ${s.abbreviation}, label: ${s.label})`));
});

console.log('\n=== pickcenter count:', d.pickcenter?.length, '===');
if (d.pickcenter?.length > 0) {
  d.pickcenter.forEach((p, i) => {
    console.log(`\nProvider ${i}:`, JSON.stringify(p.provider));
    console.log('  spread:', p.spread, 'ou:', p.overUnder);
    console.log('  awayML:', p.awayTeamOdds?.moneyLine, 'homeML:', p.homeTeamOdds?.moneyLine);
  });
} else {
  console.log('NO pickcenter data');
}

console.log('\n=== header competitor keys ===');
const comps = d.header?.competitions?.[0]?.competitors || [];
comps.forEach(c => {
  console.log(`${c.team?.shortDisplayName} keys:`, Object.keys(c).join(', '));
});
