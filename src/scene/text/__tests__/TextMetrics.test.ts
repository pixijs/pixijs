/**
 * Fonts render slightly differently between platforms so tests that depend on a specific
 * widths or breaking of words may not be cross-platform
 */

import { lru } from 'tiny-lru';
import { CanvasTextMetrics } from '../canvas/CanvasTextMetrics';
import { collapseNewlines, collapseSpaces, isNewline, tokenize, trimRight } from '../canvas/utils/textTokenization';
import { TextStyle } from '../TextStyle';

import type { TextStyleOptions } from '../TextStyle';

/* eslint-disable no-multi-str */
const longText = 'Sed ut perspiciatis unde omnis iste natus error sit voluptatem \
accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab illo \
inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo. Nemo \
enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit, sed quia \
consequuntur magni dolores eos qui ratione voluptatem sequi nesciunt. Neque porro \
quisquam est, qui dolorem ipsum quia dolor sit amet, consectetur, adipisci velit, \
sed quia non numquam eius modi tempora incidunt ut labore et dolore magnam aliquam \
quaerat voluptatem. Ut enim ad minima veniam, quis nostrum exercitationem ullam \
corporis suscipit laboriosam, nisi ut aliquid ex ea commodi consequatur? Quis \
autem vel eum iure reprehenderit qui in ea voluptate velit esse quam nihil \
molestiae consequatur, vel illum qui dolorem eum fugiat quo voluptas nulla \
pariatur?';

/* eslint-disable max-len */
const spaceNewLineText = ' Should have\u0009space\u2003at the\u2000beginning of the line.\n   And 3 more here. But after that there should be no\u3000more ridiculous spaces at the beginning of lines. And none at the end. And all this text is just to check the wrapping abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz. I \u2665 text. 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2     ';
const breakingWordText = 'Pixi.js - The HTML5 Creation Engine. Create beautiful digital content with the supercalifragilisticexpialidociously fastest, most flexible 2D WebGL renderer.';
const fillText = '. . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . ';
const integrityText = '012345678901234567890123456789';
const nonBreakingSpaces = ['\u00A0', '\u2007', '\u202F'];

const breakingSpaces = [
    '\u0009',
    '\u0020',
    '\u2000',
    '\u2001',
    '\u2002',
    '\u2003',
    '\u2004',
    '\u2005',
    '\u2006',
    '\u2008',
    '\u2009',
    '\u200A',
    '\u205F',
    '\u3000',
];

describe('CanvasTextMetrics', () =>
{
    const defaultStyle = {
        breakWords: true,
        fontFamily: 'Arial',
        fontSize: 20,
        fontStyle: 'italic',
        fontVariant: 'normal',
        fontWeight: '900',
        wordWrap: true,
        wordWrapWidth: 200,
        letterSpacing: 4,
    } as Partial<TextStyleOptions>;

    describe('wordWrap without breakWords', () =>
    {
        it('width should not be greater than wordWrapWidth with longText', () =>
        {
            // On Windows 'exercitationem' renders to about 217px, bigger wrap width required for this test to be valid on every platform
            const style = Object.assign({}, defaultStyle, { wordWrapWidth: 220, breakWords: false });

            const metrics = CanvasTextMetrics.measureText(longText, new TextStyle(style));

            expect(metrics.width).toBeLessThan(style.wordWrapWidth);

            metrics.lines.forEach((line) =>
            {
                expect(line).toEqual(
                    expect.not.arrayContaining(['  ', 'should not have multiple spaces in a row'])
                );
                expect(line[0]).not.toEqual(' ');
                expect(line[line.length - 1]).not.toEqual(' ');
            });
        });

        it('width should be greater than wordWrapWidth with breakingWordText', () =>
        {
            const style = Object.assign({}, defaultStyle, { breakWords: false });

            const metrics = CanvasTextMetrics.measureText(breakingWordText, new TextStyle(style));

            expect(metrics.width).toBeGreaterThan(style.wordWrapWidth);

            metrics.lines.forEach((line) =>
            {
                expect(line[0]).not.toEqual(' ');
                expect(line[line.length - 1]).not.toEqual(' ');
            });
        });

        it('width should be within a character width from wordWrapWidth with fillText', () =>
        {
            const charWidth = 4; // it should fill the line to at lease width -4

            const style = Object.assign({}, defaultStyle, { breakWords: false });

            const metrics = CanvasTextMetrics.measureText(fillText, new TextStyle(style));

            expect(metrics.width).toBeLessThan(style.wordWrapWidth);
            expect(metrics.width + charWidth).toBeGreaterThan(style.wordWrapWidth);

            metrics.lines.forEach((line) =>
            {
                expect(line[0]).not.toEqual(' ');
                expect(line[line.length - 1]).not.toEqual(' ');
            });
        });

        // ticket: https://github.com/orgs/pixijs/projects/2/views/4?pane=issue&itemId=46583734
        it('width should be greater than wordWrapWidth and should format correct spaces', () =>
        {
            const style = Object.assign({}, defaultStyle, { breakWords: false, whiteSpace: 'pre' });

            const metrics = CanvasTextMetrics.measureText(spaceNewLineText, new TextStyle(style));

            expect(metrics.width).toBeGreaterThan(style.wordWrapWidth);

            expect(metrics.lines[0][0]).toEqual(' ');
            expect(metrics.lines[4][0]).toEqual(' ');
            expect(metrics.lines[4][1]).toEqual(' ');
            expect(metrics.lines[4][2]).toEqual(' ');
            expect(metrics.lines[4][3]).not.toEqual(' ');

            metrics.lines.forEach((line, i) =>
            {
                if (i !== 0 && i !== 4)
                {
                    expect(metrics.lines[1][0]).not.toEqual(' ');
                }
                expect(line[line.length - 1]).not.toEqual(' ');
            });
        });

        it('should not add an empty line for a space that is wider than wordWrapWidth', () =>
        {
            const style = new TextStyle({ ...defaultStyle, breakWords: false, wordWrapWidth: 1 });

            expect(CanvasTextMetrics.measureText('ab cd', style).lines).toEqual(['ab', 'cd']);
        });

        it('should be able to override wordWrap to false in measureText', () =>
        {
            const metrics = CanvasTextMetrics.measureText(longText, new TextStyle(defaultStyle), undefined, false);

            expect(metrics.lines.length).toEqual(1);
        });
    });

    describe('wordWrap with breakWords', () =>
    {
        it('width should not be greater than wordWrapWidth with longText', () =>
        {
            const style = Object.assign({}, defaultStyle, { breakWords: true });

            const metrics = CanvasTextMetrics.measureText(longText, new TextStyle(style));

            expect(metrics.width).toBeLessThan(style.wordWrapWidth);

            metrics.lines.forEach((line) =>
            {
                expect(line[0]).not.toEqual(' ');
                expect(line[line.length - 1]).not.toEqual(' ');
            });
        });

        it('width should not be greater than wordWrapWidth with breakingWordAtStartText', () =>
        {
            const style = Object.assign({}, defaultStyle, { breakWords: true });

            const metrics = CanvasTextMetrics.measureText(breakingWordText, new TextStyle(style));

            expect(metrics.width).toBeLessThan(style.wordWrapWidth);

            metrics.lines.forEach((line) =>
            {
                expect(line[0]).not.toEqual(' ');
                expect(line[line.length - 1]).not.toEqual(' ');
            });
        });

        it('width should be within a character width from wordWrapWidth with fillText', () =>
        {
            const charWidth = 4; // it should fill the line to at lease width -4

            const style = Object.assign({}, defaultStyle, { breakWords: true });

            const metrics = CanvasTextMetrics.measureText(fillText, new TextStyle(style));

            expect(metrics.width).toBeLessThan(style.wordWrapWidth);
            expect(metrics.width + charWidth).toBeGreaterThan(style.wordWrapWidth);

            metrics.lines.forEach((line) =>
            {
                expect(line[0]).not.toEqual(' ');
                expect(line[line.length - 1]).not.toEqual(' ');
            });
        });

        it('no words or characters should lost or changed', () =>
        {
            const style = Object.assign({}, defaultStyle, { breakWords: true });

            const metrics = CanvasTextMetrics.measureText(integrityText, new TextStyle(style));

            const lines = metrics.lines.reduce((accumulator, line) => accumulator + line);

            expect(lines).toEqual(integrityText);
        });

        it('should not add empty lines when a character is wider than wordWrapWidth', () =>
        {
            const style = new TextStyle({ ...defaultStyle, breakWords: true, wordWrapWidth: 1 });

            expect(CanvasTextMetrics.measureText('abc', style).lines).toEqual(['a', 'b', 'c']);
            expect(CanvasTextMetrics.measureText('ab cd', style).lines).toEqual(['a', 'b', 'c', 'd']);
            // empty lines that are in the text are kept
            expect(CanvasTextMetrics.measureText('a\n\nb', style).lines).toEqual(['a', '', 'b']);
        });

        // ticket: https://github.com/orgs/pixijs/projects/2/views/4?pane=issue&itemId=46583734
        it('width should not be greater than wordWrapWidth and should format correct spaces', () =>
        {
            const style = Object.assign({}, defaultStyle, { breakWords: true, whiteSpace: 'pre' });

            const metrics = CanvasTextMetrics.measureText(spaceNewLineText, new TextStyle(style));

            expect(metrics.width).toBeLessThan(style.wordWrapWidth);

            expect(metrics.lines[0][0]).toEqual(' ');
            expect(metrics.lines[4][0]).toEqual(' ');
            expect(metrics.lines[4][1]).toEqual(' ');
            expect(metrics.lines[4][2]).toEqual(' ');
            expect(metrics.lines[4][3]).not.toEqual(' ');

            metrics.lines.forEach((line, i) =>
            {
                if (i !== 0 && i !== 4)
                {
                    expect(metrics.lines[1][0]).not.toEqual(' ');
                }
                expect(line[line.length - 1]).not.toEqual(' ');
            });
        });
    });

    describe('wordWrap misc', () =>
    {
        const originalSplit = CanvasTextMetrics.wordWrapSplit;

        afterEach(() =>
        {
            CanvasTextMetrics.wordWrapSplit = originalSplit;
        });

        it('should use configuration callback to split a token', () =>
        {
            let wasSplitCalled = false;

            CanvasTextMetrics.wordWrapSplit = (token) =>
            {
                wasSplitCalled = true;
                expect(token).toEqual('testword1234567890abcd!');

                return ['s', 'p', 'l', 'i', 't'];
            };

            const brokenText = CanvasTextMetrics['_wordWrap']('testword1234567890abcd!', new TextStyle(defaultStyle));

            expect(wasSplitCalled).toEqual(true);
            expect(brokenText).toEqual('split');
        });
    });

    describe('whiteSpace `normal` without breakWords', () =>
    {
        it('multiple spaces should be collapsed to 1 and but not newlines', () =>
        {
            const style = Object.assign({}, defaultStyle, { breakWords: false, whiteSpace: 'normal' });

            const metrics = CanvasTextMetrics.measureText(spaceNewLineText, new TextStyle(style));

            expect(metrics.width).toBeGreaterThan(style.wordWrapWidth);

            metrics.lines.forEach((line) =>
            {
                expect(line).toEqual(
                    expect.not.arrayContaining(['  ', 'should not have multiple spaces in a row'])
                );
                expect(line[0]).not.toEqual(' ');
                expect(line[line.length - 1]).not.toEqual(' ');
            });
        });

        // eslint-disable-next-line func-names
        it('text is wrapped in a platform-specific way', function ()
        {
            if (process.platform === 'win32')
            {
                return;
            }

            const style = Object.assign({}, defaultStyle, { breakWords: false, whiteSpace: 'normal' });

            const metrics = CanvasTextMetrics.measureText(spaceNewLineText, new TextStyle(style));

            expect(metrics.lines[0][0]).toEqual('S');
            expect(metrics.lines[4][0]).toEqual('m');
            expect(metrics.lines[4][1]).toEqual('o');
            expect(metrics.lines[4][2]).toEqual('r');
            expect(metrics.lines[17][0]).toEqual('a');
        });
    });

    describe('whiteSpace `pre-line` without breakWords', () =>
    {
        it('multiple spaces should be collapsed to 1 but not newlines', () =>
        {
            const style = Object.assign({}, defaultStyle, { breakWords: false, whiteSpace: 'pre-line' });

            const metrics = CanvasTextMetrics.measureText(spaceNewLineText, new TextStyle(style));

            expect(metrics.width).toBeGreaterThan(style.wordWrapWidth);

            expect(metrics.lines[0][0]).toEqual('S');
            expect(metrics.lines[4][0]).toEqual('A');
            expect(metrics.lines[4][1]).toEqual('n');
            expect(metrics.lines[4][2]).toEqual('d');
            expect(metrics.lines[17][0]).toEqual('t');

            metrics.lines.forEach((line) =>
            {
                expect(line[0]).not.toEqual(' ');
                expect(line[line.length - 1]).not.toEqual(' ');
            });
        });
    });

    describe('whiteSpace `normal` with breakWords', () =>
    {
        it('multiple spaces should be collapsed to 1 and but not newlines', () =>
        {
            const style = Object.assign({}, defaultStyle, { breakWords: true, whiteSpace: 'normal' });

            const metrics = CanvasTextMetrics.measureText(spaceNewLineText, new TextStyle(style));

            expect(metrics.width).toBeLessThan(style.wordWrapWidth);

            metrics.lines.forEach((line) =>
            {
                expect(line).toEqual(
                    expect.not.arrayContaining(['  ', 'should not have multiple spaces in a row'])
                );
                expect(line[0]).not.toEqual(' ');
                expect(line[line.length - 1]).not.toEqual(' ');
            });
        });

        // eslint-disable-next-line func-names
        it('text is wrapped in a platform-specific way', function ()
        {
            if (process.platform === 'win32')
            {
                return;
            }

            const style = Object.assign({}, defaultStyle, { breakWords: true, whiteSpace: 'normal' });

            const metrics = CanvasTextMetrics.measureText(spaceNewLineText, new TextStyle(style));

            expect(metrics.lines[0][0]).toEqual('S');
            expect(metrics.lines[4][0]).toEqual('m');
            expect(metrics.lines[4][1]).toEqual('o');
            expect(metrics.lines[4][2]).toEqual('r');
            expect(metrics.lines[17][0]).toEqual('a');
        });
    });

    describe('whiteSpace `pre-line` with breakWords', () =>
    {
        it('multiple spaces should be collapsed to 1 but not newlines', () =>
        {
            const style = Object.assign({}, defaultStyle, { breakWords: true, whiteSpace: 'pre-line' });

            const metrics = CanvasTextMetrics.measureText(spaceNewLineText, new TextStyle(style));

            expect(metrics.width).toBeLessThan(style.wordWrapWidth);

            expect(metrics.lines[0][0]).toEqual('S');
            expect(metrics.lines[4][0]).toEqual('A');
            expect(metrics.lines[4][1]).toEqual('n');
            expect(metrics.lines[4][2]).toEqual('d');
            expect(metrics.lines[17][0]).toEqual('t');

            metrics.lines.forEach((line) =>
            {
                expect(line[0]).not.toEqual(' ');
                expect(line[line.length - 1]).not.toEqual(' ');
            });
        });
    });

    describe('trimRight', () =>
    {
        it('string with no whitespaces to trim', () =>
        {
            const text = trimRight('remove white spaces to the right');

            expect(text).toEqual('remove white spaces to the right');
        });

        it('string with whitespaces to trim', () =>
        {
            const text = trimRight('remove white spaces to the right   ');

            expect(text).toEqual('remove white spaces to the right');
        });

        it('string with strange unicode whitespaces to trim', () =>
        {
            const text = trimRight('remove white spaces to the right\u0009\u0020\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2008\u2009\u200A\u205F\u3000');

            expect(text).toEqual('remove white spaces to the right');
        });

        it('empty string', () =>
        {
            const text = trimRight('');

            expect(text).toEqual('');
        });

        it('non-string input', () =>
        {
            // @ts-expect-error - should return false on non-string input
            const text = trimRight({});

            expect(text).toEqual('');
        });
    });

    describe('isNewline', () =>
    {
        it('line feed', () =>
        {
            const bool = isNewline('\n');

            expect(bool).toEqual(true);
        });

        it('carriage return', () =>
        {
            const bool = isNewline('\r');

            expect(bool).toEqual(true);
        });

        it('newline char', () =>
        {
            const bool = isNewline('A');

            expect(bool).toEqual(false);
        });

        it('non string', () =>
        {
            // @ts-expect-error - should return false on non-string input
            const bool = isNewline({});

            expect(bool).toEqual(false);
        });
    });

    describe('isBreakingSpace', () =>
    {
        it('legit breaking spaces', () =>
        {
            breakingSpaces.forEach((char) =>
            {
                const bool = CanvasTextMetrics.isBreakingSpace(char);

                expect(bool).toEqual(true);
            });
        });

        it('non breaking spaces', () =>
        {
            nonBreakingSpaces.forEach((char) =>
            {
                const bool = CanvasTextMetrics.isBreakingSpace(char);

                expect(bool).not.toEqual(true);
            });
        });

        it('newline char', () =>
        {
            const bool = CanvasTextMetrics.isBreakingSpace('A');

            expect(bool).toEqual(false);
        });

        it('non string', () =>
        {
            // @ts-expect-error - should return false on non-string input
            const bool = CanvasTextMetrics.isBreakingSpace({});

            expect(bool).toEqual(false);
        });

        it('overridable breaking spaces', () =>
        {
            const reg = /[あいうえお]/;

            const original = CanvasTextMetrics.isBreakingSpace;

            // override breakingSpace
            CanvasTextMetrics.isBreakingSpace = (char, nextChar) =>
            {
                const isBreakingSpace = breakingSpaces.includes(char);

                if (isBreakingSpace && nextChar)
                {
                    return !nextChar.match(reg);
                }

                return isBreakingSpace;
            };

            breakingSpaces.forEach((char) =>
            {
                const bool = CanvasTextMetrics.isBreakingSpace(char, 'あ');

                expect(bool).toEqual(false);
            });

            // reset the override breakingSpace
            CanvasTextMetrics.isBreakingSpace = original;
        });
    });

    describe('tokenize', () =>
    {
        it('full example', () =>
        {
            const arr = tokenize(spaceNewLineText);

            expect(arr).toBeArray();
            expect(arr.length).toEqual(146);
            expect(arr).toEqual(expect.not.arrayContaining(['']));
            expect(arr).toEqual(expect.not.arrayContaining([null]));
        });

        it('empty string', () =>
        {
            const arr = tokenize('');

            expect(arr).toBeArray();
            expect(arr.length).toEqual(0);
        });

        it('single char', () =>
        {
            const arr = tokenize('A');

            expect(arr).toBeArray();
            expect(arr.length).toEqual(1);
        });

        it('newline char', () =>
        {
            const arr = tokenize('\n');

            expect(arr).toBeArray();
            expect(arr.length).toEqual(1);
        });

        it('newline char: CRLF', () =>
        {
            const arr = tokenize('\r\n');

            expect(arr).toBeArray();
            expect(arr.length).toEqual(1);
        });

        it('breakingSpaces', () =>
        {
            const arr = tokenize(breakingSpaces.join(''));

            expect(arr).toBeArray();
            expect(arr.length).toEqual(breakingSpaces.length);
        });

        it('non string', () =>
        {
            // @ts-expect-error - should return false on non-string input
            const arr = tokenize({});

            expect(arr).toBeArray();
            expect(arr.length).toEqual(0);
        });
    });

    describe('collapseSpaces', () =>
    {
        it('pre', () =>
        {
            const bool = collapseSpaces('pre');

            expect(bool).toEqual(false);
        });

        it('normal', () =>
        {
            const bool = collapseSpaces('normal');

            expect(bool).toEqual(true);
        });

        it('pre-line', () =>
        {
            const bool = collapseSpaces('pre-line');

            expect(bool).toEqual(true);
        });

        it('non matching string', () =>
        {
            // @ts-expect-error - should return false on non matching string
            const bool = collapseSpaces('bull');

            expect(bool).toEqual(false);
        });

        it('non string', () =>
        {
            // @ts-expect-error - should return false on non-string input
            const bool = collapseSpaces({});

            expect(bool).toEqual(false);
        });
    });

    describe('collapseNewlines', () =>
    {
        it('pre', () =>
        {
            const bool = collapseNewlines('pre');

            expect(bool).toEqual(false);
        });

        it('normal', () =>
        {
            const bool = collapseNewlines('normal');

            expect(bool).toEqual(true);
        });

        it('pre-line', () =>
        {
            const bool = collapseNewlines('pre-line');

            expect(bool).toEqual(false);
        });

        it('non matching string', () =>
        {
            // @ts-expect-error - should return false on non matching string
            const bool = collapseNewlines('bull');

            expect(bool).toEqual(false);
        });

        it('non string', () =>
        {
            // @ts-expect-error - should return false on non-string input
            const bool = collapseNewlines({});

            expect(bool).toEqual(false);
        });
    });

    describe('canBreakWords', () =>
    {
        it('breakWords: true', () =>
        {
            const bool = CanvasTextMetrics.canBreakWords('text', true);

            expect(bool).toEqual(true);
        });

        it('breakWords: false', () =>
        {
            const bool = CanvasTextMetrics.canBreakWords('text', false);

            expect(bool).toEqual(false);
        });
    });

    describe('canBreakChars', () =>
    {
        it('should always return true', () =>
        {
            // @ts-expect-error - function is meant to be overridden
            const bool = CanvasTextMetrics['canBreakChars']();

            expect(bool).toEqual(true);
        });

        it('should prevent breaking for all numbers', () =>
        {
            const style = new TextStyle({
                fontFamily: 'Arial',
                fontSize: 26,
                fontStyle: 'italic',
                fontVariant: 'normal',
                fontWeight: '900',
                wordWrap: true,
                wordWrapWidth: 301,
                letterSpacing: 4,
                padding: 10,
                fill: 0xffffff,
                breakWords: false,
                whiteSpace: 'pre-line',
            });

            const str = '=======0000,1111,9999======';
            const reg = /^\d+$/;

            CanvasTextMetrics.canBreakWords = () =>
                true;

            // override breakChars
            CanvasTextMetrics.canBreakChars = (char, nextChar) =>
                !(char.match(reg) && nextChar.match(reg));

            const metrics = CanvasTextMetrics.measureText(str, style);

            expect(metrics.lines[0]).toEqual('=======0000,1111,');
            expect(metrics.lines[1]).toEqual('9999======');
        });
    });

    describe('measurement cache', () =>
    {
        const baseStyle = new TextStyle({
            fontFamily: 'Arial',
            fontSize: 20,
            fontWeight: '400',
            wordWrap: true,
            wordWrapWidth: 250,
            breakWords: true,
            letterSpacing: 1,
        });

        it('returns the exact same cached object on repeated measureText calls', () =>
        {
            const metrics1 = CanvasTextMetrics.measureText('Cache Test', baseStyle);
            const metrics2 = CanvasTextMetrics.measureText('Cache Test', baseStyle);

            expect(metrics1).toBe(metrics2);
        });

        it('evicts least recently used entry when capacity is exceeded', () =>
        {
            // Save original cache (private)
            const originalCache = (CanvasTextMetrics as any)._measurementCache;

            try
            {
                // Replace with very small LRU to force eviction quickly
                (CanvasTextMetrics as any)._measurementCache = lru(2);

                const cache = (CanvasTextMetrics as any)._measurementCache;

                const textA = 'AAAA';
                const textB = 'BBBB';
                const textC = 'CCCC';

                const keyA = `${textA}-${baseStyle.styleKey}-wordWrap-${baseStyle.wordWrap}`;
                const keyB = `${textB}-${baseStyle.styleKey}-wordWrap-${baseStyle.wordWrap}`;
                const keyC = `${textC}-${baseStyle.styleKey}-wordWrap-${baseStyle.wordWrap}`;

                // Fill cache with A and B
                const metricsA1 = CanvasTextMetrics.measureText(textA, baseStyle);

                CanvasTextMetrics.measureText(textB, baseStyle);

                expect(cache.has(keyA)).toBe(true);
                expect(cache.has(keyB)).toBe(true);

                // Access A again so B becomes the least recently used
                const metricsA2 = CanvasTextMetrics.measureText(textA, baseStyle);

                expect(metricsA2).toBe(metricsA1);

                // Insert C -> should evict B
                const metricsC = CanvasTextMetrics.measureText(textC, baseStyle);

                expect(metricsC.text).toBe(textC);

                expect(cache.has(keyA)).toBe(true);
                expect(cache.has(keyC)).toBe(true);
                expect(cache.has(keyB)).toBe(false);
            }
            finally
            {
                // Restore original cache
                (CanvasTextMetrics as any)._measurementCache = originalCache;
            }
        });
    });
});
