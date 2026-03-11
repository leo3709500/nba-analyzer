import Link from 'next/link';

async function fetchMatchup(id) {
  const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${id}`, { cache: 'no-store' });
  if (!res.ok) return null;
  return res.json();
}

async function fetchTaiwanNews(teamNames) {
  try {
    // 使用 Google News RSS (繁體中文) 搜尋多方台灣 NBA 新聞來源
    const queryStr = teamNames.map(name => `"${name}"`).join(' OR ');
    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(queryStr + ' NBA (site:udn.com OR site:ettoday.net OR site:sportsv.net OR site:nownews.com OR site:tsna.com.tw OR site:sports.yahoo.com.tw)')}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`;
    const res = await fetch(rssUrl, { next: { revalidate: 600 } });
    if (!res.ok) return [];
    const text = await res.text();
    // Parse RSS
    const items = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    const titleRegex = /<title><!\[CDATA\[(.*?)\]\]><\/title>/;
    const linkRegex = /<link>(.*?)<\/link>/;
    const descRegex = /<description><!\[CDATA\[(.*?)\]\]><\/description>/;
    let match;
    while ((match = itemRegex.exec(text)) !== null && items.length < 6) {
      const content = match[1];
      const title = titleRegex.exec(content)?.[1] || '';
      const link = linkRegex.exec(content)?.[1] || '';
      const desc = descRegex.exec(content)?.[1]?.replace(/<[^>]+>/g, '') || '';
      if (title && link) items.push({ title, link, desc });
    }
    return items;
  } catch(e) {
    return [];
  }
}

// 確保顏色夠亮、夠飽和，在深色背景上清晰可見
function ensureReadableColor(hex) {
  if (!hex) return null;
  const h = hex.replace('#', '');
  if (h.length !== 6) return null;
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  // 太暗就提亮：按比例放大每個通道
  if (luminance < 0.3) {
    const scale = 0.6 / (luminance || 0.01);
    const nr = Math.min(255, Math.round(r * scale));
    const ng = Math.min(255, Math.round(g * scale));
    const nb = Math.min(255, Math.round(b * scale));
    return `rgb(${nr},${ng},${nb})`;
  }
  return `#${h}`;
}

// UTC ISO 日期字串轉台灣時間顯示 (UTC+8)
function utcToTaiwanDisplay(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  // 加8小時
  const twMs = d.getTime() + 8 * 60 * 60 * 1000;
  const tw = new Date(twMs);
  const month = tw.getUTCMonth() + 1;
  const day = tw.getUTCDate();
  const hour = tw.getUTCHours();
  const minute = String(tw.getUTCMinutes()).padStart(2, '0');
  const ampm = hour >= 12 ? '下午' : '上午';
  const h12 = hour % 12 || 12;
  return `${month}/${day} ${ampm} ${h12}:${minute}`;
}

// 只顯示日期
function utcToTaiwanDate(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  const twMs = d.getTime() + 8 * 60 * 60 * 1000;
  const tw = new Date(twMs);
  return `${tw.getUTCMonth() + 1}/${tw.getUTCDate()}`;
}

// 所有可供比較的統計項目（中文標籤）
const TEAM_STAT_CONFIG = [
  { name: 'fieldGoalsMade-fieldGoalsAttempted', label: '投籃出手' },
  { name: 'fieldGoalPct', label: '投籃命中率' },
  { name: 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', label: '三分出手' },
  { name: 'threePointFieldGoalPct', label: '三分命中率' },
  { name: 'freeThrowsMade-freeThrowsAttempted', label: '罰球出手' },
  { name: 'freeThrowPct', label: '罰球命中率' },
  { name: 'totalRebounds', label: '總籃板' },
  { name: 'offensiveRebounds', label: '進攻籃板' },
  { name: 'defensiveRebounds', label: '防守籃板' },
  { name: 'assists', label: '助攻' },
  { name: 'steals', label: '抄截' },
  { name: 'blocks', label: '火鍋' },
  { name: 'totalTurnovers', label: '總失誤' },
  { name: 'fastBreakPoints', label: '快攻得分' },
  { name: 'pointsInPaint', label: '禁區得分' },
  { name: 'fouls', label: '犯規' },
  { name: 'largestLead', label: '最大領先' },
  { name: 'turnoverPoints', label: '靠失誤得分' },
];

// 高值較佳（失誤、犯規反向）
const LOWER_IS_BETTER = new Set(['turnovers', 'totalTurnovers', 'teamTurnovers', 'fouls', 'technicalFouls']);

// 球員統計欄位 key -> 中文標籤
const PLAYER_KEYS_ZH = {
  'minutes': '時間',
  'points': '得分',
  'fieldGoalsMade-fieldGoalsAttempted': '投籃',
  'threePointFieldGoalsMade-threePointFieldGoalsAttempted': '三分',
  'freeThrowsMade-freeThrowsAttempted': '罰球',
  'rebounds': '籃板',
  'assists': '助攻',
  'turnovers': '失誤',
  'steals': '抄截',
  'blocks': '火鍋',
  'offensiveRebounds': '進攻板',
  'defensiveRebounds': '防守板',
  'fouls': '犯規',
  'plusMinus': '+/-',
};

// 顯示用的欄位順序（精選）
const PLAYER_DISPLAY_KEYS = [
  'minutes', 'points', 'fieldGoalsMade-fieldGoalsAttempted',
  'threePointFieldGoalsMade-threePointFieldGoalsAttempted',
  'freeThrowsMade-freeThrowsAttempted', 'rebounds', 'assists',
  'steals', 'blocks', 'turnovers', 'fouls', 'plusMinus'
];

export default async function MatchupPage({ params }) {
  const { id } = await params;
  const data = await fetchMatchup(id);
  
  if (!data || !data.header) {
    return <div className="container" style={{ textAlign: 'center', marginTop: '4rem', color: 'var(--text-secondary)' }}>查無賽事詳細數據或載入失敗</div>;
  }
  
  const header = data.header.competitions[0];
  const awayTeam = header.competitors.find(c => c.homeAway === 'away');
  const homeTeam = header.competitors.find(c => c.homeAway === 'home');
  const predictor = data.predictor;
  const injuries = data.injuries;
  const teamStats = data.boxscore?.teams || [];
  const boxscorePlayers = data.boxscore?.players || [];
  const pickcenter = data.pickcenter || [];
  const seasonSeries = data.seasonseries || [];

  const isFinal = header.status.type.completed;
  const isLive = !isFinal && header.status.type.state === 'in';
  const isPre = !isFinal && !isLive;
  const gameDate = header.competitions?.[0]?.date || header.date;
  const timeDisplay = utcToTaiwanDisplay(gameDate);

  // 顏色保護（提亮暗色）
  const awayColor = ensureReadableColor(awayTeam.team.color) || '#60a5fa';
  const homeColor = ensureReadableColor(homeTeam.team.color) || '#f87171';
  const awayAltColor = ensureReadableColor(awayTeam.team.alternateColor);
  const homeAltColor = ensureReadableColor(homeTeam.team.alternateColor);

  // 分數與勝負
  const awayScore = parseInt(awayTeam.score || '0');
  const homeScore = parseInt(homeTeam.score || '0');
  const awayWon = isFinal && awayScore > homeScore;
  const homeWon = isFinal && homeScore > awayScore;
  
  // 球員數據 - 使用正確的 stats 欄位
  const awayPlayerBlock = boxscorePlayers.find(p => p.team?.id === awayTeam.team.id);
  const homePlayerBlock = boxscorePlayers.find(p => p.team?.id === homeTeam.team.id);
  const awayPlayerStat = awayPlayerBlock?.statistics?.[0];
  const homePlayerStat = homePlayerBlock?.statistics?.[0];
  const awayPlayerKeys = awayPlayerStat?.keys || [];
  const homePlayerKeys = homePlayerStat?.keys || [];
  const awayPlayers = awayPlayerStat?.athletes || [];
  const homePlayers = homePlayerStat?.athletes || [];

  // 多方賠率資料
  const oddsProviders = pickcenter.filter(p => p.spread != null || p.overUnder != null || p.awayTeamOdds?.moneyLine != null);

  // 賽前本季平均統計 fallback（改從 boxscore.teams 的 statistics 取出）
  const preGameAwayStats = isPre ? (teamStats.find(t => t.team?.id === awayTeam.team.id)?.statistics || []) : [];
  const preGameHomeStats = isPre ? (teamStats.find(t => t.team?.id === homeTeam.team.id)?.statistics || []) : [];

  // 近期本季對戰
  const seriesEvents = seasonSeries?.[0]?.events || [];

  // 台灣新聞
  const twNews = await fetchTaiwanNews([
    awayTeam.team.displayName.replace('Oklahoma City', 'OKC'),
    homeTeam.team.displayName.replace('Oklahoma City', 'OKC'),
  ]);

  return (
    <div>
      <div style={{ marginBottom: '2rem' }}>
        <Link href="/" style={{ color: '#3b82f6', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, fontSize: '0.9rem' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
          返回賽程列表
        </Link>
      </div>

      {/* 標題卡 */}
      <section className="glass-card" style={{ padding: '3rem 2rem', marginBottom: '2rem', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '5px', background: `linear-gradient(to right, ${awayColor} 50%, ${homeColor} 50%)` }}></div>
        
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{
            display: 'inline-block',
            padding: '0.4rem 1.4rem',
            borderRadius: '2rem',
            background: isFinal ? 'rgba(163,230,53,0.15)' : isLive ? 'rgba(239,68,68,0.18)' : 'rgba(59,130,246,0.18)',
            color: isFinal ? '#a3e635' : isLive ? '#f87171' : '#60a5fa',
            fontWeight: 700,
            fontSize: '0.9rem',
            border: `1px solid ${isFinal ? 'rgba(163,230,53,0.3)' : isLive ? 'rgba(239,68,68,0.3)' : 'rgba(59,130,246,0.3)'}`,
          }}>
            {isFinal ? '比賽已結束' : isLive ? '比賽進行中' : '即將開打'}
          </div>
          <div style={{ marginTop: '0.75rem', fontSize: '1rem', color: '#a1a1aa', fontWeight: 500 }}>
            台灣時間 {timeDisplay}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '3rem' }}>
          {/* 客隊 */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '35%' }}>
            <div style={{
              width: '110px', height: '110px',
              background: `radial-gradient(circle, ${awayColor}22, transparent 70%)`,
              borderRadius: '50%', padding: '12px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: awayWon ? `2px solid ${awayColor}` : '2px solid transparent',
              opacity: (isFinal && !awayWon) ? 0.55 : 1,
            }}>
              {awayTeam.team.logos?.[0]?.href || awayTeam.team.logo ? (
                <img src={awayTeam.team.logos?.[0]?.href || awayTeam.team.logo} alt={awayTeam.team.displayName} style={{ width: '86px', height: '86px', objectFit: 'contain' }} />
              ) : (
                <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: awayColor }}>{awayTeam.team.abbreviation}</div>
              )}
            </div>
            <h3 style={{ fontSize: '1.3rem', fontWeight: 800, marginTop: '1rem', textAlign: 'center', color: awayWon ? awayColor : '#f4f4f5' }}>
              {awayTeam.team.displayName}
              {awayWon && <span style={{ marginLeft: '8px', fontSize: '0.85rem', color: '#a3e635', fontWeight: 700 }}>勝</span>}
            </h3>
            <p style={{ color: '#a1a1aa', fontSize: '0.85rem' }}>{awayTeam.record?.[0]?.summary || ''} · 客隊</p>
            {(isFinal || isLive) && (
              <div style={{ fontSize: '4rem', fontWeight: 900, color: awayWon ? awayColor : '#f4f4f5', lineHeight: 1, marginTop: '0.5rem', textShadow: awayWon ? `0 0 30px ${awayColor}60` : 'none' }}>
                {awayTeam.score}
              </div>
            )}
          </div>
          
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#52525b' }}>VS</div>
            {isLive && <div style={{ fontSize: '0.8rem', color: '#f87171', fontWeight: 700, background: 'rgba(239,68,68,0.15)', padding: '0.2rem 0.6rem', borderRadius: '4px' }}>{header.status.type.shortDetail}</div>}
          </div>

          {/* 主隊 */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '35%' }}>
            <div style={{
              width: '110px', height: '110px',
              background: `radial-gradient(circle, ${homeColor}22, transparent 70%)`,
              borderRadius: '50%', padding: '12px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: homeWon ? `2px solid ${homeColor}` : '2px solid transparent',
              opacity: (isFinal && !homeWon) ? 0.55 : 1,
            }}>
              {homeTeam.team.logos?.[0]?.href || homeTeam.team.logo ? (
                <img src={homeTeam.team.logos?.[0]?.href || homeTeam.team.logo} alt={homeTeam.team.displayName} style={{ width: '86px', height: '86px', objectFit: 'contain' }} />
              ) : (
                <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: homeColor }}>{homeTeam.team.abbreviation}</div>
              )}
            </div>
            <h3 style={{ fontSize: '1.3rem', fontWeight: 800, marginTop: '1rem', textAlign: 'center', color: homeWon ? homeColor : '#f4f4f5' }}>
              {homeTeam.team.displayName}
              {homeWon && <span style={{ marginLeft: '8px', fontSize: '0.85rem', color: '#a3e635', fontWeight: 700 }}>勝</span>}
            </h3>
            <p style={{ color: '#a1a1aa', fontSize: '0.85rem' }}>{homeTeam.record?.[0]?.summary || ''} · 主隊</p>
            {(isFinal || isLive) && (
              <div style={{ fontSize: '4rem', fontWeight: 900, color: homeWon ? homeColor : '#f4f4f5', lineHeight: 1, marginTop: '0.5rem', textShadow: homeWon ? `0 0 30px ${homeColor}60` : 'none' }}>
                {homeTeam.score}
              </div>
            )}
          </div>
        </div>

        {/* 節次分數 */}
        {(isFinal || isLive) && (
          <div style={{ marginTop: '2.5rem', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem', textAlign: 'center', minWidth: '400px' }}>
              <thead>
                <tr>
                  <th style={{ padding: '0.5rem 1rem', textAlign: 'left', color: '#71717a', fontWeight: 600, fontSize: '0.8rem' }}>球隊</th>
                  {[awayTeam, homeTeam][0]?.linescores?.map((_, i) => (
                    <th key={i} style={{ padding: '0.5rem 0.75rem', color: '#71717a', fontWeight: 500, fontSize: '0.8rem' }}>
                      {i < 4 ? `第${['一','二','三','四'][i]}節` : `延長${i-3}`}
                    </th>
                  )) || ['第一節','第二節','第三節','第四節'].map((q, i) => (
                    <th key={i} style={{ padding: '0.5rem 0.75rem', color: '#71717a', fontWeight: 500, fontSize: '0.8rem' }}>{q}</th>
                  ))}
                  <th style={{ padding: '0.5rem 0.75rem', color: '#f4f4f5', fontWeight: 800, fontSize: '0.9rem' }}>合計</th>
                </tr>
              </thead>
              <tbody>
                {[awayTeam, homeTeam].map((team, ti) => {
                  const tColor = ti === 0 ? awayColor : homeColor;
                  const won = ti === 0 ? awayWon : homeWon;
                  return (
                    <tr key={team.team.id} style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 700, color: won ? tColor : '#d4d4d8' }}>
                        {team.team.abbreviation}
                      </td>
                      {(team.linescores || [{displayValue:'—'},{displayValue:'—'},{displayValue:'—'},{displayValue:'—'}]).map((ls, i) => (
                        <td key={i} style={{ padding: '0.75rem 0.75rem', color: '#a1a1aa', fontSize: '0.95rem' }}>{ls.displayValue ?? '—'}</td>
                      ))}
                      <td style={{ padding: '0.75rem 0.75rem', fontWeight: 900, fontSize: '1.2rem', color: won ? tColor : '#f4f4f5' }}>
                        {team.score}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 多方賠率比較表 */}
      {oddsProviders.length > 0 && (
        <section className="glass-card" style={{ padding: '1.75rem 2rem', marginBottom: '2rem', borderColor: 'rgba(251,191,36,0.2)' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#fbbf24' }}>
            <span style={{ width: '4px', height: '16px', background: '#fbbf24', borderRadius: '4px' }}></span>
            博彩賠率比較
            {isFinal && <span style={{ fontSize: '0.72rem', background: 'rgba(255,255,255,0.07)', color: '#71717a', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>賽前賠率</span>}
          </h3>
          <p style={{ fontSize: '0.75rem', color: '#52525b', marginBottom: '1.25rem' }}>負值=熱門隊 正值=冷門隊 · 讓分由熱門方讓出</p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem', minWidth: '480px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(251,191,36,0.2)' }}>
                  <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left', color: '#71717a', fontWeight: 600, fontSize: '0.78rem' }}>博彩商</th>
                  <th style={{ padding: '0.5rem 0.75rem', textAlign: 'center', color: '#fbbf24', fontWeight: 700, fontSize: '0.82rem' }}>讓分</th>
                  <th style={{ padding: '0.5rem 0.75rem', textAlign: 'center', color: '#fbbf24', fontWeight: 700, fontSize: '0.82rem' }}>大小分</th>
                  <th style={{ padding: '0.5rem 0.75rem', textAlign: 'center', color: awayColor, fontWeight: 700, fontSize: '0.82rem' }}>{awayTeam.team.abbreviation} 不讓分</th>
                  <th style={{ padding: '0.5rem 0.75rem', textAlign: 'center', color: homeColor, fontWeight: 700, fontSize: '0.82rem' }}>{homeTeam.team.abbreviation} 不讓分</th>
                </tr>
              </thead>
              <tbody>
                {oddsProviders.map((p, idx) => {
                  const spreadNum = p.spread;
                  const favTeam = p.awayTeamOdds?.favorite ? awayTeam.team.abbreviation : (p.homeTeamOdds?.favorite ? homeTeam.team.abbreviation : null);
                  const spreadDisplay = spreadNum != null
                    ? `${favTeam ? favTeam + ' ' : ''}${spreadNum > 0 ? '+' : ''}${spreadNum}`
                    : '—';
                  const awayML = p.awayTeamOdds?.moneyLine;
                  const homeML = p.homeTeamOdds?.moneyLine;
                  return (
                    <tr key={idx} style={{ borderTop: '1px solid rgba(255,255,255,0.05)', background: idx % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'transparent' }}>
                      <td style={{ padding: '0.65rem 0.75rem', fontWeight: 600, color: '#d4d4d8', fontSize: '0.82rem' }}>
                        {p.provider?.name || `賠率商${idx + 1}`}
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center', fontWeight: 700, color: '#fbbf24' }}>
                        {spreadDisplay}
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center', fontWeight: 700, color: '#fbbf24' }}>
                        {p.overUnder ?? '—'}
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center', fontWeight: 700, color: awayML != null ? (awayML < 0 ? '#a3e635' : '#f87171') : '#71717a' }}>
                        {awayML != null ? (awayML > 0 ? `+${awayML}` : awayML) : '—'}
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center', fontWeight: 700, color: homeML != null ? (homeML < 0 ? '#a3e635' : '#f87171') : '#71717a' }}>
                        {homeML != null ? (homeML > 0 ? `+${homeML}` : homeML) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ marginTop: '1.25rem', textAlign: 'center' }}>
            <a href="https://www.sportslottery.com.tw/sportsbook/sport/%E7%B1%83%E7%90%83/%E7%BE%8E%E5%9C%8B%E8%81%B7%E7%B1%83(NBA)" target="_blank" rel="noreferrer" 
               style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(251,191,36,0.1)', color: '#fbbf24', padding: '0.5rem 1rem', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 600, border: '1px solid rgba(251,191,36,0.3)', transition: 'all 0.2s', textDecoration: 'none' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
              前往台灣運彩官網查看即時賠率
            </a>
            <p style={{ fontSize: '0.7rem', color: '#52525b', marginTop: '0.5rem' }}>* 台灣運彩無公開穩定之串接 API，請以官網實際開盤為準，通常國際盤基準可作為運彩參考。</p>
          </div>
        </section>
      )}
      {/* 賽前若無國際賠率時，顯示單純提醒與跳轉區塊 */}
      {oddsProviders.length === 0 && isPre && (
        <section className="glass-card" style={{ padding: '1.5rem', marginBottom: '2rem', borderColor: 'rgba(251,191,36,0.2)', textAlign: 'center' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '0.5rem', color: '#fbbf24' }}>目前尚無國際博彩盤口資料</h3>
          <p style={{ fontSize: '0.8rem', color: '#71717a', marginBottom: '1rem' }}>此場賽事可能過於久遠或盤口暫未開出。</p>
          <a href="https://www.sportslottery.com.tw/sportsbook/sport/%E7%B1%83%E7%90%83/%E7%BE%8E%E5%9C%8B%E8%81%B7%E7%B1%83(NBA)" target="_blank" rel="noreferrer" 
             style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(251,191,36,0.1)', color: '#fbbf24', padding: '0.5rem 1rem', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 600, border: '1px solid rgba(251,191,36,0.3)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
            前往台灣運彩官網確認
          </a>
        </section>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: '2rem' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>

          {/* BPI 勝率預測 */}
          {predictor && (
            <section className="glass-card" style={{ padding: '2rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <span style={{ width: '4px', height: '16px', background: '#3b82f6', borderRadius: '4px' }}></span>
                ESPN BPI 勝率預測
              </h3>
              <p style={{ fontSize: '0.8rem', color: '#71717a', marginBottom: '1.5rem', lineHeight: 1.7, background: 'rgba(59,130,246,0.07)', borderRadius: '8px', padding: '0.75rem 1rem', borderLeft: '3px solid #3b82f6' }}>
                <strong style={{ color: '#d4d4d8' }}>勝率來源：ESPN Basketball Power Index (BPI)</strong><br/>
                根據雙方整季戰績、近期狀態、主客場優勢、傷兵情況及歷史對戰數據，由 ESPN 統計模型運算而出。
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                <div style={{ textAlign: 'center', minWidth: '80px' }}>
                  <div style={{ fontSize: '2.2rem', fontWeight: 900, color: awayColor }}>{predictor.awayTeam?.gameProjection || 0}%</div>
                  <div style={{ fontSize: '0.78rem', color: '#71717a', marginTop: '0.2rem' }}>{awayTeam.team.abbreviation} 客隊</div>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ height: '14px', background: 'rgba(255,255,255,0.08)', borderRadius: '7px', overflow: 'hidden', display: 'flex' }}>
                    <div style={{ width: `${predictor.awayTeam?.gameProjection || 50}%`, background: awayColor, transition: 'width 0.8s ease' }}></div>
                    <div style={{ width: `${predictor.homeTeam?.gameProjection || 50}%`, background: homeColor, transition: 'width 0.8s ease' }}></div>
                  </div>
                </div>
                <div style={{ textAlign: 'center', minWidth: '80px' }}>
                  <div style={{ fontSize: '2.2rem', fontWeight: 900, color: homeColor }}>{predictor.homeTeam?.gameProjection || 0}%</div>
                  <div style={{ fontSize: '0.78rem', color: '#71717a', marginTop: '0.2rem' }}>{homeTeam.team.abbreviation} 主隊</div>
                </div>
              </div>
            </section>
          )}

          {/* 球員數據表 */}
          {isFinal && awayPlayers.length > 0 && (
            <>
              {[
                { team: awayTeam, color: awayColor, players: awayPlayers, keys: awayPlayerKeys, label: '客隊' },
                { team: homeTeam, color: homeColor, players: homePlayers, keys: homePlayerKeys, label: '主隊' },
              ].map(({ team, color, players, keys, label }) => {
                // 建立 displayKey -> 索引 的映射
                const keyIndex = {};
                keys.forEach((k, i) => { keyIndex[k] = i; });
                const displayKeys = PLAYER_DISPLAY_KEYS.filter(k => keyIndex[k] !== undefined);

                return (
                  <section key={team.team.id} className="glass-card" style={{ padding: '2rem' }}>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <span style={{ width: '4px', height: '16px', background: color, borderRadius: '4px' }}></span>
                      {label} · {team.team.displayName}
                    </h3>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                        <thead>
                          <tr style={{ borderBottom: `2px solid ${color}44` }}>
                            <th style={{ padding: '0.5rem 0.75rem', textAlign: 'left', color: '#71717a', fontWeight: 600, fontSize: '0.78rem', minWidth: '130px' }}>球員</th>
                            {displayKeys.map(k => (
                              <th key={k} style={{ padding: '0.5rem 0.5rem', color: '#71717a', fontWeight: 500, fontSize: '0.78rem', textAlign: 'center' }}>
                                {PLAYER_KEYS_ZH[k] || k}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {players.map((p, idx) => {
                            const stats = p.stats || [];
                            const getVal = (key) => {
                              const i = keyIndex[key];
                              return i !== undefined ? (stats[i] ?? '—') : '—';
                            };
                            const pts = parseInt(getVal('points')) || 0;
                            const isTopScorer = pts >= 20;
                            const pmRaw = getVal('plusMinus');
                            const pmNum = parseInt(pmRaw);
                            const pmColor = !isNaN(pmNum) ? (pmNum > 0 ? '#a3e635' : pmNum < 0 ? '#f87171' : '#71717a') : '#71717a';
                            const pmDisplay = !isNaN(pmNum) && pmNum > 0 ? `+${pmNum}` : pmRaw;

                            return (
                              <tr key={idx} style={{
                                borderTop: '1px solid rgba(255,255,255,0.04)',
                                background: isTopScorer ? `${color}0d` : 'transparent',
                              }}>
                                <td style={{ padding: '0.6rem 0.75rem', fontWeight: isTopScorer ? 700 : 500, color: isTopScorer ? color : '#d4d4d8' }}>
                                  {p.athlete?.shortName || p.athlete?.displayName || '—'}
                                  {p.starter && <span style={{ marginLeft: '5px', fontSize: '0.62rem', color: '#52525b', background: 'rgba(255,255,255,0.06)', padding: '1px 4px', borderRadius: '3px' }}>先發</span>}
                                  {p.didNotPlay && <span style={{ marginLeft: '5px', fontSize: '0.62rem', color: '#f87171', background: 'rgba(239,68,68,0.1)', padding: '1px 4px', borderRadius: '3px' }}>未出賽</span>}
                                </td>
                                {displayKeys.map((k, ki) => {
                                  const val = getVal(k);
                                  const isPts = k === 'points';
                                  const isPM = k === 'plusMinus';
                                  return (
                                    <td key={ki} style={{
                                      padding: '0.6rem 0.5rem',
                                      textAlign: 'center',
                                      fontWeight: isPts && isTopScorer ? 900 : isPts ? 600 : 400,
                                      fontSize: isPts && isTopScorer ? '1rem' : '0.82rem',
                                      color: isPts && isTopScorer ? color : isPM ? pmColor : '#a1a1aa',
                                    }}>
                                      {isPM ? pmDisplay : val}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })}
            </>
          )}

          {/* 本季對戰紀錄 / 團隊戰力 */}
          {seriesEvents.length > 0 && (
            <section className="glass-card" style={{ padding: '2rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <span style={{ width: '4px', height: '16px', background: '#8b5cf6', borderRadius: '4px' }}></span>
                本季交手紀錄
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {seriesEvents.map((evt, idx) => {
                  const evtAway = evt.competitors?.find(c => c.homeAway === 'away');
                  const evtHome = evt.competitors?.find(c => c.homeAway === 'home');
                  if (!evtAway || !evtHome) return null;
                  const evtAwayWon = evtAway.winner === true;
                  const evtHomeWon = evtHome.winner === true;
                  const dateStr = utcToTaiwanDate(evt.date);
                  return (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.03)', borderRadius: '10px', padding: '0.75rem 1rem', gap: '1rem' }}>
                      <span style={{ fontSize: '0.8rem', color: '#71717a', minWidth: '44px' }}>{dateStr}</span>
                      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem' }}>
                        <span style={{ fontWeight: evtAwayWon ? 800 : 500, color: evtAwayWon ? (evtAway.team?.id === awayTeam.team.id ? awayColor : homeColor) : '#71717a', fontSize: '0.9rem' }}>
                          {evtAway.team?.abbreviation}
                        </span>
                        <span style={{ fontWeight: 800, fontSize: '1rem', color: evtAwayWon ? (evtAway.team?.id === awayTeam.team.id ? awayColor : homeColor) : '#71717a' }}>{evtAway.score}</span>
                        <span style={{ color: '#3f3f46' }}>—</span>
                        <span style={{ fontWeight: 800, fontSize: '1rem', color: evtHomeWon ? (evtHome.team?.id === homeTeam.team.id ? homeColor : awayColor) : '#71717a' }}>{evtHome.score}</span>
                        <span style={{ fontWeight: evtHomeWon ? 800 : 500, color: evtHomeWon ? (evtHome.team?.id === homeTeam.team.id ? homeColor : awayColor) : '#71717a', fontSize: '0.9rem' }}>
                          {evtHome.team?.abbreviation}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.72rem', color: evtAwayWon || evtHomeWon ? '#a3e635' : '#71717a', background: 'rgba(255,255,255,0.05)', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>
                        {evt.status?.type?.completed ? '已結束' : '預定'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 團隊戰力比拼（全部統計） */}
          {(teamStats.length === 2 || (isPre && preGameAwayStats.length > 0)) && (
            <section className="glass-card" style={{ padding: '2rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <span style={{ width: '4px', height: '16px', background: '#10b981', borderRadius: '4px' }}></span>
                {isFinal ? '賽後完整統計' : isPre ? '本季平均戰力比拼' : '即時戰力比拼'}
              </h3>
              {isPre && <p style={{ fontSize: '0.75rem', color: '#52525b', marginBottom: '1rem' }}>數據為本季常規賽平均值</p>}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '1rem', padding: '0 0.25rem' }}>
                <span style={{ color: awayColor, fontWeight: 700 }}>{awayTeam.team.abbreviation} 客隊</span>
                <span style={{ color: homeColor, fontWeight: 700 }}>主隊 {homeTeam.team.abbreviation}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {(() => {
                  // 賽中/賽後 使用 boxscore teamStats；賽前 使用 header.competitors.statistics（本季平均）
                  let awayStats, homeStats;
                  if (isPre) {
                    awayStats = preGameAwayStats;
                    homeStats = preGameHomeStats;
                  } else {
                    awayStats = teamStats.find(t => t.team.id === awayTeam.team.id)?.statistics || [];
                    homeStats = teamStats.find(t => t.team.id === homeTeam.team.id)?.statistics || [];
                  }
                  const statMap = {};
                  awayStats.forEach(s => statMap[s.name] = { away: s });
                  homeStats.forEach(s => {
                    if (!statMap[s.name]) statMap[s.name] = {};
                    statMap[s.name].home = s;
                  });

                  // 賽前顯示平均統計，使用 avgXxx 欄位
                  const PRE_STAT_CONFIG = [
                    { name: 'avgPoints', label: '場均得分' },
                    { name: 'fieldGoalPct', label: '投籃命中率' },
                    { name: 'threePointFieldGoalPct', label: '三分命中率' },
                    { name: 'freeThrowPct', label: '罰球命中率' },
                    { name: 'avgRebounds', label: '場均籃板' },
                    { name: 'avgAssists', label: '場均助攻' },
                  ];
                  const config = isPre ? PRE_STAT_CONFIG : TEAM_STAT_CONFIG;

                  return config.map(({ name, label }) => {
                    const aStatObj = statMap[name];
                    if (!aStatObj?.away || !aStatObj?.home) return null;
                    const aDisplayVal = aStatObj.away.displayValue;
                    const hDisplayVal = aStatObj.home.displayValue;
                    // 賽前顯示排名（若有）
                    const aRank = aStatObj.away.rankDisplayValue;
                    const hRank = aStatObj.home.rankDisplayValue;
                    const aNum = parseFloat(aDisplayVal) || 0;
                    const hNum = parseFloat(hDisplayVal) || 0;
                    const isLowerBetter = LOWER_IS_BETTER.has(name);
                    const aWins = isLowerBetter ? aNum < hNum : aNum > hNum;
                    const hWins = isLowerBetter ? hNum < aNum : hNum > aNum;
                    const total = aNum + hNum || 1;
                    return (
                      <div key={name} style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '10px', padding: '0.7rem 1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                          <div style={{ minWidth: '70px' }}>
                            <span style={{ fontWeight: aWins ? 800 : 500, color: aWins ? awayColor : '#a1a1aa', fontSize: '0.95rem' }}>{aDisplayVal}</span>
                            {aRank && <span style={{ display: 'block', fontSize: '0.65rem', color: '#52525b' }}>聯盟 #{aRank.replace('th','').replace('st','').replace('nd','').replace('rd','')}</span>}
                          </div>
                          <span style={{ fontSize: '0.78rem', color: '#d4d4d8', fontWeight: 600, textAlign: 'center', flex: 1, padding: '0 0.5rem' }}>{label}</span>
                          <div style={{ minWidth: '70px', textAlign: 'right' }}>
                            <span style={{ fontWeight: hWins ? 800 : 500, color: hWins ? homeColor : '#a1a1aa', fontSize: '0.95rem' }}>{hDisplayVal}</span>
                            {hRank && <span style={{ display: 'block', fontSize: '0.65rem', color: '#52525b' }}>聯盟 #{hRank.replace('th','').replace('st','').replace('nd','').replace('rd','')}</span>}
                          </div>
                        </div>
                        <div style={{ display: 'flex', height: '5px', borderRadius: '3px', overflow: 'hidden', gap: '2px' }}>
                          <div style={{ flex: aNum / total, background: aWins ? awayColor : 'rgba(255,255,255,0.1)', minWidth: '3px', borderRadius: '3px 0 0 3px' }}></div>
                          <div style={{ flex: hNum / total, background: hWins ? homeColor : 'rgba(255,255,255,0.1)', minWidth: '3px', borderRadius: '0 3px 3px 0' }}></div>
                        </div>
                      </div>
                    );
                  }).filter(Boolean);
                })()}
              </div>
            </section>
          )}

          {/* 傷兵名單 */}
          {injuries && injuries.length > 0 && (
            <section className="glass-card" style={{ padding: '2rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <span style={{ width: '4px', height: '16px', background: '#eab308', borderRadius: '4px' }}></span>
                傷兵與缺席名單
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                {injuries.map(teamInjury => (
                  <div key={teamInjury.team.id}>
                    <h4 style={{ fontSize: '0.85rem', color: '#71717a', marginBottom: '0.75rem', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: '0.5rem' }}>
                      {teamInjury.team.displayName}
                    </h4>
                    {teamInjury.injuries.length === 0 ? (
                      <p style={{ fontSize: '0.85rem', color: '#52525b' }}>目前無重大傷兵</p>
                    ) : (
                      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {teamInjury.injuries.map((inj, idx) => (
                          <li key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.85rem', background: 'rgba(255,255,255,0.02)', padding: '0.6rem 0.85rem', borderRadius: '8px' }}>
                            <span style={{ fontWeight: 600, color: '#d4d4d8' }}>{inj.athlete.displayName}</span>
                            <span style={{ fontSize: '0.75rem', padding: '0.15rem 0.5rem', borderRadius: '4px', background: inj.status === 'Out' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(234, 179, 8, 0.15)', color: inj.status === 'Out' ? '#fca5a5' : '#fef08a' }}>
                              {inj.status === 'Out' ? '缺陣' : inj.status === 'Questionable' ? '存疑' : inj.status === 'Probable' ? '可能出賽' : inj.status === 'Day-To-Day' ? '每日評估' : inj.status}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* 右側欄 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          {/* 台灣新聞 */}
          <section className="glass-card" style={{ padding: '2rem' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <span style={{ width: '4px', height: '16px', background: '#9333ea', borderRadius: '4px' }}></span>
              台灣相關新聞
            </h3>
            {twNews.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {twNews.map((article, idx) => (
                  <a key={idx} href={article.link} target="_blank" rel="noreferrer" style={{ display: 'block', padding: '0.75rem', borderRadius: '8px', background: 'rgba(255,255,255,0.02)', borderLeft: '3px solid rgba(147,51,234,0.4)', transition: 'background 0.2s' }}>
                    <h4 style={{ fontSize: '0.88rem', fontWeight: 600, lineHeight: 1.5, marginBottom: '0.3rem', color: '#c4b5fd' }}>
                      {article.title}
                    </h4>
                    {article.desc && (
                      <p style={{ fontSize: '0.78rem', color: '#71717a', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.5 }}>
                        {article.desc}
                      </p>
                    )}
                  </a>
                ))}
              </div>
            ) : (
              <div>
                <p style={{ color: '#52525b', fontSize: '0.85rem', marginBottom: '1rem' }}>目前暫無台灣相關新聞，以下為 ESPN 英文報導：</p>
                {/* ESPN 新聞備援 */}
                {(data.news?.articles || []).slice(0, 4).map((article, idx) => (
                  <a key={idx} href={article.links?.web?.href} target="_blank" rel="noreferrer" style={{ display: 'block', marginBottom: '1rem', padding: '0.75rem', borderRadius: '8px', background: 'rgba(255,255,255,0.02)', borderLeft: '3px solid rgba(147,51,234,0.4)' }}>
                    <h4 style={{ fontSize: '0.88rem', fontWeight: 600, lineHeight: 1.5, color: '#c4b5fd' }}>{article.headline}</h4>
                    <p style={{ fontSize: '0.78rem', color: '#71717a', marginTop: '0.25rem', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{article.description}</p>
                  </a>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
