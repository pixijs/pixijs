import { Color } from '../../../../color/Color';
import { Matrix } from '../../../../maths/matrix/Matrix';
import { canvasUtils } from '../../../../rendering/renderers/canvas/utils/canvasUtils';
import { Texture } from '../../../../rendering/renderers/shared/texture/Texture';
import { warn } from '../../../../utils/logging/warn';
import { FillGradient } from '../../../graphics/shared/fill/FillGradient';
import { FillPattern } from '../../../graphics/shared/fill/FillPattern';

import type { ICanvasRenderingContext2D } from '../../../../environment/canvas/ICanvasRenderingContext2D';
import type { ConvertedFillStyle } from '../../../graphics/shared/FillTypes';
import type { CanvasTextMetrics } from '../CanvasTextMetrics';

// 5 decimal places
const PRECISION = 100000;

/**
 * The contexts that were given an image. An image from another site taints the canvas, and then its upload throws.
 * @internal
 */
export const imageContexts = new WeakSet<ICanvasRenderingContext2D>();

function createImagePattern(context: ICanvasRenderingContext2D, { source }: Texture): CanvasPattern
{
    imageContexts.add(context);

    return context.createPattern(source.resource, 'repeat');
}

/**
 * Converts a PixiJS fill style into a Canvas-compatible fill style.
 * Handles solid colors, textures, patterns, and gradients.
 * @param fillStyle - The PixiJS fill style to convert
 * @param context - The canvas rendering context
 * @param textMetrics - Metrics about the text being rendered
 * @param padding - Padding to add to the text metrics (used to ensure that the gradient accommodates the stroke width)
 * @param offsetX - X offset for gradient positioning (used for tagged text runs)
 * @param offsetY - Y offset for gradient positioning (used for tagged text runs)
 * @returns Canvas-compatible fill style (string, CanvasGradient, or CanvasPattern)
 * @internal
 */
export function getCanvasFillStyle(
    fillStyle: ConvertedFillStyle,
    context: ICanvasRenderingContext2D,
    textMetrics?: CanvasTextMetrics,
    padding = 0,
    offsetX = 0,
    offsetY = 0
): string | CanvasGradient | CanvasPattern
{
    // Solid color fill
    if (fillStyle.texture === Texture.WHITE && !fillStyle.fill)
    {
        return Color.shared.setValue(fillStyle.color).setAlpha(fillStyle.alpha ?? 1).toHexa();
    }
    // Basic texture fill
    else if (!fillStyle.fill)
    {
        const pattern = createImagePattern(context, fillStyle.texture);
        const tempMatrix = fillStyle.matrix.copyTo(Matrix.shared);

        tempMatrix.scale(fillStyle.texture.source.pixelWidth, fillStyle.texture.source.pixelHeight);
        pattern.setTransform(tempMatrix);

        return pattern;
    }
    // Pattern fill
    else if (fillStyle.fill instanceof FillPattern)
    {
        const fillPattern = fillStyle.fill;
        const pattern = createImagePattern(context, fillPattern.texture);

        canvasUtils.applyPatternTransform(pattern, fillPattern.transform, false);

        return pattern;
    }
    // Gradient fill
    else if (fillStyle.fill instanceof FillGradient)
    {
        const fillGradient = fillStyle.fill;

        const isLinear = fillGradient.type === 'linear';
        const isLocal = fillGradient.textureSpace === 'local';

        let width = 1;
        let height = 1;

        // Use text dimensions if in local space
        if (isLocal && textMetrics)
        {
            width = textMetrics.width + padding;
            height = textMetrics.height + padding;
        }

        let gradient: CanvasGradient;
        let isNearlyVertical = false;

        if (isLinear)
        {
            const { start, end } = fillGradient;

            gradient = context.createLinearGradient(
                (start.x * width) + offsetX,
                (start.y * height) + offsetY,
                (end.x * width) + offsetX,
                (end.y * height) + offsetY
            );

            // Check if gradient is nearly vertical (10% threshold)
            isNearlyVertical = Math.abs(end.x - start.x) < Math.abs((end.y - start.y) * 0.1);
        }
        else
        {
            const { center, innerRadius, outerCenter, outerRadius } = fillGradient;

            gradient = context.createRadialGradient(
                (center.x * width) + offsetX,
                (center.y * height) + offsetY,
                innerRadius * width,
                (outerCenter.x * width) + offsetX,
                (outerCenter.y * height) + offsetY,
                outerRadius * width
            );
        }

        // For vertical gradients in local space, repeat gradient per text line
        if (isNearlyVertical && isLocal && textMetrics)
        {
            const ratio = (textMetrics.lineHeight) / height;

            for (let i = 0; i < textMetrics.lines.length; i++)
            {
                const start = ((i * textMetrics.lineHeight) + (padding / 2)) / height;

                fillGradient.colorStops.forEach((stop) =>
                {
                    // Convert to global space
                    let globalStop = start + (stop.offset * ratio);

                    globalStop = Math.max(0, Math.min(1, globalStop));

                    gradient.addColorStop(
                        // fix to 5 decimal places to avoid floating point precision issues
                        Math.floor(globalStop * PRECISION) / PRECISION,
                        Color.shared.setValue(stop.color).toHex()
                    );
                });
            }
        }
        else
        {
            // Standard global space gradient handling
            fillGradient.colorStops.forEach((stop) =>
            {
                gradient.addColorStop(stop.offset, Color.shared.setValue(stop.color).toHex());
            });
        }

        return gradient;
    }

    // #if _DEBUG
    warn('FillStyle not recognised', fillStyle);
    // #endif

    return 'red';
}
