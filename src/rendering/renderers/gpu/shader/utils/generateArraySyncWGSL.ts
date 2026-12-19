import { WGSL_ALIGN_SIZE_DATA } from './createUboElementsWGSL';

import type { UboElement } from '../../../shared/shader/types';

/**
 * This generates a function that will sync an array to the uniform buffer
 * following the wgsl layout
 * @param uboElement - the element to generate the array sync for
 * @param offsetToAdd - the offset to append at the start of the code
 * @returns - the generated code
 * @internal
 */
export function generateArraySyncWGSL(uboElement: UboElement, offsetToAdd: number): string
{
    // this is in byte..
    const { size, align } = WGSL_ALIGN_SIZE_DATA[uboElement.data.type];

    const remainder = (Math.max(size, align) - size) / 4;
    const data = uboElement.data.type.indexOf('i32') >= 0 || uboElement.data.type.indexOf('u32') >= 0
        ? 'dataInt32'
        : 'data';

    if (remainder === 0)
    {
        const total = uboElement.data.size * (size / 4);

        return `
         v = uv.${uboElement.data.name};
         ${offsetToAdd !== 0 ? `offset += ${offsetToAdd};` : ''}

         if (ArrayBuffer.isView(v) && v.length === ${total})
         {
             ${data}.set(v, offset);
         }
         else
         {
             arrayOffset = offset;

             for(var i = 0; i < ${total}; i++)
             {
                 ${data}[arrayOffset++] = v[i];
             }
         }
     `;
    }

    return `
         v = uv.${uboElement.data.name};
         ${offsetToAdd !== 0 ? `offset += ${offsetToAdd};` : ''}

         arrayOffset = offset;

         t = 0;

         for(var i=0; i < ${uboElement.data.size}; i++)
         {
             for(var j = 0; j < ${size / 4}; j++)
             {
                 ${data}[arrayOffset++] = v[t++];
             }
             arrayOffset += ${remainder};
         }
     `;
}
