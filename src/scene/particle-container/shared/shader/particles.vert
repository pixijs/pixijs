attribute vec2 aVertex;
attribute vec2 aUV;
attribute vec4 aColor;

attribute vec2 aPosition;
attribute float aRotation;

uniform mat3 uTranslationMatrix;
uniform float uRound;
uniform vec2 uResolution;
uniform vec4 uColor;
uniform mat3 uProjectionMatrix;

varying vec2 vUV;
varying vec4 vColor;

vec2 roundPixels(vec2 position, mat3 projection, vec2 targetSize)
{
    // Leave room for float error at half a device pixel with fractional resolution.
    vec2 resolution = abs(vec2(projection[0][0], projection[1][1])) * targetSize * 0.5;
    vec2 snapped = floor(position * resolution + 0.502) / resolution;

    return (projection * vec3(snapped, 1.0)).xy;
}

void main(void){
    float cosRotation = cos(aRotation);
    float sinRotation = sin(aRotation);
    float x = aVertex.x * cosRotation - aVertex.y * sinRotation;
    float y = aVertex.x * sinRotation + aVertex.y * cosRotation;

    vec2 v = vec2(x, y);
    v = v + aPosition;

    gl_Position = vec4((uTranslationMatrix * vec3(v, 1.0)).xy, 0.0, 1.0);

    if(uRound == 1.0)
    {
        vec2 worldPosition = vec2(
            (gl_Position.x - uProjectionMatrix[2][0]) / uProjectionMatrix[0][0],
            (gl_Position.y - uProjectionMatrix[2][1]) / uProjectionMatrix[1][1]
        );

        gl_Position.xy = roundPixels(worldPosition, uProjectionMatrix, uResolution);
    }

    vUV = aUV;
    vColor = vec4(aColor.rgb * aColor.a, aColor.a) * uColor;
}
