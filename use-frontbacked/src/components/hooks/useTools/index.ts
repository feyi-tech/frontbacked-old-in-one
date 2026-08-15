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

// let toolsCache: ToolsData | null = null;
// let toolsFetchPromise: Promise<ToolsData | null> | null = null;

const defaultFactoryData = '{"etag":"W/\\"97cce03e8c6f6c8092dfac11069679e7\\"","lastModified":"Fri, 23 May 2025 17:24:27 GMT","cachedData":{"totalUpdates":1,"lastUpdatedOn":"Fri, 23 May 2025 17:24:18 GMT","tools":[{"id":"U8SL1BvlIb1nxj4JNCNX","siteUrl":"/bank","mobileVideoUrl":null,"is_static":true,"desktopVideoUrl":null,"isActive":true,"isHidden":false,"update_price":0.1,"allow_freemium":true,"create_price_is_monthly":true,"rank":1,"icon":"Building","siteLogoUrl":"/templates/tool-U8SL1BvlIb1nxj4JNCNX.jpg","authorId":"f6dcBr3nBJQNLeRwN1ZeHYTZqGC2","youtube":null,"name":"Online Banking Website","chat_supported":true,"create_price":20000,"quarterly_price":50000,"yearly_price":150000,"create_price_discount":0,"description":"Create an online banking website for your content. No more building a custom online banking website from scratch every time you need to film a banking scene.","x":["authorId,uid,0,0,false,true,false","createdAt,current_time,0,0,false,true,false","updatedAt,current_time,0,0,true,true,true","profilePhoto,string,0,300,true,true,false","email,string,0,64,true,true,false","phone,string,0,32,true,true,false","accountType,string,0,64,true,true,false","gender,string,0,64,true,true,false","maritalStatus,string,0,64,true,true,false","dob,string,0,16,true,true,false","password,string,6,16,true,true,false","pin,number,1000,9999,true,true,false","address,string,0,128,true,true,false","occupation,string,0,64,true,true,false","accountNumber_username,number,9000000000,9999999999,false,true,false","fullname,string,0,64,true,true,false","currencySymbol,string,0,64,true,true,false","disableAccount,boolean,0,8,true,true,false","accountBalance,number,0,999999999999999,true,false,false","autoRenewSubscription,boolean,0,8,true,true,false","credits,array:string:1:200,0,10,true,false,false","debits,array:string:1:200,0,10,true,false,false","totalCredits,number,0,999999999999999,true,false,false","totalDebits,number,0,999999999999999,true,false,false","disableAccountError,string,1,500,true,false,false","noTxGeneration,boolean,0,8,false,false,false","isHidden,boolean,1,8,true,false,false","isActive,boolean,1,8,true,false,false","txProcessingDuration,string,1,64,true,true,false","isInActive,boolean,0,8,true,false,false"],"tool_version_code":7},{"id":"0QZLQQKVTRV3Q6SFAIEA","authorId":"f6dcBr3nBJQNLeRwN1ZeHYTZqGC2","createdAt":{"_seconds":1733770038,"_nanoseconds":796000000},"is_static":false,"isActive":true,"is_freemium":true,"icon":"ShippingFast","isHidden":false,"editables":"Shipping_Status@small.select, error_message.textarea, expected_arrival_date.date","templates_url":"/templates/templates-awsuv5ba.json?updates=23","youtube":null,"mobileVideoUrl":null,"desktopVideoUrl":null,"allow_freemium":true,"chat_supported":true,"create_price":10000,"message":"ID_TITLE == Tracking ID\\nLINK == zendcargo.com\\nCONTENT == Track your shipment using the tracking ID above at the tracking website: {LINK}.","description":"Create a shipping invoice with a tracking website for your content. No more building a custom shipping site from scratch every time you need to film a shipping scene.","update_price":200,"updatedAt":{"_seconds":1746816982,"_nanoseconds":404000000},"rank":2,"name":"Shipping","parent":"","x":["authorId,uid,0,0,false,true,false","createdAt,current_time,0,0,false,true,false","expectedArrivalDate,time,0,0,true,true,false","invoiceNumber,string,1,16,false,true,false","packageContent,string,1,64,false,true,false","packageDestinationAddress,string,1,64,false,true,false","packageDestinationEmail,string,1,256,false,true,false","packageDestinationPhone,string,1,16,false,true,false","packageRecipientName,string,1,128,false,true,false","packageWeight,string,1,32,false,true,false","senderEmail,string,1,256,false,true,false","senderName,string,1,128,false,true,false","shipmentDate,time,0,0,false,true,false","shipmentFee,string,0,32,false,true,false","shippingStatus,string,1,32,true,true,false","updatedAt,current_time,0,0,true,true,true","costCurrency,string,0,64,false,false,false","errorMessage,string,1,500,true,false,false"],"tool_version_code":7,"freemiumDownloadMessage":"The shipping invoice will have watermark. The tracking website will also have a \\"fake tracking\\" message.","premiumDownloadMessage":"The shipping invoice will be clean with no watermark. The tracking website will also be clean with no \\"fake tracking\\" message.","templates":[{"id":"hwd7x6ou","name":"Shipping Invoice with Tracking Website","logo":"https://r2.softbaker.com/templates/templates-awsuv5ba-hwd7x6ou-logo.jpeg","data_url":"https://r2.frontbacked.com/templates/templates-awsuv5ba-hwd7x6ou-data.json?updates=1","is_default":true,"split_on_download":false,"thumbnail":"https://r2.frontbacked.com/templates/tools-awsuv5ba-hwd7x6ou-thumbnail.jpg?updates=1&tct=1748021058263"}]},{"id":"5vCsgJJVsFYhV4dZYQdI","mobileVideoUrl":null,"is_static":true,"desktopVideoUrl":null,"name":"Invoice","isActive":true,"isHidden":false,"allow_freemium":true,"siteUrl":"/invoice","siteLogoUrl":"/templates/tool-5vCsgJJVsFYhV4dZYQdI.jpg","authorId":"f6dcBr3nBJQNLeRwN1ZeHYTZqGC2","youtube":null,"description":"Create a payment invoice easily.","rank":3,"update_price":200,"create_price":5000,"x":["authorId,uid,0,0,false,true,false","createdAt,current_time,0,0,false,true,false","updatedAt,current_time,0,0,true,true,true","companyName,string,2,64,false,true,false","companyAddress,string,2,64,false,true,false","customerName,string,2,64,false,true,false","customerAddress,string,2,64,false,true,false","invoiceNumber,string,2,64,false,true,false","date,time,0,0,false,true,false","currency,string,2,64,false,true,false","items,object_array:{description@string_1_90|quantity@number_1_1000000000000000|price@number_1_1000000000000000},1,6,false,true,false","paymentDetails,string,2,256,false,false,false","vat,number,0,99,false,true,false","logo,string,0,64,false,false,false","waterMarkWithLogo,boolean,0,64,false,true,false","grayScaleWaterMark,boolean,0,64,false,true,false"],"tool_version_code":2},{"id":"tDYsSHDnF58hFCf3nUTk","mobileVideoUrl":null,"is_static":true,"desktopVideoUrl":null,"icon":"Coins","authorId":"f6dcBr3nBJQNLeRwN1ZeHYTZqGC2","youtube":null,"name":"Face Swap Video Call","siteUrl":"/face-swap-video-call","isActive":false,"siteLogoUrl":"/templates/tool-tDYsSHDnF58hFCf3nUTk.jpg?v=2","rank":4,"isHidden":false},{"id":"XFXW1s8LlhiJnZKPbdWX","siteUrl":"/invest","mobileVideoUrl":null,"is_static":true,"desktopVideoUrl":null,"isActive":false,"icon":"MoneyBillAlt","siteLogoUrl":"/templates/tool-XFXW1s8LlhiJnZKPbdWX.jpg","authorId":"f6dcBr3nBJQNLeRwN1ZeHYTZqGC2","youtube":null,"name":"Investment Website","rank":5,"isHidden":false}]}}'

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

const useTools = (config: Config): UseToolsResult => {
    const [data, setData] = useState<ToolsData | null>(isBrowser()? window.toolsCache : null);
    const [loading, setLoading] = useState<boolean>(!isBrowser() || !window.toolsCache);
    const [error, setError] = useState<string | null>(null);

    const [toolsById, setToolsById] = useState<{ [x: string]: DynamicTool } | null>(null);
    const [toolsByTemplatesUrl, setToolsByTemplatesUrl] = useState<{ [x: string]: DynamicTool } | null>(null);

    useEffect(() => {
        if(!config?.r2Domain) return
        if (window.toolsCache) {
            setData(window.toolsCache);
            setLoading(false);
            consoleLog("useTools.returns as toolsCache already exist: ", window.toolsCache)
            return;
        }

        if (!window.toolsFetchPromise) {
            window.toolsFetchPromise = (async () => {
                let attempts = 0;
                let headers: Record<string, string> = {};

                // Retrieve cached metadata
                const cachedMetadata = localStorage.getItem(CACHE_KEY) || defaultFactoryData;
                if (cachedMetadata) {
                    const { etag, lastModified, cachedData } = JSON.parse(cachedMetadata);
                    if (cachedData) {
                        window.toolsCache = cachedData;
                        setData(cachedData);
                        setLoading(false);
                        //return cachedData;
                    }
                    if (etag) headers["If-None-Match"] = etag;
                    if (lastModified) headers["If-Modified-Since"] = lastModified;
                }

                consoleLog("useTools.headers: ", headers)
                

                while (attempts < MAX_RETRIES) {
                    try {
                        const response = await axios.get(`https://${config.r2Domain}/templates/tools.json`, {
                            headers,
                            validateStatus: (status) => status < 500, // Accept 304 Not Modified
                        });

                        if (response.status === 304) {
                            setLoading(false);
                            consoleLog("useTools.notModied: ", response.status)
                            return window.toolsCache;
                        }

                        window.toolsCache = response.data;
                        setData(response.data);
                        setError(null);

                        // Save cache metadata
                        localStorage.setItem(
                            CACHE_KEY,
                            JSON.stringify({
                                etag: response.headers["etag"],
                                lastModified: response.headers["last-modified"],
                                cachedData: response.data,
                            })
                        );

                        consoleLog("useTools.refreshed: ", response.data, ` at ${response.headers["last-modified"]}, with etag, ${response.headers["etag"]}`)
                        return response.data;
                    } catch (err: any) {
                        if (err.response?.status === 404) {
                            setError("Resource not found (404)");
                            break;
                        }
                        attempts++;
                        if (attempts === MAX_RETRIES) {
                            setError("Failed to fetch data after multiple attempts");
                        }
                    }
                }
                setLoading(false);
                return null;
            })();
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