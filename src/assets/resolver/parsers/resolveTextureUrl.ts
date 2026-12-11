import { ExtensionType } from '../../../extensions/Extensions';
import { loadTextures } from '../../loader/parsers/textures/loadTextures';
import { getUrlExtension, Resolver } from '../Resolver';

import type { ResolveURLParser } from '../types';

/**
 * A parser that will resolve a texture url
 * @category assets
 * @internal
 */
export const resolveTextureUrl = {
    extension: {
        type: ExtensionType.ResolveParser,
        name: 'resolveTexture',
    },
    test: loadTextures.test,
    parse: (value: string) =>
        ({
            resolution: parseFloat(Resolver.RETINA_PREFIX.exec(value)?.[1] ?? '1'),
            format: getUrlExtension(value),
            src: value,
        }),
} satisfies ResolveURLParser;
