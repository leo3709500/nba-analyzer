"use client";
import { useState, useEffect } from 'react';
import { format, addDays } from 'date-fns';
import { zhTW } from 'date-fns/locale';
import { toZonedTime } from 'date-fns-tz';

export default function DateSelector({ selectedDate, onDateChange }) {
  const [dates, setDates] = useState([]);
  const [todayStr, setTodayStr] = useState('');

  useEffect(() => {
    // 以台灣時區 (UTC+8) 計算今日日期
    const now = new Date();
    const twNow = toZonedTime(now, 'Asia/Taipei');
    setTodayStr(format(twNow, 'yyyyMMdd'));

    // 生成前1天到後5天的日期清單（台灣時區）
    const newDates = [];
    for (let i = -1; i <= 5; i++) {
      newDates.push(addDays(twNow, i));
    }
    setDates(newDates);
  }, []);

  return (
    <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '1rem', marginBottom: '1rem', scrollbarWidth: 'none' }} className="date-scroll">
      {dates.map((date) => {
        const dateStr = format(date, 'yyyyMMdd');
        const isSelected = selectedDate === dateStr;
        const isToday = dateStr === todayStr;
        const displayDay = format(date, 'EEE', { locale: zhTW });
        const displayDate = format(date, 'MM/dd');
        
        return (
          <button
            key={dateStr}
            onClick={() => onDateChange(dateStr)}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              minWidth: '80px',
              padding: '0.75rem',
              borderRadius: '12px',
              background: isSelected ? 'var(--accent-color)' : 'var(--bg-surface)',
              border: `1px solid ${isSelected ? 'var(--accent-color)' : isToday ? 'rgba(59,130,246,0.4)' : 'var(--border-color)'}`,
              color: isSelected ? '#fff' : 'var(--text-secondary)',
              transition: 'all 0.2s ease',
              cursor: 'pointer',
              fontWeight: isSelected ? 'bold' : 'normal',
              position: 'relative',
            }}
            onMouseEnter={(e) => {
              if(!isSelected) e.currentTarget.style.background = 'var(--bg-surface-hover)';
            }}
            onMouseLeave={(e) => {
              if(!isSelected) e.currentTarget.style.background = 'var(--bg-surface)';
            }}
          >
            <span style={{ fontSize: '0.75rem', marginBottom: '0.25rem', color: isSelected ? 'rgba(255,255,255,0.8)' : 'var(--text-secondary)' }}>
              {isToday ? '今天' : displayDay}
            </span>
            <span style={{ fontSize: '1.1rem', fontWeight: isToday || isSelected ? 700 : 400 }}>{displayDate}</span>
          </button>
        );
      })}
    </div>
  );
}
