export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date');
    let url = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard';
    
    if (date) {
      // Date should be YYYYMMDD
      url += `?dates=${date}`;
    }

    const response = await fetch(url, { next: { revalidate: 60 } }); // Cache for 60 seconds
    const data = await response.json();

    return Response.json(data);
  } catch (error) {
    console.error('Failed to fetch ESPN NBA Scoreboard:', error);
    return Response.json({ error: 'Failed to fetch games data' }, { status: 500 });
  }
}
