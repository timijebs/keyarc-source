import { describe, it, expect } from 'vitest';
import { exportRekordboxXml } from './exporter';

const COLLECTION = `<COLLECTION Entries="2">
    <TRACK TrackID="11" Name="One &amp; Only" Tonality="Am" AverageBpm="124.00" Location="file://localhost/one.mp3"/>
    <TRACK TrackID="22" Name="Two" Tonality="C" AverageBpm="125.00" Location="file://localhost/two.mp3"/>
  </COLLECTION>`;

function rekordboxXml(playlists: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<DJ_PLAYLISTS Version="1.0.0">
  <PRODUCT Name="rekordbox" Version="7.0.0" Company="AlphaTheta"/>
  ${COLLECTION}
${playlists}
</DJ_PLAYLISTS>
`;
}

const WITH_ROOT = rekordboxXml(`  <PLAYLISTS>
    <NODE Type="0" Name="ROOT" Count="1">
      <NODE Name="Existing" Type="1" KeyType="0" Entries="1">
        <TRACK Key="11"/>
      </NODE>
    </NODE>
  </PLAYLISTS>`);

async function exportText(xml: string, seqs: number[][], name: string): Promise<string> {
  return exportRekordboxXml(xml, seqs, name).text();
}

describe('exportRekordboxXml', () => {
  it('throws on empty input', () => {
    expect(() => exportRekordboxXml('', [[1]], 'x')).toThrow();
  });

  it('keeps the <COLLECTION> block byte-for-byte identical', async () => {
    const out = await exportText(WITH_ROOT, [[22, 11]], 'Warmup');
    expect(out).toContain(COLLECTION);
    expect(out.indexOf('<COLLECTION')).toBe(WITH_ROOT.indexOf('<COLLECTION'));
  });

  it('only adds content and keeps the existing playlists', async () => {
    const out = await exportText(WITH_ROOT, [[22, 11]], 'Warmup');
    expect(out.length).toBeGreaterThan(WITH_ROOT.length);
    expect(out).toContain('<NODE Name="Existing" Type="1" KeyType="0" Entries="1">');
  });

  it('appends a single playlist inside ROOT referencing TrackIDs in order', async () => {
    const out = await exportText(WITH_ROOT, [[22, 11]], 'Warmup');
    expect(out).toMatch(
      /<NODE Type="1" Name="KeyArc - Warmup" Count="2" KeyType="0">\s*<TRACK Key="22" \/>\s*<TRACK Key="11" \/>\s*<\/NODE>\s*<\/NODE>\s*<\/PLAYLISTS>/,
    );
  });

  it('wraps multiple sequences in a folder of setlists', async () => {
    const out = await exportText(WITH_ROOT, [[11, 22], [22, 11]], 'Peak');
    expect(out).toContain('<NODE Type="0" Name="KeyArc - Peak" Count="2">');
    expect(out).toContain('<NODE Type="1" Name="Setlist 1" Count="2" KeyType="0">');
    expect(out).toContain('<NODE Type="1" Name="Setlist 2" Count="2" KeyType="0">');
  });

  it('escapes XML special characters in the playlist name', async () => {
    const out = await exportText(WITH_ROOT, [[11]], 'Drum & Bass <"Live">');
    expect(out).toContain('Name="KeyArc - Drum &amp; Bass &lt;&quot;Live&quot;&gt;"');
  });

  it('uses a dated default name for the generic "Sequence" playlist', async () => {
    const out = await exportText(WITH_ROOT, [[11]], 'Sequence');
    expect(out).toMatch(/Name="KeyArc Sequence - \d{4}-\d{2}-\d{2}"/);
  });

  it('expands a self-closing ROOT node', async () => {
    const xml = rekordboxXml(`  <PLAYLISTS>
    <NODE Type="0" Name="ROOT" Count="0"/>
  </PLAYLISTS>`);
    const out = await exportText(xml, [[11]], 'Solo');
    expect(out).toMatch(/<NODE Type="0" Name="ROOT" Count="0">\s*<NODE Type="1" Name="KeyArc - Solo"[\s\S]*<\/NODE>\s*<\/NODE>\s*<\/PLAYLISTS>/);
    expect(out).toContain(COLLECTION);
  });

  it('creates a <PLAYLISTS> block when the file has none', async () => {
    const xml = rekordboxXml('');
    const out = await exportText(xml, [[22]], 'New');
    expect(out).toMatch(/<PLAYLISTS>\s*<NODE Type="0" Name="ROOT" Count="1">\s*<NODE Type="1" Name="KeyArc - New"/);
    expect(out.trimEnd().endsWith('</DJ_PLAYLISTS>')).toBe(true);
    expect(out).toContain(COLLECTION);
  });
});
