/**
 * Copies the search params from one url to another
 * @param targetUrl - the url to copy the search params to
 * @param sourceUrl - the url container the search params we want to copy
 * @returns the url with the search params copied
 * @internal
 */
export const copySearchParams = (targetUrl: string, sourceUrl: string) =>
{
    const searchIndex = sourceUrl.indexOf('?');

    if (searchIndex === -1)
    {
        return targetUrl;
    }

    let searchParams = sourceUrl.slice(searchIndex + 1);
    const sourceFragmentIndex = searchParams.indexOf('#');

    if (sourceFragmentIndex !== -1)
    {
        searchParams = searchParams.slice(0, sourceFragmentIndex);
    }

    if (!searchParams)
    {
        return targetUrl;
    }

    const targetFragmentIndex = targetUrl.indexOf('#');
    let baseUrl = targetFragmentIndex === -1 ? targetUrl : targetUrl.slice(0, targetFragmentIndex);
    const fragment = targetFragmentIndex === -1 ? '' : targetUrl.slice(targetFragmentIndex);

    if (baseUrl.endsWith('?') || baseUrl.endsWith('&'))
    {
        baseUrl += searchParams;
    }
    else
    {
        baseUrl += `${baseUrl.includes('?') ? '&' : '?'}${searchParams}`;
    }

    return `${baseUrl}${fragment}`;
};
