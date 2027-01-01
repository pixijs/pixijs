import { getTexelRangeBoxes } from '../../../shared/texture/utils/getTexelRangeBoxes';
import { GL_TARGETS } from '../const';

import type { TypedArray } from '../../../shared/buffer/Buffer';
import type { BufferImageSource } from '../../../shared/texture/sources/BufferImageSource';
import type { TexelBox } from '../../../shared/texture/utils/getTexelRangeBoxes';
import type { GlRenderingContext } from '../../context/GlRenderingContext';
import type { GlTexture } from '../GlTexture';
import type { GLTextureUploader } from './GLTextureUploader';

const tempBoxes: TexelBox[] = Array.from({ length: 5 }, () => ({
    x: 0, y: 0, z: 0, width: 0, height: 0, depthOrArrayLayers: 0,
}));

/** @internal */
export const glUploadBufferImageResource = {

    id: 'buffer',

    upload(
        source: BufferImageSource,
        glTexture: GlTexture,
        gl: GlRenderingContext,
        _webGLVersion: number,
        targetOverride?: number,
        forceAllocation = false
    )
    {
        const target = targetOverride || glTexture.target;
        const resource = source.resource as TypedArray;

        // a 3D texture's slices or a 2D array's layers
        const is3D = target === GL_TARGETS.TEXTURE_3D || target === GL_TARGETS.TEXTURE_2D_ARRAY;
        const texelCount = source.width * source.height * source.depthOrArrayLayers;
        const needsAllocation = forceAllocation || glTexture.width !== source.width || glTexture.height !== source.height;
        const isPartial = source._updateStart > 0 || source._updateEnd < texelCount;

        if (needsAllocation && is3D)
        {
            gl.texImage3D(
                target,
                0,
                glTexture.internalFormat,
                source.width,
                source.height,
                source.depthOrArrayLayers,
                0,
                glTexture.format,
                glTexture.type,
                resource
            );
        }
        else if (needsAllocation)
        {
            gl.texImage2D(
                target,
                0,
                glTexture.internalFormat,
                source.width,
                source.height,
                0,
                glTexture.format,
                glTexture.type,
                resource
            );
        }
        else if (isPartial)
        {
            const elementsPerTexel = resource.length / texelCount;

            const count = getTexelRangeBoxes(
                source._updateStart,
                source._updateEnd,
                source.width,
                source.height,
                source.depthOrArrayLayers,
                tempBoxes
            );

            // each box is contiguous in the buffer, so texSubImage can read it from a subarray
            for (let i = 0; i < count; i++)
            {
                const box = tempBoxes[i];
                const offset = ((((box.z * source.height) + box.y) * source.width) + box.x) * elementsPerTexel;
                const data = resource.subarray(
                    offset,
                    offset + (box.width * box.height * box.depthOrArrayLayers * elementsPerTexel)
                );

                if (is3D)
                {
                    gl.texSubImage3D(
                        target,
                        0,
                        box.x,
                        box.y,
                        box.z,
                        box.width,
                        box.height,
                        box.depthOrArrayLayers,
                        glTexture.format,
                        glTexture.type,
                        data
                    );
                }
                else
                {
                    gl.texSubImage2D(
                        target,
                        0,
                        box.x,
                        box.y,
                        box.width,
                        box.height,
                        glTexture.format,
                        glTexture.type,
                        data
                    );
                }
            }
        }
        else if (is3D)
        {
            gl.texSubImage3D(
                target,
                0,
                0,
                0,
                0,
                source.width,
                source.height,
                source.depthOrArrayLayers,
                glTexture.format,
                glTexture.type,
                resource
            );
        }
        else
        {
            gl.texSubImage2D(
                target,
                0,
                0,
                0,
                source.width,
                source.height,
                glTexture.format,
                glTexture.type,
                resource
            );
        }

        glTexture.width = source.width;
        glTexture.height = source.height;
    }
} as GLTextureUploader;
