import { TextStyle } from '../../text/TextStyle';
import { BitmapFont } from '../BitmapFont';
import { BitmapFontManager } from '../BitmapFontManager';
import { DynamicBitmapFont } from '../DynamicBitmapFont';
import { getBitmapTextLayout } from '../utils/getBitmapTextLayout';
import { Cache } from '~/assets';
import { Rectangle } from '~/maths';
import { groupD8 } from '~/maths/matrix/groupD8';
import { Texture } from '~/rendering';

describe('BitmapFont', () =>
{
    describe('from', () =>
    {
        afterEach(() =>
        {
            Cache.reset();
        });

        // eslint-disable-next-line func-names
        it('should register the font if a name is provided', function ()
        {
            jest.setTimeout(8000);
            const key = 'foo-bitmap';

            expect(Cache.has(key)).toBeFalse();

            BitmapFontManager.install({
                name: 'foo',
                style: {
                    fontFamily: 'Arial'
                }
            });

            expect(Cache.has(key)).toBeTrue();
        });

        // should have a test for BitmapFontManager.getFont() here
        it('should return the same font with getFont', () =>
        {
            const font1 = BitmapFontManager.getFont('foo', new TextStyle({ fontFamily: 'Arial' }));
            const font2 = BitmapFontManager.getFont('foo', new TextStyle({ fontFamily: 'Arial' }));

            expect(font1).toEqual(font2);
        });

        it('should draw all characters in a provided range', () =>
        {
            const font = BitmapFontManager.install({
                name: 'foo',
                chars: [['a', 'z']]
            });

            expect(Object.keys(font.chars).length).toEqual(26);
        });

        it('should draw emojis', () =>
        {
            const emojis = ['🔥', '🌏', '😀'];
            const font = BitmapFontManager.install('foo', {}, { chars: [emojis.join('')] });

            expect(Object.keys(font.chars).length).toEqual(emojis.length);

            const charIdKeys = Object.keys(font.chars).map((key) => String(font.chars[key].id));

            for (const emoji of emojis)
            {
                const char = String(emoji.codePointAt(0));

                expect(charIdKeys).toContain(char);
            }
        });

        it('should throw an error when an invalid range is given', () =>
        {
            expect(() => BitmapFontManager.install('foo', {}, { chars: [['l', 'i', 'm']] })).toThrow();
        });

        it('should throw an error when an invalid start/end of range', () =>
        {
            expect(() => BitmapFontManager.install('foo', {}, { chars: [['z', 'a']] })).toThrow();
        });

        it('should render resolution with proportional size', () =>
        {
            // resolution is adjust based on the size of the font, the base size is 100, so thats what
            // the size needs to be get the 1-1 resolution in this test
            const fontRes1 = BitmapFontManager.install('foo', { fontSize: 100 }, { chars: 'a' });
            const fontRes2 = BitmapFontManager.install('bar', { fontSize: 100 }, { chars: 'a', resolution: 2 });

            expect(fontRes1.chars['a'].texture.source.resolution).toEqual(1);
            expect(fontRes2.chars['a'].texture.source.resolution).toEqual(2);
        });

        it('should override and replace font', () =>
        {
            BitmapFontManager.install('foo', {}, { chars: 'a' });
            expect(Object.keys(Cache.get<BitmapFont>('foo-bitmap')!.chars)).toHaveLength(1);

            BitmapFontManager.install('foo', {}, { chars: 'bc' });
            expect(Object.keys(Cache.get<BitmapFont>('foo-bitmap')!.chars)).toHaveLength(2);
            expect(Cache.get<BitmapFont>('foo-bitmap')!.chars['a']).toBeUndefined();
        });

        it('should throw an error when no characters are passed', () =>
        {
            expect(() => BitmapFontManager.install('foo', {}, { chars: [] })).toThrow();
        });

        it('should use sub-texture as a font texture', () =>
        {
            const frame = new Rectangle(10, 20, 100, 100);
            const texture = new Texture({
                frame,
            });
            const font = new BitmapFont({
                textures: [texture],
                data: {
                    baseLineOffset: 0,
                    chars: {
                        a: {
                            id: 65,
                            page: 0,
                            x: 0,
                            y: 0,
                            width: 10,
                            height: 10,
                            letter: 'a',
                            xOffset: 0,
                            yOffset: 0,
                            kerning: {},
                            xAdvance: 0,
                        },
                    },
                    pages: [{ id: 0, file: '' }],
                    lineHeight: 12,
                    fontSize: 10,
                    fontFamily: 'font',
                }
            });

            expect(font.chars.a.texture.frame.x).toBe(10);
            expect(font.chars.a.texture.frame.y).toBe(20);
        });

        it('should orient the texture in the BitmapFont', () =>
        {
            const frame = new Rectangle(10, 20, 100, 100);
            const texture = new Texture({
                frame,
                rotate: groupD8.S,
            });
            const font = new BitmapFont({
                textures: [texture],
                data: {
                    baseLineOffset: 0,
                    chars: {
                        a: {
                            id: 65,
                            page: 0,
                            x: 11,
                            y: 12,
                            width: 21,
                            height: 22,
                            letter: 'a',
                            xOffset: 0,
                            yOffset: 0,
                            kerning: {},
                            xAdvance: 0,
                        },
                    },
                    pages: [{ id: 0, file: '' }],
                    lineHeight: 12,
                    fontSize: 10,
                    fontFamily: 'font',
                }
            });

            // Make sure the character texture also has the correct rotation
            expect(font.chars.a.texture.rotate).toBe(groupD8.S);

            // Make sure the texture has the correct size (rotated, width => height, height => width)
            expect(font.chars.a.texture.frame.width).toBe(22);
            expect(font.chars.a.texture.frame.height).toBe(21);

            // Make sure the texture coordinates calculations are correct
            expect(font.chars.a.texture.frame.x).toBe((frame.width - 12 - 22) + frame.x);
            expect(font.chars.a.texture.frame.y).toBe(11 + frame.y);

            // This must be the original size of the sprite texture
            expect(font.chars.a.texture.orig.width).toBe(21);
            expect(font.chars.a.texture.orig.height).toBe(22);
        });
    });

    describe('dynamic kerning', () =>
    {
        // every pair is as wide as its two characters, except for the given ones
        const mockKerning = (kerning: Record<string, number>) =>
        {
            const measureText = CanvasRenderingContext2D.prototype.measureText;

            jest.spyOn(CanvasRenderingContext2D.prototype, 'measureText')
                .mockImplementation(function measure(this: CanvasRenderingContext2D, text: string)
                {
                    if (text.length !== 2) return measureText.call(this, text);

                    const width = measureText.call(this, text[0]).width + measureText.call(this, text[1]).width;

                    return { width: width + (kerning[text] ?? 0) } as TextMetrics;
                });
        };

        const createFont = (skipKerning = false) => new DynamicBitmapFont({
            style: new TextStyle({ fontFamily: 'Arial', fontSize: 100 }),
            skipKerning,
        });

        afterEach(() => jest.restoreAllMocks());

        it.each(['LT', 'TL'])('should only kern a pair in the order it was measured when adding "%s"', (chars) =>
        {
            mockKerning({ LT: -10 });

            const font = createFont();

            font.ensureCharacters(chars);

            // "LT" is kerned, "TL" is not
            expect(font.chars.T.kerning.L).toBeCloseTo(-10);
            expect(font.chars.L.kerning.T ?? 0).toBeCloseTo(0);

            font.destroy();
        });

        it.each(['LT', 'TL'])('should keep both orders of a pair apart when adding "%s" one at a time', (chars) =>
        {
            mockKerning({ LT: -10, TL: 4 });

            const font = createFont();

            font.ensureCharacters(chars[0]);
            font.ensureCharacters(chars[1]);

            expect(font.chars.T.kerning.L).toBeCloseTo(-10);
            expect(font.chars.L.kerning.T).toBeCloseTo(4);

            font.destroy();
        });

        it('should not pull unkerned characters together in the layout', () =>
        {
            mockKerning({ LT: -10 });

            const style = new TextStyle({ fontFamily: 'Arial', fontSize: 100 });
            const getWidth = (text: string, skipKerning: boolean) =>
            {
                const font = createFont(skipKerning);

                font.ensureCharacters(text);

                const { width } = getBitmapTextLayout([...text], style, font, true);

                font.destroy();

                return width;
            };

            expect(getWidth('TL', false)).toBeCloseTo(getWidth('TL', true));
            expect(getWidth('LT', false)).toBeCloseTo(getWidth('LT', true) - 10);
        });
    });
});
