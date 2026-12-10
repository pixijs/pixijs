import { CanvasRenderer, ImageSource, Texture } from '~/rendering';
import { Container, Particle, ParticleContainer, Sprite } from '~/scene';

describe('Canvas particle blending', () =>
{
    it.each([
        { before: 'multiply', particles: 'normal', expected: [255, 0, 0, 255] },
        { before: 'normal', particles: 'multiply', expected: [0, 0, 0, 255] },
    ] as const)('should keep $particles active after particles drawn after $before', async (test) =>
    {
        const source = document.createElement('canvas');

        source.width = 2;
        source.height = 2;

        const sourceContext = source.getContext('2d');

        sourceContext.fillStyle = '#ff0000';
        sourceContext.fillRect(0, 0, 2, 2);

        const texture = new Texture({ source: new ImageSource({ resource: source }) });
        const renderer = new CanvasRenderer();
        const root = new Container();
        const particles = new ParticleContainer({ texture, blendMode: test.particles });

        particles.addParticle(new Particle({ texture, x: 2 }));

        root.addChild(
            new Sprite({ texture, blendMode: test.before }),
            particles,
            new Sprite({ texture, x: 4, blendMode: test.particles }),
        );

        await renderer.init({ width: 6, height: 2, backgroundColor: 0x0000ff });

        try
        {
            renderer.render({ container: root });

            const context = renderer.canvas.getContext('2d') as CanvasRenderingContext2D;

            expect(Array.from(context.getImageData(3, 1, 1, 1).data)).toEqual(test.expected);
            expect(Array.from(context.getImageData(5, 1, 1, 1).data)).toEqual(test.expected);
        }
        finally
        {
            renderer.destroy();
            root.destroy({ children: true });
            texture.destroy(true);
        }
    });
});
