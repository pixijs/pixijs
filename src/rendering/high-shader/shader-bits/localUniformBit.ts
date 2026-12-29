/** @internal */
export const localUniformBit = {
    name: 'local-uniform-bit',
    vertex: {
        header: /* wgsl */`

            struct LocalUniforms {
                uTransformMatrix:mat3x3<f32>,
                uColor:vec4<f32>,
                uRound:f32,
            }

            @group(1) @binding(0) var<uniform> localUniforms : LocalUniforms;
        `,
        main: /* wgsl */`
            vColor *= localUniforms.uColor;
            modelMatrix *= localUniforms.uTransformMatrix;
        `,
        end: /* wgsl */`
            if(localUniforms.uRound == 1)
            {
                var worldPosition = worldTransformMatrix * (modelMatrix * vec3<f32>(position, 1.0));

                vPosition = vec4(
                    projectRoundedPixels(worldPosition.xy, globalUniforms.uProjectionMatrix, globalUniforms.uResolution),
                    vPosition.zw
                );
            }
        `
    },
};

// TODO this works, but i think down the road it will be better to manage groups automatically if there are clashes
/** @internal */
export const localUniformBitGroup2 = {
    ...localUniformBit,
    vertex: {
        ...localUniformBit.vertex,
        // replace the group!
        header: localUniformBit.vertex.header.replace('group(1)', 'group(2)'),
    }
};

/** @internal */
export const localUniformBitGl = {
    name: 'local-uniform-bit',
    vertex: {
        header: /* glsl */`

            uniform mat3 uTransformMatrix;
            uniform vec4 uColor;
            uniform float uRound;
        `,
        main: /* glsl */`
            vColor *= uColor;
            modelMatrix = uTransformMatrix;
        `,
        end: /* glsl */`
            if(uRound == 1.)
            {
                vec3 worldPosition = worldTransformMatrix * (modelMatrix * vec3(position, 1.0));

                gl_Position.xy = projectRoundedPixels(worldPosition.xy, uProjectionMatrix, uResolution);
            }
        `
    },
};
