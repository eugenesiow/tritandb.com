import { lineProtocol } from '../../data/inference';

export function GET() {
  return new Response(lineProtocol(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
