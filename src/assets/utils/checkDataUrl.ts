/**
 * @param url
 * @param mimes
 * @internal
 */
export function checkDataUrl(url: string, mimes: string | string[]): boolean
{
    const lowerUrl = url.toLowerCase();

    const test = (mime: string): boolean =>
    {
        const prefix = `data:${mime.toLowerCase()}`;

        if (!lowerUrl.startsWith(prefix))
        {
            return false;
        }

        const next = lowerUrl[prefix.length];

        return next === undefined || next === ';' || next === ',';
    };

    if (Array.isArray(mimes))
    {
        return mimes.some(test);
    }

    return test(mimes);
}
