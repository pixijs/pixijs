import { getTexelRangeBoxes } from '../../../shared/texture/utils/getTexelRangeBoxes';
import { getUpdateBox } from '../../../shared/texture/utils/getUpdateBox';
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
        webGLVersion: number,
        targetOverride?: number,
        forceAllocation = false
    )
    {
        const target = targetOverride || glTexture.target;
        const resource = source.resource as TypedArray;

        // a 3D texture's slices or a 2D array's layers
        const is3D = target === GL_TARGETS.TEXTURE_3D || target === GL_TARGETS.TEXTURE_2D_ARRAY;
        const width = source.pixelWidth;
        const height = source.pixelHeight;
        const depth = source.depthOrArrayLayers;
        const texelCount = width * height * depth;
        const options = source._updateOptions;
        const needsAllocation = forceAllocation || glTexture.width !== width || glTexture.height !== height;
        const isPartial = options || source._updateStart > 0 || source._updateEnd < texelCount;

        if (needsAllocation && is3D)
        {
            gl.texImage3D(
                target,
                0,
                glTexture.internalFormat,
                width,
                height,
                depth,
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
                width,
                height,
                0,
                glTexture.format,
                glTexture.type,
                resource
            );
        }
        else if (isPartial)
        {
            const elementsPerTexel = resource.length / texelCount;

            const count = options
                ? getUpdateBox(options, width, height, depth, tempBoxes[0])
                : getTexelRangeBoxes(source._updateStart, source._updateEnd, width, height, depth, tempBoxes);

            // the boxes of a range are contiguous in the buffer, the rows of an options box aren't
            if (options && webGLVersion === 1)
            {
                // WebGL1 can't skip the rest of a row, so upload whole ones
                tempBoxes[0].x = 0;
                tempBoxes[0].width = width;
            }
            else if (options)
            {
                gl.pixelStorei(gl.UNPACK_ROW_LENGTH, width);
                gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, height);
            }

            for (let i = 0; i < count; i++)
            {
                const box = tempBoxes[i];
                const start = (((box.z * height) + box.y) * width) + box.x;
                // the box's last row, in its last layer
                const lastRow = ((((box.depthOrArrayLayers - 1) * height) + box.height) - 1) * width;
                const data = resource.subarray(
                    start * elementsPerTexel,
                    (start + lastRow + box.width) * elementsPerTexel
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

            if (options && webGLVersion === 2)
            {
                gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
                gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 0);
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
                width,
                height,
                depth,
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
                width,
                height,
                glTexture.format,
                glTexture.type,
                resource
            );
        }

        glTexture.width = width;
        glTexture.height = height;
    }
} as GLTextureUploader;
