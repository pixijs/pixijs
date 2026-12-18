import { canvasUtils } from '../../../rendering/renderers/canvas/utils/canvasUtils';
import { bgr2rgb } from '../../container/container-mixins/getGlobalMixin';
import { multiplyHexColors } from '../../container/utils/multiplyHexColors';

import type { CanvasRenderer } from '../../../rendering/renderers/canvas/CanvasRenderer';
import type { ParticleContainer } from '../shared/ParticleContainer';
import type { ParticleContainerAdaptor, ParticleContainerPipe } from '../shared/ParticleContainerPipe';

/**
 * A Canvas adaptor for the ParticleContainer that renders particles using Canvas2D.
 * @internal
 */
export class CanvasParticleContainerAdaptor implements ParticleContainerAdaptor
{
    public execute(particleContainerPipe: ParticleContainerPipe, container: ParticleContainer)
    {
        const renderer = particleContainerPipe.renderer as CanvasRenderer;
        const contextSystem = renderer.canvasContext;
        const context = contextSystem.activeContext;
        const children = container.particleChildren;
        const texture = container.texture;

        const globalColor = renderer.globalUniforms.globalUniformData?.worldColor ?? 0xFFFFFFFF;
        const groupColorAlpha = container.groupColorAlpha;

        const globalAlpha = ((globalColor >>> 24) & 0xFF) / 255;
        const groupAlphaValue = ((groupColorAlpha >>> 24) & 0xFF) / 255;
        const filterAlpha = (renderer.filter as { alphaMultiplier?: number } | null)?.alphaMultiplier ?? 1;
        const groupAlpha = globalAlpha * groupAlphaValue * filterAlpha;

        if (groupAlpha <= 0) return;

        const globalTint = globalColor & 0xFFFFFF;
        const groupTintBGR = groupColorAlpha & 0xFFFFFF;
        const containerTintBGR = multiplyHexColors(groupTintBGR, globalTint);

        const roundPixels = (renderer._roundPixels | container._roundPixels) as 0 | 1;

        context.save();
        // CanvasContextSystem.setContextTransform already prepends the active render group's
        // worldTransformMatrix, so pass container.groupTransform rather than worldTransform.
        contextSystem.setContextTransform(container.groupTransform, roundPixels === 1);
        contextSystem.setBlendMode(container.groupBlendMode);

        for (let i = 0; i < children.length; i++)
        {
            const particle = children[i];
            const pTexture = particle.texture || texture;

            if (!pTexture?.source?.resource) continue;

            const color = particle.color;
            const alpha = (((color >>> 24) & 0xFF) / 255) * groupAlpha;

            if (alpha <= 0) continue;

            const bgr = multiplyHexColors(color & 0xFFFFFF, containerTintBGR);
            const tint = bgr2rgb(bgr);

            const isTinted = tint !== 0xFFFFFF;
            const drawSource = isTinted
                ? canvasUtils.getTintedCanvas({ texture: pTexture }, tint) as CanvasImageSource
                : pTexture.source.resource as CanvasImageSource;

            const frame = pTexture.frame;
            const resolution = pTexture.source.resolution;

            const sx = isTinted ? 0 : frame.x * resolution;
            const sy = isTinted ? 0 : frame.y * resolution;
            const sw = frame.width * resolution;
            const sh = frame.height * resolution;

            context.globalAlpha = alpha;

            const dx = -particle.anchorX * frame.width;
            const dy = -particle.anchorY * frame.height;

            if (particle.rotation !== 0 || particle.scaleX !== 1 || particle.scaleY !== 1)
            {
                context.save();
                context.translate(particle.x, particle.y);
                context.rotate(particle.rotation);
                context.scale(particle.scaleX, particle.scaleY);
                context.drawImage(drawSource, sx, sy, sw, sh, dx, dy, frame.width, frame.height);
                context.restore();
            }
            else
            {
                context.drawImage(drawSource, sx, sy, sw, sh, particle.x + dx, particle.y + dy, frame.width, frame.height);
            }
        }

        context.restore();
    }
}
