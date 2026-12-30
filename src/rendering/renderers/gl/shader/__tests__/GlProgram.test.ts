import { createIdFromString, releaseIdFromString } from '../../../shared/utils/createIdFromString';
import { GlProgram } from '../GlProgram';

const vertex = `
    attribute vec2 aPosition;
    void main() {
        gl_Position = vec4(aPosition, 0.0, 1.0);
    }
`;

const fragment = `
    void main() {
        gl_FragColor = vec4(1.0);
    }
`;

describe('GlProgram', () =>
{
    it('should release its shader source from createIdFromString cache on destroy', () =>
    {
        const program = new GlProgram({ vertex, fragment, name: 'destroy-cache-test' });
        const sourceKey = `${program.vertex}:${program.fragment}`;
        const initialKey = program._key;

        expect(createIdFromString(sourceKey, 'gl-program')).toBe(initialKey);

        program.destroy();

        expect(program.vertex).toBeNull();
        expect(program.fragment).toBeNull();

        // After destroy, the source string should no longer be cached in idHash
        const nextKey = createIdFromString(sourceKey, 'gl-program');

        expect(nextKey).not.toBe(initialKey);
        releaseIdFromString(sourceKey);

        // Calling destroy a second time should be a safe no-op
        expect(() => program.destroy()).not.toThrow();
    });

    it('should evict programCache and idHash entries when destroying a GlProgram.from instance', () =>
    {
        const opts = { vertex, fragment, name: 'from-cache-test' };
        const first = GlProgram.from(opts);
        const firstSourceKey = `${first.vertex}:${first.fragment}`;
        const firstKey = first._key;

        expect(GlProgram.from(opts)).toBe(first);

        first.destroy();

        expect(createIdFromString(firstSourceKey, 'gl-program')).not.toBe(firstKey);
        releaseIdFromString(firstSourceKey);

        const second = GlProgram.from(opts);

        expect(second).not.toBe(first);
        expect(second.vertex).not.toBeNull();
        expect(second.fragment).not.toBeNull();

        second.destroy();
    });

    it('should release only the requested key from createIdFromString without resetting counters', () =>
    {
        const keyA = 'release-id-test-a';
        const keyB = 'release-id-test-b';
        const idA = createIdFromString(keyA, 'release-test');
        const idB = createIdFromString(keyB, 'release-test');

        releaseIdFromString(keyA);

        expect(createIdFromString(keyB, 'release-test')).toBe(idB);
        expect(createIdFromString(keyA, 'release-test')).toBeGreaterThan(idB);
        expect(idA).toBeLessThan(idB);

        releaseIdFromString(keyA);
        releaseIdFromString(keyB);
    });
});
