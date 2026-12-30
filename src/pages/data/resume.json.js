// Serves the data file unchanged at /data/resume.json, where the admin page loads it from.
import raw from '../../../data/resume.json?raw';

export const GET = () => new Response(raw, { headers: { 'Content-Type': 'application/json' } });
