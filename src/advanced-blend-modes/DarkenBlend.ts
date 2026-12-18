import { ExtensionType } from '../extensions/Extensions';
import { BlendModeFilter } from '../filters/blend-modes/BlendModeFilter';

import type { ExtensionMetadata } from '../extensions/Extensions';

/**
 * The final color is composed of the darkest values of each color channel.
 *
 * Available as `container.blendMode = 'darken'` after importing `pixi.js/advanced-blend-modes`.
 * @example
 * import 'pixi.js/advanced-blend-modes';
 * import { Sprite } from 'pixi.js';
 *
 * const sprite = Sprite.from('something.png');
 * sprite.blendMode = 'darken'
 * @category filters
 * @noInheritDoc
 */
export class DarkenBlend extends BlendModeFilter
{
    /** @ignore */
    public static extension: ExtensionMetadata = {
        name: 'darken',
        type: ExtensionType.BlendMode
    };

    constructor()
    {
        // For premultiplied inputs, min(Cb, Cs) * ab * as is min(cb * as, cs * ab).
        // Add the portions where only one layer covers the pixel without dividing by alpha.
        super({
            gl: {
                functions: `
                vec3 blendDarken(vec4 back, vec4 front)
                {
                    return back.rgb * (1.0 - front.a)
                         + front.rgb * (1.0 - back.a)
                         + min(back.rgb * front.a, front.rgb * back.a);
                }
                `,
                main: `
                finalColor = vec4(blendDarken(back, front), blendedAlpha) * uBlend;
                `
            },
            gpu: {
                functions: `
                fn blendDarken(back: vec4<f32>, front: vec4<f32>) -> vec3<f32>
                {
                    return back.rgb * (1.0 - front.a)
                         + front.rgb * (1.0 - back.a)
                         + min(back.rgb * front.a, front.rgb * back.a);
                }
                `,
                main: `
                out = vec4<f32>(blendDarken(back, front), blendedAlpha) * blendUniforms.uBlend;
                `
            }
        });

        // The shader already composites the backdrop, so replace rather than blend its output.
        this.blendMode = 'none';
    }
}
