import { Triangle } from '../shapes/Triangle';

describe('Triangle', () =>
{
    it('should stroke-contain a point on the first edge', () =>
    {
        // vertices (0,0), (100,20), (50,100); first edge is (0,0)->(100,20)
        const triangle = new Triangle(0, 0, 100, 20, 50, 100);

        // (50,10) is the midpoint of the first edge, so it lies on the stroke
        expect(triangle.strokeContains(50, 10, 4)).toBe(true);
    });

    it('should not stroke-contain an interior point far from every edge', () =>
    {
        const triangle = new Triangle(0, 0, 100, 20, 50, 100);

        // (50,50) is well inside the triangle, far from all three edges
        expect(triangle.strokeContains(50, 50, 4)).toBe(false);
    });

    it('should place the stroke by its alignment for either winding', () =>
    {
        // the same triangle wound both ways; its left edge is x = 0, from y = 0 to y = 100
        const triangles = [new Triangle(0, 0, 100, 50, 0, 100), new Triangle(0, 0, 0, 100, 100, 50)];

        for (const triangle of triangles)
        {
            // 4px outside and 4px inside the left edge, with a 10px stroke
            expect(triangle.strokeContains(-4, 50, 10, 0)).toBe(true);
            expect(triangle.strokeContains(4, 50, 10, 0)).toBe(false);

            expect(triangle.strokeContains(-4, 50, 10, 0.5)).toBe(true);
            expect(triangle.strokeContains(4, 50, 10, 0.5)).toBe(true);

            expect(triangle.strokeContains(-4, 50, 10, 1)).toBe(false);
            expect(triangle.strokeContains(4, 50, 10, 1)).toBe(true);
        }
    });
});
