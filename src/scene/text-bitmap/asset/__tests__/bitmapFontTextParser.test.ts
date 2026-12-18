import { bitmapFontTextParser } from '../bitmapFontTextParser';
import { withEnumerableArrayPrototypeProperty } from '@test-utils';

const rawFontString = `
info face="sans-serif" size=36 bold=0 italic=0 charset="" unicode=1 stretchH=100 smooth=1 aa=1 padding=1,1,1,1 spacing=1,1
common lineHeight=36 base=27 scaleW=256 scaleH=256 pages=1 packed=0
page id=0 file="sans-serif.png"
chars count=2
char id=32 x=0 y=0 width=0 height=0 xoffset=0 yoffset=0 xadvance=12 page=0 chnl=15
char id=33 x=244 y=107 width=8 height=30 xoffset=4 yoffset=0 xadvance=15 page=0 chnl=15
`;

const rawFontStringNoBase = `
info face="sans-serif" size=36 bold=0 italic=0 charset="" unicode=1 stretchH=100 smooth=1 aa=1 padding=1,1,1,1 spacing=1,1
common lineHeight=36 scaleW=256 scaleH=256 pages=1 packed=0
page id=0 file="sans-serif.png"
chars count=2
char id=32 x=0 y=0 width=0 height=0 xoffset=0 yoffset=0 xadvance=12 page=0 chnl=15
char id=33 x=244 y=107 width=8 height=30 xoffset=4 yoffset=0 xadvance=15 page=0 chnl=15
`;

describe('bitmapFontTextParser', () =>
{
    it('should parse text chars, if no letter or char property is present', async () =>
    {
        const parsedText = bitmapFontTextParser.parse(rawFontString);

        expect(parsedText.chars['!']).toEqual({
            id: 33,
            page: 0,
            x: 244,
            y: 107,
            width: 8,
            height: 30,
            xOffset: 4,
            yOffset: 0,
            xAdvance: 15,
            kerning: {}
        });
    });

    it('should parse baseLineOffset from base', () =>
    {
        const parsedText = bitmapFontTextParser.parse(rawFontString);

        expect(parsedText.baseLineOffset).toBe(9);
    });

    it('should default baseLineOffset to 0 when base is missing', () =>
    {
        const parsedText = bitmapFontTextParser.parse(rawFontStringNoBase);

        expect(parsedText.baseLineOffset).toBe(0);
        expect(Number.isFinite(parsedText.baseLineOffset)).toBe(true);
    });

    it('should parse when Array.prototype has an enumerable property', async () =>
    {
        const parsedText = await withEnumerableArrayPrototypeProperty(() => bitmapFontTextParser.parse(rawFontString));

        expect(parsedText.chars['!'].id).toBe(33);
        expect(parsedText.pages).toEqual([{ id: 0, file: 'sans-serif.png' }]);
    });

    it('should ignore a line that has no key=value pair', () =>
    {
        const parsedText = bitmapFontTextParser.parse(`${rawFontString}kernings none\n`);

        expect(Object.keys(parsedText.chars)).toEqual([' ', '!']);
    });

    it('should keep a face and a page file that start with a digit as strings', () =>
    {
        const parsedText = bitmapFontTextParser.parse(
            rawFontString
                .replace('face="sans-serif"', 'face="8bitWonder"')
                .replace('file="sans-serif.png"', 'file="04b03_0.png"')
        );

        expect(parsedText.fontFamily).toBe('8bitWonder');
        expect(parsedText.pages).toEqual([{ id: 0, file: '04b03_0.png' }]);
    });

    it('should parse a letter that is an equals sign', () =>
    {
        const parsedText = bitmapFontTextParser.parse(
            `${rawFontString}char id=61 x=10 y=0 width=8 height=8 xoffset=0 yoffset=0 xadvance=9 page=0 chnl=15 letter="="\n`
        );

        expect(Object.keys(parsedText.chars)).toEqual([' ', '!', '=']);
    });
});
