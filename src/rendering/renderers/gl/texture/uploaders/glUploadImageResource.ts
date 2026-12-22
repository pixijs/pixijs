import { getUpdateBox } from '../../../shared/texture/utils/getUpdateBox';

import type { CanvasSource } from '../../../shared/texture/sources/CanvasSource';
import type { ImageSource } from '../../../shared/texture/sources/ImageSource';
import type { TextureUpdateOptions } from '../../../shared/texture/sources/TextureSource';
import type { TexelBox } from '../../../shared/texture/utils/getTexelRangeBoxes';
import type { GlRenderingContext } from '../../context/GlRenderingContext';
import type { GlTexture } from '../GlTexture';
import type { GLTextureUploader } from './GLTextureUploader';

const tempBox: TexelBox = { x: 0, y: 0, z: 0, width: 0, height: 0, depthOrArrayLayers: 0 };

/** @internal */
export const glUploadImageResource = {

    id: 'image',

    upload(
        source: ImageSource | CanvasSource,
        glTexture: GlTexture,
        gl: GlRenderingContext,
        webGLVersion: number,
        targetOverride?: number,
        forceAllocation = false
    )
    {
        const target = targetOverride || glTexture.target;

        const textureWidth = source.pixelWidth;
        const textureHeight = source.pixelHeight;

        const resourceWidth = source.resourceWidth;
        const resourceHeight = source.resourceHeight;

        const isWebGL2 = webGLVersion === 2;
        const needsAllocation = forceAllocation || glTexture.width !== textureWidth || glTexture.height !== textureHeight;
        const resourceFitsTexture = resourceWidth >= textureWidth && resourceHeight >= textureHeight;
        const resource = source.resource as TexImageSource;

        // WebGL1 can't read part of an image, so it uploads all of it
        if (source._updateOptions && isWebGL2 && !needsAllocation)
        {
            uploadImagePart(
                gl,
                target,
                glTexture,
                Math.min(textureWidth, resourceWidth),
                Math.min(textureHeight, resourceHeight),
                resource,
                source._updateOptions
            );

            return;
        }

        const uploadFunction = isWebGL2 ? uploadImageWebGL2 : uploadImageWebGL1;

        uploadFunction(
            gl,
            target,
            glTexture,
            textureWidth,
            textureHeight,
            resourceWidth,
            resourceHeight,
            resource,
            needsAllocation,
            resourceFitsTexture
        );

        glTexture.width = textureWidth;
        glTexture.height = textureHeight;
    }
} as GLTextureUploader;

function uploadImagePart(
    gl: GlRenderingContext,
    target: number,
    glTexture: GlTexture,
    width: number,
    height: number,
    resource: TexImageSource,
    options: TextureUpdateOptions
): void
{
    if (!getUpdateBox(options, width, height, 1, tempBox)) return;

    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, tempBox.x);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, tempBox.y);

    gl.texSubImage2D(
        target,
        0,
        tempBox.x,
        tempBox.y,
        tempBox.width,
        tempBox.height,
        glTexture.format,
        glTexture.type,
        resource
    );

    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
}

function uploadImageWebGL2(
    gl: GlRenderingContext,
    target: number,
    glTexture: GlTexture,
    textureWidth: number,
    textureHeight: number,
    resourceWidth: number,
    resourceHeight: number,
    resource: TexImageSource,
    needsAllocation: boolean,
    resourceFitsTexture: boolean
): void
{
    if (!resourceFitsTexture)
    {
        // Allocate the full texture and upload the (smaller) resource into it.
        if (needsAllocation)
        {
            gl.texImage2D(
                target,
                0,
                glTexture.internalFormat,
                textureWidth,
                textureHeight,
                0,
                glTexture.format,
                glTexture.type,
                null
            );
        }

        gl.texSubImage2D(
            target,
            0,
            0,
            0,
            resourceWidth,
            resourceHeight,
            glTexture.format,
            glTexture.type,
            resource
        );

        return;
    }

    if (!needsAllocation)
    {
        // Texture already allocated at the correct size; update in-place.
        gl.texSubImage2D(
            target,
            0,
            0,
            0,
            glTexture.format,
            glTexture.type,
            resource
        );

        return;
    }

    // WebGL2 supports the sized texImage2D overload with TexImageSource.
    gl.texImage2D(
        target,
        0,
        glTexture.internalFormat,
        textureWidth,
        textureHeight,
        0,
        glTexture.format,
        glTexture.type,
        resource
    );
}

function uploadImageWebGL1(
    gl: GlRenderingContext,
    target: number,
    glTexture: GlTexture,
    textureWidth: number,
    textureHeight: number,
    _resourceWidth: number,
    _resourceHeight: number,
    resource: TexImageSource,
    needsAllocation: boolean,
    resourceFitsTexture: boolean
): void
{
    if (!resourceFitsTexture)
    {
        // Allocate the full texture and upload the (smaller) resource into it.
        if (needsAllocation)
        {
            gl.texImage2D(
                target,
                0,
                glTexture.internalFormat,
                textureWidth,
                textureHeight,
                0,
                glTexture.format,
                glTexture.type,
                null
            );
        }

        gl.texSubImage2D(
            target,
            0,
            0,
            0,
            glTexture.format,
            glTexture.type,
            resource
        );

        return;
    }

    if (!needsAllocation)
    {
        // Texture already allocated at the correct size; update in-place.
        gl.texSubImage2D(
            target,
            0,
            0,
            0,
            glTexture.format,
            glTexture.type,
            resource
        );

        return;
    }

    // WebGL1 uses the unsized TexImageSource overload.
    gl.texImage2D(
        target,
        0,
        glTexture.internalFormat,
        glTexture.format,
        glTexture.type,
        resource
    );
}
