import './globals.css';

export const metadata = {
  title: 'NBA Analyzer | 賽事預測與數據分析',
  description: '提供最即時的 NBA 賽程、交手紀錄勝率、能力值比較與球員新聞，打造最全面的賽事分析平台。',
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-TW">
      <body>
        <header style={{ borderBottom: '1px solid var(--border-color)', padding: '1rem 2rem', background: 'rgba(10, 10, 12, 0.8)', backdropFilter: 'blur(10px)', position: 'sticky', top: 0, zIndex: 50 }}>
          <div style={{ maxWidth: '1200px', margin: '0 auto', display: 'flex', alignItems: 'center' }}>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, letterSpacing: '-0.025em', background: 'linear-gradient(to right, #3b82f6, #9333ea)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              NBA Analyzer
            </h1>
          </div>
        </header>
        <main className="container">
          {children}
        </main>
      </body>
    </html>
  );
}
