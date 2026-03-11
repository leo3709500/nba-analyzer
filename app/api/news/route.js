export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const teamId = searchParams.get('team');
    
    let url = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/news';
    
    // If a team is provided, query news specific to that team
    if (teamId) {
      url += `?team=${teamId}`;
    }
    
    // ESPN news API provides a good default list of recent NBA news.
    const response = await fetch(url, { next: { revalidate: 300 } }); // Cache for 5 mins
    const data = await response.json();

    return Response.json(data);
  } catch (error) {
    console.error('Failed to fetch ESPN NBA News:', error);
    return Response.json({ error: 'Failed to fetch news data' }, { status: 500 });
  }
}
