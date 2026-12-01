import { CanvasTextMetrics } from '../../text/canvas/CanvasTextMetrics';
import { Text } from '../../text/Text';
import { TextStyle } from '../../text/TextStyle';
import { BitmapText } from '../../text-bitmap/BitmapText';
import { SplitBitmapText } from '../SplitBitmapText';
import { SplitText } from '../SplitText';

/**
 * The characters of each line of a split text, joined, without the spaces between its words.
 * @param text - The split text
 * @returns One string per line
 */
function getLineCharacters(text: SplitText): string[]
{
    return text.lines.map((line) => line.children
        .map((word) => word.children.map((char) => (char as Text).text).join(''))
        .join(''));
}

describe('SegmentedText', () =>
{
    describe('constructor', () =>
    {
        it('should create instance with default options', () =>
        {
            const text = new SplitText({
                text: 'Hello',
                style: { fontSize: 24 },
            });

            expect(text.text).toBe('Hello');
            expect(text.chars).toBeInstanceOf(Array);
            expect(text.words).toBeInstanceOf(Array);
            expect(text.lines).toBeInstanceOf(Array);
            expect(text.style).toBeInstanceOf(TextStyle);
        });

        it('should respect custom options', () =>
        {
            const text = new SplitText({
                text: 'Hello',
                style: { fontSize: 24 },

                autoSplit: false,
                lineAnchor: 0.5,
                wordAnchor: { x: 0, y: 1 },
                charAnchor: { x: 0.5, y: 0.5 },
            });

            expect(text.lineAnchor).toEqual(0.5);
            expect(text.wordAnchor).toEqual({ x: 0, y: 1 });
            expect(text.charAnchor).toEqual({ x: 0.5, y: 0.5 });
        });
    });

    describe('static from()', () =>
    {
        it('should create from Text instance', () =>
        {
            const sourceText = new Text({
                text: 'Convert me',
                style: { fontSize: 24 },
            });

            const segmented = SplitText.from(sourceText, {
                lineAnchor: 0.5,
            });

            expect(segmented).toBeInstanceOf(SplitText);
            expect(segmented.text).toBe('Convert me');
            expect(segmented.lineAnchor).toEqual(0.5);
        });

        it('should create from BitmapText instance', () =>
        {
            const bitmapText = new BitmapText({
                text: 'Bitmap',
                style: { fontFamily: 'Arial' },
            });

            const segmented = SplitBitmapText.from(bitmapText);

            expect(segmented).toBeInstanceOf(SplitBitmapText);
            expect(segmented.text).toBe('Bitmap');
        });
    });

    describe('segmentation', () =>
    {
        it('should segment text into chars, words, and lines', () =>
        {
            const text = new SplitText({
                text: 'Hello World',
                style: { fontSize: 24 },
            });

            expect(text.chars.length).toBeGreaterThan(0);
            expect(text.words.length).toBe(2);
            expect(text.lines.length).toBe(1);
        });

        it('should handle multi-line text', () =>
        {
            const text = new SplitText({
                text: 'Hello\nWorld',
                style: { fontSize: 24 },
            });

            expect(text.lines.length).toBe(2);
        });

        it('should handle empty text', () =>
        {
            const text = new SplitText({
                text: '',
                style: { fontSize: 24 },
            });

            expect(text.text).toBeEmpty();
        });

        it('should respect text alignment', () =>
        {
            const text = new SplitBitmapText({
                text: 'Right\nAligned',
                style: {
                    align: 'right',
                },
            });

            const firstWord = text.words[0];

            expect(firstWord.x).not.toBe(0); // Should be offset for right alignment
            expect(text.lines.length).toBe(2);
            expect(text.words.length).toBe(2);
            expect(text.chars.length).toBe(12); // 'Right' + 'Aligned'
        });

        it('should handle text beginning with whitespace', () =>
        {
            const text = new SplitText({
                text: '  Hello, world!',
                style: { fontSize: 24 },
            });

            expect(text.lines.length).toBe(1);
            expect(text.words.length).toBe(2);
            expect(text.chars.length).toBe(12); // 'Hello,' (6) + 'world!' (6); spaces are word breaks
        });

        it('should handle a non-first line beginning with whitespace', () =>
        {
            const text = new SplitText({
                text: 'Foo\n  Bar',
                style: { fontSize: 24 },
            });

            expect(text.lines.length).toBe(2);
            expect(text.words.length).toBe(2); // 'Foo' on line 1, 'Bar' on line 2
            expect(text.chars.length).toBe(6); // 'Foo' (3) + 'Bar' (3)
        });

        it.each([
            ['a newline', 'Hello, world!\n'],
            ['a carriage return and a newline', 'Hello, world!\r\n'],
            ['a space and a newline', 'Hello, world! \n'],
            ['a newline and a space', 'Hello, world!\n '],
        ])('should handle word-wrapped text ending with %s', (_label, content) =>
        {
            const text = new SplitText({
                text: content,
                style: { fontSize: 24, wordWrap: true, wordWrapWidth: 1000 },
            });

            expect(text.lines.length).toBe(1); // wordWrap measures no line after the last newline
            expect(text.words.length).toBe(2);
            expect(text.chars.length).toBe(12); // 'Hello,' (6) + 'world!' (6)
        });

        it('should handle word-wrapped text ending with two newlines', () =>
        {
            const text = new SplitText({
                text: 'Hello, world!\n\n',
                style: { fontSize: 24, wordWrap: true, wordWrapWidth: 1000 },
            });

            expect(text.lines.length).toBe(2); // 'Hello, world!' and the empty line after it
            expect(text.words.length).toBe(2);
            expect(text.chars.length).toBe(12);
        });

        it.each([
            ['a space', 'Hello, \n world!'],
            ['two spaces', 'Hello,  \n world!'],
        ])('should handle word-wrapped text with %s before a newline and a space after it', (_label, content) =>
        {
            const text = new SplitText({
                text: content,
                style: { fontSize: 24, wordWrap: true, wordWrapWidth: 1000 },
            });

            expect(text.lines.length).toBe(2);
            expect(text.words.length).toBe(2); // 'Hello,' on line 1, 'world!' on line 2
            expect(text.chars.length).toBe(12);
        });

        it('should keep a line whole when a space comes before its newline and one after it', () =>
        {
            const text = new SplitText({
                text: 'Hello, \n world!\n\n',
                style: { fontSize: 24, wordWrap: true, wordWrapWidth: 1000 },
            });

            const [, secondLine, thirdLine] = text.lines;

            expect(text.lines.length).toBe(3); // 'Hello,', ' world!' and the empty line after it
            expect(secondLine.children.length).toBe(1); // the word 'world!'
            expect(secondLine.children[0].children.length).toBe(6);
            expect(thirdLine.children.length).toBe(0);
        });

        it('should handle a word-wrapped blank line of spaces before a line that starts with a space', () =>
        {
            const text = new SplitText({
                text: 'Hello,\n \n world!',
                style: { fontSize: 24, wordWrap: true, wordWrapWidth: 1000 },
            });

            expect(text.lines.length).toBe(3); // 'Hello,', the blank line and ' world!'
            expect(text.words.length).toBe(2);
            expect(text.chars.length).toBe(12);
        });

        it.each(['normal', 'pre-line'] as const)('should handle spaces that whiteSpace %s collapses', (whiteSpace) =>
        {
            const text = new SplitText({
                text: 'Hello,  world!',
                style: { fontSize: 24, wordWrap: true, wordWrapWidth: 1000, whiteSpace },
            });

            expect(text.lines.length).toBe(1); // 'Hello, world!'
            expect(text.words.length).toBe(2);
            expect(text.chars.length).toBe(12);
        });

        it('should draw a newline that whiteSpace normal turns into a space', () =>
        {
            const text = new SplitText({
                text: 'Hello,\nworld!',
                style: { fontSize: 24, wordWrap: true, wordWrapWidth: 1000, whiteSpace: 'normal' },
            });

            expect(text.lines.length).toBe(1); // 'Hello, world!'
            expect(text.words.length).toBe(2);
            expect(text.chars.length).toBe(12);
        });

        it.each(['pre', 'normal', 'pre-line'] as const)(
            'should split the lines CanvasTextMetrics measures, with whiteSpace %s',
            (whiteSpace) =>
            {
                const style = new TextStyle({ fontSize: 24, wordWrap: true, wordWrapWidth: 80, whiteSpace });

                for (const content of [
                    'Hello, world!\n',
                    'Hello, \n world!\n\n',
                    'Hello,\n \n world!',
                    'Hello,  big   world!',
                    'Hello,\nbig\n\nworld!',
                ])
                {
                    const text = new SplitText({ text: content, style });
                    const measuredLines = CanvasTextMetrics.measureText(content, style).lines;

                    // as many lines as measured, each with the measured line's characters
                    expect(getLineCharacters(text)).toEqual(measuredLines.map((line) => line.replace(/ /g, '')));
                }
            },
        );

        it('should respect autoSegment option', () =>
        {
            const text = new SplitText({
                text: 'Hello',
                style: { fontSize: 24 },
                autoSplit: false,
            });

            expect(text.chars.length).toBe(0); // No segmentation done
            text.split();
            expect(text.chars.length).toBe(5); // Now segmented

            text.text = 'Changed';
            expect(text.chars.length).toBe(0); // Should not auto-segment

            text.split();
            expect(text.chars[0].text).toBe('C'); // Now updated
        });
    });

    describe('transform origins', () =>
    {
        it('should set numeric origins', () =>
        {
            const text = new SplitText({
                text: 'Test',
                style: { fontSize: 24 },
            });

            text.lineAnchor = 0.5;
            expect(text.lineAnchor).toEqual(0.5);

            text.wordAnchor = 0.5;
            expect(text.wordAnchor).toEqual(0.5);

            text.charAnchor = 0.5;
            expect(text.charAnchor).toEqual(0.5);
        });

        it('should set point origins', () =>
        {
            const text = new SplitText({
                text: 'Test',
                style: { fontSize: 24 },
            });

            const point = { x: 0.5, y: 1 };

            text.lineAnchor = point;
            expect(text.lineAnchor).toEqual(point);
        });

        it('should update origins after text changes', () =>
        {
            const text = new SplitText({
                text: 'Test',
                style: { fontSize: 24 },

                charAnchor: 0.5,
            });

            const originalOrigin = text.chars[0].origin.x;

            text.text = 'New';

            expect(text.chars[0].origin.x).not.toBe(originalOrigin);
        });
    });

    describe('style updates', () =>
    {
        it('should update style properties', () =>
        {
            const text = new SplitText({
                text: 'Test',
                style: { fontSize: 24 },
            });

            text.style = { fontSize: 48 };
            expect(text.style.fontSize).toBe(48);
        });

        it('should trigger segmentation on style change', () =>
        {
            const text = new SplitText({
                text: 'Test',
                style: { fontSize: 24 },
            });

            const char = text.chars[0];
            const originalBounds = char.getBounds();

            text.style = { fontSize: 48 };

            const newChar = text.chars[0];
            const newBounds = newChar.getBounds();

            expect(newBounds.height).toBeGreaterThan(originalBounds.height);
        });
    });

    describe('destroy', () =>
    {
        it('should clean up resources', () =>
        {
            const text = new SplitText({
                text: 'Test',
                style: { fontSize: 24 },
            });

            text.destroy({ children: true, texture: true, style: true });

            expect(text.chars).toEqual([]);
            expect(text.words).toEqual([]);
            expect(text.lines).toEqual([]);
            expect(text.style).toBeNull();
        });

        it('should handle partial cleanup', () =>
        {
            const text = new SplitText({
                text: 'Test',
                style: { fontSize: 24 },
            });

            const style = text.style;

            text.destroy({ children: true, style: false });

            expect(text.chars).toEqual([]);
            expect(style).not.toBeNull();
        });
    });
});
