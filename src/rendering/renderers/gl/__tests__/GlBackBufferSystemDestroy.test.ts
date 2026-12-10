import { GlBackBufferSystem } from '../GlBackBufferSystem';

describe('GlBackBufferSystem.destroy', () =>
{
    it('destroys the big triangle shader', () =>
    {
        const system = new GlBackBufferSystem({} as never);
        const shader = { destroy: jest.fn() };

        (system as unknown as { _bigTriangleShader: typeof shader })._bigTriangleShader = shader;

        system.destroy();

        expect(shader.destroy).toHaveBeenCalledWith(true);
    });
});
