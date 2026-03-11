export async function GET(request, { params }) {
  const { id } = await params; // Game ID passed in from URL /api/matchup/[id]
  
  try {
    // Specifically fetch the game summary details containing predictor, matchups, lines, and more stats
    const url = `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${id}`;
    
    const response = await fetch(url, { next: { revalidate: 60 } }); // 1 min cache
    const data = await response.json();

    return Response.json(data);
  } catch (error) {
    console.error('Failed to fetch ESPN NBA Game Summary:', error);
    return Response.json({ error: 'Failed to fetch matchup data' }, { status: 500 });
  }
}
