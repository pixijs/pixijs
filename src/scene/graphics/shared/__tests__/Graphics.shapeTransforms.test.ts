import { Graphics } from '../Graphics';
import { GraphicsPath } from '../path/GraphicsPath';
import { Matrix } from '~/maths';

describe('Graphics shape transforms', () =>
{
    const square = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 0, y: 20 }];
    const shapes: [string, (target: Graphics | GraphicsPath) => void][] = [
        ['regularPoly', (target) => target.regularPoly(10, 10, 10 * Math.SQRT2, 4, Math.PI / 4)],
        ['roundPoly', (target) => target.roundPoly(10, 10, 10 * Math.SQRT2, 4, 4, Math.PI / 4)],
        ['roundPoly without corner', (target) => target.roundPoly(10, 10, 10 * Math.SQRT2, 4, 0, Math.PI / 4)],
        ['roundShape', (target) => target.roundShape(square, 4)],
        ['roundShape with quadratic curves', (target) => target.roundShape(square, 4, true)],
        ['filletRect', (target) => target.filletRect(0, 0, 20, 20, 4)],
        ['filletRect without fillet', (target) => target.filletRect(0, 0, 20, 20, 0)],
        ['chamferRect', (target) => target.chamferRect(0, 0, 20, 20, 4)],
        ['chamferRect without chamfer', (target) => target.chamferRect(0, 0, 20, 20, 0)],
    ];

    const getBounds = (graphics: Graphics) =>
    {
        const { minX, minY, maxX, maxY } = graphics.context.bounds;

        return [Math.round(minX), Math.round(minY), Math.round(maxX), Math.round(maxY)];
    };

    it.each(shapes)('should apply the current transform to %s', (_name, draw) =>
    {
        const graphics = new Graphics().scaleTransform(2, 3).translateTransform(100, 50);

        draw(graphics);
        graphics.fill();

        expect(getBounds(graphics)).toEqual([100, 50, 140, 110]);
        expect(graphics.containsPoint({ x: 130, y: 100 })).toBe(true);
        expect(graphics.containsPoint({ x: 10, y: 10 })).toBe(false);
    });

    it.each(shapes)('should apply the current transform to a path with %s', (_name, draw) =>
    {
        const path = new GraphicsPath();

        draw(path);

        const graphics = new Graphics()
            .scaleTransform(2, 3)
            .translateTransform(100, 50)
            .path(path)
            .fill();

        expect(getBounds(graphics)).toEqual([100, 50, 140, 110]);
    });

    it.each([
        ['regularPoly', (g: Graphics, m: Matrix) => g.regularPoly(10, 10, 10 * Math.SQRT2, 4, Math.PI / 4, m)],
        ['chamferRect', (g: Graphics, m: Matrix) => g.chamferRect(0, 0, 20, 20, 4, m)],
    ])('should apply the own transform of %s before the current transform', (_name, draw) =>
    {
        const own = new Matrix().translate(5, 5);
        const graphics = new Graphics().scaleTransform(2);

        draw(graphics, own).fill();

        expect(getBounds(graphics)).toEqual([10, 10, 50, 50]);
        expect(own.tx).toBe(5);
    });

    it('should continue a path from the transformed shape', () =>
    {
        const graphics = new Graphics()
            .moveTo(-50, -50).lineTo(-40, -50).lineTo(-40, -40)
            .translateTransform(100, 0)
            .filletRect(0, 0, 20, 20, 4)
            .fill();

        expect(getBounds(graphics)).toEqual([-50, -50, 120, 20]);
        expect(graphics.context.instructions).toHaveLength(1);
    });
});
