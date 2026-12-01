import { describe, expect, it } from 'vitest';
import { checkBoards, DEFAULT_BOARDS } from '@bao/engine';
import { downloadUrl, imageKind, ownersFromPolicy, texturePath } from '../../src/admin';

describe('admin portal', () => {
  it('reads the project’s Owners (users only) from its IAM policy', () => {
    const policy = {
      bindings: [
        { role: 'roles/owner', members: ['user:Owner@Example.com', 'serviceAccount:x@y.iam.gserviceaccount.com', 'group:team@example.com'] },
        { role: 'roles/editor', members: ['user:editor@example.com'] },
        { role: 'roles/owner', members: ['user:second@example.com'] },
      ],
    };
    expect(ownersFromPolicy(policy)).toEqual(['owner@example.com', 'second@example.com']);
    expect(ownersFromPolicy({})).toEqual([]);
    expect(ownersFromPolicy(null)).toEqual([]);
  });

  it('recognises texture images by their bytes, not their name', () => {
    expect(imageKind(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))?.ext).toBe('png');
    expect(imageKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))?.ext).toBe('jpg');
    expect(imageKind(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'ascii'))?.ext).toBe('webp');
    expect(imageKind(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(imageKind(Buffer.from('GIF89a'))).toBeNull();
  });

  it('names stored textures by content and links them with a download token', () => {
    const a = texturePath(Buffer.from('one'), 'png');
    expect(a).toMatch(/^textures\/[0-9a-f]{24}\.png$/);
    expect(texturePath(Buffer.from('one'), 'png')).toBe(a);
    expect(texturePath(Buffer.from('two'), 'png')).not.toBe(a);
    expect(downloadUrl('b.appspot.com', 'textures/x.png', 't')).toBe(
      'https://firebasestorage.googleapis.com/v0/b/b.appspot.com/o/textures%2Fx.png?alt=media&token=t',
    );
  });

  it('saves only a catalog where every board (and texture) is right', () => {
    expect(checkBoards(DEFAULT_BOARDS).problems).toEqual([]);
    const colors = DEFAULT_BOARDS[0]!.colors;
    const { problems } = checkBoards([
      { id: 'classic', name: 'Classic', price: 10, colors },
      { id: 'teak', name: 'Teak', price: 400, colors, texture: { url: 'ftp://x/y.png' } },
      { id: 'teak', name: 'Teak 2', price: 1, colors, pitTexture: { url: 'https://x/y.png', opacity: 2 } },
      { id: 'Bad', name: '', price: 1.5, colors },
    ]);
    expect(problems).toEqual([
      '“classic”: Classic is everyone’s free board (price 0, not Pro, on sale)',
      '“teak”: wood texture needs an https image url',
      '“teak”: pit texture opacity must be between 0 and 1',
      '“teak”: the id is used twice',
      '“Bad”: id must be 1–40 lowercase letters, digits, - or _',
    ]);
    expect(checkBoards([{ id: 'teak', name: 'Teak', price: 1, colors }]).problems).toEqual([
      'the catalog must keep the “classic” board (everyone owns it)',
    ]);
    expect(checkBoards([]).problems).toHaveLength(1);
  });
});
