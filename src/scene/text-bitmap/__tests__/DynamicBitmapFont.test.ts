import { TextStyle } from '../../text/TextStyle';
import { DynamicBitmapFont } from '../DynamicBitmapFont';
import { getWebGLRenderer } from '@test-utils';
import { Rectangle } from '~/maths';
import { Texture } from '~/rendering';

import type { TextureSource } from '~/rendering';

describe.each([1, 2])('DynamicBitmapFont at resolution %i', (resolution) =>
{
    let font: DynamicBitmapFont;

    beforeEach(() =>
    {
        font = new DynamicBitmapFont({
            style: new TextStyle({ fontFamily: 'Arial', fill: 'white' }),
            overrideFill: true,
            overrideSize: true,
            resolution,
        });
        font.ensureCharacters('A');
    });

    afterEach(() => font.destroy());

    it('should upload only the box of a new letter', () =>
    {
        const { source } = font.pages[0].texture;
        const uploads: Rectangle[] = [];

        source.on('update', ({ _updateOptions: { x, y, width, height } }: TextureSource) =>
        {
            uploads.push(new Rectangle(x, y, width, height).ceil());
        });

        font.ensureCharacters('B');
        font.ensureCharacters(' ');

        const box = font.chars.B.texture.frame.clone().scale(source.resolution);

        expect(box.width).toBeLessThan(source.pixelWidth / 4);
        expect(uploads).toEqual([box.ceil()]);
    });

    it('should have every page complete on the GPU after adding letters one by one', async () =>
    {
        const renderer = await getWebGLRenderer({ preferWebGLVersion: 2 });

        for (const letter of 'BCDEFGHIJKLMNOPQRSTUVWXYZ')
        {
            font.ensureCharacters(letter);
            font.pages.forEach((page) => renderer.texture.initSource(page.texture.source));
        }

        expect(font.pages.length).toBeGreaterThan(1);

        for (const { texture: { source } } of font.pages)
        {
            const page = new Texture({ source });
            const letterByLetter = renderer.texture.getPixels(page).pixels;

            source.update();

            const whole = renderer.texture.getPixels(page).pixels;

            expect(whole.some((value) => value !== 0)).toBe(true);
            expect(letterByLetter.findIndex((value, i) => value !== whole[i])).toBe(-1);
        }

        renderer.destroy();
    });
});
