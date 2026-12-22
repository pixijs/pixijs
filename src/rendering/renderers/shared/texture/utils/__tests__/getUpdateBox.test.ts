import { getUpdateBox } from '../getUpdateBox';

import type { TextureUpdateOptions } from '../../sources/TextureSource';
import type { TexelBox } from '../getTexelRangeBoxes';

// a texture of 8x6 texels with 4 layers
function box(options: TextureUpdateOptions | null)
{
    const out: TexelBox = { x: -1, y: -1, z: -1, width: -1, height: -1, depthOrArrayLayers: -1 };

    if (!getUpdateBox(options, 8, 6, 4, out)) return null;

    return [out.x, out.y, out.z, out.width, out.height, out.depthOrArrayLayers];
}

describe('getUpdateBox', () =>
{
    it.each<[string, TextureUpdateOptions | null, number[]]>([
        ['the whole first layer without options', null, [0, 0, 0, 8, 6, 1]],
        ['the whole first layer for empty options', {}, [0, 0, 0, 8, 6, 1]],
        ['one whole layer', { layer: 2 }, [0, 0, 2, 8, 6, 1]],
        ['several whole layers', { layer: 1, depth: 2 }, [0, 0, 1, 8, 6, 2]],
        ['a rectangle of one layer', { x: 1, y: 2, layer: 3, width: 4, height: 3 }, [1, 2, 3, 4, 3, 1]],
        ['up to the edges when the size is left out', { x: 3, y: 2 }, [3, 2, 0, 5, 4, 1]],
        ['whole texels around fractions', { x: 1.5, y: 1.2, width: 2, height: 2 }, [1, 1, 0, 3, 3, 1]],
        ['only the part inside the texture', { x: -2, y: 4, width: 5, height: 9, layer: 3, depth: 5 }, [0, 4, 3, 3, 2, 1]],
    ])('should cover %s', (_, options, expected) =>
    {
        expect(box(options)).toEqual(expected);
    });

    it.each<TextureUpdateOptions>([{ x: 8 }, { y: -4, height: 4 }, { layer: 4 }, { width: 0 }, { depth: 0 }])(
        'should cover nothing for %j',
        (options) =>
        {
            expect(box(options)).toBeNull();
        }
    );
});
