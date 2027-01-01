import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { onRequest } from '../functions/_middleware';

const run = (next: () => Promise<Response>): Promise<Response> => (onRequest as any)({ next });

describe('security headers', () => {
  it('go on every answer, and keep what was there', async () => {
    const out = await run(async () => new Response('hi', { status: 404, headers: { 'content-type': 'text/html', 'access-control-allow-origin': '*' } }));
    expect([out.status, await out.text(), out.headers.get('content-type')]).toEqual([404, 'hi', 'text/html']);
    expect(out.headers.get('access-control-allow-origin')).toBeNull();
    expect(out.headers.get('x-frame-options')).toBe('DENY');
    const policy = out.headers.get('content-security-policy')!;
    expect(policy).toContain("default-src 'self'");
    expect(policy.split(';').filter((rule) => rule.includes('unsafe'))).toEqual([" style-src-attr 'unsafe-inline'"]);
    expect(policy).toMatch(/script-src 'self' 'nonce-[\w-]{36}' https:\/\/static\.cloudflareinsights\.com;/);
    const again = await run(async () => new Response('hi'));
    expect(again.headers.get('content-security-policy')).not.toBe(policy);
  });
  it('go on failures too, without the details', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await run(async () => { throw new Error('secret detail'); });
    expect(out.status).toBe(500);
    expect(await out.text()).not.toContain('secret');
    expect(out.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

// Needs a build, so it is skipped when there isn't one.
describe.skipIf(!existsSync('dist'))('the built site', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : [`${dir}/${f.name}`]));
  const text = files('dist').filter((f) => /\.(html|js|css|xml|txt|json)$/.test(f)).map((f) => [f, readFileSync(f, 'utf8')] as const);

  it('has nothing inline that the policy would block', () => {
    for (const [file, html] of text.filter(([f]) => f.endsWith('.html'))) {
      expect(html, file).not.toMatch(/<style|<script(?![^>]*\ssrc=)|\son\w+=/);
    }
  });
  it('holds no secrets or setting names', () => {
    for (const [file, body] of text) expect(body, file).not.toMatch(/SLACK_|STRAVA_|SPOTIFY_[A-Z]|PI\d_TOKEN|ACCESS_AUD|hooks\.slack\.com|xox[bp]-/);
  });
});
