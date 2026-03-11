"use client";
import { useState, useEffect } from 'react';
import Link from 'next/link';
import DateSelector from '@/components/DateSelector';
import { format } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';

// 取得台灣時區的今日日期字串
function getTaiwanToday() {
  const now = new Date();
  const twNow = toZonedTime(now, 'Asia/Taipei');
  return format(twNow, 'yyyyMMdd');
}

// 確保顏色夠亮、夠飽和，在深色背景上清晰可見（按比例提亮）
function ensureReadableColor(hex) {
  if (!hex) return '#60a5fa';
  const h = hex.replace('#', '');
  if (h.length !== 6) return '#60a5fa';
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (luminance < 0.3) {
    const scale = 0.6 / (luminance || 0.01);
    const nr = Math.min(255, Math.round(r * scale));
    const ng = Math.min(255, Math.round(g * scale));
    const nb = Math.min(255, Math.round(b * scale));
    return `rgb(${nr},${ng},${nb})`;
  }
  return `#${h}`;
}

// 將 UTC ISO 日期字串轉台灣時間顯示（UTC+8）
function utcToTaiwanTime(isoStr, statusState) {
  if (statusState === 'post') return '已結束';
  if (statusState === 'in') return '進行中';
  if (!isoStr) return '';
  const d = new Date(isoStr);
  const twMs = d.getTime() + 8 * 60 * 60 * 1000;
  const tw = new Date(twMs);
  const hour = tw.getUTCHours();
  const minute = String(tw.getUTCMinutes()).padStart(2, '0');
  const ampm = hour >= 12 ? '下午' : '上午';
  const h12 = hour % 12 || 12;
  return `台灣時間 ${ampm} ${h12}:${minute}`;
}

export default function GamesDashboard() {
  const [selectedDate, setSelectedDate] = useState(getTaiwanToday());
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchGames() {
      setLoading(true);
      try {
        const res = await fetch(`/api/games?date=${selectedDate}`);
        const data = await res.json();
        setEvents(data.events || []);
      } catch (error) {
        console.error("Failed to fetch games", error);
        setEvents([]);
      }
      setLoading(false);
    }
    fetchGames();
  }, [selectedDate]);

  return (
    <>
      <section style={{ marginBottom: '3rem', textAlign: 'center', padding: '4rem 0' }}>
        <h2 style={{ fontSize: '3.5rem', fontWeight: 800, marginBottom: '1rem', background: 'linear-gradient(to right, #ffffff, #a1a1aa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', letterSpacing: '-0.025em' }}>
          決戰賽場 全面解析
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1.25rem', maxWidth: '650px', margin: '0 auto', lineHeight: 1.6 }}>
          追蹤近期與即將開打的關鍵賽程。深度比較團隊戰力、核心對位與狀態分析。
        </p>
      </section>

      <section>
        <div style={{ marginBottom: '2rem' }}>
          <h3 style={{ fontSize: '1.75rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.5rem' }}>
            <span style={{ width: '8px', height: '24px', background: 'var(--accent-color)', borderRadius: '4px', display: 'inline-block' }}></span>
            選擇賽程日期
          </h3>
          <DateSelector selectedDate={selectedDate} onDateChange={(date) => setSelectedDate(date)} />
        </div>
        
        {loading ? (
            <div style={{ textAlign: 'center', padding: '3rem', background: 'var(--bg-surface)', borderRadius: '16px', border: '1px solid var(--border-color)' }}>
              <p style={{ color: 'var(--text-secondary)' }}>載入賽事中，請稍候...</p>
           </div>
        ) : events.length === 0 ? (
           <div style={{ textAlign: 'center', padding: '3rem', background: 'var(--bg-surface)', borderRadius: '16px', border: '1px solid var(--border-color)' }}>
              <p style={{ color: 'var(--text-secondary)' }}>此日無賽事或資料載入失敗</p>
           </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '1.5rem' }}>
            {events.map((event) => {
               const homeTeam = event.competitions[0].competitors.find(c => c.homeAway === 'home');
               const awayTeam = event.competitions[0].competitors.find(c => c.homeAway === 'away');
               
               const statusState = event.status.type.state; // 'pre', 'in', 'post'
               const isFinal = event.status.type.completed;
               const isLive = !isFinal && statusState === 'in';

               const eventDate = event.competitions[0]?.date || event.date;
               const timeDisplay = utcToTaiwanTime(eventDate, statusState);
               
               // 決定標籤顏色與文字
               let tagColor = '#60a5fa';
               let tagBg = 'rgba(59,130,246,0.15)';
               let tagText = '即將開打';
               if(isFinal) {
                  tagColor = '#a3e635';
                  tagBg = 'rgba(163,230,53,0.12)';
                  tagText = '已結束';
               } else if (isLive) {
                  tagColor = '#f87171';
                  tagBg = 'rgba(239, 68, 68, 0.15)';
                  tagText = '🔴 進行中';
               }
               
               if(!homeTeam || !awayTeam) return null;
               
               // 確保顏色可見
               const awayColor = ensureReadableColor(awayTeam.team.color);
               const homeColor = ensureReadableColor(homeTeam.team.color);

               // 勝負判斷（已結束）
               const awayScore = parseInt(awayTeam.score || '0');
               const homeScore = parseInt(homeTeam.score || '0');
               const awayWon = isFinal && awayScore > homeScore;
               const homeWon = isFinal && homeScore > awayScore;

               return (
                  <Link key={event.id} href={`/matchup/${event.id}`} className="glass-card" style={{ padding: '1.5rem', display: 'block' }}>
                    {/* 頂部彩色條 */}
                    <div style={{ height: '3px', background: `linear-gradient(to right, ${awayColor} 50%, ${homeColor} 50%)`, borderRadius: '8px 8px 0 0', margin: '-1.5rem -1.5rem 1.5rem -1.5rem' }}></div>
                    
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                        <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                          {timeDisplay}
                        </span>
                        <span style={{ fontSize: '0.75rem', padding: '0.3rem 0.8rem', borderRadius: '1rem', background: tagBg, color: tagColor, fontWeight: 600, letterSpacing: '0.05em' }}>
                          {tagText}
                        </span>
                    </div>
                    
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 0.5rem' }}>
                        {/* 客隊 */}
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', width: '38%' }}>
                          {awayTeam.team.logo ? 
                             <img src={awayTeam.team.logo} alt={awayTeam.team.abbreviation} style={{ width: '56px', height: '56px', objectFit: 'contain', opacity: (isFinal && !awayWon) ? 0.45 : 1 }} />
                             :
                             <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'var(--border-color)' }}></div>
                          }
                          <div style={{ fontWeight: 700, fontSize: '1rem', color: awayWon ? awayColor : 'var(--text-primary)' }}>
                            {awayTeam.team.abbreviation}
                            {awayWon && <span style={{ marginLeft: '4px', fontSize: '0.75rem', color: '#a3e635' }}>勝</span>}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{awayTeam.records?.[0]?.summary || ''}</div>
                          {(isFinal || isLive) && (
                            <div style={{ fontSize: '2rem', fontWeight: 900, color: awayWon ? awayColor : (isLive ? 'var(--text-primary)' : 'var(--text-secondary)'), lineHeight: 1 }}>
                              {awayTeam.score}
                            </div>
                          )}
                        </div>
                        
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' }}>
                          <div style={{ fontSize: '1rem', color: 'var(--text-secondary)', fontWeight: 600 }}>VS</div>
                          {isLive && <div style={{ fontSize: '0.7rem', color: '#f87171', fontWeight: 700 }}>{event.status.type.shortDetail}</div>}
                        </div>
                        
                        {/* 主隊 */}
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', width: '38%' }}>
                          {homeTeam.team.logo ? 
                             <img src={homeTeam.team.logo} alt={homeTeam.team.abbreviation} style={{ width: '56px', height: '56px', objectFit: 'contain', opacity: (isFinal && !homeWon) ? 0.45 : 1 }} />
                             :
                             <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'var(--border-color)' }}></div>
                          }
                          <div style={{ fontWeight: 700, fontSize: '1rem', color: homeWon ? homeColor : 'var(--text-primary)' }}>
                            {homeTeam.team.abbreviation}
                            {homeWon && <span style={{ marginLeft: '4px', fontSize: '0.75rem', color: '#a3e635' }}>勝</span>}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{homeTeam.records?.[0]?.summary || ''}</div>
                          {(isFinal || isLive) && (
                            <div style={{ fontSize: '2rem', fontWeight: 900, color: homeWon ? homeColor : (isLive ? 'var(--text-primary)' : 'var(--text-secondary)'), lineHeight: 1 }}>
                              {homeTeam.score}
                            </div>
                          )}
                        </div>
                    </div>
                    
                    <div style={{ marginTop: '1.5rem', textAlign: 'center', fontSize: '0.9rem', color: 'var(--text-secondary)', borderTop: '1px solid var(--glass-border)', paddingTop: '1rem', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ color: '#3b82f6' }}>{isFinal ? '賽後分析' : '進入分析中心'}</span> 
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
                    </div>
                  </Link>
               );
            })}
          </div>
        )}
      </section>
    </>
  );
}
