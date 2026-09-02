import { useEffect, useState } from 'react';
import axios from 'axios';
import { SdkConfig, Vendor } from '../types';
import { consoleLog, isBrowser } from '../../utils/f';
import { Config } from '../../theme.type';

declare global {
    interface Window {
        fetchPromise: Promise<SdkConfig | null> | null;
        sdkConfigCache: SdkConfig | null;
    }
}

const MAX_RETRIES = 5;
const CACHE_KEY = "sdk_config-metadata";
const CACHE_BUST_KEY = "_fb_cache_bust";

// let sdkConfigCache: SdkConfig | null = null;
// let fetchPromise: Promise<SdkConfig | null> | null = null;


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

const useSdkConfig = (appConfig: Config): SdkConfig | null | undefined => {
    const [sdkConfig, setSdkConfig] = useState<SdkConfig | null | undefined>(isBrowser()? window.sdkConfigCache : null);

    function parseVendors(vendorsAsTexts: Array<string | Vendor> = []): Vendor[] {
        if (!Array.isArray(vendorsAsTexts)) return [];

        return vendorsAsTexts.map((vendor) => {
            if (typeof vendor !== "string") return vendor as Vendor;

            const text = vendor;
            const [name, number, freq] = text.split(',');
            return {
                name,
                number,
                freq: parseInt(freq),
            } as Vendor;
        });
    }

    useEffect(() => {
        if(!appConfig?.r2Domain) return
        if (window.sdkConfigCache) {
            setSdkConfig(window.sdkConfigCache);
        }

        if (!window.fetchPromise) {
            window.fetchPromise = (async () => {
                let attempts = 0;

                // Retrieve cached metadata
                const cachedMetadata = readCachedMetadata();
                if (cachedMetadata) {
                    const { cachedData } = cachedMetadata;
                    if (cachedData) {
                        window.sdkConfigCache = cachedData;
                        setSdkConfig(cachedData);
                        //return cachedData;
                    }
                }

                consoleLog("useSdkConfig.refreshing")

                while (attempts < MAX_RETRIES) {
                    try {
                        const response = await axios.get(addCacheBust(`https://${appConfig.r2Domain}/sdk_config.json`));
                        if (typeof response.data !== "object") {
                            throw new Error("Invalid SDK config response")
                        }

                        const config: SdkConfig = response.data as SdkConfig;
                        config.vendors = parseVendors(response.data.vendors);
                        window.sdkConfigCache = config;
                        setSdkConfig(config);

                        // Save cache metadata
                        localStorage.setItem(CACHE_KEY, JSON.stringify({
                            etag: response.headers["etag"],
                            lastModified: response.headers["last-modified"],
                            cachedAt: Date.now(),
                            cachedData: config
                        }));

                        consoleLog("useSdkConfig.refreshed: ", response.data, ` at ${response.headers["last-modified"]}, with etag, ${response.headers["etag"]}`)

                        return config;
                    } catch (err: any) {
                        if (err.response?.status === 404) {
                            consoleLog("Error fetching SDK config: Resource not found (404): ", err);
                            break;
                        }
                        attempts++;
                        if (attempts === MAX_RETRIES) {
                            consoleLog("Error fetching SDK config: ", err);
                        }
                    }
                }
                if (window.sdkConfigCache) return window.sdkConfigCache;
                return null;
            })().finally(() => {
                window.fetchPromise = null;
            });
        }

        window.fetchPromise.then((config) => {
            if (config) setSdkConfig(config);
        });
    }, [appConfig?.r2Domain]);

    return sdkConfig;
};

export default useSdkConfig;
