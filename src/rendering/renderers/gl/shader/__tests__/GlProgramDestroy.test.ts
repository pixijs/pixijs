import { createIdFromString, removeIdFromString } from '../../../shared/utils/createIdFromString';
import { GlProgram } from '../GlProgram';
import * as precision from '../program/getMaxFragmentPrecision';

describe('createIdFromString cache', () =>
{
    beforeEach(() =>
    {
        removeIdFromString('cache-test');
    });

    it('forgets an id when it is removed', () =>
    {
        const first = createIdFromString('cache-test', 'test');

        removeIdFromString('cache-test');

        expect(createIdFromString('cache-test', 'test')).not.toBe(first);
    });
});

describe('GlProgram.destroy', () =>
{
    it('releases the source strings held by the id cache', () =>
    {
        jest.spyOn(precision, 'getMaxFragmentPrecision').mockReturnValue('highp');

        const program = new GlProgram({
            vertex: 'attribute vec2 aPosition; void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }',
            fragment: 'void main() { gl_FragColor = vec4(1.0); }',
        });
        const source = `${program.vertex}:${program.fragment}`;

        expect(createIdFromString(source, 'gl-program')).toBe(program._key);

        program.destroy();

        expect(createIdFromString(source, 'gl-program')).not.toBe(program._key);
    });
});
