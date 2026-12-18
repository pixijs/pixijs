import { MeshRope } from '../MeshRope';
import { RopeGeometry } from '../RopeGeometry';
import { getTexture } from '@test-utils';

describe('MeshRope', () =>
{
    const points = [{ x: 0, y: 0 }, { x: 256, y: 0 }];

    it.each([
        [128, 32, 1, 2, 32],
        [32, 128, 1, 8, 128],
        [128, 32, 0.5, 4, 16],
        [64, 64, 1, 4, 64],
        [128, 32, 0, 1, 32],
    ])('maps a %d by %d texture at scale %d', (width, height, textureScale, repeats, thickness) =>
    {
        const rope = new MeshRope({ texture: getTexture({ width, height }), points, textureScale });
        const { uvs, positions } = rope.geometry;

        expect(uvs[4]).toBe(repeats);
        expect(positions[3] - positions[1]).toBe(thickness);
        rope.destroy(true);
    });

    it('updates UVs without applying pending point edits or changing the replacement sampler', () =>
    {
        const texture = getTexture({ width: 32, height: 32 });
        const path = [{ x: 0, y: 0 }, { x: 256, y: 0 }];
        const rope = new MeshRope({ texture, points: path, textureScale: 1 });
        const geometry = rope.geometry as RopeGeometry;
        const replacement = getTexture({ width: 128, height: 32 });
        const style = replacement.source.style;

        style.addressModeU = 'mirror-repeat';
        rope.autoUpdate = false;
        path[1].x = 512;
        rope.texture = replacement;
        rope.onRender(null);

        expect(geometry.positions[4]).toBe(256);
        expect(geometry.uvs[4]).toBe(2);
        expect(style.addressModeU).toBe('mirror-repeat');

        geometry.update();

        expect(geometry.positions[4]).toBe(512);
        expect(geometry.uvs[4]).toBe(4);
        rope.texture = texture;
        rope.onRender(null);

        expect(geometry.uvs[4]).toBe(16);
        replacement.destroy(true);
        rope.destroy(true);
    });

    it('keeps standalone tiling square', () =>
    {
        const geometry = new RopeGeometry({ width: 32, points, textureScale: 1 });

        expect(geometry.uvs[4]).toBe(8);
        geometry.destroy();
    });

    it('keeps UVs finite when the rope has zero width', () =>
    {
        const geometry = new RopeGeometry({ width: 0, points, textureScale: 1 });

        expect(geometry.uvs[4]).toBe(0);
        geometry.destroy();
    });
});
