import { Text } from '../../text/Text';
import { TextStyle } from '../../text/TextStyle';
import { loadBitmapFont } from '../asset/loadBitmapFont';
import { type BitmapFont } from '../BitmapFont';
import { BitmapText } from '../BitmapText';
import { getBitmapTextLayout } from '../utils/getBitmapTextLayout';
import '../../text/init';
import '../init';
import '../../graphics/init';
import { basePath, getWebGLRenderer } from '@test-utils';
import { Cache, Loader, loadTextures, loadTxt } from '~/assets';
import { getBatchSamplersUniformGroup } from '~/rendering';

describe('BitmapText', () =>
{
    let font: BitmapFont;
    let fontNoPage: BitmapFont;

    let loader: Loader;

    // eslint-disable-next-line jest/no-done-callback
    beforeAll(async (done) =>
    {
        loader = new Loader();
        loader['_parsers'].push(loadTxt, loadTextures, loadBitmapFont);

        font = await loader.load<BitmapFont>(`${basePath}fonts/font.fnt`);
        fontNoPage = await loader.load<BitmapFont>(`${basePath}fonts/font-no-page.fnt`);

        done();
    });

    it('should render text even if there are unsupported characters', async () =>
    {
        const renderer = await getWebGLRenderer();

        const text = new BitmapText({
            text: 'ABCDEFG',
            style: {
                fontFamily: 'arial',
            }
        });

        renderer.render(text);

        expect(Cache.get('arial-bitmap-normal-normal-normal').pages).toHaveLength(1);
    });

    it('should reuse its distance field shader when the text changes', async () =>
    {
        const renderer = await getWebGLRenderer();
        const msdfFont = await loader.load<BitmapFont>(`${basePath}fonts/msdf.fnt`);
        const fontFamily = 'bitmap-text-shader-regression';

        Cache.set(`${fontFamily}-bitmap`, msdfFont);

        const text = new BitmapText({ text: 'A', style: { fontFamily } });
        const batchSamplers = getBatchSamplersUniformGroup(renderer.limits.maxBatchableTextures);

        try
        {
            renderer.render(text);

            const listeners = batchSamplers.listenerCount('change');

            for (const value of ['B', 'CA', 'DEF'])
            {
                text.text = value;
                renderer.render(text);
            }

            expect(batchSamplers.listenerCount('change')).toBe(listeners);

            text.destroy();
            expect(batchSamplers.listenerCount('change')).toBe(listeners - 1);
        }
        finally
        {
            if (!text.destroyed) text.destroy();
            renderer.destroy();
            Cache.remove(`${fontFamily}-bitmap`);
        }
    });

    it('should default to white fill', async () =>
    {
        let text = new BitmapText({
            text: 'ABCDEFG',
        });

        expect(text.style.fill).toEqual(0xffffff);

        text = new BitmapText({
            text: 'ABCDEFG',
            style: {
                fill: 0xff0000,
            }
        });

        expect(text.style.fill).toEqual(0xff0000);

        text = new BitmapText({
            text: 'ABCDEFG',
            style: {
                dropShadow: true,
            }
        });

        expect(text.style.fill).toEqual(0xffffff);
    });

    it('should apply dropShadow defaults correctly', async () =>
    {
        let text = new BitmapText({
            text: 'ABCDEFG'
        });

        expect(text.style.dropShadow).toEqual(null);

        text = new BitmapText({
            text: 'ABCDEFG',
            style: {
                dropShadow: {
                    color: 'blue',
                }
            }
        });

        expect(text.style.dropShadow).toMatchObject({
            alpha: 1,
            angle: Math.PI / 6,
            blur: 0,
            color: 'blue',
            distance: 5,
        });

        text = new BitmapText({
            text: 'ABCDEFG',
            style: {
                dropShadow: true
            }
        });

        expect(text.style.dropShadow).toMatchObject({
            alpha: 1,
            angle: Math.PI / 6,
            blur: 0,
            color: 'black',
            distance: 5,
        });

        text = new BitmapText({
            text: 'ABCDEFG',
            style: {
                dropShadow: false
            }
        });

        expect(text.style.dropShadow).toEqual(null);
    });

    it('should support %s font without page reference', async () =>
    {
        const text = new BitmapText({
            text: 'A',
            style: {
                fontFamily: fontNoPage.fontFamily,
            },
        });
        const width = Math.round(text.width);
        const height = Math.round(text.height);

        expect(width).toBeGreaterThan(0);
        expect(height).toBeGreaterThan(0);
    });

    it('should break line on space', async () =>
    {
        const renderer = await getWebGLRenderer();

        const bmpText = new Text({
            text: 'A B C D E F G H',
            style: {
                fontFamily: font.fontFamily,
                fontSize: 24,
                wordWrap: true,
            }
        });

        renderer.render(bmpText);

        const width = bmpText.width;

        bmpText.style.wordWrapWidth = width;
        bmpText.text = 'A B C D E F G H F G';

        renderer.render(bmpText);

        expect(bmpText.width).toBeLessThanOrEqual(bmpText.style.wordWrapWidth);
    });

    it('letterSpacing should add extra space between characters', async () =>
    {
        const renderer = await getWebGLRenderer();
        const bmpText = new BitmapText({
            text: 'ABCD zz DCBA',
            style: {
                fontFamily: font.fontFamily,
            }
        });

        renderer.render(bmpText);

        const width = bmpText.width;

        bmpText.style.letterSpacing = 10;

        renderer.render(bmpText);

        expect(bmpText.width).toBeGreaterThan(width);
    });

    it('should not crash if text is undefined', async () =>
    {
        const renderer = await getWebGLRenderer();

        const text = new BitmapText({
            text: undefined,
            style: {
                fontFamily: font.fontFamily,
            }
        });

        expect(() => renderer.render(text)).not.toThrow();
    });

    it('should call update when style changes', async () =>
    {
        const text = new BitmapText({
            text: '123ABCabc',
            style: {
                fontFamily: 'courier',
            }
        });

        const spy = jest.spyOn(text, 'onViewUpdate');

        // force style re-assignment otherwise mock won't work (binding is in constructor)
        text.style = {
            fontFamily: 'arial',
        };

        text.style.fontSize = 20;

        expect(spy).toHaveBeenCalled();
    });

    it('should call update when text changes', async () =>
    {
        const text = new BitmapText({
            text: '123ABCabc',
            style: {
                fontFamily: font.fontFamily,
            }
        });

        const spy = jest.spyOn(text, 'onViewUpdate');

        text.text = 'foo';

        expect(spy).toHaveBeenCalled();
    });

    it('should measure bounds of Bitmap text correctly when padding is set', () =>
    {
        const textNoPadding = new BitmapText({ text: 'HI', style: { padding: 0 } });
        const text = new BitmapText({ text: 'HI', style: { padding: 10 } });

        const boundsNoPadding = textNoPadding.getBounds();
        const bounds = text.getBounds();

        expect(boundsNoPadding.width).toBe(bounds.width);
        expect(boundsNoPadding.height).toBe(bounds.height);
    });

    it('should have correct bounds when using custom lineHeight', async () =>
    {
        const refText = new Text({
            text: 'Lorem ipsum\nHello\nHello',
            style: {
                fontFamily: 'Arial',
                fontSize: 32,
                lineHeight: 200,
            },
        });

        const bmpText = new BitmapText({
            text: 'Lorem ipsum\nHello\nHello',
            style: {
                fontFamily: 'Arial',
                fontSize: 32,
                lineHeight: 200,
            },
        });

        expect(bmpText.width).toBe(refText.width);
        expect(bmpText.height).toBe(refText.height);
    });

    it('should not crash when text contains characters missing from the font', () =>
    {
        // Font that only has 'A' and 'B', no space character
        const mockFont = {
            chars: {
                A: { id: 65, xOffset: 0, yOffset: 0, xAdvance: 20, kerning: {} },
                B: { id: 66, xOffset: 0, yOffset: 0, xAdvance: 20, kerning: {} },
            },
            baseMeasurementFontSize: 32,
            baseLineOffset: 0,
            lineHeight: 40,
        };

        const style = new TextStyle({ fontSize: 32 });

        // Text with missing characters (space and 'Z') — should not throw
        expect(() =>
            getBitmapTextLayout(['A', ' ', 'Z', 'B'], style, mockFont as any, false)
        ).not.toThrow();
    });

    it('should keep chars and charPositions in sync when a glyph-less word-break char is present', () =>
    {
        // Font has A/B/C/D plus regular space, but no NBSP (U+00A0) glyph
        const mockFont = {
            chars: {
                A: { id: 65, xOffset: 0, yOffset: 0, xAdvance: 20, kerning: {} },
                B: { id: 66, xOffset: 0, yOffset: 0, xAdvance: 20, kerning: {} },
                C: { id: 67, xOffset: 0, yOffset: 0, xAdvance: 20, kerning: {} },
                D: { id: 68, xOffset: 0, yOffset: 0, xAdvance: 20, kerning: {} },
                ' ': { id: 32, xOffset: 0, yOffset: 0, xAdvance: 10, kerning: {} },
            },
            baseMeasurementFontSize: 32,
            baseLineOffset: 0,
            lineHeight: 40,
        };

        const layout = getBitmapTextLayout(
            ['A', 'B', 'C', ' ', 'D'],
            new TextStyle({ fontSize: 32 }),
            mockFont as any,
            false,
        );

        const line = layout.lines[0];

        expect(line.chars).toEqual(['A', 'B', 'C', 'D']);
        expect(line.chars.length).toBe(line.charPositions.length);
    });

    it('should render trailing glyph after a glyph-less word-break char to the right of the previous glyph', () =>
    {
        const mockFont = {
            chars: {
                A: { id: 65, xOffset: 0, yOffset: 0, xAdvance: 20, kerning: {} },
                B: { id: 66, xOffset: 0, yOffset: 0, xAdvance: 20, kerning: {} },
                C: { id: 67, xOffset: 0, yOffset: 0, xAdvance: 20, kerning: {} },
                D: { id: 68, xOffset: 0, yOffset: 0, xAdvance: 20, kerning: {} },
                ' ': { id: 32, xOffset: 0, yOffset: 0, xAdvance: 10, kerning: {} },
            },
            baseMeasurementFontSize: 32,
            baseLineOffset: 0,
            lineHeight: 40,
        };

        const layout = getBitmapTextLayout(
            ['A', 'B', 'C', ' ', 'D'],
            new TextStyle({ fontSize: 32 }),
            mockFont as any,
            false,
        );

        const positions = layout.lines[0].charPositions;

        // trailing 'D' must sit beyond 'C', not snap back to x=0
        expect(positions[3]).toBeGreaterThan(positions[2]);
    });

    it.each([
        ['right', 2, 30],
        ['center', 1, 29],
        ['justify', 0, 30],
    ] as const)('should trim trailing spaces with their letter spacing and kerning (%s)', (align, first, second) =>
    {
        const mockFont = {
            chars: {
                a: { xAdvance: 10, kerning: {} },
                ' ': { xAdvance: 10, kerning: { a: -2, ' ': -1 } },
            },
            baseMeasurementFontSize: 10,
            baseLineOffset: 0,
            lineHeight: 10,
        };
        // twice the size of the font, so letterSpacing is 5 and wordWrapWidth is 70 in the layout
        const style = new TextStyle({
            fontSize: 20, letterSpacing: 10, align, whiteSpace: 'pre', wordWrap: true, wordWrapWidth: 140,
        });

        // wraps after two trailing spaces
        const layout = getBitmapTextLayout([...'a a  aaa'], style, mockFont as any, true);
        const [firstLine, secondLine] = layout.lines;

        // letters are 15 wide, the space between them is 10 - 2 + 5
        expect(firstLine.width).toBe(43);
        expect(layout.width).toBe(45);
        expect(firstLine.charPositions[0]).toBe(first);
        expect(firstLine.charPositions[2]).toBe(second);
        expect(secondLine.charPositions[0]).toBe(0);
    });

    it('should keep the full width of trailing spaces when trimEnd is false', () =>
    {
        const mockFont = {
            chars: {
                a: { xAdvance: 10, kerning: {} },
                ' ': { xAdvance: 10, kerning: { a: -2 } },
            },
            baseMeasurementFontSize: 10,
            baseLineOffset: 0,
            lineHeight: 10,
        };
        const style = new TextStyle({ fontSize: 10, letterSpacing: 5 });

        const layout = getBitmapTextLayout([...'aa '], style, mockFont as any, false);

        // two letters of 15 and a space of 10 - 2 + 5
        expect(layout.width).toBe(43);
    });
});
