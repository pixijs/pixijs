import { checkDataUrl } from '../checkDataUrl';
import { checkExtension } from '../checkExtension';
import { copySearchParams } from '../copySearchParams';

describe('asset url utils', () =>
{
    describe('copySearchParams', () =>
    {
        it('should append search params to a url without a query', () =>
        {
            expect(copySearchParams('image.png', 'sheet.json?v=1')).toBe('image.png?v=1');
        });

        it('should merge with an existing query instead of adding a second question mark', () =>
        {
            expect(copySearchParams('image.png?x=1', 'sheet.json?v=1')).toBe('image.png?x=1&v=1');
            expect(copySearchParams('image.png?', 'sheet.json?v=1')).toBe('image.png?v=1');
            expect(copySearchParams('image.png?x=1&', 'sheet.json?v=1')).toBe('image.png?x=1&v=1');
            expect(copySearchParams('image&', 'sheet.json?v=1')).toBe('image&?v=1');
        });

        it('should keep fragments after the copied search params', () =>
        {
            expect(copySearchParams('image.png#frag', 'sheet.json?v=1')).toBe('image.png?v=1#frag');
            expect(copySearchParams('image.png?x=1#frag', 'sheet.json?v=1')).toBe('image.png?x=1&v=1#frag');
            expect(copySearchParams('image.png', 'sheet.json?v=1#frag')).toBe('image.png?v=1');
        });

        it('should leave the target unchanged without source search params', () =>
        {
            expect(copySearchParams('image.png', 'sheet.json')).toBe('image.png');
            expect(copySearchParams('image.png', 'sheet.json?')).toBe('image.png');
            expect(copySearchParams('image.png', 'sheet.json#preview?v=1')).toBe('image.png');
        });
    });

    describe('checkExtension', () =>
    {
        it('should ignore query strings and fragments', () =>
        {
            expect(checkExtension('image.png?v=1', '.png')).toBe(true);
            expect(checkExtension('image.png#frag', '.png')).toBe(true);
            expect(checkExtension('image.png?v=1#frag', '.png')).toBe(true);
        });

        it('should compare extensions case-insensitively', () =>
        {
            expect(checkExtension('image.PNG', '.png')).toBe(true);
            expect(checkExtension('image.png', ['.PNG'])).toBe(true);
        });
    });

    describe('checkDataUrl', () =>
    {
        it('should match a mime type followed by parameters or data', () =>
        {
            expect(checkDataUrl('data:image/png;base64,xx', 'image/png')).toBe(true);
            expect(checkDataUrl('data:image/png,xx', 'image/png')).toBe(true);
        });

        it('should not match a longer mime type with the same prefix', () =>
        {
            expect(checkDataUrl('data:image/pngevil;base64,xx', 'image/png')).toBe(false);
            expect(checkDataUrl('data:image/png-x,xx', 'image/png')).toBe(false);
        });

        it('should match the scheme and mime type case-insensitively', () =>
        {
            expect(checkDataUrl('DATA:IMAGE/PNG,xx', 'image/png')).toBe(true);
        });
    });
});
