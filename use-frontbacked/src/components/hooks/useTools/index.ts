import { useEffect, useState } from "react";
import axios from "axios";
import { DynamicTool, ToolsData } from "./types";
import { arrayToMap, rmUpdates } from "./utils";
import { Config } from "../../../theme.type";
import { consoleLog, isBrowser } from "../../../utils/f";

declare global {
    interface Window {
        toolsFetchPromise: Promise<ToolsData | null> | null;
        toolsCache: ToolsData | null;
    }
}

export interface UseToolsResult extends ToolsData {
    loading: boolean;
    error: string | null;
}

const MAX_RETRIES = 5;
const CACHE_KEY = "tools-cache-metadata";
const CACHE_BUST_KEY = "_fb_cache_bust";

// let toolsCache: ToolsData | null = null;
// let toolsFetchPromise: Promise<ToolsData | null> | null = null;


const setR2Host = (url: string, r2Domain: string) => {
    if(!url) return url
    if (url.startsWith('/')) {
      return `https://${r2Domain}${url}`;
    }
  
    try {
      const parsedUrl = new URL(url);
      parsedUrl.host = r2Domain;
      parsedUrl.protocol = 'https:'; // force https
      return parsedUrl.toString();
    } catch (err) {
      console.error('Invalid URL:', url);
      return url; // fallback
    }
};

const addCacheBust = (url: string): string => {
    try {
        const parsedUrl = new URL(url);
        parsedUrl.searchParams.set(CACHE_BUST_KEY, Date.now().toString());
        return parsedUrl.toString();
    } catch (err) {
        return url;
    }
};

const readCachedMetadata = () => {
    if (!isBrowser()) return null;

    try {
        const cachedMetadata = localStorage.getItem(CACHE_KEY);
        return cachedMetadata ? JSON.parse(cachedMetadata) : null;
    } catch (err) {
        localStorage.removeItem(CACHE_KEY);
        return null;
    }
};

const readCachedToolsData = (): ToolsData | null => {
    if (!isBrowser()) return null;
    if (window.toolsCache) return window.toolsCache;

    const cachedMetadata = readCachedMetadata();
    const cachedData = cachedMetadata?.cachedData;
    if (cachedData) {
        window.toolsCache = cachedData;
        return cachedData;
    }

    return null;
};

const useTools = (config: Config): UseToolsResult => {
    const cachedToolsData = readCachedToolsData();
    const [data, setData] = useState<ToolsData | null>(cachedToolsData);
    const [loading, setLoading] = useState<boolean>(!cachedToolsData);
    const [error, setError] = useState<string | null>(null);

    const [toolsById, setToolsById] = useState<{ [x: string]: DynamicTool } | null>(null);
    const [toolsByTemplatesUrl, setToolsByTemplatesUrl] = useState<{ [x: string]: DynamicTool } | null>(null);

    useEffect(() => {
        if(!config?.r2Domain) return
        const cachedToolsData = readCachedToolsData();
        if (cachedToolsData) {
            setData(cachedToolsData);
            setLoading(false);
            consoleLog("useTools.returns cached tools data: ", cachedToolsData)
        }

        if (!window.toolsFetchPromise) {
            window.toolsFetchPromise = (async () => {
                let attempts = 0;

                // Retrieve cached metadata
                const cachedData = readCachedToolsData();
                if (cachedData) {
                    setData(cachedData);
                    setLoading(false);
                }

                consoleLog("useTools.refreshing")
                

                while (attempts < MAX_RETRIES) {
                    try {
                        const response = await axios.get(addCacheBust(`https://${config.r2Domain}/templates/tools.json`));
                        if (typeof response.data !== "object" || !Array.isArray(response.data?.tools)) {
                            throw new Error("Invalid tools response")
                        }

                        window.toolsCache = response.data;
                        setData(response.data);
                        setError(null);
                        setLoading(false);

                        // Save cache metadata
                        localStorage.setItem(
                            CACHE_KEY,
                            JSON.stringify({
                                etag: response.headers["etag"],
                                lastModified: response.headers["last-modified"],
                                cachedAt: Date.now(),
                                cachedData: response.data,
                            })
                        );

                        consoleLog("useTools.refreshed: ", response.data, ` at ${response.headers["last-modified"]}, with etag, ${response.headers["etag"]}`)
                        return response.data;
                    } catch (err: any) {
                        if (err.response?.status === 404) {
                            if (!window.toolsCache) setError("Resource not found (404)");
                            break;
                        }
                        attempts++;
                        if (attempts === MAX_RETRIES) {
                            if (!window.toolsCache) setError("Failed to fetch data after multiple attempts");
                        }
                    }
                }
                if (window.toolsCache) {
                    setError(null);
                    setLoading(false);
                    return window.toolsCache;
                }
                setLoading(false);
                return null;
            })().finally(() => {
                window.toolsFetchPromise = null;
            });
        }

        window.toolsFetchPromise.then((result) => {
            if (result) setData(result);
        });
    }, [config?.r2Domain]);

    useEffect(() => {
        if (data?.tools && !loading && !error) {
            setToolsById(arrayToMap("id", data.tools || []) as any);
            setToolsByTemplatesUrl(arrayToMap("templates_url", data.tools || [], (url) => rmUpdates(setR2Host(url, config.r2Domain))) as any);
        }
    }, [data, loading, error]);

    const getTool = (toolId: string) => {
        if (!toolsById) return null;
        if (toolId === "other_tools") {
            return {
                id: toolId,
                name: "Tool Editor",
                description: "Create tools for other users",
                isActive: true,
                isHidden: true,
                siteLogoUrl: "",
                siteUrl: "/tool-editor",
                allow_freemium: true,
                create_price: 0,
                update_price: 0,
                desktopVideoUrl: "",
                mobileVideoUrl: "",
            } as any;
        }
        return toolsById[toolId];
    };

    return {
        loading,
        error,
        totalUpdates: data?.totalUpdates,
        lastUpdatedOn: data?.lastUpdatedOn,
        previouslyUpdatedOn: data?.previouslyUpdatedOn,
        tools: data?.tools,
        toolsById,
        toolsByTemplatesUrl,
        getTool,
    };
};

export default useTools;
