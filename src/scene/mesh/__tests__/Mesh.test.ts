import { Container } from '../../container/Container';
import { Mesh } from '../shared/Mesh';
import { MeshGeometry } from '../shared/MeshGeometry';
import '../init';
import { getTexture, getWebGLRenderer, getWebGPURenderer, itLocalOnly } from '@test-utils';
import { Geometry } from '~/rendering';

import type { Topology } from '~/rendering';

function getMesh(batched = true)
{
    const size = 10;

    const quadGeometry = new MeshGeometry({
        positions: new Float32Array([-size, -size, size, -size, size, size, -size, size]),
        uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
        indices: new Uint32Array([0, 1, 2, 0, 2, 3]), // triangle 1);
    });

    quadGeometry.batchMode = batched ? 'batch' : 'no-batch';

    const mesh = new Mesh({
        texture: getTexture(),
        geometry: quadGeometry
    });

    return mesh;
}

describe('Mesh', () =>
{
    it('should not throw when destroyed', () =>
    {
        const mesh = getMesh();

        expect(() => mesh.destroy()).not.toThrow();
    });

    it('should clean up correctly on the pipe when destroyed', async () =>
    {
        const renderer = await getWebGLRenderer();

        const container = new Container();

        const mesh = getMesh();

        container.addChild(mesh);

        renderer.render({ container });

        mesh.destroy();

        expect(mesh.geometry).toBeNull();
        expect(mesh.texture).toBeNull();

        expect(mesh._gpuData).toBeEmptyObject();
    });

    it('should clean up correctly when not batching', async () =>
    {
        const renderer = await getWebGLRenderer();

        const container = new Container();

        const mesh = getMesh(false);

        container.addChild(mesh);

        renderer.render({ container });

        const gpuMesh = mesh._gpuData[renderer.uid].batchableMesh;

        expect(gpuMesh).toBeUndefined();

        mesh.destroy();

        expect(mesh.geometry).toBeNull();
        expect(mesh.texture).toBeNull();

        expect(mesh._gpuData).toBeEmptyObject();
    });

    itLocalOnly('should render a non-batched mesh with a WebGPU renderer after another one was destroyed', async () =>
    {
        const rendererA = await getWebGPURenderer();
        const rendererB = await getWebGPURenderer();

        rendererA.destroy();

        const mesh = getMesh(false);

        expect(() => rendererB.render(mesh)).not.toThrow();

        rendererB.destroy();
    });

    it('should support color tinting', () =>
    {
        const mesh = getMesh();

        mesh.tint = 'red';

        expect(mesh.tint).toBe(0xff0000);

        mesh.destroy();
    });

    it('should have correct blendMode based on textures alpha status when not batching', async () =>
    {
        const renderer = await getWebGLRenderer();

        const container = new Container();

        const mesh = getMesh();

        mesh.geometry.batchMode = 'no-batch';
        mesh.texture.source.alphaMode = 'no-premultiply-alpha';

        container.addChild(mesh);

        // will assign the state...
        renderer.render({ container });

        expect(mesh.state.blendMode).toBe('normal-npm');

        mesh.destroy();
    });

    describe('containsPoint', () =>
    {
        // two triangles with an empty gap between them
        const listPositions = [0, 0, 10, 0, 0, 10, 90, 90, 100, 90, 100, 100];
        // a 20x10 rectangle made of four triangles
        const stripPositions = [0, 0, 0, 10, 10, 0, 10, 10, 20, 0, 20, 10];

        function getTopologyMesh(positions: number[], topology: Topology, indexed: boolean)
        {
            return new Mesh({
                geometry: new Geometry({
                    attributes: { aPosition: positions },
                    indexBuffer: indexed ? [0, 1, 2, 3, 4, 5] : undefined,
                    topology,
                }),
            });
        }

        it.each([true, false])('should not hit the gap between the triangles of a list (indexed: %s)', (indexed) =>
        {
            const mesh = getTopologyMesh(listPositions, 'triangle-list', indexed);

            expect(mesh.containsPoint({ x: 2, y: 2 })).toBe(true);
            expect(mesh.containsPoint({ x: 97, y: 93 })).toBe(true);
            expect(mesh.containsPoint({ x: 40, y: 40 })).toBe(false);

            mesh.destroy();
        });

        it.each([true, false])('should hit every triangle of a strip (indexed: %s)', (indexed) =>
        {
            const mesh = getTopologyMesh(stripPositions, 'triangle-strip', indexed);

            expect(mesh.containsPoint({ x: 2, y: 2 })).toBe(true);
            expect(mesh.containsPoint({ x: 8, y: 8 })).toBe(true);
            expect(mesh.containsPoint({ x: 12, y: 3 })).toBe(true);
            expect(mesh.containsPoint({ x: 18, y: 8 })).toBe(true);
            expect(mesh.containsPoint({ x: 21, y: 5 })).toBe(false);

            mesh.destroy();
        });
    });
});
