import { Particle } from '../Particle';
import { Texture } from '~/rendering';

describe('Particle', () =>
{
    describe('constructor', () =>
    {
        it('should initialize default properties from a Texture', () =>
        {
            const particle = new Particle(Texture.WHITE);

            expect(particle.texture).toBe(Texture.WHITE);
            expect(particle.anchorX).toBe(0);
            expect(particle.anchorY).toBe(0);
            expect(particle.x).toBe(0);
            expect(particle.y).toBe(0);
            expect(particle.scaleX).toBe(1);
            expect(particle.scaleY).toBe(1);
            expect(particle.rotation).toBe(0);
            expect(particle.tint).toBe(0xffffff);
            expect(particle.alpha).toBe(1);
            expect(particle.color).toBe(-1);
        });

        it('should initialize properties from options and preserve zero values', () =>
        {
            const particle = new Particle({
                texture: Texture.WHITE,
                anchorX: 0.5,
                anchorY: 0.25,
                x: 0,
                y: -15,
                scaleX: 0,
                scaleY: 2.5,
                rotation: Math.PI / 4,
                tint: 0x000000,
                alpha: 0,
            });

            expect(particle.texture).toBe(Texture.WHITE);
            expect(particle.anchorX).toBe(0.5);
            expect(particle.anchorY).toBe(0.25);
            expect(particle.x).toBe(0);
            expect(particle.y).toBe(-15);
            expect(particle.scaleX).toBe(0);
            expect(particle.scaleY).toBe(2.5);
            expect(particle.rotation).toBe(Math.PI / 4);
            expect(particle.tint).toBe(0x000000);
            expect(particle.alpha).toBe(0);
            expect(particle.color).toBe(0);
        });

        it('should fall back to defaults for options passed as undefined', () =>
        {
            const particle = new Particle({
                texture: Texture.WHITE,
                x: undefined,
                rotation: undefined,
                tint: undefined,
                alpha: undefined,
            });

            expect(particle.x).toBe(0);
            expect(particle.rotation).toBe(0);
            expect(particle.tint).toBe(0xffffff);
            expect(particle.alpha).toBe(1);
            expect(particle.color).toBe(-1);
        });

        it('should clamp alpha in constructor options', () =>
        {
            const high = new Particle({ texture: Texture.WHITE, alpha: 2 });
            const low = new Particle({ texture: Texture.WHITE, alpha: -1 });

            expect(high.alpha).toBe(1);
            expect(high.color).toBe(-1);
            expect(low.alpha).toBe(0);
            expect(low.color).toBe(0xffffff);
        });

        it('should respect Particle.defaultOptions overrides', () =>
        {
            const saved = Particle.defaultOptions;

            try
            {
                Particle.defaultOptions = {
                    ...saved,
                    anchorX: 0.5,
                    anchorY: 0.5,
                    scaleX: 2,
                    tint: '#ff0000',
                    alpha: 0.5,
                };

                const fromTexture = new Particle(Texture.WHITE);
                const fromOptions = new Particle({ texture: Texture.WHITE, x: 10, scaleX: 3 });

                expect(fromTexture.anchorX).toBe(0.5);
                expect(fromTexture.anchorY).toBe(0.5);
                expect(fromTexture.scaleX).toBe(2);
                expect(fromTexture.tint).toBe(0xff0000);
                expect(fromTexture.alpha).toBe(0.5);

                expect(fromOptions.anchorX).toBe(0.5);
                expect(fromOptions.x).toBe(10);
                expect(fromOptions.scaleX).toBe(3);
                expect(fromOptions.tint).toBe(0xff0000);
                expect(fromOptions.alpha).toBe(0.5);
                expect(fromOptions.color).toBe(fromTexture.color);
            }
            finally
            {
                Particle.defaultOptions = saved;
            }
        });
    });

    describe('tint', () =>
    {
        it('should apply number tint correctly', () =>
        {
            const particle = new Particle({
                texture: Texture.WHITE,
                tint: 0xffcc99,
            });

            expect(particle.tint).toBe(0xffcc99);
        });

        it('should apply string tint correctly', () =>
        {
            const particle = new Particle({
                texture: Texture.WHITE,
                tint: '#ffcc99',
            });

            expect(particle.tint).toBe(0xffcc99);
        });
    });
});
